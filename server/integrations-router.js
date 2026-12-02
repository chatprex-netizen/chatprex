import { Router } from 'express';
import { query } from './db.js';
import { encrypt, decrypt } from './encryption.js';
import { verifyMetaWebhookSignature } from './webhook-signature.js';
import { requireAuth, requireRole, MANAGER_ROLES } from './auth-middleware.js';
import { broadcastEvent } from './realtime.js';

const router = Router();
const META_API_VERSION = process.env.META_API_VERSION || 'v21.0';
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;

async function verifyMetaNode(nodeId, accessToken, fields = 'id,name') {
  const url = `https://graph.facebook.com/${META_API_VERSION}/${encodeURIComponent(nodeId)}?fields=${encodeURIComponent(fields)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error?.message || `Meta API error (${res.status})`);
  }
  return data;
}

async function ingestSocialMessage({ channel, senderId, senderName, text, externalMsgId }) {
  // 1. Buscar o crear contacto
  const contactKey = `${channel}:${senderId}`;
  let { rows: contactRows } = await query(
    'SELECT * FROM contacts WHERE phone = $1 OR id = $2 LIMIT 1',
    [contactKey, `cont-${channel}-${senderId}`]
  );

  let contact = contactRows[0];
  let isNewContact = false;
  if (!contact) {
    isNewContact = true;
    const newContactId = `cont-${channel}-${senderId}`;
    const displayName = senderName || `${channel === 'instagram' ? 'Instagram' : 'Messenger'} ${senderId.slice(-4)}`;
    await query(
      `INSERT INTO contacts (id, name, phone, type, channel, pipeline_stage, lead_score, lead_temperature, status_follow_up, last_contact_date)
       VALUES ($1, $2, $3, 'comprador', $4, 'nuevo', 20, 'tibio', 'al_dia', NOW())
       ON CONFLICT (id) DO NOTHING`,
      [newContactId, displayName, contactKey, channel]
    );
    const refetch = await query('SELECT * FROM contacts WHERE id = $1', [newContactId]);
    contact = refetch.rows[0];
  } else {
    await query('UPDATE contacts SET last_contact_date = NOW() WHERE id = $1', [contact.id]);
  }

  // 2. Buscar o crear conversación
  let { rows: convRows } = await query(
    'SELECT * FROM conversations WHERE contact_id = $1 ORDER BY updated_at DESC LIMIT 1',
    [contact.id]
  );
  let conversation = convRows[0];
  if (!conversation) {
    const newConvId = `conv-${channel}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await query(
      `INSERT INTO conversations (id, contact_id, channel, status, last_message_text, last_message_at, updated_at)
       VALUES ($1, $2, $3, 'open', $4, NOW(), NOW())`,
      [newConvId, contact.id, channel, text]
    );
    const refetchConv = await query('SELECT * FROM conversations WHERE id = $1', [newConvId]);
    conversation = refetchConv.rows[0];
  }

  // 3. Deduplicar mensaje
  if (externalMsgId) {
    const { rows: dup } = await query('SELECT id FROM messages WHERE message_id = $1 LIMIT 1', [externalMsgId]);
    if (dup.length > 0) return;
  }

  // 4. Insertar mensaje
  const localMsgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await query(
    `INSERT INTO messages (id, conversation_id, sender_type, content_type, content_text, message_id, status)
     VALUES ($1, $2, 'contact', 'text', $3, $4, 'read')`,
    [localMsgId, conversation.id, text, externalMsgId || null]
  );

  await query(
    'UPDATE conversations SET last_message_text = $1, last_message_at = NOW(), updated_at = NOW() WHERE id = $2',
    [text, conversation.id]
  );

  broadcastEvent('message:new', {
    channel,
    conversationId: conversation.id,
    contactId: contact.id,
    contactName: contact.name,
    isNewContact,
    message: {
      id: localMsgId,
      conversation_id: conversation.id,
      sender_type: 'contact',
      content_type: 'text',
      content_text: text,
      created_at: new Date().toISOString(),
    },
  });
}

// ══════════════════════════════════════════════════
// FACEBOOK MESSENGER
// ══════════════════════════════════════════════════

router.get('/api/messenger/config', requireAuth, requireRole(...MANAGER_ROLES), async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM messenger_config ORDER BY id DESC LIMIT 1');
    const config = rows[0];
    if (!config) return res.json({ configured: false });

    res.json({
      configured: true,
      page_id: config.page_id,
      verify_token: config.verify_token,
      app_id: config.app_id,
      access_token_masked: '••••••••••••••••',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/messenger/config/test', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { page_id, access_token } = req.body;
    if (!page_id || !access_token) {
      return res.status(400).json({ error: 'page_id y access_token son obligatorios' });
    }
    const pageInfo = await verifyMetaNode(page_id, access_token, 'id,name');
    res.json({ success: true, message: `Conexión verificada con la Página: ${pageInfo.name || page_id}` });
  } catch (err) {
    res.status(400).json({ error: `No se pudo validar Messenger con Meta: ${err.message}` });
  }
});

