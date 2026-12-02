import React, { useState } from 'react';
import { DealStage, Deal, PipelineStageConfig } from '../../types';
import { useCRM } from '../../context/CRMContext';
import { DealCard } from './DealCard';
import { Plus } from 'lucide-react';

interface KanbanBoardProps {
  deals: Deal[];
  stages: PipelineStageConfig[];
  onOpenNewDealModal: (stage?: DealStage) => void;
  onEditDeal: (deal: Deal) => void;
}

export const KanbanBoard: React.FC<KanbanBoardProps> = ({
  deals,
  stages,
  onOpenNewDealModal,
  onEditDeal,
}) => {
  const { moveDealStage } = useCRM();
  const [draggedOverStage, setDraggedOverStage] = useState<DealStage | null>(null);

  const orderedStages = [...stages].sort((a, b) => a.order - b.order);
  const stageIds = orderedStages.map((s) => s.id as DealStage);

  const handleDragStart = (e: React.DragEvent, dealId: string) => {
    e.dataTransfer.setData('text/plain', dealId);
  };

  const handleDragOver = (e: React.DragEvent, stage: DealStage) => {
    e.preventDefault();
    if (draggedOverStage !== stage) {
      setDraggedOverStage(stage);
    }
  };

  const handleDrop = (e: React.DragEvent, stage: DealStage) => {
    e.preventDefault();
    setDraggedOverStage(null);
    const dealId = e.dataTransfer.getData('text/plain');
    if (dealId) {
      moveDealStage(dealId, stage);
    }
  };

  return (
    <div className="flex gap-3.5 overflow-x-auto pb-6 pt-1 pr-2 snap-x snap-mandatory sm:snap-none">
      {orderedStages.map((column) => {
        const stageId = column.id as DealStage;
        const columnDeals = deals.filter((d) => d.stage === stageId);
        const isDraggedOver = draggedOverStage === stageId;
        const stageTotal = columnDeals.reduce((sum, d) => sum + (Number(d.value) || 0), 0);

        return (
          <div
            key={column.id}
            onDragOver={(e) => handleDragOver(e, stageId)}
            onDragLeave={() => setDraggedOverStage(null)}
            onDrop={(e) => handleDrop(e, stageId)}
            className={`w-[84vw] sm:w-[290px] shrink-0 flex flex-col rounded-xl bg-[#F4F6F9] dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-2.5 transition-colors snap-center ${
              isDraggedOver ? 'bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-[#1154FF]/40' : ''
            }`}
          >
            {/* Cabecera de Etapa: Fila 1 (Dot + Nombre + Contador) */}
            <div className="flex items-center justify-between gap-2 px-1 mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: column.color || '#1154FF' }}
                />
                <h3 className="font-bold text-xs text-slate-800 dark:text-slate-100 truncate">
                  {column.name}
                </h3>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenNewDealModal(stageId)}
                  title={`Nueva oportunidad en ${column.name}`}
                  className="p-1 rounded-md text-slate-400 hover:text-[#1154FF] hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <span className="min-w-[20px] h-5 px-1.5 inline-flex items-center justify-center text-[11px] font-bold rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
                  {columnDeals.length}
                </span>
              </div>
            </div>

            {/* Cabecera de Etapa: Fila 2 (Total etapa) */}
            <div className="flex items-center justify-between px-1 pb-2.5 mb-2.5 border-b border-slate-200/80 dark:border-slate-800 text-[11px]">
              <span className="text-slate-400 font-medium">Total etapa:</span>
              <span className="font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                $ {stageTotal.toLocaleString('en-US')} USD
              </span>
            </div>

            {/* Contenedor de Tarjetas */}
            <div className="flex-1 space-y-2.5 overflow-y-auto max-h-[calc(100vh-260px)] min-h-[140px] pr-0.5 pb-6">
              {columnDeals.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500">
                  Sin oportunidades
                </div>
              ) : (
                columnDeals.map((deal) => (
                  <DealCard
                    key={deal.id}
                    deal={deal}
                    stageIds={stageIds}
                    onEdit={onEditDeal}
                    onDragStart={handleDragStart}
                  />
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
