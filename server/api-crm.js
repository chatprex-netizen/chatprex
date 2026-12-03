import { Router } from 'express';
import { query, pool } from './db.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { validateData, loginSchema, agentSchema, propertySchema, projectSchema, contactSchema, dealSchema, taskSchema, appointmentSchema } from './validators.js';
import { requireAuth, requireRole, JWT_SECRET, ADMIN_ROLES, MANAGER_ROLES } from './auth-middleware.js';
import { broadcastEvent } from './realtime.js';
import dotenv from 'dotenv';

dotenv.config();

const router = Router();
const JWT_EXPIRES_IN = '24h';

// ══════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════

/** Convierte camelCase a snake_case */
const toSnake = (str) => str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

/** Convierte snake_case a camelCase */
const toCamel = (str) => str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

/** Convierte claves de un objeto de snake_case a camelCase */
const rowToCamel = (row) => {
  if (!row) return null;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[toCamel(k)] = v;
  }
  return out;
};

/** Convierte un array de filas */
const rowsToCamel = (rows) => rows.map(rowToCamel);

/** Determina si el usuario autenticado tiene rol gerencial (ve todo el CRM) */
const isManager = (user) => {
  if (!user || !user.role) return false;
  return MANAGER_ROLES.includes(String(user.role).toLowerCase());
};

