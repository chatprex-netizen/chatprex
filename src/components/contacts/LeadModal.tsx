import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '../common/Modal';
import { ContactType, DealStage } from '../../types';
import { useCRM } from '../../context/CRMContext';
import { Target, Building2, UserCheck, DollarSign, Loader2 } from 'lucide-react';

interface LeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialStage?: DealStage;
}

const DEFAULT_CHANNELS = [
  { id: 'whatsapp', name: 'WhatsApp' },
  { id: 'instagram', name: 'Instagram Ads / Orgánico' },
  { id: 'facebook', name: 'Facebook Lead Ads' },
  { id: 'tiktok', name: 'TikTok' },
  { id: 'web', name: 'Portal Web' },
  { id: 'portal_inmobiliario', name: 'Portal Inmobiliario (Urbania / Adondevivir)' },
  { id: 'referido', name: 'Referido' },
  { id: 'manual', name: 'Registro Manual / Llamada' },
];

export const LeadModal: React.FC<LeadModalProps> = ({
  isOpen,
  onClose,
  initialStage = 'nuevo_prospecto',
}) => {
  const {
    addContact,
    addDeal,
    addNotification,
    agents,
    contacts,
    properties,
    projects,
    leadChannels,
    pipelineStages,
  } = useCRM();

  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    type: 'comprador' as ContactType,
    channel: 'whatsapp',
    budget: '',
    currency: 'PEN' as 'PEN' | 'USD',
    interestedProperty: '',
    pipelineStage: initialStage as DealStage,
    assignedAgentId: '',
    notes: '',
  });

  useEffect(() => {
    if (isOpen) {
      setFormData({
        name: '',
        phone: '',
        email: '',
        type: 'comprador',
        channel: 'whatsapp',
        budget: '',
        currency: 'PEN',
        interestedProperty: '',
        pipelineStage: initialStage,
        assignedAgentId: agents.find((a) => a.active !== false)?.id || '',
        notes: '',
      });
    }
  }, [isOpen, initialStage, agents]);

  const channelOptions = useMemo(() => {
    const map = new Map<string, string>();
    DEFAULT_CHANNELS.forEach((c) => map.set(c.id, c.name));
    (leadChannels || []).forEach((ch) => {
      if (ch?.id && ch?.name) map.set(ch.id.toLowerCase(), ch.name);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [leadChannels]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.phone.trim()) {
      addNotification('Campos requeridos', 'Ingresa el nombre y teléfono del lead.', 'warning');
      return;
    }

    const cleanPhone = formData.phone.trim();
    const duplicate = contacts.find((c) => c.phone && c.phone.trim() === cleanPhone);
    if (duplicate) {
      addNotification(
        'Lead ya registrado',
        `El teléfono ${cleanPhone} ya pertenece a "${duplicate.name}" en Contactos.`,
        'warning'
      );
      return;
    }

    setSubmitting(true);
    try {
      const budgetNum = Number(String(formData.budget).replace(/,/g, '')) || 0;
      const selectedProp = properties.find((p) => p.id === formData.interestedProperty);
      const selectedProj = projects.find((p) => p.id === formData.interestedProperty);
      const interestLabel = selectedProp?.title || selectedProj?.name || formData.interestedProperty || '';

      // 1. Registrar Lead en Contactos
      const createdContact = await addContact({
        name: formData.name.trim(),
        phone: cleanPhone,
        email: formData.email.trim(),
        type: formData.type,
        channel: formData.channel,
        budget: budgetNum,
        budgetMin: budgetNum,
        budgetMax: budgetNum,
        currency: formData.currency,
        pipelineStage: formData.pipelineStage,
        interestedProperty: interestLabel,
        preferredZones: [],
        preferredTypes: [],
        leadScore: budgetNum > 0 ? 45 : 25,
        leadTemperature: budgetNum > 0 ? 'interesado' : 'frio',
        notes: formData.notes.trim(),
        assignedAgentId: formData.assignedAgentId || agents[0]?.id || '',
        avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      } as any);

      // 2. Crear Oportunidad en el Pipeline
      if (createdContact && createdContact.id) {
        await addDeal({
          title: interestLabel ? `${formData.name.trim()} — ${interestLabel}` : formData.name.trim(),
          leadId: createdContact.id,
          propertyId: selectedProp?.id || undefined,
          stage: formData.pipelineStage,
          value: budgetNum || Number(selectedProp?.price || selectedProj?.priceMin || 0),
          currency: formData.currency,
          probability: 25,
          expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
          agentId: formData.assignedAgentId || agents[0]?.id || 'agent-admin',
          priority: 'media',
          notes: formData.notes.trim(),
        });
      }

      addNotification(
        'Lead Registrado',
        `"${formData.name.trim()}" fue registrado como Lead y agregado al Pipeline.`,
        'success'
      );
      onClose();
    } catch (err: any) {
      addNotification('Error al registrar Lead', err?.message || 'No se pudo guardar el lead.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Registrar Nuevo Lead Comercial"
      subtitle="Prospecto proveniente de redes sociales, portal web o captación manual (ingresa directo al Pipeline)"
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-2.5 text-xs font-sans">
        {/* Datos principales */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
              Nombre del Lead *
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Ej. Carlos Mendoza"
              className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#004aad] text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
              WhatsApp / Teléfono *
            </label>
            <input
              type="text"
              required
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              placeholder="+51 987 654 321"
              className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 outline-none focus:border-[#004aad] text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Perfil y Canal de Origen */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5 flex items-center gap-1">
              <Target className="w-3 h-3 text-[#004aad]" /> Perfil del Lead
            </label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value as ContactType })}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold outline-none focus:border-[#004aad]"
            >
              <option value="comprador">Comprador</option>
              <option value="inversionista">Inversionista</option>
              <option value="inquilino">Inquilino</option>
              <option value="propietario">Propietario (Captación)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
              Origen / Red Social *
            </label>
            <select
              value={formData.channel}
              onChange={(e) => setFormData({ ...formData, channel: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold outline-none focus:border-[#004aad]"
            >
              {channelOptions.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
              Correo (Opcional)
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              placeholder="lead@correo.com"
              className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-[#004aad]"
            />
          </div>
        </div>

        {/* Interés + Presupuesto */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5 flex items-center gap-1">
              <Building2 className="w-3 h-3 text-[#004aad]" /> Proyecto o Propiedad de Interés
            </label>
            <select
              value={formData.interestedProperty}
              onChange={(e) => setFormData({ ...formData, interestedProperty: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-[#004aad]"
            >
              <option value="">-- Por definir --</option>
              {projects.length > 0 && (
                <optgroup label="Proyectos">
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {properties.length > 0 && (
                <optgroup label="Unidades / Propiedades">
                  {properties.slice(0, 60).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.title} {u.projectName ? `(${u.projectName})` : ''}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5 flex items-center gap-1">
              <DollarSign className="w-3 h-3 text-emerald-600" /> Presupuesto
            </label>
            <div className="flex gap-1">
              <select
                value={formData.currency}
                onChange={(e) => setFormData({ ...formData, currency: e.target.value as 'PEN' | 'USD' })}
                className="w-16 px-1.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 outline-none"
              >
                <option value="PEN">S/</option>
                <option value="USD">USD</option>
              </select>
              <input
                type="number"
                min={0}
                value={formData.budget}
                onChange={(e) => setFormData({ ...formData, budget: e.target.value })}
                placeholder="85000"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-[#004aad]"
              />
            </div>
          </div>
        </div>

        {/* Etapa inicial + Asesor */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
              Etapa Inicial en Pipeline
            </label>
            <select
              value={formData.pipelineStage}
              onChange={(e) => setFormData({ ...formData, pipelineStage: e.target.value as DealStage })}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-[#004aad]"
            >
              {(pipelineStages || [])
                .filter((s) => s.visible !== false)
                .sort((a, b) => a.order - b.order)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5 flex items-center gap-1">
              <UserCheck className="w-3 h-3 text-[#004aad]" /> Asesor Responsable
            </label>
            <select
              value={formData.assignedAgentId}
              onChange={(e) => setFormData({ ...formData, assignedAgentId: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-[#004aad]"
            >
              {agents
                .filter((a) => a.active !== false)
                .map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.name} ({ag.role})
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Notas */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-0.5">
            Notas de Calificación / Requerimiento
          </label>
          <textarea
            rows={2}
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            placeholder="Ej. Busca lote de 150m2 con financiamiento directo, disponible para visita el sábado..."
            className="w-full px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-[#004aad] resize-none"
          />
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-bold rounded-xl bg-[#004aad] hover:bg-[#003b8a] text-white flex items-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Registrar Lead</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};
