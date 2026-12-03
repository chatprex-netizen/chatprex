import { Router } from 'express';
import { query } from './db.js';
import { decrypt } from './encryption.js';
import { requireAuth, requireRole, MANAGER_ROLES } from './auth-middleware.js';
import { broadcastEvent } from './realtime.js';

const router = Router();
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY;

const AI_PROVIDER_ENDPOINTS = {
  deepseek: 'https://api.deepseek.com/chat/completions',
  openai: 'https://api.openai.com/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
};

const HUMAN_HANDOFF_REGEX = /(hablar con (un |una )?(asesor|humano|persona|agente)|comunicarme con|ll[aá]mame|queja|reclamo|notar[ií]a|cr[eé]dito hipotecario)/i;

function getEnvKey(provider) {
  if (provider === 'deepseek') return process.env.DEEPSEEK_API_KEY || '';
  if (provider === 'openai') return process.env.OPENAI_API_KEY || '';
  if (provider === 'groq') return process.env.GROQ_API_KEY || '';
  return '';
}

async function resolveAiCredentials(preferredProvider) {
  const { rows } = await query("SELECT provider, model, api_key_encrypted FROM ai_config WHERE id = 'main'");
  const cfg = rows[0];
  const provider = preferredProvider || cfg?.provider || 'deepseek';
  const model = cfg?.model || (provider === 'openai' ? 'gpt-4o-mini' : provider === 'groq' ? 'llama3-70b-8192' : 'deepseek-chat');

  let apiKey = '';
  if (cfg?.api_key_encrypted && (!preferredProvider || preferredProvider === cfg.provider)) {
    try {
      apiKey = decrypt(cfg.api_key_encrypted, ENCRYPTION_KEY);
    } catch {
      // fallback to env
    }
  }
  if (!apiKey) apiKey = getEnvKey(provider);

  return { provider, model, apiKey, endpoint: AI_PROVIDER_ENDPOINTS[provider] };
}

/**
 * Motor RAG + Asistente IA para respuestas automáticas en WhatsApp.
 */