router.post('/api/messenger/config', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { page_id, access_token, verify_token, app_secret, app_id } = req.body;
    if (!page_id || !access_token) {
      return res.status(400).json({ error: 'page_id y access_token son obligatorios' });
    }

    await verifyMetaNode(page_id, access_token, 'id,name');
    const encryptedToken = encrypt(access_token, ENCRYPTION_KEY);

    await query('DELETE FROM messenger_config');
    await query(
      'INSERT INTO messenger_config (page_id, access_token, verify_token, app_secret, app_id) VALUES ($1, $2, $3, $4, $5)',
      [page_id, encryptedToken, verify_token || null, app_secret || null, app_id || null]
    );

    res.json({ success: true, message: 'Configuración de Messenger guardada y verificada en PostgreSQL' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/api/messenger/webhook', async (req, res) => {
  try {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const { rows } = await query('SELECT verify_token FROM messenger_config ORDER BY id DESC LIMIT 1');
    const expectedToken = rows[0]?.verify_token || process.env.MESSENGER_VERIFY_TOKEN || 'krayin_messenger_verify_token';

    if (mode === 'subscribe' && token === expectedToken) {
      return res.status(200).send(challenge);
    }
    return res.sendStatus(403);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

router.post('/api/messenger/webhook', async (req, res) => {
  try {
    const { rows } = await query('SELECT app_secret FROM messenger_config ORDER BY id DESC LIMIT 1');
    const appSecret = rows[0]?.app_secret;
    const signature = req.headers['x-hub-signature-256'];

    if (appSecret && signature && req.rawBody) {
      const valid = verifyMetaWebhookSignature(req.rawBody, signature, appSecret);
      if (!valid) return res.status(403).json({ error: 'Firma inválida' });
    }

    const entries = req.body?.entry || [];
    for (const entry of entries) {
      for (const event of entry.messaging || []) {
        if (event.message?.text && event.sender?.id && !event.message.is_echo) {
          await ingestSocialMessage({
            channel: 'messenger',
            senderId: event.sender.id,
            text: event.message.text,
            externalMsgId: event.message.mid,
          });
        }
      }
    }

    res.sendStatus(200);
  } catch (err) {
    console.error('[Messenger Webhook Error]', err);
    res.status(500).send(err.message);
  }
});

// ══════════════════════════════════════════════════
// INSTAGRAM DIRECT
// ══════════════════════════════════════════════════

router.get('/api/instagram/config', requireAuth, requireRole(...MANAGER_ROLES), async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM instagram_config ORDER BY id DESC LIMIT 1');
    const config = rows[0];
    if (!config) return res.json({ configured: false });

    res.json({
      configured: true,
      ig_account_id: config.ig_account_id,
      verify_token: config.verify_token,
      app_id: config.app_id,
      access_token_masked: '••••••••••••••••',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/instagram/config/test', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { ig_account_id, access_token } = req.body;
    if (!ig_account_id || !access_token) {
      return res.status(400).json({ error: 'ig_account_id y access_token son obligatorios' });
    }
    const igInfo = await verifyMetaNode(ig_account_id, access_token, 'id,username');
    res.json({ success: true, message: `Conexión verificada con Instagram: @${igInfo.username || ig_account_id}` });
  } catch (err) {
    res.status(400).json({ error: `No se pudo validar Instagram con Meta: ${err.message}` });
  }
});

router.post('/api/instagram/config', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { ig_account_id, access_token, verify_token, app_secret, app_id } = req.body;
    if (!ig_account_id || !access_token) {
      return res.status(400).json({ error: 'ig_account_id y access_token son obligatorios' });
    }

    await verifyMetaNode(ig_account_id, access_token, 'id,username');
    const encryptedToken = encrypt(access_token, ENCRYPTION_KEY);

    await query('DELETE FROM instagram_config');
    await query(
      'INSERT INTO instagram_config (ig_account_id, access_token, verify_token, app_secret, app_id) VALUES ($1, $2, $3, $4, $5)',
      [ig_account_id, encryptedToken, verify_token || null, app_secret || null, app_id || null]
    );

    res.json({ success: true, message: 'Configuración de Instagram guardada y verificada en PostgreSQL' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/api/instagram/webhook', async (req, res) => {
  try {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const { rows } = await query('SELECT verify_token FROM instagram_config ORDER BY id DESC LIMIT 1');
    const expectedToken = rows[0]?.verify_token || process.env.INSTAGRAM_VERIFY_TOKEN || 'krayin_instagram_verify_token';

    if (mode === 'subscribe' && token === expectedToken) {
      return res.status(200).send(challenge);
    }
    return res.sendStatus(403);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

router.post('/api/instagram/webhook', async (req, res) => {
  try {
    const { rows } = await query('SELECT app_secret FROM instagram_config ORDER BY id DESC LIMIT 1');
    const appSecret = rows[0]?.app_secret;
    const signature = req.headers['x-hub-signature-256'];

    if (appSecret && signature && req.rawBody) {
      const valid = verifyMetaWebhookSignature(req.rawBody, signature, appSecret);
      if (!valid) return res.status(403).json({ error: 'Firma inválida' });
    }

    const entries = req.body?.entry || [];
    for (const entry of entries) {
      for (const event of entry.messaging || []) {
        if (event.message?.text && event.sender?.id && !event.message.is_echo) {
          await ingestSocialMessage({
            channel: 'instagram',
            senderId: event.sender.id,
            text: event.message.text,
            externalMsgId: event.message.mid,
          });
        }
      }
    }

    res.sendStatus(200);
  } catch (err) {
    console.error('[Instagram Webhook Error]', err);
    res.status(500).send(err.message);
  }
});

// ══════════════════════════════════════════════════
// HUBSPOT CRM
// ══════════════════════════════════════════════════

async function verifyHubSpotToken(accessToken) {
  const res = await fetch('https://api.hubapi.com/crm/v3/objects/contacts?limit=1', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `HubSpot API error (${res.status})`);
  }
  return res.json();
}

router.get('/api/hubspot/config', requireAuth, requireRole(...MANAGER_ROLES), async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM hubspot_config ORDER BY id DESC LIMIT 1');
    const config = rows[0];
    if (!config) return res.json({ configured: false });

    res.json({
      configured: true,
      hubspot_portal_id: config.hubspot_portal_id,
      access_token_masked: '••••••••••••••••',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/hubspot/config/test', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { hubspot_portal_id, access_token } = req.body;
    if (!hubspot_portal_id || !access_token) {
      return res.status(400).json({ error: 'hubspot_portal_id y access_token son obligatorios' });
    }
    await verifyHubSpotToken(access_token);
    res.json({ success: true, message: `Conexión verificada con HubSpot Portal ${hubspot_portal_id}` });
  } catch (err) {
    res.status(400).json({ error: `No se pudo validar HubSpot: ${err.message}` });
  }
});

router.post('/api/hubspot/config', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { hubspot_portal_id, access_token } = req.body;
    if (!hubspot_portal_id || !access_token) {
      return res.status(400).json({ error: 'hubspot_portal_id y access_token son obligatorios' });
    }

    await verifyHubSpotToken(access_token);
    const encryptedToken = encrypt(access_token, ENCRYPTION_KEY);

    await query('DELETE FROM hubspot_config');
    await query(
      'INSERT INTO hubspot_config (hubspot_portal_id, access_token) VALUES ($1, $2)',
      [hubspot_portal_id, encryptedToken]
    );

    res.json({ success: true, message: 'Configuración de HubSpot guardada y verificada en PostgreSQL' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Sincronizar contactos desde CasaYa hacia HubSpot
router.post('/api/hubspot/sync-contacts', requireAuth, requireRole(...MANAGER_ROLES), async (_req, res) => {
  try {
    const { rows: cfgRows } = await query('SELECT * FROM hubspot_config ORDER BY id DESC LIMIT 1');
    if (!cfgRows[0]) {
      return res.status(400).json({ error: 'HubSpot no está configurado' });
    }
    const accessToken = decrypt(cfgRows[0].access_token, ENCRYPTION_KEY);
    const { rows: contacts } = await query('SELECT id, name, email, phone FROM contacts WHERE email IS NOT NULL LIMIT 50');

    let synced = 0;
    let failed = 0;

    for (const c of contacts) {
      const [firstname, ...rest] = (c.name || '').trim().split(' ');
      const lastname = rest.join(' ');
      const hsRes = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          properties: {
            email: c.email,
            firstname: firstname || c.name,
            lastname: lastname || '',
            phone: c.phone || '',
          },
        }),
      });
      if (hsRes.ok || hsRes.status === 409) {
        synced++;
      } else {
        failed++;
      }
    }

    res.json({ success: true, synced, failed, total: contacts.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
