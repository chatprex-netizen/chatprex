import React, { useState, useEffect } from 'react';
import { Percent, Plus, CheckCircle2, X, Loader2 } from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useCRM } from '../../context/CRMContext';
import { ClientRecord } from './ClientsPanel';

interface CommissionRow {
  id: string;
  propertyTitle?: string;
  projectName?: string;
  clientName?: string;
  agentName?: string;
  portfolioType: string;
  saleAmount: number;
  agencyCommissionPct: number;
  agencyCommissionAmount: number;
  agentSplitPct: number;
  agentCommissionAmount: number;
  currency: string;
  status: 'pendiente' | 'aprobada' | 'pagada';
  createdAt: string;
}

export const CommissionsPanel: React.FC = () => {
  const { properties, agents, addNotification } = useCRM();
  const [rows, setRows] = useState<CommissionRow[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    propertyId: '',
    clientId: '',
    agentId: agents[0]?.id || '',
    portfolioType: 'corretaje',
    saleAmount: '',
    agencyCommissionPct: '4',
    agentSplitPct: '30',
    currency: 'PEN' as 'PEN' | 'USD',
    notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [commData, cliData] = await Promise.all([
        apiClient.get<CommissionRow[]>('/commission-settlements'),
        apiClient.get<ClientRecord[]>('/clients'),
      ]);
      setRows(Array.isArray(commData) ? commData : []);
      setClients(Array.isArray(cliData) ? cliData : []);
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudieron cargar las comisiones.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const previewSale = Number(form.saleAmount) || 0;
  const previewAgency = Math.round(((previewSale * (Number(form.agencyCommissionPct) || 0)) / 100) * 100) / 100;
  const previewAgent = Math.round(((previewAgency * (Number(form.agentSplitPct) || 0)) / 100) * 100) / 100;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const agentObj = agents.find((a) => a.id === form.agentId);
      await apiClient.post('/commission-settlements', {
        ...form,
        agentName: agentObj?.name || 'Asesor',
        saleAmount: Number(form.saleAmount) || 0,
        agencyCommissionPct: Number(form.agencyCommissionPct) || 0,
        agentSplitPct: Number(form.agentSplitPct) || 0,
      });
      addNotification('Comisión Registrada', 'Liquidación creada correctamente.', 'success');
      setIsModalOpen(false);
      await loadData();
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudo crear la liquidación.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: 'aprobada' | 'pagada') => {
    try {
      await apiClient.put(`/commission-settlements/${id}/status`, {
        status,
        recordExpense: status === 'pagada',
      });
      addNotification('Comisión Actualizada', `Estado actualizado a ${status}.`, 'success');
      await loadData();
    } catch (err: any) {
      addNotification('Error', err?.message || 'Sin permisos o error al actualizar.', 'error');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center justify-between p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Percent className="w-4 h-4 text-[#004aad]" />
            <span>Liquidación de Comisiones (Inmobiliaria & Asesores)</span>
          </h3>
          <p className="text-[11px] text-slate-400">
            Calcula ingresos por corretaje (3%–5%) o desarrolladores y el reparto automático al asesor.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="px-3.5 py-2 rounded-xl bg-[#004aad] hover:bg-[#003b8a] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nueva Liquidación</span>
        </button>
      </div>

      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#004aad]" />
          <span>Cargando liquidaciones...</span>
        </div>
      ) : rows.length === 0 ? (
        <div className="py-12 text-center bg-white dark:bg-slate-900 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-400">
          No hay liquidaciones de comisiones registradas aún.
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[820px]">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold text-[11px] border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3.5">Operación / Línea</th>
                  <th className="py-2.5 px-3.5">Asesor</th>
                  <th className="py-2.5 px-3.5">Venta</th>
                  <th className="py-2.5 px-3.5">Com. Inmobiliaria</th>
                  <th className="py-2.5 px-3.5">Pago Asesor</th>
                  <th className="py-2.5 px-3.5">Estado</th>
                  <th className="py-2.5 px-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => {
                  const sym = r.currency === 'USD' ? 'USD' : 'S/';
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3.5">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {r.propertyTitle || 'Operación Inmobiliaria'}
                        </div>
                        <div className="text-[10.5px] text-slate-400 capitalize">
                          {r.portfolioType} {r.clientName ? `· ${r.clientName}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 font-semibold text-slate-700 dark:text-slate-200">
                        {r.agentName}
                      </td>
                      <td className="py-2.5 px-3.5 tabular-nums whitespace-nowrap">
                        {sym} {Number(r.saleAmount || 0).toLocaleString('en-US')}
                      </td>
                      <td className="py-2.5 px-3.5 font-bold text-[#004aad] dark:text-[#38BDF8] tabular-nums whitespace-nowrap">
                        {sym} {Number(r.agencyCommissionAmount || 0).toLocaleString('en-US')} ({r.agencyCommissionPct}%)
                      </td>
                      <td className="py-2.5 px-3.5 font-bold text-emerald-600 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {sym} {Number(r.agentCommissionAmount || 0).toLocaleString('en-US')} ({r.agentSplitPct}%)
                      </td>
                      <td className="py-2.5 px-3.5">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          r.status === 'pagada'
                            ? 'bg-emerald-50 text-emerald-700'
                            : r.status === 'aprobada'
                            ? 'bg-blue-50 text-[#004aad]'
                            : 'bg-amber-50 text-amber-700'
                        }`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap space-x-1">
                        {r.status === 'pendiente' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(r.id, 'aprobada')}
                            className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#004aad] text-[10.5px] font-semibold cursor-pointer"
                          >
                            Aprobar
                          </button>
                        )}
                        {r.status !== 'pagada' && (
                          <button
                            type="button"
                            onClick={() => handleStatusChange(r.id, 'pagada')}
                            className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Pagar
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Nueva Liquidación */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Nueva Liquidación de Comisión</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Unidad / Propiedad</label>
                  <select
                    value={form.propertyId}
                    onChange={(e) => {
                      const p = properties.find((x) => x.id === e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        propertyId: e.target.value,
                        saleAmount: p ? String(p.price || '') : prev.saleAmount,
                        agencyCommissionPct: p && p.commissionPct ? String(p.commissionPct) : prev.agencyCommissionPct,
                        portfolioType: p?.portfolioType || prev.portfolioType,
                        currency: p?.currency === 'USD' ? 'USD' : 'PEN',
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <option value="">-- Seleccionar unidad --</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Cliente Comprador</label>
                  <select
                    value={form.clientId}
                    onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <option value="">(Opcional)</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Asesor</label>
                  <select
                    value={form.agentId}
                    onChange={(e) => setForm({ ...form, agentId: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    {agents.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Línea de Negocio</label>
                  <select
                    value={form.portfolioType}
                    onChange={(e) => setForm({ ...form, portfolioType: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                  >
                    <option value="corretaje">Corretaje (3% - 5%)</option>
                    <option value="desarrollador">Desarrollador Tercero</option>
                    <option value="propio">Proyecto Propio</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Monto Venta *</label>
                  <input
                    type="number"
                    required
                    value={form.saleAmount}
                    onChange={(e) => setForm({ ...form, saleAmount: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">% Inmobiliaria</label>
                  <input
                    type="number"
                    step="0.1"
                    value={form.agencyCommissionPct}
                    onChange={(e) => setForm({ ...form, agencyCommissionPct: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">% Reparto Asesor</label>
                  <input
                    type="number"
                    step="1"
                    value={form.agentSplitPct}
                    onChange={(e) => setForm({ ...form, agentSplitPct: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 flex justify-between text-[11.5px]">
                <div>
                  <span className="text-slate-500 block text-[10px]">Ingreso Inmobiliaria</span>
                  <strong className="text-[#004aad] dark:text-[#38BDF8]">
                    {form.currency === 'USD' ? 'USD' : 'S/'} {previewAgency.toLocaleString('en-US')}
                  </strong>
                </div>
                <div className="text-right">
                  <span className="text-slate-500 block text-[10px]">Comisión para el Asesor</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {form.currency === 'USD' ? 'USD' : 'S/'} {previewAgent.toLocaleString('en-US')}
                  </strong>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-[#004aad] text-white font-semibold flex items-center gap-1.5 cursor-pointer">
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Guardar Liquidación</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
