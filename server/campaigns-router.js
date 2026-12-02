import { Router } from 'express';
import { query } from './db.js';
import { decrypt } from './encryption.js';
import { sendTemplateMessage } from './meta-api.js';
import { sanitizePhoneForMeta, isValidE164 } from './phone-utils.js';
import { requireAuth, requireRole, MANAGER_ROLES } from './auth-middleware.js';
import { broadcastEvent } from './realtime.js';

const router = Router();
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

router.get('/api/campaigns', requireAuth, async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM campaigns ORDER BY created_at DESC LIMIT 100');
    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        templateId: r.template_id,
        templateName: r.template_name,
        language: r.language || 'es',
        recipientIds: Array.isArray(r.recipient_ids) ? r.recipient_ids : [],
        recipientCount: r.recipient_count || 0,
        status: r.status || 'DRAFT',
        sentCount: r.sent_count || 0,
        failedCount: r.failed_count || 0,
        deliveredCount: r.delivered_count || 0,
        readCount: r.read_count || 0,
        variableValues: r.variable_values || {},
        date: r.created_at ? new Date(r.created_at).toLocaleDateString('es-PE') : '',
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/campaigns', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const {
      name,
      templateId,
      templateName,
      language = 'es',
      recipientIds = [],
      variableValues = {},
      launchNow = true,
    } = req.body;

    if (!name || !templateName || !Array.isArray(recipientIds) || recipientIds.length === 0) {
      return res.status(400).json({ error: 'name, templateName y al menos un destinatario son obligatorios' });
    }

    const campaignId = `camp-${Date.now()}`;
    const initialStatus = launchNow ? 'SENDING' : 'DRAFT';

    await query(
      `INSERT INTO campaigns (id, name, template_id, template_name, language, recipient_ids, recipient_count, status, variable_values)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        campaignId,
        name,
        templateId || null,
        templateName,
        language,
        JSON.stringify(recipientIds),
        recipientIds.length,
        initialStatus,
        JSON.stringify(variableValues || {}),
      ]
    );

    if (launchNow) {
      // Ejecutar envío por lotes en segundo plano sin bloquear la respuesta HTTP
      runCampaignBatch({ campaignId, templateName, language, recipientIds, variableValues }).catch((err) => {
        console.error(`[Campaign ${campaignId}] Error en envío masivo:`, err.message);
      });
    }

    res.status(201).json({
      success: true,
      id: campaignId,
      status: initialStatus,
      recipientCount: recipientIds.length,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/campaigns/:id', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    await query('DELETE FROM campaigns WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function runCampaignBatch({ campaignId, templateName, language, recipientIds, variableValues }) {
  const { rows: configRows } = await query('SELECT * FROM whatsapp_config ORDER BY id DESC LIMIT 1');
  const config = configRows[0];
  if (!config) {
    await query("UPDATE campaigns SET status = 'FAILED', completed_at = NOW() WHERE id = $1", [campaignId]);
    broadcastEvent('campaign:update', { campaignId, status: 'FAILED', error: 'WhatsApp no configurado' });
    return;
  }

  const accessToken = decrypt(config.access_token, ENCRYPTION_KEY);
  const { rows: contacts } = await query('SELECT id, name, phone FROM contacts WHERE id = ANY($1::text[])', [recipientIds]);

  let sentCount = 0;
  let failedCount = 0;

  for (const contact of contacts) {
    const phone = sanitizePhoneForMeta(contact.phone || '');
    if (!isValidE164(phone)) {
      failedCount++;
      continue;
    }

    // Construir parámetros de plantilla reemplazando nombre_cliente si existe
    const params = Object.entries(variableValues || {}).map(([key, val]) => {
      if (key === 'nombre_cliente' && (!val || val === '{{nombre}}')) {
        return contact.name || 'Cliente';
      }
      return String(val || '');
    });

    try {
      await sendTemplateMessage({
        phoneNumberId: config.phone_number_id,
        accessToken,
        to: phone,
        templateName,
        languageCode: language,
        params,
      });
      sentCount++;
    } catch (err) {
      console.warn(`[Campaign ${campaignId}] Falló envío a ${phone}:`, err.message);
      failedCount++;
    }

    await query('UPDATE campaigns SET sent_count = $1, failed_count = $2 WHERE id = $3', [
      sentCount,
      failedCount,
      campaignId,
    ]);
    broadcastEvent('campaign:progress', { campaignId, sentCount, failedCount, total: contacts.length });

    // Rate-limit seguro (~3 mensajes/seg) para evitar bloqueos de Meta
    await sleep(350);
  }

  const finalStatus = sentCount > 0 ? 'COMPLETED' : 'FAILED';
  await query(
    'UPDATE campaigns SET status = $1, sent_count = $2, failed_count = $3, delivered_count = $2, completed_at = NOW() WHERE id = $4',
    [finalStatus, sentCount, failedCount, campaignId]
  );
  broadcastEvent('campaign:update', { campaignId, status: finalStatus, sentCount, failedCount });
}

export default router;
