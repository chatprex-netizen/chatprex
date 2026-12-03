import React, { useState, useEffect, useMemo } from 'react';
import {
  CalendarClock,
  Plus,
  CheckCircle2,
  AlertTriangle,
  MessageCircle,
  X,
  Loader2,
  Receipt,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useCRM } from '../../context/CRMContext';
import { ClientRecord } from './ClientsPanel';
import { generatePaymentReceiptPDF, generateAccountStatementPDF } from '../../lib/pdfGenerator';

interface ScheduleRow {
  id: string;
  contractId?: string;
  contractCode?: string;
  clientId: string;
  clientName?: string;
  clientDocument?: string;
  clientPhone?: string;
  propertyId?: string;
  propertyTitle?: string;
  projectName?: string;
  installmentNumber: number;
  concept: string;
  dueDate: string;
  amount: number;
  paidAmount: number;
  currency: string;
  status: 'pendiente' | 'parcial' | 'pagado' | 'vencido';
  paymentMethod?: string;
  voucherRef?: string;
}

export const PaymentSchedulesPanel: React.FC = () => {
  const { properties, contracts, addNotification } = useCRM();
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterClientId, setFilterClientId] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Modal Generar Cronograma
  const [isGenOpen, setIsGenOpen] = useState(false);
  const [genForm, setGenForm] = useState({
    clientId: '',
    propertyId: '',
    contractId: '',
    currency: 'PEN' as 'PEN' | 'USD',
    downPaymentAmount: '10000',
    downPaymentDate: new Date().toISOString().split('T')[0],
    financedAmount: '40000',
    installmentsCount: '24',
    firstInstallmentDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
  });
  const [generating, setGenerating] = useState(false);

  // Modal Registrar Pago
  const [payRow, setPayRow] = useState<ScheduleRow | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Transferencia Bancaria');
  const [payVoucher, setPayVoucher] = useState('');
  const [paying, setPaying] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [schedData, cliData] = await Promise.all([
        apiClient.get<ScheduleRow[]>('/payment-schedules'),
        apiClient.get<ClientRecord[]>('/clients'),
      ]);
      setSchedules(Array.isArray(schedData) ? schedData : []);
      setClients(Array.isArray(cliData) ? cliData : []);
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudo cargar el cronograma.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filtered = useMemo(() => {
    return schedules.filter((s) => {
      if (filterClientId !== 'all' && s.clientId !== filterClientId) return false;
      if (filterStatus !== 'all' && s.status !== filterStatus) return false;
      return true;
    });
  }, [schedules, filterClientId, filterStatus]);

  const kpis = useMemo(() => {
    let paid = 0;
    let pending = 0;
    let overdue = 0;
    filtered.forEach((s) => {
      const amt = Number(s.amount) || 0;
      const p = Number(s.paidAmount) || 0;
      const rem = Math.max(amt - p, 0);
      paid += p;
      if (s.status === 'vencido') overdue += rem;
      else if (s.status !== 'pagado') pending += rem;
    });
    return { paid, pending, overdue };
  }, [filtered]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genForm.clientId) {
      addNotification('Cliente requerido', 'Selecciona un cliente titular primero.', 'warning');
      return;
    }
    setGenerating(true);
    try {
      const res = await apiClient.post<{ message: string }>('/payment-schedules/generate', {
        clientId: genForm.clientId,
        propertyId: genForm.propertyId || null,
        contractId: genForm.contractId || null,
        currency: genForm.currency,
        downPaymentAmount: Number(genForm.downPaymentAmount) || 0,
        downPaymentDate: genForm.downPaymentDate,
        financedAmount: Number(genForm.financedAmount) || 0,
        installmentsCount: parseInt(genForm.installmentsCount, 10) || 0,
        firstInstallmentDate: genForm.firstInstallmentDate,
      });
      addNotification('Cronograma Creado', res?.message || 'Cuotas generadas correctamente.', 'success');
      setIsGenOpen(false);
      await loadData();
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudo generar el cronograma.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payRow) return;
    setPaying(true);
    try {
      const res = await apiClient.put<{ message: string }>(`/payment-schedules/${payRow.id}/pay`, {
        paidAmount: Number(payAmount) || 0,
        paymentMethod: payMethod,
        voucherRef: payVoucher.trim(),
      });
      addNotification('Pago Registrado', res?.message || 'Cuota cobrada e ingreso registrado.', 'success');
      setPayRow(null);
      await loadData();
    } catch (err: any) {
      addNotification('Error al cobrar', err?.message || 'No se pudo registrar el pago.', 'error');
    } finally {
      setPaying(false);
    }
  };

  const openWhatsAppReminder = (s: ScheduleRow) => {
    const phone = (s.clientPhone || '').replace(/\D/g, '');
    const sym = s.currency === 'USD' ? 'USD' : 'S/';
    const rem = Math.max((Number(s.amount) || 0) - (Number(s.paidAmount) || 0), 0);
    const msg = encodeURIComponent(
      `Hola ${s.clientName || ''}, te recordamos tu ${s.concept}${s.propertyTitle ? ` (${s.propertyTitle})` : ''} con vencimiento el ${s.dueDate} por un saldo de ${sym} ${rem.toLocaleString('en-US')}. Quedamos atentos a tu comprobante. ¡Gracias!`
    );
    window.open(phone ? `https://wa.me/${phone}?text=${msg}` : `https://wa.me/?text=${msg}`, '_blank');
  };

  const statusBadge = (status: string) => {
    if (status === 'pagado') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
    if (status === 'vencido') return 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
    if (status === 'parcial') return 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
    return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  };

  return (
    <div className="space-y-4 text-xs">
      {/* KPIs de Cobranza */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <span className="text-[10.5px] font-semibold text-slate-500 uppercase">Total Cobrado</span>
          <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
            {kpis.paid.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <span className="text-[10.5px] font-semibold text-slate-500 uppercase">Por Cobrar (Vigente)</span>
          <div className="text-lg font-extrabold text-[#004aad] dark:text-[#38BDF8] mt-0.5 tabular-nums">
            {kpis.pending.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-rose-200/80 dark:border-rose-900/50">
          <span className="text-[10.5px] font-semibold text-rose-500 uppercase flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Cartera Vencida
          </span>
          <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
            {kpis.overdue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Filtros y Botón Generar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterClientId}
            onChange={(e) => setFilterClientId(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
          >
            <option value="all">Todos los Clientes</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName} ({c.documentNumber || 'S/D'})
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
          >
            <option value="all">Estado: Todos</option>
            <option value="pendiente">Pendiente</option>
            <option value="vencido">Vencido</option>
            <option value="parcial">Parcial</option>
            <option value="pagado">Pagado</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          {filterClientId !== 'all' && filtered.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const cli = clients.find((c) => c.id === filterClientId);
                if (cli) {
                  generateAccountStatementPDF(cli, filtered);
                }
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Descargar Estado de Cuenta PDF del cliente seleccionado"
            >
              <Receipt className="w-3.5 h-3.5 text-[#004aad]" />
              <span>Estado de Cuenta PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsGenOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-[#004aad] hover:bg-[#003b8a] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Generar Cronograma</span>
          </button>
        </div>
      </div>

      {/* Tabla de Cuotas */}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#004aad]" />
          <span>Cargando cronograma de cobranzas...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center bg-white dark:bg-slate-900 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
          <CalendarClock className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">No hay cuotas registradas</p>
          <p className="text-[11px] text-slate-400">
            Crea un cliente titular y haz clic en "Generar Cronograma" para programar inicial y cuotas mensuales.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[820px]">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold text-[11px] border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-3.5">Vencimiento</th>
                  <th className="py-2.5 px-3.5">Cliente / Unidad</th>
                  <th className="py-2.5 px-3.5">Concepto</th>
                  <th className="py-2.5 px-3.5">Monto</th>
                  <th className="py-2.5 px-3.5">Pagado</th>
                  <th className="py-2.5 px-3.5">Estado</th>
                  <th className="py-2.5 px-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((s) => {
                  const sym = s.currency === 'USD' ? 'USD' : 'S/';
                  const rem = Math.max((Number(s.amount) || 0) - (Number(s.paidAmount) || 0), 0);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3.5 font-mono text-[11px] text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {s.dueDate}
                      </td>
                      <td className="py-2.5 px-3.5">
                        <div className="font-bold text-slate-900 dark:text-white">{s.clientName || 'Cliente'}</div>
                        <div className="text-[10.5px] text-slate-400">
                          {s.propertyTitle || 'Sin unidad'} {s.contractCode ? `· ${s.contractCode}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 font-medium text-slate-700 dark:text-slate-300">
                        {s.concept}
                        {s.voucherRef && <span className="block text-[10px] text-slate-400">Ref: {s.voucherRef}</span>}
                      </td>
                      <td className="py-2.5 px-3.5 font-bold whitespace-nowrap tabular-nums">
                        {sym} {Number(s.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3.5 text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap tabular-nums">
                        {sym} {Number(s.paidAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3.5 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${statusBadge(s.status)}`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap space-x-1">
                        {Number(s.paidAmount || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => generatePaymentReceiptPDF(s)}
                            className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 text-[#004aad] dark:text-[#38BDF8] text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Imprimir / Guardar Recibo de Pago PDF"
                          >
                            <Receipt className="w-3 h-3" /> Recibo
                          </button>
                        )}
                        {s.status !== 'pagado' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openWhatsAppReminder(s)}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                              title="Enviar recordatorio por WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPayRow(s);
                                setPayAmount(String(rem));
                                setPayVoucher('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Cobrar
                            </button>
                          </>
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

      {/* Modal Generar Cronograma */}
      {isGenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Generar Cronograma de Pagos</h3>
              <button type="button" onClick={() => setIsGenOpen(false)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleGenerate} className="p-5 space-y-3">
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Cliente Titular *</label>
                <select
                  required
                  value={genForm.clientId}
                  onChange={(e) => setGenForm({ ...genForm, clientId: e.target.value })}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                >
                  <option value="">-- Seleccionar cliente titular --</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.documentType} {c.documentNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Unidad / Propiedad</label>
                  <select
                    value={genForm.propertyId}
                    onChange={(e) => setGenForm({ ...genForm, propertyId: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <option value="">(Opcional)</option>
                    {properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} {p.projectName ? `— ${p.projectName}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Contrato Vinculado</label>
                  <select
                    value={genForm.contractId}
                    onChange={(e) => setGenForm({ ...genForm, contractId: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <option value="">(Opcional)</option>
                    {contracts.map((ct) => (
                      <option key={ct.id} value={ct.id}>
                        {ct.code} — {ct.client}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Moneda</label>
                  <select
                    value={genForm.currency}
                    onChange={(e) => setGenForm({ ...genForm, currency: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <option value="PEN">S/ (PEN)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Cuota Inicial</label>
                  <input
                    type="number"
                    min={0}
                    value={genForm.downPaymentAmount}
                    onChange={(e) => setGenForm({ ...genForm, downPaymentAmount: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Fecha Inicial</label>
                  <input
                    type="date"
                    value={genForm.downPaymentDate}
                    onChange={(e) => setGenForm({ ...genForm, downPaymentDate: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Saldo a Financiar</label>
                  <input
                    type="number"
                    min={0}
                    value={genForm.financedAmount}
                    onChange={(e) => setGenForm({ ...genForm, financedAmount: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">N° Cuotas</label>
                  <input
                    type="number"
                    min={0}
                    max={240}
                    value={genForm.installmentsCount}
                    onChange={(e) => setGenForm({ ...genForm, installmentsCount: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">1ra Cuota</label>
                  <input
                    type="date"
                    value={genForm.firstInstallmentDate}
                    onChange={(e) => setGenForm({ ...genForm, firstInstallmentDate: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setIsGenOpen(false)} className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 font-semibold cursor-pointer">
                  Cancelar
                </button>
                <button type="submit" disabled={generating} className="px-4 py-2 rounded-xl bg-[#004aad] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                  {generating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Generar Cuotas</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registrar Pago de Cuota */}
      {payRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-emerald-600" /> Registrar Pago de Cuota
              </h3>
              <button type="button" onClick={() => setPayRow(null)} className="p-1 text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmPayment} className="p-5 space-y-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-[11px]">
                <strong>{payRow.clientName}</strong> — {payRow.concept} ({payRow.dueDate})
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Monto Recibido ({payRow.currency === 'USD' ? 'USD' : 'S/'})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Método de Pago</label>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <option>Transferencia Bancaria</option>
                    <option>Depósito en Cuenta</option>
                    <option>Yape / Plin</option>
                    <option>Efectivo</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">N° Operación / Voucher</label>
                  <input
                    type="text"
                    value={payVoucher}
                    onChange={(e) => setPayVoucher(e.target.value)}
                    placeholder="Ej. OP-93821"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
              <p className="text-[10.5px] text-emerald-600 dark:text-emerald-400">
                Al confirmar, este monto se abonará automáticamente como ingreso en Finanzas.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayRow(null)} className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">
                  Cancelar
                </button>
                <button type="submit" disabled={paying} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer">
                  {paying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Confirmar Cobro</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