export async function processInboundWithAIBot({ conversation, contact, inboundText, sendReplyFn }) {
  try {
    if (!inboundText || !inboundText.trim()) return;
    if (conversation.bot_paused) return;

    // 1. Buscar asistente IA activo (priorizar orquestador)
    const { rows: assistants } = await query(
      `SELECT * FROM ai_assistants
       WHERE active = TRUE
       ORDER BY CASE WHEN role_type = 'orquestador' THEN 0 ELSE 1 END, updated_at DESC
       LIMIT 1`
    );
    const assistant = assistants[0];
    if (!assistant) return;

    // 2. Detectar solicitud explícita de asesor humano -> pausar bot y notificar
    if (HUMAN_HANDOFF_REGEX.test(inboundText)) {
      await query('UPDATE conversations SET bot_paused = TRUE, updated_at = NOW() WHERE id = $1', [conversation.id]);
      const handoffText = `Con gusto, ${contact.name || 'estimado/a'}. He derivado tu consulta a uno de nuestros asesores comerciales para que te atienda personalmente en breve.`;
      await sendAndPersistReply({ conversationId: conversation.id, text: handoffText, sendReplyFn });

      try {
        await query(
          `INSERT INTO notifications (id, title, message, type, read)
           VALUES ($1, $2, $3, 'warning', FALSE)`,
          [
            `notif-handoff-${Date.now()}`,
            'Derivación a Asesor Humano',
            `${contact.name || contact.phone} solicitó atención personalizada por WhatsApp.`,
          ]
        );
      } catch {}

      broadcastEvent('bot:handoff', { conversationId: conversation.id, contactName: contact.name });
      return;
    }

    // 3. Resolver credenciales IA
    const { provider, model, apiKey, endpoint } = await resolveAiCredentials(assistant.provider);
    if (!apiKey || !endpoint) {
      console.warn('[AI Bot] No hay API key configurada para responder automáticamente.');
      return;
    }

    // 4. RAG: Buscar conocimiento relevante en PostgreSQL + Propiedades activas
    let ragContext = '';
    try {
      const { rows: kbRows } = await query(
        `SELECT title, content
         FROM ai_knowledge_embeddings
         WHERE to_tsvector('spanish', coalesce(title, '') || ' ' || content) @@ plainto_tsquery('spanish', $1)
         LIMIT 3`,
        [inboundText]
      );
      if (kbRows.length > 0) {
        ragContext += '\n[BASE DE CONOCIMIENTO]\n' + kbRows.map((r) => `- ${r.title || 'Info'}: ${r.content}`).join('\n');
      }
    } catch {}

    // 4b. Inyectar Proyectos Activos + Unidades Disponibles reales desde PostgreSQL
    try {
      const { rows: projRows } = await query(
        `SELECT pr.name, pr.category, pr.portfolio_type, pr.zone, pr.city, pr.currency,
                pr.price_min, pr.price_max, pr.area_min, pr.area_max,
                COUNT(p.id) FILTER (WHERE p.status = 'disponible')::int AS available_units
         FROM projects pr
         LEFT JOIN properties p ON p.project_id = pr.id
         WHERE pr.is_public IS NOT FALSE
         GROUP BY pr.id
         ORDER BY pr.featured DESC, pr.created_at DESC
         LIMIT 8`
      );
      if (projRows.length > 0) {
        ragContext +=
          '\n[PROYECTOS ACTIVOS EN CARTERA]\n' +
          projRows
            .map(
              (pr) =>
                `- ${pr.name} (${pr.category ? pr.category.replace(/_/g, ' ') : 'Proyecto'}) | ${pr.zone || ''}, ${pr.city || 'Arequipa'} | Desde ${pr.currency || 'PEN'} ${pr.price_min || '-'} | Áreas ${pr.area_min || '-'}-${pr.area_max || '-'} m² | ${pr.available_units} unidades disponibles`
            )
            .join('\n');
      }
    } catch {}

    try {
      const { rows: propRows } = await query(
        `SELECT title, type, operation, price, currency, zone, city, area_total, unit_feature
         FROM properties
         WHERE (is_public IS NOT FALSE)
           AND (project_id IS NULL OR TRIM(project_id) = '')
           AND (status IS NULL OR status = 'disponible')
         ORDER BY featured DESC, created_at DESC
         LIMIT 8`
      );
      if (propRows.length > 0) {
        ragContext +=
          '\n[PROPIEDADES INDEPENDIENTES DISPONIBLES]\n' +
          propRows
            .map((p) => `- ${p.title} (${p.type}/${p.operation}) | ${p.currency || 'PEN'} ${p.price} | ${p.area_total || '-'} m² | ${p.zone || ''}, ${p.city || 'Arequipa'}${p.unit_feature ? ` | ${p.unit_feature}` : ''}`)
            .join('\n');
      }
    } catch {}

    // 5. Historial reciente de la conversación
    const { rows: recentMsgs } = await query(
      `SELECT sender_type, content_text
       FROM messages
       WHERE conversation_id = $1
       ORDER BY created_at DESC
       LIMIT 8`,
      [conversation.id]
    );
    const historyMessages = recentMsgs
      .reverse()
      .filter((m) => m.content_text)
      .map((m) => ({
        role: m.sender_type === 'contact' ? 'user' : 'assistant',
        content: m.content_text,
      }));

    const systemPrompt = [
      assistant.personality || 'Eres un asistente comercial inmobiliario cordial, claro y conciso (máximo 3 oraciones).',
      assistant.manual_context ? `\n[CONTEXTO DEL ASISTENTE]\n${assistant.manual_context}` : '',
      ragContext,
      `\n[DATOS DEL CLIENTE]\nNombre: ${contact.name || 'Cliente'} | Teléfono: ${contact.phone || ''}`,
    ].join('\n');

    const aiRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: assistant.model || model,
        messages: [{ role: 'system', content: systemPrompt }, ...historyMessages],
        temperature: 0.6,
        max_tokens: 350,
      }),
    });

    if (!aiRes.ok) {
      const errBody = await aiRes.text().catch(() => '');
      console.warn(`[AI Bot] Error ${aiRes.status} (${provider}):`, errBody.slice(0, 200));
      return;
    }

    const aiJson = await aiRes.json();
    const replyText = aiJson.choices?.[0]?.message?.content?.trim();
    if (!replyText) return;

    await sendAndPersistReply({ conversationId: conversation.id, text: replyText, sendReplyFn });
  } catch (err) {
    console.error('[AI Bot Error]', err.message);
  }
}

