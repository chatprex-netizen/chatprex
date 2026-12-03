import React, { useState, useEffect } from 'react';
import { useCRM } from '../context/CRMContext';
import { Contact, DealStage, DIRECTORY_CONTACT_TYPES } from '../types';
import { ContactModal } from '../components/contacts/ContactModal';
import { LeadModal } from '../components/contacts/LeadModal';
import { LeadFollowUpModal } from '../components/contacts/LeadFollowUpModal';
import { PipelinePage } from './Pipeline';
import { Badge } from '../components/common/Badge';
import { 
  Plus, 
  Search, 
  Phone, 
  MessageCircle, 
  Trash2, 
  Edit3, 
  Clock, 
  History, 
  DollarSign, 
  Users, 
  LayoutGrid, 
  Table2, 
  KanbanSquare,
  Calendar,
  ArrowLeft,
  ArrowRight,
  RotateCcw, 
  ArrowDownAZ, 
  Building, 
  User,
  X,
  Download,
  Flame,
  Target
} from 'lucide-react';
import { evaluateScoreCriteria, TEMPERATURE_CONFIG, getTemperatureFromScore } from '../lib/leadScoring';
import { exportToCSV } from '../lib/exportUtils';

interface ContactsPageProps {
  onOpenNewContactModal: () => void;
  onNavigateToChat?: () => void;
  initialViewMode?: 'kanban' | 'grid' | 'table';
}

