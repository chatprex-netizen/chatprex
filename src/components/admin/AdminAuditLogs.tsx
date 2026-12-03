import React, { useState, useEffect } from 'react';
import { ShieldCheck, RefreshCw, Search, Lock, AlertCircle, Loader2 } from 'lucide-react';
import { apiClient } from '../../lib/api-client';

interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  createdAt: string;
}

export const AdminAuditLogs: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [search, setSearch] = useState('');

  const loadLogs = async (filter = entityFilter) => {
    setLoading(true);
    setError('');
    try {
      const qs = filter && filter !== 'all' ? `?entityType=${encodeURIComponent(filter)}&limit=150` : '?limit=150';
      const data = await apiClient.get<AuditLogEntry[]>(`/audit-logs${qs}`);
      setLogs(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || 'No tienes permisos para ver el registro de auditoría.');
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs(entityFilter);
  }, [entityFilter]);

  const filtered = logs.filter((log) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (log.summary || '').toLowerCase().includes(q) ||
      (log.actorName || '').toLowerCase().includes(q) ||
      (log.action || '').toLowerCase().includes(q)
    );
  });

  const actionColor = (action: string) => {
    if (action.includes('delete')) return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
    if (action.includes('reservation')) return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
    if (action.includes('bulk')) return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300';
    return 'bg-blue-50 text-[#004aad] dark:bg-blue-950/50 dark:text-[#38BDF8]';
  };

  return (
    <div className="space-y-4 animate-fade-in text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#004aad]" />
            <span>Registro de Auditoría y Seguridad</span>
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            Historial inmutable de cambios de precios, reservas, eliminaciones e importaciones masivas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadLogs(entityFilter)}
          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por usuario, acción o detalle..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-800 dark:text-slate-100"
          />
        </div>

        {[
          { id: 'all', label: 'Todos' },
          { id: 'property', label: 'Unidades / Precios' },
          { id: 'reservation', label: 'Reservas' },
          { id: 'project', label: 'Proyectos' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setEntityFilter(f.id)}
            className={`px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer ${
              entityFilter === f.id
                ? 'bg-[#004aad] text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-center gap-2.5 text-rose-700 dark:text-rose-300">
          <Lock className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#004aad]" />
          <span>Cargando eventos de auditoría...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          <AlertCircle className="w-7 h-7 mx-auto mb-2 text-slate-300" />
          <p className="font-semibold text-slate-600 dark:text-slate-300">Sin eventos registrados aún</p>
          <p className="text-[11px] mt-0.5">Aquí aparecerán las modificaciones de precios, reservas y eliminaciones.</p>
        </div>
      ) : (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3">Fecha / Hora</th>
                  <th className="py-2.5 px-3">Usuario</th>
                  <th className="py-2.5 px-3">Acción</th>
                  <th className="py-2.5 px-3">Detalle del Evento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2 px-3 whitespace-nowrap text-slate-500 dark:text-slate-400 font-mono text-[10.5px]">
                      {new Date(log.createdAt).toLocaleString('es-PE', {
                        day: '2-digit',
                        month: '2-digit',
                        year: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className="font-semibold text-slate-800 dark:text-slate-100">{log.actorName || 'Sistema'}</div>
                      <div className="text-[9.5px] text-slate-400 uppercase">{log.actorRole || 'system'}</div>
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className={`px-2 py-0.5 rounded-md font-semibold text-[10px] ${actionColor(log.action)}`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-700 dark:text-slate-300">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