/** Registra un evento inmutable en el Audit Log */
export async function logAudit(reqOrActor, { action, entityType, entityId = null, summary, metadata = {} }) {
  try {
    const actor = reqOrActor?.user || reqOrActor || {};
    const id = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await query(
      `INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, entity_type, entity_id, summary, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [
        id,
        actor.id || 'system',
        actor.name || 'Sistema',
        actor.role || 'system',
        action,
        entityType,
        entityId,
        summary,
        JSON.stringify(metadata || {}),
      ]
    );
  } catch (err) {
    console.warn('[AuditLog] No se pudo registrar auditoría:', err.message);
  }
}

/** Libera automáticamente reservas activas vencidas y devuelve la unidad a disponible */
export async function releaseExpiredReservations() {
  try {
    const { rows: expired } = await query(
      `SELECT r.*, p.title AS property_title, p.code AS property_code
       FROM reservations r
       LEFT JOIN properties p ON p.id = r.property_id
       WHERE r.status = 'activa' AND r.expires_at < NOW()`
    );

    for (const resv of expired) {
      await query("UPDATE reservations SET status = 'vencida' WHERE id = $1", [resv.id]);
      await query(
        "UPDATE properties SET status = 'disponible' WHERE id = $1 AND status = 'reservada'",
        [resv.property_id]
      );
      await query(
        `INSERT INTO notifications (id, title, message, type, read, user_id)
         VALUES ($1, $2, $3, 'warning', FALSE, $4)
         ON CONFLICT (id) DO NOTHING`,
        [
          `notif-resv-exp-${resv.id}`,
          'Reserva Vencida — Unidad Liberada',
          `La separación de "${resv.property_title || resv.property_id}" (${resv.client_name || 'Cliente'}) venció y la unidad volvió a estado Disponible.`,
          resv.agent_id || null,
        ]
      );
      await logAudit(
        { id: 'system', name: 'Sistema Automático', role: 'system' },
        {
          action: 'reservation.expired',
          entityType: 'reservation',
          entityId: resv.id,
          summary: `Reserva vencida automáticamente para "${resv.property_title || resv.property_id}". Unidad liberada a disponible.`,
          metadata: { propertyId: resv.property_id, clientName: resv.client_name },
        }
      );
      broadcastEvent('reservation:expired', { reservationId: resv.id, propertyId: resv.property_id });
    }
    return expired.length;
  } catch (err) {
    console.warn('[Reservations] Error liberando reservas vencidas:', err.message);
    return 0;
  }
}

// ══════════════════════════════════════════════════
// AUTH: LOGIN (Ruta Pública)
// ══════════════════════════════════════════════════

router.post('/api/crm/auth/login', validateData(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email y contraseña son obligatorios' });
    }

    // Buscar agente por email
    const { rows } = await query('SELECT * FROM agents WHERE LOWER(email) = LOWER($1)', [email]);
    const agent = rows[0];

    if (!agent) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    if (!agent.password_hash) {
      return res.status(401).json({ error: 'Este usuario no tiene contraseña configurada. Contacta al administrador.' });
    }

    // Verificar contraseña
    const isValid = await bcrypt.compare(password, agent.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: 'Credenciales inválidas' });
    }

    // Verificar que el agente esté activo
    if (agent.active === false) {
      return res.status(403).json({ error: 'Tu cuenta está desactivada. Contacta al administrador.' });
    }

    // Generar JWT
    const token = jwt.sign(
      {
        id: agent.id,
        email: agent.email,
        name: agent.name,
        role: agent.role,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    // Devolver token y datos del agente (sin password_hash)
    const { password_hash, ...agentSafe } = agent;
    res.json({
      token,
      agent: rowToCamel(agentSafe),
    });
  } catch (err) {
    console.error('[Auth] Login error:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Verificar token (para que el frontend valide si la sesión sigue activa)
router.get('/api/crm/auth/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    const { rows } = await query('SELECT * FROM agents WHERE id = $1', [decoded.id]);
    const agent = rows[0];
    if (!agent || agent.active === false) {
      return res.status(401).json({ error: 'Usuario no encontrado o desactivado' });
    }

    const { password_hash, ...agentSafe } = agent;
    res.json({ agent: rowToCamel(agentSafe) });
  } catch (err) {
    res.status(401).json({ error: 'Token inválido o expirado' });
  }
});

// ══════════════════════════════════════════════════
// RUTAS PÚBLICAS DE SOLO LECTURA (PORTAL WEB & CATÁLOGO)
// ══════════════════════════════════════════════════

router.get('/api/public/properties', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 100, 200);
    // Solo devolver propiedades INDEPENDIENTES públicas (las unidades de proyectos se muestran dentro de su proyecto)
    const { rows } = await query(
      `SELECT id, code, title, description, type, operation, price, price_max, currency,
              area_total, area_max, area_built, bedrooms, bathrooms, parking_spots,
              address, zone, city, features, unit_feature, status, images, featured,
              is_public, is_project, project_id, project_name, developer, portfolio_type,
              commission_pct, created_at
       FROM properties
       WHERE (is_public IS NOT FALSE)
         AND (project_id IS NULL OR TRIM(project_id) = '')
         AND (project_name IS NULL OR TRIM(project_name) = '')
         AND (status IS NULL OR status NOT IN ('vendido', 'vendida', 'inactivo', 'archivado'))
       ORDER BY featured DESC, created_at DESC
       LIMIT $1`,
      [limit]
    );
    res.json({ data: rowsToCamel(rows), total: rows.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/public/projects', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT pr.*,
              COALESCE(u.units_total, 0)::int AS units_total,
              COALESCE(u.units_available, 0)::int AS units_available
       FROM projects pr
       LEFT JOIN (
         SELECT project_id,
                COUNT(*) AS units_total,
                COUNT(*) FILTER (WHERE status IS NULL OR status IN ('disponible', 'en_negociacion')) AS units_available
         FROM properties
         WHERE project_id IS NOT NULL AND TRIM(project_id) <> ''
         GROUP BY project_id
       ) u ON u.project_id = pr.id
       WHERE pr.is_public IS NOT FALSE
       ORDER BY pr.featured DESC, pr.created_at DESC`
    );
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/public/projects/:id/units', async (req, res) => {
  try {
    const projectId = req.params.id;
    const projRes = await query('SELECT id, name FROM projects WHERE id = $1 AND is_public IS NOT FALSE', [projectId]);
    if (!projRes.rows[0]) {
      return res.json({ data: [], total: 0 });
    }
    const projectName = projRes.rows[0].name || '';

    const { rows } = await query(
      `SELECT id, code, title, type, operation, price, currency,
              area_total, area_built, bedrooms, bathrooms, parking_spots,
              status, unit_feature, features, project_id, project_name,
              map_x, map_y
       FROM properties
       WHERE (is_public IS NOT FALSE)
         AND (project_id = $1 OR (project_id IS NULL AND LOWER(TRIM(project_name)) = LOWER(TRIM($2))))
         AND (status IS NULL OR status NOT IN ('inactivo', 'archivado'))
       ORDER BY
         CASE WHEN status = 'disponible' THEN 0
              WHEN status IN ('en_negociacion', 'reservada') THEN 1
              ELSE 2 END,
         price ASC,
         title ASC
       LIMIT 300`,
      [projectId, projectName]
    );
    res.json({ data: rowsToCamel(rows), total: rows.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/public/portal-config', async (_req, res) => {
  try {
    const { rows } = await query("SELECT * FROM portal_config WHERE id = 'main'");
    if (!rows[0]) {
      return res.json({
        heroBadge: 'Proyectos en Preventa & Propiedades Exclusivas',
        heroTitle: 'Encuentra tu Próxima',
        heroHighlight: 'Propiedad o Proyecto',
        heroSubtitle: 'Casas, departamentos, lotes de campo y desarrollos en preventa con alta plusvalía y facilidades de financiamiento a tu medida.',
        heroImages: [
          { id: 'hero-1', url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1600&auto=format&fit=crop&q=80', label: 'Residencias & Casas Modernas' },
          { id: 'hero-2', url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1600&auto=format&fit=crop&q=80', label: 'Lotes Campestres & Vistas Panorámicas' },
          { id: 'hero-3', url: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1600&auto=format&fit=crop&q=80', label: 'Desarrollos & Proyectos en Preventa' }
        ],
        socialLinks: {
          whatsapp: 'https://wa.me/51957100984?text=Hola%2C%20deseo%20informaci%C3%B3n%20sobre%20proyectos%20y%20propiedades%20en%20CasaYa',
          facebook: 'https://facebook.com',
          instagram: 'https://instagram.com',
          tiktok: 'https://tiktok.com',
          youtube: 'https://youtube.com'
        },
        contactInfo: {
          phone: '+51 957 100 984',
          email: 'ventas@casaya.pe',
          city: 'Arequipa, Perú'
        }
      });
    }
    const r = rows[0];
    res.json({
      heroBadge: r.hero_badge,
      heroTitle: r.hero_title,
      heroHighlight: r.hero_highlight,
      heroSubtitle: r.hero_subtitle,
      heroImages: typeof r.hero_images === 'string' ? JSON.parse(r.hero_images) : r.hero_images,
      socialLinks: typeof r.social_links === 'string' ? JSON.parse(r.social_links) : r.social_links,
      contactInfo: typeof r.contact_info === 'string' ? JSON.parse(r.contact_info) : r.contact_info
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Rate-limiter simple en memoria para captación pública anti-spam
const publicLeadRateLimit = new Map();

function checkPublicLeadRateLimit(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000; // 15 minutos
  const maxRequests = 8;
  const recent = (publicLeadRateLimit.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) return false;
  recent.push(now);
  publicLeadRateLimit.set(ip, recent);
  return true;
}

/**
 * Captación pública de leads desde Landing Page / Catálogo
 * Crea Contacto + Deal en embudo + Asignación Round-Robin + Notificación SSE
 */
router.post('/api/public/leads', async (req, res) => {
  try {
    const clientIp = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').toString().split(',')[0].trim();
    if (!checkPublicLeadRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Demasiadas solicitudes. Intenta nuevamente en unos minutos.' });
    }

    const {
      name,
      phone,
      email = '',
      type = 'comprador',
      budget = 0,
      currency = 'USD',
      preferredZones = [],
      preferredTypes = [],
      interestedProperty = '',
      notes = '',
      website = '', // honeypot anti-bot
    } = req.body || {};

    // Si un bot llena el campo oculto honeypot, responder OK silenciosamente sin guardar
    if (website && String(website).trim() !== '') {
      return res.status(200).json({ success: true });
    }

    if (!name || !String(name).trim() || !phone || !String(phone).trim()) {
      return res.status(400).json({ error: 'Nombre y teléfono son obligatorios.' });
    }

    // Asignación Round-Robin: asesor activo con menos deals activos
    let assignedAgentId = 'agent-admin';
    let assignedAgentName = 'Equipo Comercial';
    try {
      const { rows: agentRows } = await query(
        `SELECT id, name FROM agents
         WHERE active = TRUE
         ORDER BY COALESCE(active_deals_count, 0) ASC, id ASC
         LIMIT 1`
      );
      if (agentRows[0]) {
        assignedAgentId = agentRows[0].id;
        assignedAgentName = agentRows[0].name;
      }
    } catch {}

    const contactId = `cont-web-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const dealId = `deal-web-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const parsedBudget = Number(budget) || 0;
    const cleanName = String(name).trim().slice(0, 120);
    const cleanPhone = String(phone).trim().slice(0, 40);

    // 1. Insertar Contacto
    await query(
      `INSERT INTO contacts (
         id, name, phone, email, type, channel, budget, currency,
         preferred_zones, preferred_types, interested_property,
         lead_score, lead_temperature, notes, assigned_agent_id,
         pipeline_stage, status_follow_up, last_contact_date
       ) VALUES (
         $1, $2, $3, $4, $5, 'Web', $6, $7,
         $8, $9, $10,
         55, 'interesado', $11, $12,
         'nuevo_prospecto', 'sin_contacto', NULL
       )`,
      [
        contactId,
        cleanName,
        cleanPhone,
        String(email || '').trim().slice(0, 120),
        type === 'propietario' ? 'propietario' : 'comprador',
        parsedBudget,
        currency === 'PEN' || currency === 'S/' ? 'PEN' : 'USD',
        Array.isArray(preferredZones) ? preferredZones : [],
        Array.isArray(preferredTypes) ? preferredTypes : [],
        String(interestedProperty || '').slice(0, 160),
        String(notes || '').slice(0, 1000),
        assignedAgentId,
      ]
    );

    // 2. Crear Oportunidad (Deal) automática en el embudo
    const dealTitle = interestedProperty
      ? `${cleanName} - ${interestedProperty}`
      : `${cleanName} (${type === 'propietario' ? 'Captación Inmueble' : 'Consulta Web'})`;

    try {
      await query(
        `INSERT INTO deals (id, title, lead_id, value, currency, stage, probability, agent_id, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, 'nuevo_prospecto', 25, $6, $7, CURRENT_TIMESTAMP)`,
        [
          dealId,
          dealTitle.slice(0, 160),
          contactId,
          parsedBudget,
          currency === 'PEN' || currency === 'S/' ? 'PEN' : 'USD',
          assignedAgentId,
          String(notes || '').slice(0, 1000),
        ]
      );

      await query(
        'UPDATE agents SET active_deals_count = COALESCE(active_deals_count, 0) + 1 WHERE id = $1',
        [assignedAgentId]
      );
    } catch (dealErr) {
      console.warn('[Public Lead] Contacto creado, pero no se pudo crear deal automático:', dealErr.message);
    }

    // 3. Notificación interna + evento SSE
    try {
      await query(
        `INSERT INTO notifications (id, title, message, type, read)
         VALUES ($1, $2, $3, 'success', FALSE)`,
        [
          `notif-web-${Date.now()}`,
          'Nuevo Lead desde Portal Web',
          `${cleanName} (${cleanPhone}) fue asignado a ${assignedAgentName}.`,
        ]
      );
    } catch {}

    broadcastEvent('lead:new', {
      contactId,
      dealId,
      name: cleanName,
      phone: cleanPhone,
      assignedAgentId,
      assignedAgentName,
      channel: 'Web',
    });

    res.status(201).json({
      success: true,
      contactId,
      dealId,
      assignedAgent: assignedAgentName,
    });
  } catch (err) {
    console.error('[Public Lead Error]', err.message);
    res.status(500).json({ error: 'No se pudo registrar la consulta en este momento.' });
  }
});

// ══════════════════════════════════════════════════
// AUTH MIDDLEWARE ESTRICTO (JWT OBLIGATORIO)
// ══════════════════════════════════════════════════

// Aplicar middleware estricto a todas las rutas privadas del CRM
router.use('/api/crm', requireAuth);

// ══════════════════════════════════════════════════
// AGENTS (RBAC: solo Admin / Propietario / Supervisor pueden crear/editar/eliminar)
// ══════════════════════════════════════════════════

router.get('/api/crm/agents', async (_req, res) => {
  try {
    const { rows } = await query('SELECT id, name, email, phone, role, avatar, active, active_deals_count, sales_volume, created_at FROM agents ORDER BY name');
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/agents', requireRole(...MANAGER_ROLES), validateData(agentSchema), async (req, res) => {
  try {
    const { name, email, password, phone, role, avatar, active } = req.body;
    const requestedRole = String(role || 'agente').toLowerCase();

    if (ADMIN_ROLES.includes(requestedRole) && !ADMIN_ROLES.includes(String(req.user.role || '').toLowerCase())) {
      return res.status(403).json({ error: 'Solo un administrador o propietario puede asignar roles administrativos.' });
    }

    const agentId = `agent-${Date.now()}`;

    let passwordHash = null;
    if (password) {
      passwordHash = await bcrypt.hash(password, 12);
    }

    await query(
      `INSERT INTO agents (id, name, email, password_hash, phone, role, avatar, active, active_deals_count, sales_volume)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, 0)`,
      [agentId, name, email, passwordHash, phone, role || 'agente', avatar, active !== false]
    );

    res.status(201).json({ id: agentId, message: 'Agente creado' });
  } catch (err) {
    if (err.code === '23505') { // unique_violation
      return res.status(409).json({ error: 'Ya existe un agente con ese email' });
    }
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/agents/:id', requireRole(...MANAGER_ROLES), validateData(agentSchema), async (req, res) => {
  try {
    const fields = req.body;

    if (fields.role && ADMIN_ROLES.includes(String(fields.role).toLowerCase()) && !ADMIN_ROLES.includes(String(req.user.role || '').toLowerCase())) {
      return res.status(403).json({ error: 'Solo un administrador o propietario puede asignar roles administrativos.' });
    }

    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id') continue;

      // Si se envía 'password', hashear y guardar como password_hash
      if (key === 'password') {
        if (value) {
          const hashed = await bcrypt.hash(value, 12);
          sets.push(`password_hash = $${idx}`);
          vals.push(hashed);
          idx++;
        }
        continue;
      }

      sets.push(`${toSnake(key)} = $${idx}`);
      vals.push(value);
      idx++;
    }

    if (sets.length === 0) {
      return res.status(400).json({ error: 'No hay campos para actualizar' });
    }

    vals.push(req.params.id);
    await query(`UPDATE agents SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    res.json({ message: 'Agente actualizado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/agents/:id', requireRole(...ADMIN_ROLES), async (req, res) => {
  try {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta activa.' });
    }
    await query('DELETE FROM agents WHERE id = $1', [req.params.id]);
    res.json({ message: 'Agente eliminado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// CONTACTS
// ══════════════════════════════════════════════════

router.get('/api/crm/contacts', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const search = req.query.search || '';

    const conditions = [];
    const params = [];
    let idx = 1;

    // RBAC: asesores solo ven sus propios contactos asignados (o sin asignar)
    if (!isManager(req.user)) {
      conditions.push(`(assigned_agent_id = $${idx} OR assigned_agent_id IS NULL)`);
      params.push(req.user.id);
      idx++;
    }

    if (search) {
      conditions.push(`(name ILIKE $${idx} OR email ILIKE $${idx} OR phone ILIKE $${idx})`);
      params.push(`%${search}%`);
      idx++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT * FROM contacts ${whereClause} ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    const countRes = await query(`SELECT COUNT(*) FROM contacts ${whereClause}`, params);
    const total = parseInt(countRes.rows[0].count);

    res.json({
      data: rowsToCamel(rows),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/crm/contacts/:id', async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM contacts WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Contacto no encontrado' });
    res.json(rowToCamel(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/contacts', validateData(contactSchema), async (req, res) => {
  try {
    const { id, name, email, phone, type, channel, budgetMin, budgetMax, budget, currency, pipelineStage,
      interestedProperty, preferredZones, preferredTypes, leadScore, leadTemperature, scoreCriteria, notes, assignedAgentId,
      nextFollowUpDate, statusFollowUp, avatar } = req.body;

    const contactId = id || `cont-${Date.now()}`;
    const contactName = name && name.trim() ? name.trim() : 'Nuevo Prospecto';
    const contactPhone = phone && phone.trim() ? phone.trim() : `sin-tel-${Date.now()}`;
    const safeAgentId = (assignedAgentId && assignedAgentId.trim() && assignedAgentId !== 'undefined') ? assignedAgentId.trim() : null;

    try {
      await query(`
        INSERT INTO contacts (id, name, email, phone, type, channel, budget_min, budget_max, budget, currency,
          pipeline_stage, interested_property, preferred_zones, preferred_types, lead_score, lead_temperature, score_criteria, notes,
          assigned_agent_id, last_contact_date, next_follow_up_date, status_follow_up, avatar)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,NOW(),$20,$21,$22)
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          email = EXCLUDED.email,
          phone = EXCLUDED.phone
      `, [contactId, contactName, email || null, contactPhone, type || 'comprador', channel || 'whatsapp',
        Number(budgetMin) || 0, Number(budgetMax) || 0, Number(budget) || 0, currency || 'USD',
        pipelineStage || 'nuevo_prospecto', interestedProperty || '', preferredZones || [], preferredTypes || [],
        Number(leadScore) || 0, leadTemperature || 'frio', typeof scoreCriteria === 'object' ? JSON.stringify(scoreCriteria) : (scoreCriteria || '{}'),
        notes || '', safeAgentId, nextFollowUpDate || null, statusFollowUp || 'al_dia', avatar || '']);
    } catch (sqlErr) {
      console.warn('Fallo en inserción extendida de contacto, aplicando auto-recuperación:', sqlErr.message);
      // Auto-reparar columnas en caliente
      try {
        await query(`
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS type TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS channel TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS budget_min NUMERIC(14,2);
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS budget_max NUMERIC(14,2);
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS budget NUMERIC(14,2);
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS currency TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS pipeline_stage TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS interested_property TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS preferred_zones TEXT[];
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS preferred_types TEXT[];
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS lead_score INTEGER DEFAULT 0;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS lead_temperature TEXT DEFAULT 'frio';
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS score_criteria TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS notes TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS assigned_agent_id TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS last_contact_date TIMESTAMP;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS next_follow_up_date TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS status_follow_up TEXT;
          ALTER TABLE contacts ADD COLUMN IF NOT EXISTS avatar TEXT;
        `);
      } catch (e) {}

      // Reintentar inserción
      await query(`
        INSERT INTO contacts (id, name, email, phone)
        VALUES ($1,$2,$3,$4)
        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, phone = EXCLUDED.phone
      `, [contactId, contactName, email || null, contactPhone]);
    }

    res.status(201).json({ id: contactId, message: 'Contacto creado' });
  } catch (err) {
    console.error('Error al crear contacto:', err);
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/contacts/:id', validateData(contactSchema), async (req, res) => {
  try {
    const fields = req.body;
    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id') continue;
      sets.push(`${toSnake(key)} = $${idx}`);
      vals.push(value);
      idx++;
    }

    if (sets.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar' });

    vals.push(req.params.id);
    await query(`UPDATE contacts SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    res.json({ message: 'Contacto actualizado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/contacts/:id', async (req, res) => {
  try {
    await query('DELETE FROM contacts WHERE id = $1', [req.params.id]);
    res.json({ message: 'Contacto eliminado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// PROPERTIES
// ══════════════════════════════════════════════════

router.get('/api/crm/properties', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    
    const search = req.query.search || '';
    const type = req.query.type || '';
    const operation = req.query.operation || '';
    const status = req.query.status || '';
    const projectId = req.query.projectId || req.query.project_id || '';
    
    let whereClauses = [];
    const params = [];
    let idx = 1;

    if (search) {
      whereClauses.push(`(title ILIKE $${idx} OR description ILIKE $${idx} OR code ILIKE $${idx} OR address ILIKE $${idx} OR project_name ILIKE $${idx} OR unit_feature ILIKE $${idx})`);
      params.push(`%${search}%`);
      idx++;
    }

    if (projectId && projectId !== 'all') {
      if (projectId === 'independent') {
        whereClauses.push(`(project_id IS NULL OR project_id = '' OR project_name IS NULL OR project_name = '')`);
      } else {
        whereClauses.push(`(project_id = $${idx} OR project_name ILIKE $${idx})`);
        params.push(projectId);
        idx++;
      }
    }
    
    if (type && type !== 'all') {
      whereClauses.push(`type = $${idx}`);
      params.push(type);
      idx++;
    }
    
    if (operation && operation !== 'all') {
      whereClauses.push(`operation = $${idx}`);
      params.push(operation);
      idx++;
    }
    
    if (status && status !== 'all') {
      whereClauses.push(`status = $${idx}`);
      params.push(status);
      idx++;
    }

    const whereStr = whereClauses.length > 0 ? 'WHERE ' + whereClauses.join(' AND ') : '';

    const { rows } = await query(`SELECT * FROM properties ${whereStr} ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`, [...params, limit, offset]);
    
    const countRes = await query(`SELECT COUNT(*) FROM properties ${whereStr}`, params);
    const total = parseInt(countRes.rows[0].count);

    res.json({
      data: rowsToCamel(rows),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/crm/properties/:id', async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM properties WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Propiedad no encontrada' });
    res.json(rowToCamel(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/properties', validateData(propertySchema), async (req, res) => {
  try {
    const { id: reqId, code, title, description, type, operation, price, priceMax, currency, areaTotal, areaMax, areaBuilt,
      bedrooms, bathrooms, parkingSpots, address, zone, city, features, status, images,
      agentId, commissionPct, featured, isPublic, projectId, projectName, developer, soldPercentage, isProject, unitFeature,
      portfolioType, ownerContactId, ownerName, ownerPhone, exclusivityType, exclusivityUntil, notes } = req.body;

    const id = reqId || `prop-${Date.now()}`;
    const propCode = code && code.trim() ? code.trim() : `PRP-${Date.now().toString().slice(-4)}`;
    const propTitle = title && title.trim() ? title.trim() : 'Nueva Propiedad';
    const propType = type && type.trim() ? type.trim() : 'departamento';
    const propOperation = operation && operation.trim() ? operation.trim() : 'venta';

    await query(`
      INSERT INTO properties (id, code, title, description, type, operation, price, price_max, currency,
        area_total, area_max, area_built, bedrooms, bathrooms, parking_spots, address, zone, city,
        features, status, images, agent_id, commission_pct, featured, is_public, project_id, project_name, developer, sold_percentage, is_project, unit_feature,
        portfolio_type, owner_contact_id, owner_name, owner_phone, exclusivity_type, exclusivity_until, notes)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38)
      ON CONFLICT (id) DO UPDATE SET
        title = EXCLUDED.title,
        price = EXCLUDED.price,
        price_max = EXCLUDED.price_max,
        area_total = EXCLUDED.area_total,
        area_max = EXCLUDED.area_max,
        sold_percentage = EXCLUDED.sold_percentage,
        is_project = EXCLUDED.is_project,
        is_public = EXCLUDED.is_public,
        project_id = EXCLUDED.project_id,
        project_name = EXCLUDED.project_name,
        unit_feature = EXCLUDED.unit_feature,
        portfolio_type = EXCLUDED.portfolio_type,
        owner_contact_id = EXCLUDED.owner_contact_id,
        owner_name = EXCLUDED.owner_name,
        owner_phone = EXCLUDED.owner_phone,
        exclusivity_type = EXCLUDED.exclusivity_type,
        exclusivity_until = EXCLUDED.exclusivity_until,
        commission_pct = EXCLUDED.commission_pct,
        notes = EXCLUDED.notes,
        featured = EXCLUDED.featured,
        status = EXCLUDED.status
    `, [id, propCode, propTitle, description || '', propType, propOperation, Number(price) || 0, priceMax ? Number(priceMax) : null, currency || 'USD',
      Number(areaTotal) || 0, areaMax ? Number(areaMax) : null, Number(areaBuilt) || 0, Number(bedrooms) || 0, Number(bathrooms) || 0, Number(parkingSpots) || 0,
      address || '', zone || '', city || 'Arequipa',
      features || [], status || 'disponible', images || [], agentId || null, Number(commissionPct) || 0,
      featured || false, isPublic !== false, projectId || null, projectName || '', developer || '', soldPercentage ? Number(soldPercentage) : null, isProject || false, unitFeature || '',
      portfolioType || (projectId ? 'desarrollador' : 'propio'), ownerContactId || null, ownerName || '', ownerPhone || '', exclusivityType || 'no_exclusivo', exclusivityUntil || '', notes || '']);

    res.status(201).json({ id, message: 'Propiedad creada' });
  } catch (err) {
    console.error('Error al crear propiedad:', err);
    res.status(500).json({ error: err.message });
  }
});

const VALID_PROPERTY_COLS = new Set([
  'code', 'title', 'description', 'type', 'operation', 'price', 'price_max',
  'currency', 'area_total', 'area_max', 'area_built', 'bedrooms', 'bathrooms',
  'parking_spots', 'address', 'zone', 'city', 'features', 'status', 'images',
  'agent_id', 'commission_pct', 'featured', 'project_name', 'developer',
  'sold_percentage', 'is_project', 'is_public', 'project_id', 'unit_feature', 'notes',
  'portfolio_type', 'owner_contact_id', 'owner_name', 'owner_phone', 'exclusivity_type', 'exclusivity_until'
]);

const ALLOWED_BULK_TYPES = new Set(['terreno', 'departamento', 'casa', 'penthouse', 'oficina', 'local_comercial', 'proyecto_preventa']);
const ALLOWED_BULK_OPERATIONS = new Set(['venta', 'alquiler', 'preventa']);
const ALLOWED_BULK_STATUSES = new Set(['disponible', 'en_negociacion', 'reservada', 'vendida', 'alquilada']);

router.post('/api/crm/properties/bulk', async (req, res) => {
  const { projectId, units, portfolioType } = req.body || {};

  if (!Array.isArray(units) || units.length === 0) {
    return res.status(400).json({ error: 'Debe enviar al menos una unidad para importar.' });
  }
  if (units.length > 500) {
    return res.status(400).json({ error: 'El máximo permitido por carga masiva es de 500 unidades.' });
  }

  let projectRow = null;
  if (projectId && projectId !== 'independent') {
    const pRes = await query('SELECT * FROM projects WHERE id = $1', [projectId]);
    if (!pRes.rows[0]) {
      return res.status(404).json({ error: 'El proyecto seleccionado no existe.' });
    }
    projectRow = pRes.rows[0];
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const inserted = [];
    const baseTs = Date.now();

    for (let i = 0; i < units.length; i++) {
      const u = units[i] || {};
      const title = String(u.title || '').trim();
      if (!title) {
        throw new Error(`Fila ${i + 1}: El título / identificador de unidad es obligatorio.`);
      }

      const rawType = String(u.type || projectRow?.type || 'terreno').trim().toLowerCase();
      const propType = ALLOWED_BULK_TYPES.has(rawType) ? rawType : 'terreno';

      const rawOp = String(u.operation || projectRow?.operation || 'venta').trim().toLowerCase();
      const propOp = ALLOWED_BULK_OPERATIONS.has(rawOp) ? rawOp : 'venta';

      const rawStatus = String(u.status || 'disponible').trim().toLowerCase();
      const propStatus = ALLOWED_BULK_STATUSES.has(rawStatus) ? rawStatus : 'disponible';

      const rawCurr = String(u.currency || projectRow?.currency || 'PEN').trim().toUpperCase();
      const propCurr = (rawCurr === 'S/' || rawCurr === 'SOLES' || rawCurr === 'PEN') ? 'PEN' : 'USD';

      const price = Number(u.price);
      const areaTotal = Number(u.areaTotal);
      if (Number.isNaN(price) || price < 0) {
        throw new Error(`Fila ${i + 1} (${title}): El precio debe ser un número válido mayor o igual a 0.`);
      }
      if (Number.isNaN(areaTotal) || areaTotal < 0) {
        throw new Error(`Fila ${i + 1} (${title}): El área total debe ser un número válido mayor o igual a 0.`);
      }

      const id = `prop-bulk-${baseTs}-${i}-${Math.random().toString(36).slice(2, 6)}`;
      const code = String(u.code || '').trim() || `UND-${String(baseTs).slice(-4)}-${i + 1}`;
      const unitFeature = String(u.unitFeature || '').trim();
      const features = unitFeature
        ? unitFeature.split(/[;,|]/).map((f) => f.trim()).filter(Boolean)
        : (Array.isArray(u.features) ? u.features : []);

      const finalPortfolioType = portfolioType || u.portfolioType || projectRow?.portfolio_type || (projectRow ? 'desarrollador' : 'corretaje');
      const commissionPct = u.commissionPct !== undefined && u.commissionPct !== ''
        ? Number(u.commissionPct) || 0
        : (Number(projectRow?.commission_pct) || 0);

      await client.query(
        `INSERT INTO properties (
           id, code, title, description, type, operation, price, currency,
           area_total, area_built, bedrooms, bathrooms, parking_spots,
           address, zone, city, features, status, images, agent_id,
           commission_pct, featured, is_public, project_id, project_name,
           developer, is_project, unit_feature, portfolio_type
         ) VALUES (
           $1,$2,$3,$4,$5,$6,$7,$8,
           $9,$10,$11,$12,$13,
           $14,$15,$16,$17,$18,$19,$20,
           $21,$22,$23,$24,$25,
           $26,$27,$28,$29
         )`,
        [
          id,
          code,
          title,
          String(u.description || '').trim(),
          propType,
          propOp,
          price,
          propCurr,
          areaTotal,
          Number(u.areaBuilt) || 0,
          parseInt(u.bedrooms) || 0,
          parseInt(u.bathrooms) || 0,
          parseInt(u.parkingSpots) || 0,
          String(u.address || projectRow?.address || '').trim(),
          String(u.zone || projectRow?.zone || '').trim(),
          String(u.city || projectRow?.city || 'Arequipa').trim(),
          features,
          propStatus,
          [],
          req.user?.id || null,
          commissionPct,
          false,
          u.isPublic !== false,
          projectRow ? projectRow.id : null,
          projectRow ? projectRow.name : '',
          projectRow ? (projectRow.developer || '') : '',
          false,
          unitFeature,
          finalPortfolioType,
        ]
      );

      inserted.push({ id, code, title });
    }

    await client.query('COMMIT');
    await logAudit(req, {
      action: 'property.bulk_import',
      entityType: 'property',
      entityId: projectRow ? projectRow.id : null,
      summary: `Importó masivamente ${inserted.length} unidades${projectRow ? ` al proyecto "${projectRow.name}"` : ' independientes'}.`,
      metadata: { count: inserted.length, projectId: projectRow?.id || null },
    });
    res.status(201).json({
      imported: inserted.length,
      message: `${inserted.length} unidades importadas correctamente.`,
      units: inserted,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[Bulk Import Properties Error]:', err.message);
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.put('/api/crm/properties/:id', validateData(propertySchema), async (req, res) => {
  try {
    const fields = req.body;
    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id' || key === 'createdAt' || key === 'created_at') continue;
      const snakeKey = toSnake(key);
      if (!VALID_PROPERTY_COLS.has(snakeKey)) continue;

      sets.push(`${snakeKey} = $${idx}`);
      if (['price', 'price_max', 'area_total', 'area_max', 'area_built', 'commission_pct', 'sold_percentage'].includes(snakeKey)) {
        vals.push(value !== undefined && value !== null && value !== '' ? Number(value) : null);
      } else if (['bedrooms', 'bathrooms', 'parking_spots'].includes(snakeKey)) {
        vals.push(value !== undefined && value !== null && value !== '' ? parseInt(value) : 0);
      } else if (['is_project', 'is_public', 'featured'].includes(snakeKey)) {
        vals.push(Boolean(value));
      } else if (['features', 'images'].includes(snakeKey)) {
        vals.push(Array.isArray(value) ? value : []);
      } else {
        vals.push(value !== undefined ? value : null);
      }
      idx++;
    }

    if (sets.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar' });

    vals.push(req.params.id);
    await query(`UPDATE properties SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    await logAudit(req, {
      action: 'property.update',
      entityType: 'property',
      entityId: req.params.id,
      summary: `Actualizó la unidad ${fields.title || req.params.id}${fields.price !== undefined ? ` (Precio: ${fields.price})` : ''}${fields.status ? ` (Estado: ${fields.status})` : ''}.`,
      metadata: { updatedFields: Object.keys(fields), price: fields.price, status: fields.status },
    });
    res.json({ message: 'Propiedad actualizada' });
  } catch (err) {
    console.error('Error al actualizar propiedad:', err);
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/properties/:id', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const prev = await query('SELECT title, code FROM properties WHERE id = $1', [req.params.id]);
    await query('DELETE FROM properties WHERE id = $1', [req.params.id]);
    await logAudit(req, {
      action: 'property.delete',
      entityType: 'property',
      entityId: req.params.id,
      summary: `Eliminó la unidad "${prev.rows[0]?.title || req.params.id}" (${prev.rows[0]?.code || ''}).`,
    });
    res.json({ message: 'Propiedad eliminada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// DEALS (PIPELINE)
// ══════════════════════════════════════════════════

router.get('/api/crm/deals', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const search = req.query.search || '';
    const kanban = req.query.kanban === 'true';

    const conditions = [];
    const params = [];
    let idx = 1;

    // RBAC: asesores solo ven sus propias oportunidades en el embudo
    if (!isManager(req.user)) {
      conditions.push(`(agent_id = $${idx} OR agent_id IS NULL)`);
      params.push(req.user.id);
      idx++;
    }

    if (search) {
      conditions.push(`(title ILIKE $${idx} OR notes ILIKE $${idx})`);
      params.push(`%${search}%`);
      idx++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let rows;
    if (kanban) {
      const resKanban = await query(`SELECT * FROM deals ${whereClause} ORDER BY created_at DESC`, params);
      rows = resKanban.rows;
    } else {
      const resPaginated = await query(
        `SELECT * FROM deals ${whereClause} ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`,
        [...params, limit, offset]
      );
      rows = resPaginated.rows;
    }
    
    const countRes = await query(`SELECT COUNT(*) FROM deals ${whereClause}`, params);
    const total = parseInt(countRes.rows[0].count);

    const processedRows = rowsToCamel(rows).map(deal => ({
      ...deal,
      value: parseFloat(deal.value) || 0,
      probability: parseInt(deal.probability) || 0
    }));

    res.json({
      data: processedRows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/crm/deals/:id', async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM deals WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Deal no encontrado' });
    const deal = rowToCamel(rows[0]);
    deal.value = parseFloat(deal.value) || 0;
    deal.probability = parseInt(deal.probability) || 0;
    res.json(deal);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/deals', validateData(dealSchema), async (req, res) => {
  try {
    const { title, leadId, propertyId, stage, value, currency, probability,
      expectedCloseDate, agentId, priority, notes } = req.body;

    const id = `deal-${Date.now()}`;
    const dealTitle = title && title.trim() ? title.trim() : 'Nueva Oportunidad';
    const safeLeadId = (leadId && leadId.trim()) ? leadId.trim() : null;
    const safePropertyId = (propertyId && propertyId.trim() && propertyId !== 'undefined') ? propertyId.trim() : null;
    const safeAgentId = (agentId && agentId.trim() && agentId !== 'undefined') ? agentId.trim() : null;
    const safeCloseDate = (expectedCloseDate && expectedCloseDate.trim()) ? expectedCloseDate.trim() : null;

    await query(`
      INSERT INTO deals (id, title, lead_id, property_id, stage, value, currency,
        probability, expected_close_date, agent_id, priority, notes)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    `, [id, dealTitle, safeLeadId, safePropertyId, stage || 'nuevo_prospecto', Number(value) || 0, currency || 'USD',
      Number(probability) || 0, safeCloseDate, safeAgentId, priority || 'media', notes || '']);

    res.status(201).json({ id, message: 'Deal creado' });
  } catch (err) {
    console.error('Error al crear deal:', err);
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/deals/:id', validateData(dealSchema), async (req, res) => {
  try {
    const fields = req.body;
    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id') continue;
      sets.push(`${toSnake(key)} = $${idx}`);
      vals.push(value);
      idx++;
    }

    if (sets.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar' });

    vals.push(req.params.id);
    await query(`UPDATE deals SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    res.json({ message: 'Deal actualizado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/deals/:id', async (req, res) => {
  try {
    await query('DELETE FROM deals WHERE id = $1', [req.params.id]);
    res.json({ message: 'Deal eliminado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// TASKS
// ══════════════════════════════════════════════════

router.get('/api/crm/tasks', async (req, res) => {
  try {
    const startDate = req.query.startDate;
    const endDate = req.query.endDate;
    let whereClause = '';
    const params = [];
    if (startDate && endDate) {
      whereClause = 'WHERE due_date >= $1 AND due_date <= $2';
      params.push(startDate, endDate);
    }
    const { rows } = await query(`SELECT * FROM tasks ${whereClause} ORDER BY due_date ASC, due_time ASC`, params);
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/tasks', validateData(taskSchema), async (req, res) => {
  try {
    const { title, description, type, priority, status, dueDate, dueTime,
      agentId, contactId, propertyId, dealId } = req.body;

    const id = `task-${Date.now()}`;
    await query(`
      INSERT INTO tasks (id, title, description, type, priority, status,
        due_date, due_time, agent_id, contact_id, property_id, deal_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    `, [id, title, description, type || 'seguimiento_general', priority || 'media',
      status || 'pendiente', dueDate, dueTime, agentId, contactId, propertyId, dealId]);

    res.status(201).json({ id, message: 'Tarea creada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/tasks/:id', validateData(taskSchema), async (req, res) => {
  try {
    const fields = req.body;
    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id') continue;
      sets.push(`${toSnake(key)} = $${idx}`);
      vals.push(value);
      idx++;
    }

    if (sets.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar' });

    vals.push(req.params.id);
    await query(`UPDATE tasks SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    res.json({ message: 'Tarea actualizada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/tasks/:id', async (req, res) => {
  try {
    await query('DELETE FROM tasks WHERE id = $1', [req.params.id]);
    res.json({ message: 'Tarea eliminada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// APPOINTMENTS
// ══════════════════════════════════════════════════

router.get('/api/crm/appointments', async (req, res) => {
  try {
    const startDate = req.query.startDate;
    const endDate = req.query.endDate;
    let whereClause = '';
    const params = [];
    if (startDate && endDate) {
      whereClause = 'WHERE date >= $1 AND date <= $2';
      params.push(startDate, endDate);
    }
    const { rows } = await query(`SELECT * FROM appointments ${whereClause} ORDER BY date ASC, time ASC`, params);
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/appointments', validateData(appointmentSchema), async (req, res) => {
  try {
    const { title, propertyId, contactId, agentId, date, time,
      durationMinutes, status, location, notes } = req.body;

    const id = `app-${Date.now()}`;
    await query(`
      INSERT INTO appointments (id, title, property_id, contact_id, agent_id, date, time,
        duration_minutes, status, location, notes)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    `, [id, title, propertyId, contactId, agentId, date, time,
      durationMinutes || 60, status || 'programada', location, notes]);

    res.status(201).json({ id, message: 'Cita creada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/appointments/:id', validateData(appointmentSchema), async (req, res) => {
  try {
    const fields = req.body;
    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id') continue;
      sets.push(`${toSnake(key)} = $${idx}`);
      vals.push(value);
      idx++;
    }

    if (sets.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar' });

    vals.push(req.params.id);
    await query(`UPDATE appointments SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    res.json({ message: 'Cita actualizada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/appointments/:id', async (req, res) => {
  try {
    await query('DELETE FROM appointments WHERE id = $1', [req.params.id]);
    res.json({ message: 'Cita eliminada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// CONTRACTS
// ══════════════════════════════════════════════════

router.get('/api/crm/contracts', async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM contracts ORDER BY created_at DESC');
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/contracts', async (req, res) => {
  try {
    const { code, type, amount, currency, unit, propertyId, client, contactId,
      agentId, createdDate, status, notes, clientDniRuc, clientAddress,
      clientPhone, clientMaritalStatus, spouseName, spouseDni } = req.body;

    const id = `contr-${Date.now()}`;
    await query(`
      INSERT INTO contracts (id, code, type, amount, currency, unit, property_id, client,
        contact_id, agent_id, created_date, status, notes, client_dni_ruc, client_address,
        client_phone, client_marital_status, spouse_name, spouse_dni)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
    `, [id, code, type, amount, currency || 'USD', unit, propertyId, client,
      contactId, agentId, createdDate, status || 'Borrador', notes, clientDniRuc,
      clientAddress, clientPhone, clientMaritalStatus, spouseName, spouseDni]);

    res.status(201).json({ id, message: 'Contrato creado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/contracts/:id', async (req, res) => {
  try {
    const fields = req.body;
    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id') continue;
      sets.push(`${toSnake(key)} = $${idx}`);
      vals.push(value);
      idx++;
    }

    if (sets.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar' });

    vals.push(req.params.id);
    await query(`UPDATE contracts SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    res.json({ message: 'Contrato actualizado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/contracts/:id', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    await query('DELETE FROM contracts WHERE id = $1', [req.params.id]);
    res.json({ message: 'Contrato eliminado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// COMMISSIONS
// ══════════════════════════════════════════════════

router.get('/api/crm/commissions', async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM commissions ORDER BY created_at DESC');
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/commissions', async (req, res) => {
  try {
    const { dealId, propertyTitle, clientName, agentId, agentName,
      totalSale, commissionTotal, agencyAmount, agentAmount, status, date } = req.body;

    const id = `comm-${Date.now()}`;
    await query(`
      INSERT INTO commissions (id, deal_id, property_title, client_name, agent_id, agent_name,
        total_sale, commission_total, agency_amount, agent_amount, status, date)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    `, [id, dealId, propertyTitle, clientName, agentId, agentName,
      totalSale, commissionTotal, agencyAmount, agentAmount, status || 'pendiente', date]);

    res.status(201).json({ id, message: 'Comisión creada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// FINANCE TRANSACTIONS
// ══════════════════════════════════════════════════

router.get('/api/crm/finance-transactions', async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM finance_transactions ORDER BY created_at DESC');
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/finance-transactions', async (req, res) => {
  try {
    const { type, category, description, amount, currency, date, status, agentId } = req.body;

    const id = `fin-${Date.now()}`;
    await query(`
      INSERT INTO finance_transactions (id, type, category, description, amount, currency, date, status, agent_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    `, [id, type, category, description, amount, currency || 'USD', date, status || 'pendiente', agentId]);

    res.status(201).json({ id, message: 'Transacción creada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/finance-transactions/:id', async (req, res) => {
  try {
    const fields = req.body;
    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id') continue;
      sets.push(`${toSnake(key)} = $${idx}`);
      vals.push(value);
      idx++;
    }

    if (sets.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar' });

    vals.push(req.params.id);
    await query(`UPDATE finance_transactions SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    res.json({ message: 'Transacción actualizada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/finance-transactions/:id', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    await query('DELETE FROM finance_transactions WHERE id = $1', [req.params.id]);
    res.json({ message: 'Transacción eliminada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// LEAD ACTIVITIES
// ══════════════════════════════════════════════════

router.get('/api/crm/lead-activities/:contactId', async (req, res) => {
  try {
    const { rows } = await query(
      'SELECT * FROM lead_activities WHERE contact_id = $1 ORDER BY created_at DESC',
      [req.params.contactId]
    );
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/lead-activities/:contactId', async (req, res) => {
  try {
    const { agentId, agentName, type, summary, description, resultOutcome, timestamp } = req.body;
    const contactId = req.params.contactId;

    const id = `act-${Date.now()}`;
    await query(`
      INSERT INTO lead_activities (id, contact_id, agent_id, agent_name, type, summary,
        description, result_outcome, timestamp)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    `, [id, contactId, agentId, agentName, type, summary, description, resultOutcome, timestamp]);

    // Update contact last_contact_date
    await query('UPDATE contacts SET last_contact_date = NOW(), status_follow_up = $1 WHERE id = $2',
      ['al_dia', contactId]);

    res.status(201).json({ id, message: 'Actividad registrada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/lead-activities/:contactId/:activityId', async (req, res) => {
  try {
    await query('DELETE FROM lead_activities WHERE id = $1', [req.params.activityId]);
    res.json({ success: true, message: 'Actividad eliminada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// PIPELINE STAGES
// ══════════════════════════════════════════════════

router.get('/api/crm/pipeline-stages', async (_req, res) => {
  try {
    // Auto-Migración en caliente
    const { rows: oldStages } = await query("SELECT id FROM pipeline_stages WHERE id LIKE 'stage-%'");
    if (oldStages.length > 0) {
      await query(`
        UPDATE pipeline_stages SET id = 'nuevo_prospecto' WHERE id = 'stage-1';
        UPDATE pipeline_stages SET id = 'contactado' WHERE id = 'stage-2';
        UPDATE pipeline_stages SET id = 'visita_programada' WHERE id = 'stage-3';
        UPDATE pipeline_stages SET id = 'visita_realizada' WHERE id = 'stage-4';
        UPDATE pipeline_stages SET id = 'negociacion' WHERE id = 'stage-5';
        UPDATE pipeline_stages SET id = 'reserva' WHERE id = 'stage-6';
        UPDATE pipeline_stages SET id = 'ganado' WHERE id = 'stage-7';
        UPDATE pipeline_stages SET id = 'perdido' WHERE id = 'stage-8';
      `);
      console.log('🔧 Auto-Migración: IDs de pipeline_stages corregidos en caliente.');
    }

    const { rows } = await query('SELECT * FROM pipeline_stages ORDER BY sort_order');
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/pipeline-stages/:id', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { name, color, visible, sortOrder } = req.body;
    await query(
      'UPDATE pipeline_stages SET name = COALESCE($1, name), color = COALESCE($2, color), visible = COALESCE($3, visible), sort_order = COALESCE($4, sort_order) WHERE id = $5',
      [name, color, visible, sortOrder, req.params.id]
    );
    res.json({ message: 'Etapa actualizada' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// LEAD CHANNELS
// ══════════════════════════════════════════════════

router.get('/api/crm/lead-channels', async (_req, res) => {
  try {
    const { rows } = await query('SELECT * FROM lead_channels ORDER BY name');
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/lead-channels/:id', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { name, color, details, visible } = req.body;
    await query(
      'UPDATE lead_channels SET name = COALESCE($1, name), color = COALESCE($2, color), details = COALESCE($3, details), visible = COALESCE($4, visible) WHERE id = $5',
      [name, color, details, visible, req.params.id]
    );
    res.json({ message: 'Canal actualizado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// PROJECTS
// ══════════════════════════════════════════════════

router.get('/api/crm/projects', async (_req, res) => {
  try {
    const { rows } = await query(
      `SELECT pr.*,
              COALESCE(u.units_total, 0)::int AS units_total,
              COALESCE(u.units_available, 0)::int AS units_available
       FROM projects pr
       LEFT JOIN (
         SELECT project_id,
                COUNT(*) AS units_total,
                COUNT(*) FILTER (WHERE status IS NULL OR status IN ('disponible', 'en_negociacion')) AS units_available
         FROM properties
         WHERE project_id IS NOT NULL AND TRIM(project_id) <> ''
         GROUP BY project_id
       ) u ON u.project_id = pr.id
       ORDER BY pr.created_at DESC`
    );
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/projects', validateData(projectSchema), async (req, res) => {
  try {
    const { id: reqId, name, developer, type, operation, currency, priceMin, priceMax,
      areaMin, areaMax, soldPercentage, status, address, zone, city, features,
      description, images, isPublic, featured, isProject, contactName, contactEmail, contactPhone, notes,
      portfolioType, category, commissionPct } = req.body;

    const id = reqId || `proj-${Date.now()}`;
    await query(`
      INSERT INTO projects (id, name, developer, type, operation, currency, price_min, price_max,
        area_min, area_max, sold_percentage, status, address, zone, city, features,
        description, images, is_public, featured, is_project, contact_name, contact_email, contact_phone, notes,
        portfolio_type, category, commission_pct)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        developer = EXCLUDED.developer,
        type = EXCLUDED.type,
        operation = EXCLUDED.operation,
        currency = EXCLUDED.currency,
        price_min = EXCLUDED.price_min,
        price_max = EXCLUDED.price_max,
        area_min = EXCLUDED.area_min,
        area_max = EXCLUDED.area_max,
        sold_percentage = EXCLUDED.sold_percentage,
        status = EXCLUDED.status,
        address = EXCLUDED.address,
        zone = EXCLUDED.zone,
        city = EXCLUDED.city,
        features = EXCLUDED.features,
        description = EXCLUDED.description,
        images = EXCLUDED.images,
        is_public = EXCLUDED.is_public,
        featured = EXCLUDED.featured,
        is_project = EXCLUDED.is_project,
        contact_name = EXCLUDED.contact_name,
        contact_email = EXCLUDED.contact_email,
        contact_phone = EXCLUDED.contact_phone,
        notes = EXCLUDED.notes,
        portfolio_type = EXCLUDED.portfolio_type,
        category = EXCLUDED.category,
        commission_pct = EXCLUDED.commission_pct
    `, [id, name, developer || '', type || 'proyecto_preventa', operation || 'preventa', currency || 'PEN',
      priceMin ? Number(priceMin) : null, priceMax ? Number(priceMax) : null,
      areaMin ? Number(areaMin) : null, areaMax ? Number(areaMax) : null,
      soldPercentage !== undefined && soldPercentage !== null && soldPercentage !== '' ? Number(soldPercentage) : null,
      status || 'disponible', address || '', zone || '', city || 'Arequipa',
      features || [], description || '', images || [],
      isPublic !== false, featured || false, isProject !== false,
      contactName || '', contactEmail || '', contactPhone || '', notes || '',
      portfolioType || 'propio', category || '', commissionPct !== undefined && commissionPct !== '' ? Number(commissionPct) : 0]);

    res.status(201).json({ id, message: 'Proyecto creado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const VALID_PROJECT_COLS = new Set([
  'name', 'developer', 'type', 'operation', 'currency', 'price_min', 'price_max',
  'area_min', 'area_max', 'sold_percentage', 'status', 'address', 'zone', 'city',
  'features', 'description', 'images', 'is_public', 'featured', 'is_project',
  'contact_name', 'contact_email', 'contact_phone', 'notes',
  'portfolio_type', 'category', 'commission_pct', 'masterplan_url'
]);

router.put('/api/crm/projects/:id', async (req, res) => {
  try {
    const fields = req.body;
    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id' || key === 'createdAt' || key === 'created_at') continue;
      const snakeKey = toSnake(key);
      if (!VALID_PROJECT_COLS.has(snakeKey)) continue;
      sets.push(`${snakeKey} = $${idx}`);
      vals.push(value);
      idx++;
    }

    if (sets.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar' });

    vals.push(req.params.id);
    await query(`UPDATE projects SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    res.json({ message: 'Proyecto actualizado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/projects/:id', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    await query('DELETE FROM projects WHERE id = $1', [req.params.id]);
    res.json({ message: 'Proyecto eliminado' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// NOTIFICATIONS
// ══════════════════════════════════════════════════

router.get('/api/crm/notifications', async (req, res) => {
  try {
    const userId = req.query.userId;
    const whereClause = userId ? 'WHERE user_id = $1' : '';
    const params = userId ? [userId] : [];
    const { rows } = await query(`SELECT * FROM notifications ${whereClause} ORDER BY created_at DESC LIMIT 50`, params);
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/notifications/:id/read', async (req, res) => {
  try {
    await query('UPDATE notifications SET read = TRUE WHERE id = $1', [req.params.id]);
    res.json({ message: 'Notificación marcada como leída' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/notifications/read-all', async (_req, res) => {
  try {
    await query('UPDATE notifications SET read = TRUE');
    res.json({ message: 'Todas las notificaciones marcadas como leídas' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// DASHBOARD STATS
// ══════════════════════════════════════════════════

router.get('/api/crm/dashboard/stats', async (_req, res) => {
  try {
    const [
      propertiesRes,
      dealsRes,
      contactsRes,
      tasksRes,
      contractsRes,
      revenueRes
    ] = await Promise.all([
      query('SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status = \'disponible\') as available FROM properties'),
      query('SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE stage = \'ganado\') as won, SUM(CASE WHEN stage = \'ganado\' THEN value ELSE 0 END) as won_value FROM deals'),
      query('SELECT COUNT(*) as total FROM contacts'),
      query('SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status = \'pendiente\') as pending FROM tasks'),
      query('SELECT COUNT(*) as total FROM contracts'),
      query("SELECT COALESCE(SUM(amount), 0) as total FROM finance_transactions WHERE type = 'ingreso'"),
    ]);

    res.json({
      properties: {
        total: parseInt(propertiesRes.rows[0].total),
        available: parseInt(propertiesRes.rows[0].available),
      },
      deals: {
        total: parseInt(dealsRes.rows[0].total),
        won: parseInt(dealsRes.rows[0].won),
        wonValue: parseFloat(dealsRes.rows[0].won_value || 0),
      },
      contacts: {
        total: parseInt(contactsRes.rows[0].total),
      },
      tasks: {
        total: parseInt(tasksRes.rows[0].total),
        pending: parseInt(tasksRes.rows[0].pending),
      },
      contracts: {
        total: parseInt(contractsRes.rows[0].total),
      },
      revenue: {
        total: parseFloat(revenueRes.rows[0].total),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// DEBUG & DATABASE HEALTH
// ══════════════════════════════════════════════════

router.get('/api/crm/debug/db', requireRole(...ADMIN_ROLES), async (_req, res) => {
  try {
    const tableRes = await query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name;
    `);
    const tables = tableRes.rows.map(r => r.table_name);

    let propCount = 0;
    let contactCount = 0;
    let dealCount = 0;
    let agentCount = 0;

    if (tables.includes('properties')) {
      const r = await query('SELECT count(*) FROM properties');
      propCount = parseInt(r.rows[0].count, 10);
    }
    if (tables.includes('contacts')) {
      const r = await query('SELECT count(*) FROM contacts');
      contactCount = parseInt(r.rows[0].count, 10);
    }
    if (tables.includes('deals')) {
      const r = await query('SELECT count(*) FROM deals');
      dealCount = parseInt(r.rows[0].count, 10);
    }
    if (tables.includes('agents')) {
      const r = await query('SELECT count(*) FROM agents');
      agentCount = parseInt(r.rows[0].count, 10);
    }

    res.json({
      status: 'ok',
      database: 'postgresql',
      tables,
      counts: {
        properties: propCount,
        contacts: contactCount,
        deals: dealCount,
        agents: agentCount
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// PORTAL CONFIG (LANDING PAGE CMS)
// ══════════════════════════════════════════════════

router.get('/api/crm/portal-config', async (_req, res) => {
  try {
    const { rows } = await query("SELECT * FROM portal_config WHERE id = 'main'");
    if (!rows[0]) {
      return res.json({
        heroBadge: 'Proyectos en Preventa & Propiedades Exclusivas',
        heroTitle: 'Encuentra tu Próxima',
        heroHighlight: 'Propiedad o Proyecto',
        heroSubtitle: 'Casas, departamentos, lotes de campo y desarrollos en preventa con alta plusvalía y facilidades de financiamiento a tu medida.',
        heroImages: [
          { id: 'hero-1', url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=1600&auto=format&fit=crop&q=80', label: 'Residencias & Casas Modernas' },
          { id: 'hero-2', url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=1600&auto=format&fit=crop&q=80', label: 'Lotes Campestres & Vistas Panorámicas' },
          { id: 'hero-3', url: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=1600&auto=format&fit=crop&q=80', label: 'Desarrollos & Proyectos en Preventa' }
        ],
        socialLinks: {
          whatsapp: 'https://wa.me/51957100984?text=Hola%2C%20deseo%20informaci%C3%B3n%20sobre%20proyectos%20y%20propiedades%20en%20CasaYa',
          facebook: 'https://facebook.com',
          instagram: 'https://instagram.com',
          tiktok: 'https://tiktok.com',
          youtube: 'https://youtube.com'
        },
        contactInfo: {
          phone: '+51 957 100 984',
          email: 'ventas@casaya.pe',
          city: 'Arequipa, Perú'
        }
      });
    }
    const r = rows[0];
    res.json({
      heroBadge: r.hero_badge,
      heroTitle: r.hero_title,
      heroHighlight: r.hero_highlight,
      heroSubtitle: r.hero_subtitle,
      heroImages: typeof r.hero_images === 'string' ? JSON.parse(r.hero_images) : r.hero_images,
      socialLinks: typeof r.social_links === 'string' ? JSON.parse(r.social_links) : r.social_links,
      contactInfo: typeof r.contact_info === 'string' ? JSON.parse(r.contact_info) : r.contact_info
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/portal-config', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { heroBadge, heroTitle, heroHighlight, heroSubtitle, heroImages, socialLinks, contactInfo } = req.body;
    
    await query(`
      INSERT INTO portal_config (id, hero_badge, hero_title, hero_highlight, hero_subtitle, hero_images, social_links, contact_info, updated_at)
      VALUES ('main', $1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP)
      ON CONFLICT (id) DO UPDATE SET
        hero_badge = EXCLUDED.hero_badge,
        hero_title = EXCLUDED.hero_title,
        hero_highlight = EXCLUDED.hero_highlight,
        hero_subtitle = EXCLUDED.hero_subtitle,
        hero_images = EXCLUDED.hero_images,
        social_links = EXCLUDED.social_links,
        contact_info = EXCLUDED.contact_info,
        updated_at = CURRENT_TIMESTAMP
    `, [
      heroBadge,
      heroTitle,
      heroHighlight,
      heroSubtitle,
      JSON.stringify(heroImages || []),
      JSON.stringify(socialLinks || {}),
      JSON.stringify(contactInfo || {})
    ]);

    res.json({ success: true, message: 'Configuración del portal actualizada en base de datos' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// RESERVAS / SEPARACIONES CON BLOQUEO TEMPORAL
// ══════════════════════════════════════════════════

router.get('/api/crm/reservations', async (req, res) => {
  try {
    // Liberar automáticamente cualquier reserva vencida antes de listar
    await releaseExpiredReservations();

    const propertyId = req.query.propertyId;
    const status = req.query.status;
    const conditions = [];
    const params = [];
    let idx = 1;

    if (!isManager(req.user)) {
      conditions.push(`(r.agent_id = $${idx} OR r.agent_id IS NULL)`);
      params.push(req.user.id);
      idx++;
    }
    if (propertyId) {
      conditions.push(`r.property_id = $${idx}`);
      params.push(propertyId);
      idx++;
    }
    if (status) {
      conditions.push(`r.status = $${idx}`);
      params.push(status);
      idx++;
    }

    const whereStr = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT r.*, p.title AS property_title, p.code AS property_code, p.project_name
       FROM reservations r
       LEFT JOIN properties p ON p.id = r.property_id
       ${whereStr}
       ORDER BY r.created_at DESC
       LIMIT 200`,
      params
    );
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/reservations', async (req, res) => {
  const {
    propertyId,
    contactId,
    clientName,
    clientPhone,
    amount = 0,
    currency = 'PEN',
    voucherRef = '',
    expiresInDays = 7,
    notes = '',
  } = req.body || {};

  if (!propertyId) {
    return res.status(400).json({ error: 'Debe seleccionar una unidad para separar.' });
  }
  if (!clientName || !String(clientName).trim()) {
    return res.status(400).json({ error: 'El nombre del cliente es obligatorio.' });
  }

  const days = Math.min(Math.max(parseInt(expiresInDays, 10) || 7, 1), 60);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const propRes = await client.query('SELECT * FROM properties WHERE id = $1 FOR UPDATE', [propertyId]);
    if (!propRes.rows[0]) {
      throw new Error('La unidad seleccionada no existe.');
    }
    const prop = propRes.rows[0];
    if (prop.status === 'vendida' || prop.status === 'reservada') {
      throw new Error(`La unidad "${prop.title}" no está disponible (estado actual: ${prop.status}).`);
    }

    const id = `resv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

    await client.query(
      `INSERT INTO reservations (
         id, property_id, contact_id, client_name, client_phone,
         agent_id, agent_name, amount, currency, voucher_ref,
         status, reserved_at, expires_at, notes
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'activa',NOW(),$11,$12)`,
      [
        id,
        propertyId,
        contactId || null,
        String(clientName).trim(),
        String(clientPhone || '').trim(),
        req.user?.id || null,
        req.user?.name || 'Asesor',
        Number(amount) || 0,
        currency === 'USD' ? 'USD' : 'PEN',
        String(voucherRef || '').trim(),
        expiresAt,
        String(notes || '').trim(),
      ]
    );

    await client.query("UPDATE properties SET status = 'reservada' WHERE id = $1", [propertyId]);
    await client.query('COMMIT');

    await logAudit(req, {
      action: 'reservation.create',
      entityType: 'reservation',
      entityId: id,
      summary: `Separó la unidad "${prop.title}" para ${String(clientName).trim()} por ${days} días (Monto: ${currency} ${Number(amount) || 0}).`,
      metadata: { propertyId, amount: Number(amount) || 0, currency, expiresAt },
    });

    broadcastEvent('reservation:created', { reservationId: id, propertyId, expiresAt });
    res.status(201).json({ id, expiresAt, message: `Unidad "${prop.title}" reservada por ${days} días.` });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.put('/api/crm/reservations/:id/release', async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM reservations WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Reserva no encontrada' });
    const resv = rows[0];

    await query("UPDATE reservations SET status = 'cancelada' WHERE id = $1", [resv.id]);
    await query("UPDATE properties SET status = 'disponible' WHERE id = $1 AND status = 'reservada'", [resv.property_id]);

    await logAudit(req, {
      action: 'reservation.release',
      entityType: 'reservation',
      entityId: resv.id,
      summary: `Liberó la reserva de "${resv.client_name || 'Cliente'}" (unidad ${resv.property_id}) y volvió a Disponible.`,
      metadata: { propertyId: resv.property_id },
    });

    res.json({ message: 'Reserva liberada y unidad disponible nuevamente.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/reservations/:id/convert', async (req, res) => {
  try {
    const { rows } = await query('SELECT * FROM reservations WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Reserva no encontrada' });
    const resv = rows[0];

    await query("UPDATE reservations SET status = 'convertida' WHERE id = $1", [resv.id]);
    await query("UPDATE properties SET status = 'vendida' WHERE id = $1", [resv.property_id]);

    await logAudit(req, {
      action: 'reservation.convert',
      entityType: 'reservation',
      entityId: resv.id,
      summary: `Confirmó venta de la reserva de "${resv.client_name || 'Cliente'}" (unidad ${resv.property_id} marcada como Vendida).`,
      metadata: { propertyId: resv.property_id },
    });

    res.json({ message: 'Venta confirmada y unidad marcada como Vendida.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// AUDITORÍA (AUDIT LOG — SOLO GERENCIA)
// ══════════════════════════════════════════════════

router.get('/api/crm/audit-logs', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 100, 300);
    const entityType = req.query.entityType;
    const conditions = [];
    const params = [];
    let idx = 1;

    if (entityType && entityType !== 'all') {
      conditions.push(`entity_type = $${idx}`);
      params.push(entityType);
      idx++;
    }

    const whereStr = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT * FROM audit_logs ${whereStr} ORDER BY created_at DESC LIMIT $${idx}`,
      [...params, limit]
    );
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// ARM — CLIENTES COMPRADORES / TITULARES (SEPARADOS DE LEADS)
// ══════════════════════════════════════════════════

router.get('/api/crm/clients', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const conditions = [];
    const params = [];
    let idx = 1;

    if (!isManager(req.user)) {
      conditions.push(`(c.assigned_agent_id = $${idx} OR c.assigned_agent_id IS NULL)`);
      params.push(req.user.id);
      idx++;
    }
    if (search) {
      conditions.push(`(c.full_name ILIKE $${idx} OR c.document_number ILIKE $${idx} OR c.phone ILIKE $${idx} OR c.spouse_full_name ILIKE $${idx})`);
      params.push(`%${search}%`);
      idx++;
    }

    const whereStr = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT c.*,
              COALESCE(ct.contracts_count, 0)::int AS contracts_count,
              COALESCE(ps.pending_installments, 0)::int AS pending_installments,
              COALESCE(ps.pending_balance, 0)::numeric AS pending_balance
       FROM clients c
       LEFT JOIN (
         SELECT client_id, COUNT(*) AS contracts_count
         FROM contracts WHERE client_id IS NOT NULL
         GROUP BY client_id
       ) ct ON ct.client_id = c.id
       LEFT JOIN (
         SELECT client_id,
                COUNT(*) FILTER (WHERE status IN ('pendiente', 'parcial', 'vencido')) AS pending_installments,
                COALESCE(SUM(GREATEST(amount - COALESCE(paid_amount, 0), 0)) FILTER (WHERE status IN ('pendiente', 'parcial', 'vencido')), 0) AS pending_balance
         FROM payment_schedules
         GROUP BY client_id
       ) ps ON ps.client_id = c.id
       ${whereStr}
       ORDER BY c.created_at DESC
       LIMIT 300`,
      params
    );
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const VALID_CLIENT_COLS = new Set([
  'lead_id', 'document_type', 'document_number', 'full_name', 'birth_date',
  'nationality', 'marital_status', 'occupation', 'phone', 'email',
  'address', 'district', 'city',
  'spouse_document_type', 'spouse_document_number', 'spouse_full_name',
  'spouse_phone', 'spouse_email', 'spouse_occupation', 'marriage_regime',
  'assigned_agent_id', 'notes'
]);

router.post('/api/crm/clients', async (req, res) => {
  try {
    const b = req.body || {};
    const fullName = String(b.fullName || '').trim();
    if (!fullName) {
      return res.status(400).json({ error: 'El nombre completo del cliente titular es obligatorio.' });
    }

    const id = b.id || `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const maritalStatus = ['soltero', 'casado', 'conviviente', 'divorciado', 'viudo'].includes(b.maritalStatus)
      ? b.maritalStatus
      : 'soltero';

    await query(
      `INSERT INTO clients (
         id, lead_id, document_type, document_number, full_name, birth_date,
         nationality, marital_status, occupation, phone, email, address, district, city,
         spouse_document_type, spouse_document_number, spouse_full_name,
         spouse_phone, spouse_email, spouse_occupation, marriage_regime,
         assigned_agent_id, notes
       ) VALUES (
         $1,$2,$3,$4,$5,$6,
         $7,$8,$9,$10,$11,$12,$13,$14,
         $15,$16,$17,
         $18,$19,$20,$21,
         $22,$23
       )`,
      [
        id,
        b.leadId || null,
        b.documentType || 'DNI',
        String(b.documentNumber || '').trim(),
        fullName,
        b.birthDate || '',
        b.nationality || 'Peruana',
        maritalStatus,
        String(b.occupation || '').trim(),
        String(b.phone || '').trim(),
        String(b.email || '').trim(),
        String(b.address || '').trim(),
        String(b.district || '').trim(),
        String(b.city || 'Arequipa').trim(),
        b.spouseDocumentType || 'DNI',
        String(b.spouseDocumentNumber || '').trim(),
        String(b.spouseFullName || '').trim(),
        String(b.spousePhone || '').trim(),
        String(b.spouseEmail || '').trim(),
        String(b.spouseOccupation || '').trim(),
        b.marriageRegime || 'sociedad_gananciales',
        b.assignedAgentId || req.user?.id || null,
        String(b.notes || '').trim(),
      ]
    );

    await logAudit(req, {
      action: 'client.create',
      entityType: 'client',
      entityId: id,
      summary: `Registró al cliente titular "${fullName}" (${b.documentType || 'DNI'} ${b.documentNumber || 'S/N'})${maritalStatus === 'casado' || maritalStatus === 'conviviente' ? ` — Cónyuge: ${b.spouseFullName || 'Registrado'}` : ''}.`,
      metadata: { leadId: b.leadId || null, maritalStatus },
    });

    res.status(201).json({ id, message: 'Cliente registrado correctamente.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/clients/:id', async (req, res) => {
  try {
    const fields = req.body || {};
    const sets = [];
    const vals = [];
    let idx = 1;

    for (const [key, value] of Object.entries(fields)) {
      if (key === 'id' || key === 'createdAt' || key === 'updatedAt') continue;
      const snakeKey = toSnake(key);
      if (!VALID_CLIENT_COLS.has(snakeKey)) continue;
      sets.push(`${snakeKey} = $${idx}`);
      vals.push(value !== undefined ? value : null);
      idx++;
    }

    if (sets.length === 0) return res.status(400).json({ error: 'No hay campos para actualizar.' });
    sets.push('updated_at = CURRENT_TIMESTAMP');
    vals.push(req.params.id);

    await query(`UPDATE clients SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
    await logAudit(req, {
      action: 'client.update',
      entityType: 'client',
      entityId: req.params.id,
      summary: `Actualizó datos del cliente "${fields.fullName || req.params.id}".`,
    });
    res.json({ message: 'Cliente actualizado.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/api/crm/clients/:id', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const prev = await query('SELECT full_name FROM clients WHERE id = $1', [req.params.id]);
    await query('DELETE FROM clients WHERE id = $1', [req.params.id]);
    await logAudit(req, {
      action: 'client.delete',
      entityType: 'client',
      entityId: req.params.id,
      summary: `Eliminó al cliente "${prev.rows[0]?.full_name || req.params.id}".`,
    });
    res.json({ message: 'Cliente eliminado.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// ARM — CRONOGRAMA DE PAGOS Y COBRANZAS
// ══════════════════════════════════════════════════

router.get('/api/crm/payment-schedules', async (req, res) => {
  try {
    // Actualizar cuotas vencidas automáticamente
    const todayIso = new Date().toISOString().split('T')[0];
    await query(
      "UPDATE payment_schedules SET status = 'vencido' WHERE status = 'pendiente' AND due_date < $1",
      [todayIso]
    );

    const { clientId, contractId, status } = req.query;
    const conditions = [];
    const params = [];
    let idx = 1;

    if (clientId && clientId !== 'all') {
      conditions.push(`ps.client_id = $${idx}`);
      params.push(clientId);
      idx++;
    }
    if (contractId && contractId !== 'all') {
      conditions.push(`ps.contract_id = $${idx}`);
      params.push(contractId);
      idx++;
    }
    if (status && status !== 'all') {
      conditions.push(`ps.status = $${idx}`);
      params.push(status);
      idx++;
    }

    const whereStr = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT ps.*,
              c.full_name AS client_name,
              c.document_number AS client_document,
              c.phone AS client_phone,
              p.title AS property_title,
              p.project_name AS project_name,
              ct.code AS contract_code
       FROM payment_schedules ps
       LEFT JOIN clients c ON c.id = ps.client_id
       LEFT JOIN properties p ON p.id = ps.property_id
       LEFT JOIN contracts ct ON ct.id = ps.contract_id
       ${whereStr}
       ORDER BY ps.due_date ASC, ps.installment_number ASC
       LIMIT 400`,
      params
    );
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/payment-schedules/generate', async (req, res) => {
  const {
    clientId,
    contractId = null,
    propertyId = null,
    currency = 'PEN',
    downPaymentAmount = 0,
    downPaymentDate,
    financedAmount = 0,
    installmentsCount = 12,
    firstInstallmentDate,
  } = req.body || {};

  if (!clientId) {
    return res.status(400).json({ error: 'Debe seleccionar un cliente titular.' });
  }
  const count = Math.min(Math.max(parseInt(installmentsCount, 10) || 0, 0), 240);
  const downAmt = Number(downPaymentAmount) || 0;
  const finAmt = Number(financedAmount) || 0;

  if (downAmt <= 0 && (count === 0 || finAmt <= 0)) {
    return res.status(400).json({ error: 'Debe indicar cuota inicial o saldo a financiar con cuotas.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const created = [];
    const baseTs = Date.now();
    const todayStr = new Date().toISOString().split('T')[0];

    let seq = 1;
    if (downAmt > 0) {
      const id = `ps-${baseTs}-0`;
      const due = downPaymentDate || todayStr;
      await client.query(
        `INSERT INTO payment_schedules (
           id, contract_id, client_id, property_id, installment_number,
           concept, due_date, amount, paid_amount, currency, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,'pendiente')`,
        [id, contractId, clientId, propertyId, seq++, 'Cuota Inicial', due, downAmt, currency === 'USD' ? 'USD' : 'PEN']
      );
      created.push(id);
    }

    if (count > 0 && finAmt > 0) {
      const baseQuota = Math.round((finAmt / count) * 100) / 100;
      const startDate = new Date((firstInstallmentDate || todayStr) + 'T12:00:00');

      for (let i = 0; i < count; i++) {
        const d = new Date(startDate);
        d.setMonth(d.getMonth() + i);
        const dueStr = d.toISOString().split('T')[0];
        const quotaAmt = i === count - 1
          ? Math.round((finAmt - baseQuota * (count - 1)) * 100) / 100
          : baseQuota;
        const id = `ps-${baseTs}-${i + 1}`;
        await client.query(
          `INSERT INTO payment_schedules (
             id, contract_id, client_id, property_id, installment_number,
             concept, due_date, amount, paid_amount, currency, status
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,'pendiente')`,
          [id, contractId, clientId, propertyId, seq++, `Cuota ${i + 1} de ${count}`, dueStr, quotaAmt, currency === 'USD' ? 'USD' : 'PEN']
        );
        created.push(id);
      }
    }

    await client.query('COMMIT');
    await logAudit(req, {
      action: 'schedule.generate',
      entityType: 'payment_schedule',
      entityId: clientId,
      summary: `Generó cronograma de ${created.length} cuotas para cliente ${clientId} (${currency} ${(downAmt + finAmt).toLocaleString('en-US')}).`,
      metadata: { clientId, contractId, propertyId, totalInstallments: created.length },
    });

    res.status(201).json({ count: created.length, message: `Cronograma de ${created.length} cuotas generado.` });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.put('/api/crm/payment-schedules/:id/pay', async (req, res) => {
  const { paidAmount, paymentMethod = 'Transferencia', voucherRef = '', notes = '' } = req.body || {};

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT ps.*, c.full_name AS client_name
       FROM payment_schedules ps
       LEFT JOIN clients c ON c.id = ps.client_id
       WHERE ps.id = $1 FOR UPDATE`,
      [req.params.id]
    );
    if (!rows[0]) {
      throw new Error('Cuota no encontrada.');
    }
    const row = rows[0];
    const totalAmount = Number(row.amount) || 0;
    const prevPaid = Number(row.paid_amount) || 0;
    const payNow = paidAmount !== undefined && paidAmount !== '' ? Number(paidAmount) : Math.max(totalAmount - prevPaid, 0);
    if (payNow <= 0) {
      throw new Error('El monto a registrar debe ser mayor a 0.');
    }

    const newPaid = Math.round((prevPaid + payNow) * 100) / 100;
    const newStatus = newPaid >= totalAmount - 0.01 ? 'pagado' : 'parcial';

    await client.query(
      `UPDATE payment_schedules
       SET paid_amount = $1, status = $2, paid_at = NOW(), payment_method = $3, voucher_ref = $4, notes = $5
       WHERE id = $6`,
      [newPaid, newStatus, paymentMethod, voucherRef, notes, row.id]
    );

    // Registrar ingreso automático en Finanzas (finance_transactions)
    const txId = `fin-ps-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const todayStr = new Date().toISOString().split('T')[0];
    await client.query(
      `INSERT INTO finance_transactions (
         id, type, category, description, amount, currency, date, status, agent_id, client_id, contract_id
       ) VALUES ($1, 'ingreso', 'Cobranza Cuota', $2, $3, $4, $5, 'pagado', $6, $7, $8)`,
      [
        txId,
        `${row.concept} — ${row.client_name || 'Cliente'}${voucherRef ? ` (Ref: ${voucherRef})` : ''}`,
        payNow,
        row.currency || 'PEN',
        todayStr,
        req.user?.id || null,
        row.client_id,
        row.contract_id || null,
      ]
    );

    await client.query('COMMIT');
    await logAudit(req, {
      action: 'schedule.payment',
      entityType: 'payment_schedule',
      entityId: row.id,
      summary: `Registró pago de ${row.currency} ${payNow.toLocaleString('en-US')} en "${row.concept}" (${row.client_name || row.client_id}).`,
      metadata: { paidNow: payNow, newStatus, voucherRef, financeTxId: txId },
    });

    res.json({ message: 'Pago registrado y abonado en Finanzas.', status: newStatus, paidAmount: newPaid });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

// ══════════════════════════════════════════════════
// ARM — LIQUIDACIÓN DE COMISIONES (CORRETAJE Y DESARROLLADORES)
// ══════════════════════════════════════════════════

router.get('/api/crm/commissions', async (req, res) => {
  try {
    const conditions = [];
    const params = [];
    let idx = 1;

    if (!isManager(req.user)) {
      conditions.push(`cs.agent_id = $${idx}`);
      params.push(req.user.id);
      idx++;
    }

    const whereStr = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT cs.*,
              p.title AS property_title,
              p.project_name AS project_name,
              c.full_name AS client_name
       FROM commission_settlements cs
       LEFT JOIN properties p ON p.id = cs.property_id
       LEFT JOIN clients c ON c.id = cs.client_id
       ${whereStr}
       ORDER BY cs.created_at DESC
       LIMIT 200`,
      params
    );
    res.json(rowsToCamel(rows));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/crm/commissions', async (req, res) => {
  try {
    const {
      contractId = null,
      propertyId = null,
      clientId = null,
      agentId,
      agentName = '',
      portfolioType = 'corretaje',
      saleAmount = 0,
      agencyCommissionPct = 4,
      agentSplitPct = 30,
      currency = 'PEN',
      notes = '',
    } = req.body || {};

    const sale = Number(saleAmount) || 0;
    const agencyPct = Number(agencyCommissionPct) || 0;
    const splitPct = Number(agentSplitPct) || 0;
    const agencyAmt = Math.round(((sale * agencyPct) / 100) * 100) / 100;
    const agentAmt = Math.round(((agencyAmt * splitPct) / 100) * 100) / 100;

    const id = `comm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    await query(
      `INSERT INTO commission_settlements (
         id, contract_id, property_id, client_id, agent_id, agent_name,
         portfolio_type, sale_amount, agency_commission_pct, agency_commission_amount,
         agent_split_pct, agent_commission_amount, currency, status, notes
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'pendiente',$14)`,
      [
        id,
        contractId,
        propertyId,
        clientId,
        agentId || req.user?.id || null,
        agentName || req.user?.name || 'Asesor',
        portfolioType,
        sale,
        agencyPct,
        agencyAmt,
        splitPct,
        agentAmt,
        currency === 'USD' ? 'USD' : 'PEN',
        notes,
      ]
    );

    await logAudit(req, {
      action: 'commission.create',
      entityType: 'commission',
      entityId: id,
      summary: `Liquidó comisión (${portfolioType}) por venta ${currency} ${sale.toLocaleString('en-US')}: Agencia ${agencyPct}% (${agencyAmt}) / Asesor ${splitPct}% (${agentAmt}).`,
    });

    res.status(201).json({ id, agencyCommissionAmount: agencyAmt, agentCommissionAmount: agentAmt, message: 'Liquidación de comisión registrada.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/api/crm/commissions/:id/status', requireRole(...MANAGER_ROLES), async (req, res) => {
  try {
    const { status, recordExpense = false } = req.body || {};
    if (!['pendiente', 'aprobada', 'pagada'].includes(status)) {
      return res.status(400).json({ error: 'Estado de comisión inválido.' });
    }

    const { rows } = await query('SELECT * FROM commission_settlements WHERE id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Liquidación no encontrada.' });
    const comm = rows[0];

    await query(
      `UPDATE commission_settlements
       SET status = $1, paid_at = CASE WHEN $1 = 'pagada' THEN NOW() ELSE paid_at END
       WHERE id = $2`,
      [status, comm.id]
    );

    if (status === 'pagada' && recordExpense && Number(comm.agent_commission_amount) > 0) {
      const txId = `fin-comm-${Date.now()}`;
      const todayStr = new Date().toISOString().split('T')[0];
      await query(
        `INSERT INTO finance_transactions (
           id, type, category, description, amount, currency, date, status, agent_id, client_id, contract_id
         ) VALUES ($1, 'egreso', 'Pago de Comisiones', $2, $3, $4, $5, 'pagado', $6, $7, $8)`,
        [
          txId,
          `Liquidación comisión asesor ${comm.agent_name || ''} (${comm.portfolio_type})`,
          Number(comm.agent_commission_amount),
          comm.currency || 'PEN',
          todayStr,
          comm.agent_id || null,
          comm.client_id || null,
          comm.contract_id || null,
        ]
      );
    }

    await logAudit(req, {
      action: 'commission.status',
      entityType: 'commission',
      entityId: comm.id,
      summary: `Cambió estado de liquidación de comisión (${comm.agent_name}) a "${status}".`,
    });

    res.json({ message: `Comisión actualizada a "${status}".` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ══════════════════════════════════════════════════
// FASE 4 — PLANO / LOTIZADOR INTERACTIVO & BI GERENCIAL
// ══════════════════════════════════════════════════

router.put('/api/crm/projects/:id/masterplan', async (req, res) => {
  const { masterplanUrl, pins = [] } = req.body || {};
  const projectId = req.params.id;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (masterplanUrl !== undefined) {
      await client.query('UPDATE projects SET masterplan_url = $1 WHERE id = $2', [masterplanUrl || '', projectId]);
    }
    if (Array.isArray(pins)) {
      for (const pin of pins) {
        if (!pin?.propertyId) continue;
        const x = pin.mapX !== null && pin.mapX !== undefined ? Number(pin.mapX) : null;
        const y = pin.mapY !== null && pin.mapY !== undefined ? Number(pin.mapY) : null;
        await client.query('UPDATE properties SET map_x = $1, map_y = $2 WHERE id = $3', [x, y, pin.propertyId]);
      }
    }
    await client.query('COMMIT');
    await logAudit(req, {
      action: 'project.masterplan',
      entityType: 'project',
      entityId: projectId,
      summary: `Actualizó plano interactivo del proyecto ${projectId} (${Array.isArray(pins) ? pins.length : 0} pines).`,
    });
    res.json({ message: 'Plano interactivo y pines guardados correctamente.' });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

router.get('/api/crm/analytics/bi', async (_req, res) => {
  try {
    const [portfolioRes, agentsRes, cashflowRes, overdueRes, clientsRes] = await Promise.all([
      query(`
        SELECT COALESCE(NULLIF(TRIM(portfolio_type), ''), CASE WHEN project_id IS NOT NULL AND TRIM(project_id) <> '' THEN 'desarrollador' ELSE 'propio' END) AS portfolio_type,
               COUNT(*)::int AS total_units,
               COUNT(*) FILTER (WHERE status = 'disponible')::int AS available_units,
               COUNT(*) FILTER (WHERE status = 'reservada')::int AS reserved_units,
               COUNT(*) FILTER (WHERE status = 'vendida')::int AS sold_units,
               COALESCE(SUM(price) FILTER (WHERE status = 'disponible'), 0)::numeric AS available_value,
               COALESCE(SUM(price) FILTER (WHERE status = 'vendida'), 0)::numeric AS sold_value
        FROM properties
        GROUP BY 1
      `),
      query(`
        SELECT a.id, a.name, a.role,
               COUNT(DISTINCT d.id)::int AS total_deals,
               COUNT(DISTINCT d.id) FILTER (WHERE d.stage = 'ganado')::int AS won_deals,
               COALESCE(SUM(d.value) FILTER (WHERE d.stage = 'ganado'), 0)::numeric AS won_volume
        FROM agents a
        LEFT JOIN deals d ON d.agent_id = a.id
        WHERE a.active = TRUE
        GROUP BY a.id, a.name, a.role
        ORDER BY won_volume DESC, total_deals DESC
        LIMIT 10
      `),
      query(`
        SELECT SUBSTRING(due_date FROM 1 FOR 7) AS month,
               COALESCE(SUM(GREATEST(amount - COALESCE(paid_amount, 0), 0)), 0)::numeric AS expected_amount,
               COUNT(*)::int AS installments_count
        FROM payment_schedules
        WHERE status IN ('pendiente', 'parcial', 'vencido')
          AND due_date >= TO_CHAR(CURRENT_DATE, 'YYYY-MM-01')
        GROUP BY 1
        ORDER BY 1 ASC
        LIMIT 6
      `),
      query(`
        SELECT COUNT(*)::int AS overdue_count,
               COALESCE(SUM(GREATEST(amount - COALESCE(paid_amount, 0), 0)), 0)::numeric AS overdue_amount
        FROM payment_schedules
        WHERE status = 'vencido' OR (status = 'pendiente' AND due_date < TO_CHAR(CURRENT_DATE, 'YYYY-MM-DD'))
      `),
      query('SELECT COUNT(*)::int AS total_clients FROM clients'),
    ]);

    res.json({
      portfolioByLine: rowsToCamel(portfolioRes.rows),
      agentLeaderboard: rowsToCamel(agentsRes.rows),
      cashflowProjection: rowsToCamel(cashflowRes.rows),
      overdue: rowToCamel(overdueRes.rows[0] || { overdue_count: 0, overdue_amount: 0 }),
      totalClients: clientsRes.rows[0]?.total_clients || 0,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
