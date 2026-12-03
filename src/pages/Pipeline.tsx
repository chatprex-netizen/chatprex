import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useCRM } from '../context/CRMContext';
import { KanbanBoard } from '../components/pipeline/KanbanBoard';
import { DealCard, getDealTemperatureBucket } from '../components/pipeline/DealCard';
import { DealModal } from '../components/pipeline/DealModal';
import { LeadModal } from '../components/contacts/LeadModal';
import { Deal, DealStage } from '../types';
import { Badge } from '../components/common/Badge';
import { evaluateScoreCriteria } from '../lib/leadScoring';
import {
  Plus,
  Table2,
  LayoutGrid,
  Edit3,
  Trash2,
  Search,
  SlidersHorizontal,
  Check,
  Target,
} from 'lucide-react';

interface PipelinePageProps {
  onOpenNewDealModal?: () => void;
}

type TempFilter = 'all' | 'caliente' | 'tibio' | 'en_riesgo';

export const PipelinePage: React.FC<PipelinePageProps> = () => {
  const {
    deals,
    contacts,
    properties,
    agents,
    deleteDeal,
    searchQuery,
    pipelineStages,
    leadChannels,
    fetchDeals,
  } = useCRM();

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [localSearch, setLocalSearch] = useState('');
  const [tempFilter, setTempFilter] = useState<TempFilter>('all');
  const [originFilter, setOriginFilter] = useState<string>('all');
  const [hiddenStageIds, setHiddenStageIds] = useState<string[]>(['perdido']);
  const [showStagesMenu, setShowStagesMenu] = useState(false);

  const [dealToEdit, setDealToEdit] = useState<Deal | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [selectedInitialStage, setSelectedInitialStage] = useState<DealStage>('nuevo_prospecto');

  const stagesMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (stagesMenuRef.current && !stagesMenuRef.current.contains(e.target as Node)) {
        setShowStagesMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    fetchDeals(1, searchQuery, viewMode === 'kanban');
  }, [viewMode, searchQuery]);

  // Etapas disponibles configuradas en el CRM
  const allConfiguredStages = useMemo(() => {
    return [...(pipelineStages || [])]
      .filter((s) => s && s.visible !== false)
      .sort((a, b) => a.order - b.order);
  }, [pipelineStages]);

  const visibleStages = useMemo(() => {
    return allConfiguredStages.filter((s) => !hiddenStageIds.includes(s.id));
  }, [allConfiguredStages, hiddenStageIds]);

  const toggleStageVisibility = (stageId: string) => {
    setHiddenStageIds((prev) =>
      prev.includes(stageId) ? prev.filter((id) => id !== stageId) : [...prev, stageId]
    );
  };

  // Orígenes disponibles
  const originOptions = useMemo(() => {
    const map = new Map<string, string>();
    (leadChannels || []).forEach((ch) => {
      if (ch?.id && ch?.name) map.set(ch.id.toLowerCase(), ch.name);
    });
    (contacts || []).forEach((c) => {
      if (c?.channel) {
        const key = c.channel.toLowerCase();
        if (!map.has(key)) map.set(key, c.channel);
      }
    });
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [leadChannels, contacts]);

  // Helper para obtener score y bucket de cada deal
  const dealMetaMap = useMemo(() => {
    const map = new Map<string, { bucket: 'caliente' | 'tibio' | 'en_riesgo'; origin: string }>();
    (deals || []).forEach((deal) => {
      const contact = (contacts || []).find((c) => c && c.id === deal.leadId);
      let score = deal.probability || 50;
      if (contact) {
        const evalData = evaluateScoreCriteria(contact);
        score = contact.leadScore || evalData.score;
      }
      map.set(deal.id, {
        bucket: getDealTemperatureBucket(Math.round(score), contact?.statusFollowUp),
        origin: (contact?.channel || '').toLowerCase(),
      });
    });
    return map;
  }, [deals, contacts]);

  // Filtrado por búsqueda y origen (antes de contar temperaturas)
  const baseFilteredDeals = useMemo(() => {
    const combinedQuery = (localSearch || searchQuery || '').trim().toLowerCase();
    return (deals || []).filter((deal) => {
      if (!deal) return false;
      if (hiddenStageIds.includes(deal.stage)) return false;

      const meta = dealMetaMap.get(deal.id);
      if (originFilter !== 'all' && meta?.origin !== originFilter) {
        return false;
      }

      if (!combinedQuery) return true;
      const contact = (contacts || []).find((c) => c && c.id === deal.leadId);
      const prop = (properties || []).find((p) => p && p.id === deal.propertyId);

      return (
        (deal.title || '').toLowerCase().includes(combinedQuery) ||
        (deal.notes || '').toLowerCase().includes(combinedQuery) ||
        String(deal.value || '').includes(combinedQuery) ||
        (contact?.name || '').toLowerCase().includes(combinedQuery) ||
        (prop?.code || '').toLowerCase().includes(combinedQuery) ||
        (prop?.title || '').toLowerCase().includes(combinedQuery)
      );
    });
  }, [deals, localSearch, searchQuery, originFilter, hiddenStageIds, dealMetaMap, contacts, properties]);

  // Contadores de temperatura en tiempo real
  const tempCounts = useMemo(() => {
    let caliente = 0;
    let tibio = 0;
    let en_riesgo = 0;
    baseFilteredDeals.forEach((d) => {
      const b = dealMetaMap.get(d.id)?.bucket || 'tibio';
      if (b === 'caliente') caliente++;
      else if (b === 'en_riesgo') en_riesgo++;
      else tibio++;
    });
    return { caliente, tibio, en_riesgo };
  }, [baseFilteredDeals, dealMetaMap]);

  const filteredDeals = useMemo(() => {
    if (tempFilter === 'all') return baseFilteredDeals;
    return baseFilteredDeals.filter((d) => dealMetaMap.get(d.id)?.bucket === tempFilter);
  }, [baseFilteredDeals, tempFilter, dealMetaMap]);

  const handleOpenNewInStage = (stage?: DealStage) => {
    setSelectedInitialStage(stage || 'nuevo_prospecto');
    setDealToEdit(null);
    setIsEditModalOpen(true);
  };

  const handleEditDeal = (deal: Deal) => {
    setDealToEdit(deal);
    setIsEditModalOpen(true);
  };

  // Unused import guard for DealCard helper
  void DealCard;

  return (
    <div className="space-y-3.5">
      {/* Barra Superior de Búsqueda, Filtros de Temperatura, Origen y Etapas */}
      <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-wrap items-center gap-2">
        {/* Buscador */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Buscar oportunidad, cliente o código de inmueble..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#1154FF] transition-colors"
          />
        </div>

        {/* Filtros de Temperatura */}
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700">
          {[
            { id: 'all' as TempFilter, label: 'Todos' },
            { id: 'caliente' as TempFilter, label: `Calientes (${tempCounts.caliente})` },
            { id: 'tibio' as TempFilter, label: `Tibios (${tempCounts.tibio})` },
            { id: 'en_riesgo' as TempFilter, label: `En Riesgo (${tempCounts.en_riesgo})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTempFilter(item.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tempFilter === item.id
                  ? 'bg-white dark:bg-slate-900 text-[#1154FF] dark:text-blue-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Filtro de Origen */}
        <select
          value={originFilter}
          onChange={(e) => setOriginFilter(e.target.value)}
          className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#1154FF] cursor-pointer"
        >
          <option value="all">Todos los orígenes</option>
          {originOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {/* Selector de Etapas Visibles */}
        <div className="relative" ref={stagesMenuRef}>
          <button
            type="button"
            onClick={() => setShowStagesMenu((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#1154FF] dark:text-blue-400" />
            <span>
              Etapas ({visibleStages.length}/{allConfiguredStages.length})
            </span>
          </button>

          {showStagesMenu && (
            <div className="absolute right-0 mt-1.5 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-1.5 z-40 space-y-0.5">
              {allConfiguredStages.map((stage) => {
                const isVisible = !hiddenStageIds.includes(stage.id);
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => toggleStageVisibility(stage.id)}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: stage.color || '#1154FF' }}
                      />
                      <span className="truncate">{stage.name}</span>
                    </span>
                    {isVisible && <Check className="w-3.5 h-3.5 text-[#1154FF] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Switch Tablero / Lista */}
        <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              viewMode === 'kanban'
                ? 'bg-white dark:bg-slate-900 text-[#1154FF] shadow-xs'
                : 'text-slate-400 hover:text-slate-600'
            }`}
            title="Vista Tablero"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              viewMode === 'list'
                ? 'bg-white dark:bg-slate-900 text-[#1154FF] shadow-xs'
                : 'text-slate-400 hover:text-slate-600'
            }`}
            title="Vista Lista"
          >
            <Table2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Botón Nuevo Lead */}
        <button
          type="button"
          onClick={() => setIsLeadModalOpen(true)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer"
          title="Registrar nuevo Lead comercial e ingresarlo al Pipeline"
        >
          <Target className="w-3.5 h-3.5" />
          <span>Nuevo Lead</span>
        </button>

        {/* Botón Nueva Oportunidad */}
        <button
          type="button"
          onClick={() => handleOpenNewInStage('nuevo_prospecto')}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1154FF] hover:bg-[#0c43cc] text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Oportunidad</span>
        </button>
      </div>

      {/* Vista Principal: Kanban o Lista */}
      {viewMode === 'kanban' ? (
        <KanbanBoard
          deals={filteredDeals}
          stages={visibleStages}
          onOpenNewDealModal={handleOpenNewInStage}
          onEditDeal={handleEditDeal}
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[820px]">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-400 font-semibold text-[11px] border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-4">Oportunidad</th>
                  <th className="py-2.5 px-4">Cliente</th>
                  <th className="py-2.5 px-4">Inmueble</th>
                  <th className="py-2.5 px-4">Etapa</th>
                  <th className="py-2.5 px-4">Monto</th>
                  <th className="py-2.5 px-4">Asesor</th>
                  <th className="py-2.5 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
                {filteredDeals.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No hay oportunidades con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  filteredDeals.map((deal) => {
                    const contact = contacts.find((c) => c.id === deal.leadId);
                    const property = properties.find((p) => p.id === deal.propertyId);
                    const agent = agents.find((a) => a.id === deal.agentId);

                    return (
                      <tr
                        key={deal.id}
                        onClick={() => handleEditDeal(deal)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4 max-w-[220px]">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">{deal.title}</div>
                          {deal.notes && <div className="text-[11px] text-slate-400 truncate">{deal.notes}</div>}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{contact?.name || '--'}</td>
                        <td className="py-2.5 px-4 max-w-[180px] truncate">{property?.title || 'Sin inmueble'}</td>
                        <td className="py-2.5 px-4">
                          <Badge variant={deal.stage}>{deal.stage.replace('_', ' ')}</Badge>
                        </td>
                        <td className="py-2.5 px-4 font-bold text-[#1154FF] dark:text-[#38BDF8] tabular-nums whitespace-nowrap">
                          {deal.currency || 'USD'} {(Number(deal.value) || 0).toLocaleString('en-US')}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{agent?.name || 'Sin asignar'}</td>
                        <td className="py-2.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditDeal(deal)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#1154FF] hover:bg-blue-50 dark:hover:bg-blue-950/40"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`¿Eliminar "${deal.title}"?`)) deleteDeal(deal.id);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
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
        </div>
      )}

      {/* Modal de Creación / Edición */}
      <DealModal
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setDealToEdit(null);
        }}
        dealToEdit={dealToEdit}
        initialStage={selectedInitialStage}
      />

      <LeadModal
        isOpen={isLeadModalOpen}
        onClose={() => setIsLeadModalOpen(false)}
        initialStage={selectedInitialStage}
      />
    </div>
  );
};