export const ContactsPage: React.FC<ContactsPageProps> = ({
  onOpenNewContactModal,
  onNavigateToChat,
  initialViewMode = 'kanban',
}) => {
  const { 
    contacts,
    contactsTotal,
    fetchContacts,
    updateContact,
    deleteContact, 
    deals,
    moveDealStage,
    pipelineStages,
    addNotification,
    agents, 
    conversations, 
    searchQuery,
    setSearchQuery,
    properties,
    leadChannels
  } = useCRM();

  const [page, setPage] = useState(1);
  const limit = 12;

  // Estados de vista y orden (Embudo Kanban, Tarjetas o Tabla)
  const [viewMode, setViewMode] = useState<'kanban' | 'grid' | 'table'>(initialViewMode);

  useEffect(() => {
    setViewMode(initialViewMode);
  }, [initialViewMode]);

  const visiblePipelineStages = [...(pipelineStages || [])]
    .filter((s) => s && s.visible !== false)
    .sort((a, b) => a.order - b.order);

  const handleStepContactStage = async (contact: Contact, direction: -1 | 1) => {
    const stageIds = visiblePipelineStages.map((s) => s.id as DealStage);
    if (stageIds.length === 0) return;

    const linkedDeal = (deals || []).find((d) => d && d.leadId === contact.id);
    const currentStage = (linkedDeal?.stage || contact.pipelineStage || stageIds[0]) as DealStage;
    const idx = stageIds.indexOf(currentStage);
    const nextIdx = idx === -1 ? 0 : idx + direction;
    if (nextIdx < 0 || nextIdx >= stageIds.length) return;

    const nextStage = stageIds[nextIdx];
    const nextStageName = visiblePipelineStages[nextIdx]?.name || nextStage;
    try {
      await updateContact(contact.id, { pipelineStage: nextStage });
      if (linkedDeal) {
        await moveDealStage(linkedDeal.id, nextStage);
      }
      addNotification('Etapa actualizada', `"${contact.name}" pasó a ${nextStageName}.`, 'info');
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudo cambiar la etapa.', 'error');
    }
  };
  const [sortBy, setSortBy] = useState<'name-asc' | 'name-desc' | 'score-desc' | 'recent'>('score-desc');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Filtros
  const [directoryTab, setDirectoryTab] = useState<'all' | 'leads' | 'directory'>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedChannel, setSelectedChannel] = useState<string>('all');
  const [selectedStatusFollowUp, setSelectedStatusFollowUp] = useState<string>('all');
  const [selectedAgent, setSelectedAgent] = useState<string>('all');
  const [selectedBudgetRange, setSelectedBudgetRange] = useState<string>('all');
  const [selectedTemperature, setSelectedTemperature] = useState<string>('all');

  // Modales
  const [contactToEdit, setContactToEdit] = useState<Contact | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);

  const [contactForFollowUp, setContactForFollowUp] = useState<Contact | null>(null);
  const [isFollowUpModalOpen, setIsFollowUpModalOpen] = useState(false);

  // Paginación API
  React.useEffect(() => {
    fetchContacts(page, searchQuery);
  }, [page, searchQuery]);

  // Contador de filtros activos
  const activeFiltersCount = [
    selectedType !== 'all',
    selectedChannel !== 'all',
    selectedStatusFollowUp !== 'all',
    selectedAgent !== 'all',
    selectedBudgetRange !== 'all',
    selectedTemperature !== 'all',
    sortBy !== 'score-desc',
    searchQuery !== ''
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setSelectedType('all');
    setSelectedChannel('all');
    setSelectedStatusFollowUp('all');
    setSelectedAgent('all');
    setSelectedBudgetRange('all');
    setSelectedTemperature('all');
    setSortBy('score-desc');
    setSearchQuery('');
  };

  // Paginación delegada
  const totalPages = Math.ceil(contactsTotal / limit);

  const leadsCount = contacts.filter((c) => !DIRECTORY_CONTACT_TYPES.includes(c.type)).length;
  const directoryCount = contacts.filter((c) => DIRECTORY_CONTACT_TYPES.includes(c.type)).length;

  // Filtrado y ordenamiento local
  const filteredContacts = contacts
    .filter((c) => {
      const matchesSearch = true; // Ya lo maneja la API
      const isDir = DIRECTORY_CONTACT_TYPES.includes(c.type);
      if (directoryTab === 'leads' && isDir) return false;
      if (directoryTab === 'directory' && !isDir) return false;

      const matchesType = selectedType === 'all' || c.type === selectedType;
      const matchesChannel = selectedChannel === 'all' || c.channel === selectedChannel;
      const matchesStatusFollowUp = selectedStatusFollowUp === 'all' || c.statusFollowUp === selectedStatusFollowUp;
      const matchesAgent = selectedAgent === 'all' || c.assignedAgentId === selectedAgent;

      const evalData = evaluateScoreCriteria(c);
      const contactTemp = c.leadTemperature || evalData.temperature;
      const matchesTemperature = selectedTemperature === 'all' || contactTemp === selectedTemperature;

      const matchesBudget = selectedBudgetRange === 'all' ? true :
        selectedBudgetRange === 'under-300k' ? (c.budgetMax ? c.budgetMax < 300000 : true) :
        selectedBudgetRange === '300k-500k' ? (c.budgetMin && c.budgetMax ? c.budgetMin >= 300000 && c.budgetMax <= 500000 : true) :
        (c.budgetMax ? c.budgetMax > 500000 : true);

      return matchesSearch && matchesType && matchesChannel && matchesStatusFollowUp && matchesAgent && matchesBudget && matchesTemperature;
    })
    .sort((a, b) => {
      const nameA = a.name || '';
      const nameB = b.name || '';
      
      const scoreA = typeof a.leadScore === 'number' && a.leadScore > 0 ? a.leadScore : evaluateScoreCriteria(a).score;
      const scoreB = typeof b.leadScore === 'number' && b.leadScore > 0 ? b.leadScore : evaluateScoreCriteria(b).score;

      if (sortBy === 'score-desc') {
        return scoreB - scoreA;
      }
      if (sortBy === 'name-asc') {
        return nameA.localeCompare(nameB, 'es', { sensitivity: 'base' });
      }
      if (sortBy === 'name-desc') {
        return nameB.localeCompare(nameA, 'es', { sensitivity: 'base' });
      }
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

  const handleEdit = (contact: Contact) => {
    setContactToEdit(contact);
    setIsEditModalOpen(true);
  };

  const handleOpenFollowUp = (contact: Contact) => {
    setContactForFollowUp(contact);
    setIsFollowUpModalOpen(true);
  };

  const handleOpenChatWithContact = (contact: Contact) => {
    const conv = conversations.find((cv) => cv.contactId === contact.id);
    if (conv) {
      setActiveConversationId(conv.id);
    }
    if (onNavigateToChat) {
      onNavigateToChat();
    }
  };

  const handleExport = () => {
    const exportData = filteredContacts.map(c => {
      const agent = agents.find(a => a.id === c.assignedAgentId);
      return {
        'Nombre': c.name,
        'Empresa/Razón': c.company || '',
        'Cargo': c.jobTitle || '',
        'Email': c.email || '',
        'Teléfono': c.phone || '',
        'Tipo': c.type,
        'Canal': c.channel || '',
        'Puntaje (Lead Score)': c.leadScore || 0,
        'Estado Seguimiento': c.statusFollowUp,
        'Último Contacto': c.lastContactDate ? new Date(c.lastContactDate).toLocaleDateString() : '',
        'Próximo Contacto': c.nextFollowUpDate ? new Date(c.nextFollowUpDate).toLocaleDateString() : '',
        'Agente Asignado': agent?.name || 'Sin Asignar',
        'Fecha Creación': new Date(c.createdAt).toLocaleDateString()
      };
    });

    const columns = [
      { key: 'Nombre', label: 'Nombre' },
      { key: 'Empresa/Razón', label: 'Empresa' },
      { key: 'Cargo', label: 'Cargo' },
      { key: 'Email', label: 'Email' },
      { key: 'Teléfono', label: 'Teléfono' },
      { key: 'Tipo', label: 'Tipo' },
      { key: 'Canal', label: 'Canal' },
      { key: 'Puntaje (Lead Score)', label: 'Lead Score' },
      { key: 'Estado Seguimiento', label: 'Estado' },
      { key: 'Último Contacto', label: 'Último Contacto' },
      { key: 'Próximo Contacto', label: 'Próximo Contacto' },
      { key: 'Agente Asignado', label: 'Agente Asignado' },
      { key: 'Fecha Creación', label: 'Fecha Creación' },
    ];

    exportToCSV(exportData, 'Directorio_Contactos', columns);
  };

  return (
    <div className="space-y-3.5 animate-fade-in text-xs">
      {/* Header, Search & Filters all grouped in the single top box */}
      <div className="p-3.5 sm:p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-card space-y-3">
        {/* Top Row: Title + Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#004aad]" />
              <span>Leads / Contactos & Embudo</span>
            </h2>
            <p className="text-[11px] text-slate-400 font-normal">
              {filteredContacts.length} de {contacts.length} contactos · Leads comerciales, socios y proveedores
            </p>
            <div className="flex gap-3 mt-2">
              {[
                { id: 'all', label: `Todos (${contacts.length})` },
                { id: 'leads', label: `Leads Comerciales (${leadsCount})` },
                { id: 'directory', label: `Socios y Proveedores (${directoryCount})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDirectoryTab(t.id as any)}
                  className={`text-[11px] font-semibold pb-1 border-b-2 transition-colors cursor-pointer ${
                    directoryTab === t.id
                      ? 'border-[#004aad] text-[#004aad]'
                      : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search/Filter Toggle Button */}
            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className={`p-1.5 rounded-lg border transition-colors flex items-center gap-1.5 px-2.5 ${
                showAdvancedFilters || activeFiltersCount > 0
                  ? 'bg-blue-50 dark:bg-blue-950/50 text-[#004aad] border-blue-200 dark:border-blue-800'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
              }`}
              title="Buscar y filtrar"
            >
              <Search className={`w-3.5 h-3.5 ${showAdvancedFilters || activeFiltersCount > 0 ? 'text-[#004aad]' : 'text-slate-500'}`} />
              <span className="text-[11px] font-medium hidden sm:inline">Buscar</span>
              {activeFiltersCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-[#004aad] text-white text-[9px] font-bold flex items-center justify-center">
                  {activeFiltersCount}
                </span>
              )}
            </button>

            {/* View Mode Switcher: Embudo (Kanban) · Tarjetas · Tabla */}
            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                onClick={() => setViewMode('kanban')}
                className={`px-2 py-1.5 rounded-md transition-colors flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${
                  viewMode === 'kanban' 
                    ? 'bg-white dark:bg-slate-900 text-[#004aad] shadow-xs' 
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
                title="Vista Embudo (Pipeline Kanban)"
              >
                <KanbanSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Embudo</span>
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'grid' 
                    ? 'bg-white dark:bg-slate-900 text-[#004aad] shadow-xs' 
                    : 'text-slate-400 hover:text-slate-600'
                }`}
                title="Vista en tarjetas"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewMode === 'table' 
                    ? 'bg-white dark:bg-slate-900 text-[#004aad] shadow-xs' 
                    : 'text-slate-400 hover:text-slate-600'
                }`}
                title="Vista en lista / tabla"
              >
                <Table2 className="w-3.5 h-3.5" />
              </button>
              <div className="hidden sm:block w-px h-6 bg-slate-200 dark:bg-slate-700 mx-1" />
            
              {/* Action Buttons */}
              <button
                onClick={handleExport}
                className="px-3.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 text-[11px] font-medium shadow-sm"
                title="Exportar base actual"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar
              </button>
            </div>

            <button
              onClick={() => setIsLeadModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium shadow-xs transition-all active:scale-95 shrink-0 cursor-pointer"
              title="Registrar un Lead comercial (entra directo al Pipeline)"
            >
              <Target className="w-3.5 h-3.5" />
              <span>Nuevo Lead</span>
            </button>

            <button
              onClick={onOpenNewContactModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#004aad] hover:bg-[#003b8a] text-white text-xs font-medium shadow-xs transition-all active:scale-95 shrink-0 cursor-pointer"
              title="Registrar un contacto de directorio (socio, proveedor, aliado o lead)"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nuevo contacto</span>
              <span className="sm:hidden">Contacto</span>
            </button>
          </div>
        </div>

        {/* Bottom Row: Search Box & Filter Selectors inside the same box (Hidden by default) */}
        {showAdvancedFilters && (
          <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-3 animate-fade-in">
            {/* Search and Type Tabs */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-[40%] min-w-[200px]">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar por nombre, teléfono, correo o zona..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                  className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-[#f1f1f1] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:border-[#004aad]"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <div className="flex gap-1 overflow-x-auto no-scrollbar">
                {(['all', 'comprador', 'inversionista', 'propietario', 'inquilino'] as const).map((type) => (
                  <button
                    key={type}
                    onClick={() => setSelectedType(type)}
                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium shrink-0 transition-all ${
                      selectedType === type
                        ? 'bg-[#004aad] text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                    }`}
                  >
                    {type === 'all' ? 'Todos' : type.charAt(0).toUpperCase() + type.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Advanced Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {/* Filter by Channel */}
              <div>
                <label className="flex items-center gap-1 text-[10px] font-medium text-slate-500 mb-1">
                  <MessageCircle className="w-3 h-3 text-[#004aad]" />
                  <span>Canal de captación</span>
                </label>
                <select
                  value={selectedChannel}
                  onChange={(e) => setSelectedChannel(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs rounded-lg bg-[#f1f1f1] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-800 dark:text-slate-200"
                >
                  <option value="all">Todos los canales</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="web">Web inmobiliaria</option>
                  <option value="portal_inmobiliario">Portal inmobiliario</option>
                  <option value="instagram">Instagram</option>
                  <option value="referido">Referido</option>
                </select>
              </div>

              {/* Filter by Status Follow-up */}
              <div>
                <label className="flex items-center gap-1 text-[10px] font-medium text-slate-500 mb-1">
                  <Clock className="w-3 h-3 text-amber-500" />
                  <span>Estado seguimiento</span>
                </label>
                <select
                  value={selectedStatusFollowUp}
                  onChange={(e) => setSelectedStatusFollowUp(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs rounded-lg bg-[#f1f1f1] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-800 dark:text-slate-200"
                >
                  <option value="all">Todos los estados</option>
                  <option value="al_dia">Al día</option>
                  <option value="proximo">Próximo contacto</option>
                  <option value="urgente">Urgente</option>
                  <option value="sin_contacto">Sin contacto</option>
                </select>
              </div>

              {/* Filter by Agent */}
              <div>
                <label className="flex items-center gap-1 text-[10px] font-medium text-slate-500 mb-1">
                  <User className="w-3 h-3 text-purple-500" />
                  <span>Asesor asignado</span>
                </label>
                <select
                  value={selectedAgent}
                  onChange={(e) => setSelectedAgent(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs rounded-lg bg-[#f1f1f1] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-800 dark:text-slate-200"
                >
                  <option value="all">Todos los asesores</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Filter by Budget */}
              <div>
                <label className="flex items-center gap-1 text-[10px] font-medium text-slate-500 mb-1">
                  <DollarSign className="w-3 h-3 text-emerald-500" />
                  <span>Rango presupuesto</span>
                </label>
                <select
                  value={selectedBudgetRange}
                  onChange={(e) => setSelectedBudgetRange(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs rounded-lg bg-[#f1f1f1] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-800 dark:text-slate-200"
                >
                  <option value="all">Cualquier presupuesto</option>
                  <option value="under-300k">Menos de $300,000 USD</option>
                  <option value="300k-500k">$300,000 - $500,000 USD</option>
                  <option value="over-500k">Más de $500,000 USD</option>
                </select>
              </div>

              {/* Sort By Alphabetical & Other */}
              <div>
                <label className="flex items-center gap-1 text-[10px] font-medium text-slate-500 mb-1">
                  <ArrowDownAZ className="w-3 h-3 text-[#004aad]" />
                  <span>Criterio de orden</span>
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                    className="flex-1 px-2 py-1.5 text-xs rounded-lg bg-[#f1f1f1] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 outline-none text-slate-800 dark:text-slate-200 font-medium"
                  >
                    <option value="name-asc">Nombre (A - Z)</option>
                    <option value="name-desc">Nombre (Z - A)</option>
                    <option value="score-desc">Mayor Lead Score</option>
                    <option value="recent">Más recientes</option>
                  </select>

                  {activeFiltersCount > 0 && (
                    <button
                      onClick={handleResetFilters}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 bg-slate-100 dark:bg-slate-800 shrink-0 border border-transparent hover:border-rose-200"
                      title="Restablecer filtros"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Quick Temperature Filter Bar (solo en Tarjetas o Tabla) */}
      {viewMode !== 'kanban' && (
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
        <span className="text-[11px] font-bold text-slate-500 shrink-0 mr-1 flex items-center gap-1">
          <Target className="w-3.5 h-3.5 text-[#004aad]" />
          <span>Temperatura:</span>
        </span>
        {[
          { id: 'all', label: 'Todos', dot: null },
          { id: 'muy_caliente', label: 'Cierre (81-100)', dot: 'bg-rose-500' },
          { id: 'caliente', label: 'Caliente (61-80)', dot: 'bg-orange-500' },
          { id: 'calificado', label: 'Calificado (41-60)', dot: 'bg-amber-500' },
          { id: 'interesado', label: 'Interesado (21-40)', dot: 'bg-sky-500' },
          { id: 'frio', label: 'Frío (0-20)', dot: 'bg-slate-400' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSelectedTemperature(tab.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium text-[11px] whitespace-nowrap transition-colors ${
              selectedTemperature === tab.id
                ? 'bg-[#004aad] text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {tab.dot && <span className={`w-1.5 h-1.5 rounded-full ${selectedTemperature === tab.id ? 'bg-white' : tab.dot}`} />}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>
      )}

      {/* VIEW 0: Embudo Pipeline Kanban · VIEW 1: Cards Grid · VIEW 2: Table */}
      {viewMode === 'kanban' ? (
        <PipelinePage />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
          {filteredContacts.length === 0 ? (
            <div className="col-span-full p-8 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 text-slate-400">
              <Users className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-700" />
              <p className="font-medium text-xs text-slate-600 dark:text-slate-300">
                No se encontraron contactos con los filtros seleccionados.
              </p>
            </div>
          ) : (
            filteredContacts.map((contact) => {
              const agent = agents.find((a) => a.id === contact.assignedAgentId);
              const evalData = evaluateScoreCriteria(contact);
              const score = typeof contact.leadScore === 'number' && contact.leadScore > 0 ? contact.leadScore : evalData.score;
              const temp = contact.leadTemperature || evalData.temperature;
              const tempConfig = TEMPERATURE_CONFIG[temp];

              return (
                <div
                  key={contact.id}
                  className="p-3 sm:p-3.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between space-y-2"
                >
                  <div className="space-y-2">
                    {/* Top Row: Avatar + Name + Score */}
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <img
                          src={contact.avatar}
                          alt={contact.name}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700 shrink-0"
                        />
                        <div className="min-w-0">
                          <h3 className="font-semibold text-xs text-slate-900 dark:text-white truncate">
                            {contact.name}
                          </h3>
                          <span className="text-[10px] text-slate-400 block truncate">
                            vía {(() => {
                              const ch = leadChannels?.find(c => c.id === contact.channel);
                              return ch ? ch.name : contact.channel;
                            })()}
                          </span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold border ${tempConfig.bgLight} ${tempConfig.color} ${tempConfig.border}`}>
                          <span>{tempConfig.emoji}</span>
                          <span>{score} pts</span>
                        </span>
                      </div>
                    </div>

                    {/* Tag / Type Badge */}
                    <div className="flex items-center gap-1">
                      <Badge variant="blue" size="sm">
                        {contact.type}
                      </Badge>
                      <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${tempConfig.bgLight} ${tempConfig.color}`}>
                        {tempConfig.label}
                      </span>
                      {contact.statusFollowUp === 'urgente' && (
                        <span className="px-1.5 py-0.2 text-[9px] font-semibold rounded bg-rose-50 text-rose-600 border border-rose-200">
                          Urgente
                        </span>
                      )}
                    </div>

                    {/* Contact Details */}
                    <div className="space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-1 truncate">
                        <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{contact.phone}</span>
                      </div>

                      {(contact.budget !== undefined && contact.budget !== null && contact.budget > 0) && (
                        <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium truncate">
                          <span className="truncate">
                            {contact.currency === 'PEN' ? 'S/' : (contact.currency || 'S/')} {(parseFloat(contact.budget as any) || 0).toLocaleString('en-US')}
                          </span>
                        </div>
                      )}

                      {contact.interestedProperty && (
                        (() => {
                          const prop = properties.find(p => p.id === contact.interestedProperty);
                          return prop ? (
                            <div className="flex items-center gap-1 text-slate-400 truncate">
                              <Building className="w-3 h-3 shrink-0" />
                              <span className="truncate" title={prop.projectName ? `${prop.projectName} - ${prop.title}` : prop.title}>
                                {prop.projectName ? prop.projectName : prop.title}
                              </span>
                            </div>
                          ) : null;
                        })()
                      )}
                    </div>
                  </div>

                  {/* Actions & Follow up */}
                  <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => handleOpenFollowUp(contact)}
                      className="w-full py-1 px-2 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 hover:text-[#004aad] text-slate-600 dark:text-slate-300 text-[10px] font-medium transition-all flex items-center justify-center gap-1"
                    >
                      <History className="w-3 h-3 text-[#004aad]" />
                      <span>Seguimiento 360°</span>
                    </button>

                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[10px] text-slate-400 truncate max-w-[80px]">
                        {agent?.name.split(' ')[0]}
                      </span>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleOpenChatWithContact(contact)}
                          title="WhatsApp / Chat"
                          className="p-1 rounded text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors cursor-pointer"
                        >
                          <MessageCircle className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            window.location.hash = '#/calendar';
                          }}
                          title="Ir a agenda / programar visita"
                          className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Calendar className="w-3 h-3" />
                        </button>

                        {!DIRECTORY_CONTACT_TYPES.includes(contact.type) && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStepContactStage(contact, -1)}
                              title="Etapa anterior en Pipeline"
                              className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStepContactStage(contact, 1)}
                              title="Avanzar etapa en Pipeline"
                              className="p-1 rounded text-[#1154FF] hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleEdit(contact)}
                          title="Editar"
                          className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            if (window.confirm(`¿Eliminar al contacto ${contact.name}?`)) {
                              try {
                                await deleteContact(contact.id);
                                addNotification('Contacto Eliminado', `El contacto "${contact.name}" fue eliminado.`, 'info');
                              } catch (err: any) {
                                addNotification('Error al eliminar', err.message || 'No se pudo eliminar el contacto.', 'error');
                              }
                            }
                          }}
                          title="Eliminar"
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* VIEW 2: DataGrid Table View (Vista Lista) */
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-card overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[800px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-3">Cliente / Contacto</th>
                <th className="py-2.5 px-3">Teléfono & Canal</th>
                <th className="py-2.5 px-3">Tipo</th>
                <th className="py-2.5 px-3">Presupuesto & Proyecto</th>
                <th className="py-2.5 px-3">Score & Temperatura</th>
                <th className="py-2.5 px-3">Asesor</th>
                <th className="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredContacts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400 text-xs">
                    No hay contactos con los criterios seleccionados.
                  </td>
                </tr>
              ) : (
                filteredContacts.map((contact) => {
                  const agent = agents.find((a) => a.id === contact.assignedAgentId);
                  const evalData = evaluateScoreCriteria(contact);
                  const score = typeof contact.leadScore === 'number' && contact.leadScore > 0 ? contact.leadScore : evalData.score;
                  const temp = contact.leadTemperature || evalData.temperature;
                  const tempConfig = TEMPERATURE_CONFIG[temp];

                  return (
                    <tr 
                      key={contact.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Cliente */}
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <img
                            src={contact.avatar}
                            alt={contact.name}
                            className="w-7 h-7 rounded-full object-cover ring-1 ring-slate-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {contact.name}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {contact.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Teléfono & Canal */}
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                        <div>{contact.phone}</div>
                        <span className="text-[10px] text-slate-400">
                          vía {(() => {
                            const ch = leadChannels?.find(c => c.id === contact.channel);
                            return ch ? ch.name : contact.channel;
                          })()}
                        </span>
                      </td>

                      {/* Tipo */}
                      <td className="py-2.5 px-3">
                        <Badge variant="blue" size="sm">
                          {contact.type}
                        </Badge>
                      </td>

                      {/* Presupuesto & Proyecto */}
                      <td className="py-2.5 px-3">
                        {contact.budget !== undefined && contact.budget !== null && contact.budget > 0 ? (
                          <div className="font-medium text-emerald-600 dark:text-emerald-400">
                            {contact.currency === 'PEN' ? 'S/' : (contact.currency || 'S/')} {(parseFloat(contact.budget as any) || 0).toLocaleString('en-US')}
                          </div>
                        ) : (
                          <span className="text-slate-400">Sin definir</span>
                        )}
                        {contact.interestedProperty && (
                          (() => {
                            const prop = properties.find(p => p.id === contact.interestedProperty);
                            return prop ? (
                              <div className="text-[10px] text-slate-400 truncate max-w-[150px]" title={prop.projectName ? `${prop.projectName} - ${prop.title}` : prop.title}>
                                {prop.projectName ? prop.projectName : prop.title}
                              </div>
                            ) : null;
                          })()
                        )}
                      </td>

                      {/* Score & Temperatura */}
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${tempConfig.bgLight} ${tempConfig.color} ${tempConfig.border}`}>
                            <span>{tempConfig.emoji}</span>
                            <span>{score} pts</span>
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 hidden sm:inline">
                            {tempConfig.label}
                          </span>
                        </div>
                        {contact.nextFollowUpDate && (
                          <div className="text-[10px] text-[#004aad] mt-0.5">
                            Próx: {contact.nextFollowUpDate}
                          </div>
                        )}
                      </td>

                      {/* Asesor */}
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                        {agent?.name.split(' ')[0] || 'Sin asignar'}
                      </td>

                      {/* Acciones */}
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenFollowUp(contact)}
                            className="p-1 rounded text-[#004aad] hover:bg-blue-50 transition-colors"
                            title="Seguimiento e historial 360°"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleOpenChatWithContact(contact)}
                            className="p-1 rounded text-emerald-600 hover:bg-emerald-50 transition-colors"
                            title="WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleEdit(contact)}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 transition-colors"
                            title="Editar"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={async () => {
                              if (window.confirm(`¿Eliminar al contacto ${contact.name}?`)) {
                                try {
                                  await deleteContact(contact.id);
                                  addNotification('Contacto Eliminado', `El contacto "${contact.name}" fue eliminado.`, 'info');
                                } catch (err: any) {
                                  addNotification('Error al eliminar', err.message || 'No se pudo eliminar el contacto.', 'error');
                                }
                              }
                            }}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 pb-4">
          <span className="text-slate-500 text-xs">
            Mostrando {(page - 1) * limit + 1} a {Math.min(page * limit, contactsTotal)} de {contactsTotal}
          </span>
          <div className="flex gap-2">
            <button 
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              Anterior
            </button>
            <button 
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <ContactModal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setContactToEdit(null);
        }}
        contactToEdit={contactToEdit}
      />

      <LeadModal
        isOpen={isLeadModalOpen}
        onClose={() => setIsLeadModalOpen(false)}
      />

      <LeadFollowUpModal
        isOpen={isFollowUpModalOpen}
        onClose={() => {
          setIsFollowUpModalOpen(false);
          setContactForFollowUp(null);
        }}
        contact={contactForFollowUp}
      />
    </div>
  );
};
