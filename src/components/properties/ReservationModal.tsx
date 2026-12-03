import React, { useState, useEffect } from 'react';
import { X, Lock, Unlock, CheckCircle2, Clock, User, Receipt, Loader2 } from 'lucide-react';
import { Property } from '../../types';
import { useCRM } from '../../context/CRMContext';
import { apiClient } from '../../lib/api-client';

interface ReservationRecord {
  id: string;
  propertyId: string;
  clientName: string;
  clientPhone?: string;
  agentName?: string;
  amount: number;
  currency: string;
  voucherRef?: string;
  status: 'activa' | 'convertida' | 'vencida' | 'cancelada';
  reservedAt: string;
  expiresAt: string;
  notes?: string;
}

interface ReservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  property: Property | null;
  onUpdated?: () => void;
}

export const ReservationModal: React.FC<ReservationModalProps> = ({
  isOpen,
  onClose,
  property,
  onUpdated,
}) => {
  const { contacts, fetchProperties, addNotification } = useCRM();

  const [activeRes, setActiveRes] = useState<ReservationRecord | null>(null);
  const [loadingRes, setLoadingRes] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [contactId, setContactId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [amount, setAmount] = useState<string>('1000');
  const [currency, setCurrency] = useState<'PEN' | 'USD'>('PEN');
  const [voucherRef, setVoucherRef] = useState('');
  const [expiresInDays, setExpiresInDays] = useState<number>(7);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!isOpen || !property) return;

    setContactId('');
    setClientName('');
    setClientPhone('');
    setAmount('1000');
    setCurrency(property.currency === 'USD' ? 'USD' : 'PEN');
    setVoucherRef('');
    setExpiresInDays(7);
    setNotes('');
    setActiveRes(null);

    if (property.status === 'reservada') {
      setLoadingRes(true);
      apiClient
        .get<ReservationRecord[]>(`/reservations?propertyId=${encodeURIComponent(property.id)}&status=activa`)
        .then((list) => {
          if (Array.isArray(list) && list.length > 0) {
            setActiveRes(list[0]);
          }
        })
        .catch(() => {})
        .finally(() => setLoadingRes(false));
    }
  }, [isOpen, property?.id, property?.status]);

  if (!isOpen || !property) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      addNotification('Datos incompletos', 'Ingresa el nombre del cliente para separar la unidad.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post<{ message: string }>('/reservations', {
        propertyId: property.id,
        contactId: contactId || null,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        amount: Number(amount) || 0,
        currency,
        voucherRef: voucherRef.trim(),
        expiresInDays,
        notes: notes.trim(),
      });
      await fetchProperties(1, '', '', 50);
      addNotification('Unidad Separada', res?.message || 'Reserva registrada correctamente.', 'success');
      onUpdated?.();
      onClose();
    } catch (err: any) {
      addNotification('Error al separar', err?.message || 'No se pudo registrar la separación.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRelease = async () => {
    if (!activeRes) return;
    if (!confirm('¿Deseas cancelar esta separación y devolver la unidad a estado Disponible?')) return;
    setSubmitting(true);
    try {
      await apiClient.put(`/reservations/${activeRes.id}/release`, {});
      await fetchProperties(1, '', '', 50);
      addNotification('Unidad Liberada', 'La separación fue cancelada y la unidad está disponible.', 'info');
      onUpdated?.();
      onClose();
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudo liberar la reserva.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvert = async () => {
    if (!activeRes) return;
    if (!confirm('¿Confirmar venta cerrada y marcar la unidad como Vendida?')) return;
    setSubmitting(true);
    try {
      await apiClient.put(`/reservations/${activeRes.id}/convert`, {});
      await fetchProperties(1, '', '', 50);
      addNotification('Venta Confirmada', 'La reserva se convirtió en venta y la unidad quedó Vendida.', 'success');
      onUpdated?.();
      onClose();
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudo confirmar la venta.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (iso?: string) => {
    if (!iso) return '-';
    return new Date(iso).toLocaleString('es-PE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const daysRemaining = activeRes?.expiresAt
    ? Math.max(0, Math.ceil((new Date(activeRes.expiresAt).getTime() - Date.now()) / 86400000))
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm animate-fade-in font-sans">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {property.status === 'reservada' ? 'Reserva / Separación Activa' : 'Separar Unidad (Bloqueo Temporal)'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {property.title} {property.projectName ? `· ${property.projectName}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 text-xs space-y-4">
          {property.status === 'reservada' ? (
            loadingRes ? (
              <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-[#004aad]" />
                <span>Consultando detalle de reserva...</span>
              </div>
            ) : activeRes ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Bloqueo vigente ({daysRemaining} {daysRemaining === 1 ? 'día' : 'días'} restantes)
                    </span>
                    <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-400">
                      Vence: {formatDate(activeRes.expiresAt)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11.5px]">
                    <div>
                      <span className="text-slate-500 block text-[10px]">Cliente</span>
                      <strong className="text-slate-900 dark:text-white">{activeRes.clientName}</strong>
                      {activeRes.clientPhone && <span className="block text-[10.5px] text-slate-500">{activeRes.clientPhone}</span>}
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px]">Monto de Separación</span>
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {activeRes.currency === 'PEN' ? 'S/' : 'USD'} {Number(activeRes.amount || 0).toLocaleString('en-US')}
                      </strong>
                      {activeRes.voucherRef && <span className="block text-[10.5px] text-slate-500">Ref: {activeRes.voucherRef}</span>}
                    </div>
                  </div>
                  {activeRes.notes && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-amber-200/60 dark:border-amber-800/40">
                      {activeRes.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleRelease}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Liberar Unidad</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConvert}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirmar Venta (Vendida)</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-6 space-y-2 text-slate-500">
                <p>Esta unidad figura como <strong>Reservada</strong> manualmente sin registro de vencimiento automático.</p>
                <p className="text-[11px]">Puedes cambiar su estado a Disponible editando la unidad.</p>
              </div>
            )
          ) : (
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/70 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  <User className="w-3.5 h-3.5 text-[#004aad]" />
                  <span>Cliente que separa</span>
                </div>
                <select
                  value={contactId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setContactId(id);
                    const found = contacts.find((c) => c.id === id);
                    if (found) {
                      setClientName(found.name || '');
                      setClientPhone(found.phone || '');
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                >
                  <option value="">-- Seleccionar contacto CRM (opcional) --</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Nombre del cliente *"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                  />
                  <input
                    type="text"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="Teléfono / WhatsApp"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Moneda
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as 'PEN' | 'USD')}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                  >
                    <option value="PEN">S/ (PEN)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Monto Separación
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                    <Receipt className="w-3 h-3" /> N° Operación / Voucher
                  </label>
                  <input
                    type="text"
                    value={voucherRef}
                    onChange={(e) => setVoucherRef(e.target.value)}
                    placeholder="BCP-849201"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Duración del Bloqueo Automático (días)
                </label>
                <div className="flex items-center gap-2">
                  {[3, 7, 15, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setExpiresInDays(d)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        expiresInDays === d
                          ? 'bg-amber-500 text-white border-amber-500'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {d} días
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={expiresInDays}
                    onChange={(e) => setExpiresInDays(parseInt(e.target.value, 10) || 7)}
                    className="w-16 px-2 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-center font-bold text-slate-800 dark:text-slate-100"
                  />
                </div>
                <p className="text-[10px] text-slate-400 mt-1">
                  Si vence el plazo sin confirmar venta, el sistema liberará la unidad automáticamente a Disponible.
                </p>
              </div>

              <div>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Observaciones de la separación (banco, acuerdo de firma, etc.)..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                  <span>Bloquear por {expiresInDays} días</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
