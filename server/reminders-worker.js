import { query } from './db.js';
import { broadcastEvent } from './realtime.js';
import { releaseExpiredReservations } from './api-crm.js';

const notifiedToday = new Set();

function todayKey() {
  return new Date().toISOString().split('T')[0];
}

/**
 * Revisa citas próximas (en las siguientes 2 horas) y leads sin seguimiento (> 5 días).
 * Genera notificaciones internas en PostgreSQL y emite eventos SSE sin duplicar en el mismo día.
 */
export async function runAutomatedReminders() {
  const summary = {
    checkedAt: new Date().toISOString(),
    upcomingAppointmentsNotified: 0,
    coldLeadsNotified: 0,
    expiredReservationsReleased: 0,
    slaAlertsNotified: 0,
  };

  const today = todayKey();
  const now = new Date();

  // 1. Citas programadas para hoy en las próximas 2 horas
  try {
    const { rows: appts } = await query(
      `SELECT id, title, date, time, contact_id, agent_id, location
       FROM appointments
       WHERE status = 'programada' AND date = $1`,
      [today]
    );

    for (const appt of appts) {
      const dedupKey = `appt:${today}:${appt.id}`;
      if (notifiedToday.has(dedupKey)) continue;

      const timeStr = appt.time || '09:00';
      const apptDate = new Date(`${appt.date}T${timeStr.length === 5 ? timeStr : '09:00'}:00`);
      const diffMinutes = (apptDate.getTime() - now.getTime()) / (60 * 1000);

      if (diffMinutes >= -10 && diffMinutes <= 120) {
        notifiedToday.add(dedupKey);
        const notifId = `notif-appt-${appt.id}-${today}`;
        await query(
          `INSERT INTO notifications (id, title, message, type, read)
           VALUES ($1, $2, $3, 'warning', FALSE)
           ON CONFLICT (id) DO NOTHING`,
          [
            notifId,
            'Recordatorio de Visita Próxima',
            `Tienes una cita programada hoy a las ${timeStr}: ${appt.title}${appt.location ? ` (${appt.location})` : ''}.`,
          ]
        );
        broadcastEvent('reminder:appointment', {
          appointmentId: appt.id,
          title: appt.title,
          time: timeStr,
          location: appt.location,
        });
        summary.upcomingAppointmentsNotified++;
      }
    }
  } catch (err) {
    console.warn('[Reminders] Error revisando citas:', err.message);
  }

  // 2. Leads activos sin seguimiento por más de 5 días
  try {
    const { rows: coldLeads } = await query(
      `SELECT id, name, phone, last_contact_date, assigned_agent_id
       FROM contacts
       WHERE (pipeline_stage IS NULL OR pipeline_stage NOT IN ('ganado', 'perdido', 'cerrado'))
         AND (status_follow_up IS NULL OR status_follow_up != 'urgente')
         AND COALESCE(last_contact_date, created_at) < NOW() - INTERVAL '5 days'
       LIMIT 20`
    );

    for (const lead of coldLeads) {
      const dedupKey = `cold:${today}:${lead.id}`;
      if (notifiedToday.has(dedupKey)) continue;
      notifiedToday.add(dedupKey);

      await query("UPDATE contacts SET status_follow_up = 'urgente' WHERE id = $1", [lead.id]);
      const notifId = `notif-cold-${lead.id}-${today}`;
      await query(
        `INSERT INTO notifications (id, title, message, type, read)
         VALUES ($1, $2, $3, 'warning', FALSE)
         ON CONFLICT (id) DO NOTHING`,
        [
          notifId,
          'Lead sin Seguimiento (+5 días)',
          `${lead.name}${lead.phone ? ` (${lead.phone})` : ''} lleva más de 5 días sin contacto. Se marcó como urgente.`,
        ]
      );
      broadcastEvent('reminder:cold-lead', {
        contactId: lead.id,
        name: lead.name,
        assignedAgentId: lead.assigned_agent_id,
      });
      summary.coldLeadsNotified++;
    }
  } catch (err) {
    console.warn('[Reminders] Error revisando leads fríos:', err.message);
  }

  // 3. Liberación automática de reservas / separaciones vencidas
  try {
    summary.expiredReservationsReleased = await releaseExpiredReservations();
  } catch (err) {
    console.warn('[Reminders] Error liberando reservas vencidas:', err.message);
  }

  // 4. Alerta SLA: leads nuevos sin primer contacto después de 15 minutos
  try {
    const { rows: slaLeads } = await query(
      `SELECT id, name, phone, assigned_agent_id, created_at
       FROM contacts
       WHERE pipeline_stage = 'nuevo_prospecto'
         AND last_contact_date IS NULL
         AND created_at < NOW() - INTERVAL '15 minutes'
         AND created_at > NOW() - INTERVAL '24 hours'
       LIMIT 20`
    );

    for (const lead of slaLeads) {
      const dedupKey = `sla:${today}:${lead.id}`;
      if (notifiedToday.has(dedupKey)) continue;
      notifiedToday.add(dedupKey);

      const notifId = `notif-sla-${lead.id}`;
      await query(
        `INSERT INTO notifications (id, title, message, type, read, user_id)
         VALUES ($1, $2, $3, 'warning', FALSE, $4)
         ON CONFLICT (id) DO NOTHING`,
        [
          notifId,
          'Alerta SLA: Lead sin Atención (+15 min)',
          `${lead.name}${lead.phone ? ` (${lead.phone})` : ''} espera primer contacto hace más de 15 minutos.`,
          lead.assigned_agent_id || null,
        ]
      );
      broadcastEvent('reminder:sla-alert', {
        contactId: lead.id,
        name: lead.name,
        assignedAgentId: lead.assigned_agent_id,
      });
      summary.slaAlertsNotified++;
    }
  } catch (err) {
    console.warn('[Reminders] Error revisando SLA de leads:', err.message);
  }

  // Limpiar caché de días anteriores si crece demasiado
  if (notifiedToday.size > 500) {
    notifiedToday.clear();
  }

  return summary;
}

/**
 * Inicia el scheduler automático cada 15 minutos.
 */
export function startRemindersScheduler() {
  const INTERVAL_MS = 15 * 60 * 1000;
  // Primera ejecución 45s después del arranque (cuando DB ya está lista)
  setTimeout(() => {
    runAutomatedReminders().catch((err) => console.warn('[Reminders] Error inicial:', err.message));
  }, 45000);

  setInterval(() => {
    runAutomatedReminders().catch((err) => console.warn('[Reminders] Error periódico:', err.message));
  }, INTERVAL_MS);

  console.log('⏰ Scheduler de recordatorios automáticos activo (cada 15 min).');
}
