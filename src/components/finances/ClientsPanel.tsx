import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  Plus,
  Search,
  Edit2,
  Trash2,
  X,
  Heart,
  FileText,
  Phone,
  MapPin,
  Loader2,
  UserPlus,
} from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useCRM } from '../../context/CRMContext';

export interface ClientRecord {
  id: string;
  leadId?: string | null;
  documentType: string;
  documentNumber: string;
  fullName: string;
  birthDate?: string;
  nationality?: string;
  maritalStatus: 'soltero' | 'casado' | 'conviviente' | 'divorciado' | 'viudo';
  occupation?: string;
  phone?: string;
  email?: string;
  address?: string;
  district?: string;
  city?: string;
  spouseDocumentType?: string;
  spouseDocumentNumber?: string;
  spouseFullName?: string;
  spousePhone?: string;
  spouseEmail?: string;
  spouseOccupation?: string;
  marriageRegime?: string;
  notes?: string;
  contractsCount?: number;
  pendingInstallments?: number;
  pendingBalance?: number;
}

const EMPTY_FORM: Omit<ClientRecord, 'id'> = {
  leadId: '',
  documentType: 'DNI',
  documentNumber: '',
  fullName: '',
  birthDate: '',
  nationality: 'Peruana',
  maritalStatus: 'soltero',
  occupation: '',
  phone: '',
  email: '',
  address: '',
  district: '',
  city: 'Arequipa',
  spouseDocumentType: 'DNI',
  spouseDocumentNumber: '',
  spouseFullName: '',
  spousePhone: '',
  spouseEmail: '',
  spouseOccupation: '',
  marriageRegime: 'sociedad_gananciales',
  notes: '',
};

