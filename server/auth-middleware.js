import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';

dotenv.config();

const FALLBACK_DEV_SECRET = 'casaya_dev_secret_change_in_production';
export const JWT_SECRET = process.env.JWT_SECRET || FALLBACK_DEV_SECRET;

if (!process.env.JWT_SECRET) {
  console.warn(
    '⚠️ [Security] JWT_SECRET no está definido en las variables de entorno. Configura JWT_SECRET en Coolify/producción.'
  );
}

/**
 * Middleware estricto de autenticación JWT.
 * Exige header `Authorization: Bearer <token>` válido y firmado.
 */
export const requireAuth = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No autenticado. Se requiere un token de acceso válido.' });
    }

    const token = authHeader.split(' ')[1];
    if (!token || token === 'demo-token') {
      return res.status(401).json({ error: 'Token de acceso inválido.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, email, name, role }
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Tu sesión ha expirado. Por favor inicia sesión nuevamente.' });
    }
    return res.status(401).json({ error: 'Token inválido o expirado.' });
  }
};

/**
 * Middleware de control de acceso basado en roles (RBAC).
 * Debe usarse siempre después de `requireAuth`.
 *
 * Roles válidos en el sistema:
 * - 'admin' / 'propietario' (control total)
 * - 'supervisor' (gestión operativa y de equipo)
 * - 'agente' / 'agente_senior' / 'agente_junior' / 'asistente' (operación comercial)
 */
export const requireRole = (...allowedRoles) => {
  const normalizedAllowed = new Set(allowedRoles.map((r) => String(r).toLowerCase()));

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'No autenticado.' });
    }

    const userRole = String(req.user.role || '').toLowerCase();
    if (!normalizedAllowed.has(userRole)) {
      return res.status(403).json({
        error: 'No tienes permisos suficientes para realizar esta acción.',
        requiredRoles: Array.from(normalizedAllowed),
      });
    }

    return next();
  };
};

export const ADMIN_ROLES = ['admin', 'propietario'];
export const MANAGER_ROLES = ['admin', 'propietario', 'supervisor'];