async function sendAndPersistReply({ conversationId, text, sendReplyFn }) {
  let externalId = null;
  if (sendReplyFn) {
    try {
      const sent = await sendReplyFn(text);
      externalId = sent?.messages?.[0]?.id || null;
    } catch (err) {
      console.warn('[AI Bot] No se pudo enviar respuesta a Meta:', err.message);
      return;
    }
  }

  const localMsgId = `msg-bot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await query(
    `INSERT INTO messages (id, conversation_id, sender_type, content_type, content_text, message_id, status)
     VALUES ($1, $2, 'agent', 'text', $3, $4, 'sent')`,
    [localMsgId, conversationId, text, externalId]
  );

  await query(
    'UPDATE conversations SET last_message_text = $1, last_message_at = NOW(), updated_at = NOW() WHERE id = $2',
    [text, conversationId]
  );

  broadcastEvent('message:new', {
    channel: 'whatsapp',
    conversationId,
    fromBot: true,
    message: {
      id: localMsgId,
      conversation_id: conversationId,
      sender_type: 'agent',
      content_type: 'text',
      content_text: text,
      status: 'sent',
      created_at: new Date().toISOString(),
    },
  });
}

// ══════════════════════════════════════════════════
// CRUD DE ASISTENTES IA (PostgreSQL)
// ══════════════════════════════════════════════════

router.get('/api/ai/assistants', requireAuth, async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM ai_assistants ORDER BY updated_at DESC');
    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        botKey: r.bot_key,
        assignedProject: r.assigned_project,
        roleType: r.role_type,
        provider: r.provider,
        model: r.model,
        active: r.active,
        personality: r.personality || '',
        manualContext: r.manual_context || '',
        settings: r.settings || {},
        knowledgeFiles: r.knowledge_files || [],
      }))
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/ai/assistants', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const a = req.body;
    const id = a.id || `bot-${Date.now()}`;
    await query(
      `INSERT INTO ai_assistants (id, name, bot_key, assigned_project, role_type, provider, model, active, personality, manual_context, settings, knowledge_files, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         bot_key = EXCLUDED.bot_key,
         assigned_project = EXCLUDED.assigned_project,
         role_type = EXCLUDED.role_type,
         provider = EXCLUDED.provider,
         model = EXCLUDED.model,
         active = EXCLUDED.active,
         personality = EXCLUDED.personality,
         manual_context = EXCLUDED.manual_context,
         settings = EXCLUDED.settings,
         knowledge_files = EXCLUDED.knowledge_files,
         updated_at = CURRENT_TIMESTAMP`,
      [
        id,
        a.name || 'Asistente IA',
        a.botKey || id,
        a.assignedProject || null,
        a.roleType || 'orquestador',
        a.provider || 'deepseek',
        a.model || 'deepseek-chat',
        Boolean(a.active),
        a.personality || '',
        a.manualContext || '',
        JSON.stringify(a.settings || {}),
        JSON.stringify(a.knowledgeFiles || []),
      ]
    );
    res.json({ success: true, id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/ai/assistants/:id', requireAuth, requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    await query('DELETE FROM ai_assistants WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