export const ClientsPanel: React.FC<{ onClientsChanged?: () => void }> = ({ onClientsChanged }) => {
  const { contacts, addNotification } = useCRM();
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<ClientRecord, 'id'>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadClients = async () => {
    setLoading(true);
    try {
      const data = await apiClient.get<ClientRecord[]>('/clients');
      setClients(Array.isArray(data) ? data : []);
    } catch (err: any) {
      addNotification('Error cargando clientes', err?.message || 'No se pudieron cargar los clientes.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEdit = (c: ClientRecord) => {
    setEditingId(c.id);
    setForm({
      leadId: c.leadId || '',
      documentType: c.documentType || 'DNI',
      documentNumber: c.documentNumber || '',
      fullName: c.fullName || '',
      birthDate: c.birthDate || '',
      nationality: c.nationality || 'Peruana',
      maritalStatus: c.maritalStatus || 'soltero',
      occupation: c.occupation || '',
      phone: c.phone || '',
      email: c.email || '',
      address: c.address || '',
      district: c.district || '',
      city: c.city || 'Arequipa',
      spouseDocumentType: c.spouseDocumentType || 'DNI',
      spouseDocumentNumber: c.spouseDocumentNumber || '',
      spouseFullName: c.spouseFullName || '',
      spousePhone: c.spousePhone || '',
      spouseEmail: c.spouseEmail || '',
      spouseOccupation: c.spouseOccupation || '',
      marriageRegime: c.marriageRegime || 'sociedad_gananciales',
      notes: c.notes || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        await apiClient.put(`/clients/${editingId}`, form);
        addNotification('Cliente Actualizado', `Se actualizaron los datos de "${form.fullName}".`, 'success');
      } else {
        await apiClient.post('/clients', form);
        addNotification('Cliente Registrado', `"${form.fullName}" fue registrado en cartera de clientes.`, 'success');
      }
      setIsModalOpen(false);
      await loadClients();
      onClientsChanged?.();
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudo guardar el cliente.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: ClientRecord) => {
    if (!confirm(`¿Eliminar al cliente titular "${c.fullName}"?`)) return;
    try {
      await apiClient.delete(`/clients/${c.id}`);
      addNotification('Cliente Eliminado', `"${c.fullName}" fue eliminado.`, 'info');
      await loadClients();
      onClientsChanged?.();
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudo eliminar.', 'error');
    }
  };

  const filtered = clients.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (c.fullName || '').toLowerCase().includes(q) ||
      (c.documentNumber || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.spouseFullName || '').toLowerCase().includes(q)
    );
  });

  const needsSpouse = form.maritalStatus === 'casado' || form.maritalStatus === 'conviviente';

  return (
    <div className="space-y-4 text-xs">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente por nombre, DNI/RUC o cónyuge..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-800 dark:text-slate-100"
          />
        </div>

        <button
          type="button"
          onClick={openNew}
          className="px-3.5 py-2 rounded-xl bg-[#004aad] hover:bg-[#003b8a] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nuevo Cliente Comprador</span>
        </button>
      </div>

      {/* Tabla de Clientes */}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#004aad]" />
          <span>Cargando cartera de clientes titulares...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-12 text-center bg-white dark:bg-slate-900 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
          <UserCheck className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-700 dark:text-slate-200">No hay clientes compradores registrados</p>
          <p className="text-[11px] text-slate-400 max-w-md mx-auto">
            Aquí se registran los clientes que separan o compran una propiedad (con DNI/RUC, estado civil y datos del cónyuge), separados de los leads en seguimiento.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[820px]">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 font-semibold text-[11px] border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-4">Cliente Titular</th>
                  <th className="py-2.5 px-4">Contacto / Ubicación</th>
                  <th className="py-2.5 px-4">Estado Civil & Cónyuge</th>
                  <th className="py-2.5 px-4">Contratos / Cuotas</th>
                  <th className="py-2.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">{c.fullName}</div>
                      <div className="text-[10.5px] text-slate-500 font-mono">
                        {c.documentType || 'DNI'}: {c.documentNumber || 'Sin doc.'}
                        {c.occupation ? ` · ${c.occupation}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                      {c.phone && (
                        <div className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-slate-400" /> {c.phone}
                        </div>
                      )}
                      {(c.district || c.city) && (
                        <div className="flex items-center gap-1 text-slate-400">
                          <MapPin className="w-3 h-3" /> {[c.district, c.city].filter(Boolean).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-[11px]">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold capitalize">
                        {c.maritalStatus}
                      </span>
                      {(c.maritalStatus === 'casado' || c.maritalStatus === 'conviviente') && c.spouseFullName && (
                        <div className="mt-1 text-[10.5px] text-slate-600 dark:text-slate-300 flex items-center gap-1">
                          <Heart className="w-3 h-3 text-rose-400 shrink-0" />
                          <span>
                            <strong>{c.spouseFullName}</strong>
                            {c.spouseDocumentNumber ? ` (${c.spouseDocumentType || 'DNI'} ${c.spouseDocumentNumber})` : ''}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-[#004aad] dark:text-[#38BDF8] font-semibold">
                          <FileText className="w-3 h-3" /> {c.contractsCount || 0} contr.
                        </span>
                        {(c.pendingInstallments || 0) > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-semibold">
                            {c.pendingInstallments} cuotas pend.
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="p-1.5 text-slate-400 hover:text-[#004aad] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Editar ficha del cliente"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="Eliminar cliente"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal de Registro / Edición de Cliente Comprador */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#004aad]" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingId ? 'Editar Ficha de Cliente Titular' : 'Nuevo Cliente Comprador / Titular'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
              {/* Conversión desde Lead */}
              {!editingId && (
                <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50">
                  <label className="block text-[11px] font-bold text-[#004aad] dark:text-[#38BDF8] mb-1 flex items-center gap-1.5">
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Convertir desde un Lead existente (Opcional)</span>
                  </label>
                  <select
                    value={form.leadId || ''}
                    onChange={(e) => {
                      const lId = e.target.value;
                      const lead = contacts.find((c) => c.id === lId);
                      setForm((prev) => ({
                        ...prev,
                        leadId: lId,
                        fullName: lead ? lead.name : prev.fullName,
                        phone: lead ? (lead.phone || prev.phone) : prev.phone,
                        email: lead ? (lead.email || prev.email) : prev.email,
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                  >
                    <option value="">-- Registrar cliente desde cero --</option>
                    {contacts.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} {l.phone ? `(${l.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Datos Personales del Titular */}
              <div className="space-y-2.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  1. Datos Personales del Titular
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Tipo Doc.</label>
                    <select
                      value={form.documentType}
                      onChange={(e) => setForm({ ...form, documentType: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    >
                      <option value="DNI">DNI</option>
                      <option value="CE">Carnet Extranjería</option>
                      <option value="RUC">RUC</option>
                      <option value="PASAPORTE">Pasaporte</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">N° Documento *</label>
                    <input
                      type="text"
                      required
                      value={form.documentNumber}
                      onChange={(e) => setForm({ ...form, documentNumber: e.target.value })}
                      placeholder="Ej. 45678912"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Estado Civil *</label>
                    <select
                      value={form.maritalStatus}
                      onChange={(e) => setForm({ ...form, maritalStatus: e.target.value as any })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold"
                    >
                      <option value="soltero">Soltero(a)</option>
                      <option value="casado">Casado(a)</option>
                      <option value="conviviente">Conviviente</option>
                      <option value="divorciado">Divorciado(a)</option>
                      <option value="viudo">Viudo(a)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Nombre Completo *</label>
                    <input
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      placeholder="Nombres y apellidos completos"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Ocupación / Profesión</label>
                    <input
                      type="text"
                      value={form.occupation || ''}
                      onChange={(e) => setForm({ ...form, occupation: e.target.value })}
                      placeholder="Ej. Ingeniero Civil / Comerciante"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Teléfono</label>
                    <input
                      type="text"
                      value={form.phone || ''}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Correo Electrónico</label>
                    <input
                      type="email"
                      value={form.email || ''}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Fecha de Nacimiento</label>
                    <input
                      type="date"
                      value={form.birthDate || ''}
                      onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Dirección Domiciliaria (Para Minuta/Contrato)</label>
                    <input
                      type="text"
                      value={form.address || ''}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      placeholder="Av. / Calle / Urb."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Distrito / Ciudad</label>
                    <input
                      type="text"
                      value={form.district || ''}
                      onChange={(e) => setForm({ ...form, district: e.target.value })}
                      placeholder="Ej. Cayma, Arequipa"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Datos del Cónyuge (Solo Casado o Conviviente) */}
              {needsSpouse && (
                <div className="p-3.5 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/70 dark:border-rose-800/50 space-y-2.5">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5" />
                    <span>2. Datos del Cónyuge / Conviviente (Requerido para Firma de Escritura)</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Tipo Doc.</label>
                      <select
                        value={form.spouseDocumentType || 'DNI'}
                        onChange={(e) => setForm({ ...form, spouseDocumentType: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      >
                        <option value="DNI">DNI</option>
                        <option value="CE">Carnet Extranjería</option>
                        <option value="PASAPORTE">Pasaporte</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">N° Documento Cónyuge</label>
                      <input
                        type="text"
                        value={form.spouseDocumentNumber || ''}
                        onChange={(e) => setForm({ ...form, spouseDocumentNumber: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Régimen Patrimonial</label>
                      <select
                        value={form.marriageRegime || 'sociedad_gananciales'}
                        onChange={(e) => setForm({ ...form, marriageRegime: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      >
                        <option value="sociedad_gananciales">Sociedad de Gananciales</option>
                        <option value="separacion_patrimonios">Separación de Patrimonios</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Nombre Completo del Cónyuge</label>
                      <input
                        type="text"
                        value={form.spouseFullName || ''}
                        onChange={(e) => setForm({ ...form, spouseFullName: e.target.value })}
                        placeholder="Nombres y apellidos completos"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Teléfono Cónyuge</label>
                      <input
                        type="text"
                        value={form.spousePhone || ''}
                        onChange={(e) => setForm({ ...form, spousePhone: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#004aad] hover:bg-[#003b8a] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingId ? 'Guardar Cambios' : 'Registrar Cliente'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
