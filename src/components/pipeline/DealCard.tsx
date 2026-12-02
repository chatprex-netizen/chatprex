import React, { useMemo } from 'react';
import { Deal, DealStage } from '../../types';
import {
  User,
  Home,
  MessageSquare,
  Flame,
  AlertTriangle,
  Clock,
  FileText,
  Calendar,
  ArrowLeft,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { evaluateScoreCriteria } from '../../lib/leadScoring';

interface DealCardProps {
  deal: Deal;
  stageIds: DealStage[];
  onEdit: (deal: Deal) => void;
  onDragStart: (e: React.DragEvent, dealId: string) => void;
}

export function getDealTemperatureBucket(
  score: number,
  statusFollowUp?: string
): 'caliente' | 'tibio' | 'en_riesgo' {
  if (statusFollowUp === 'urgente' || score < 55) return 'en_riesgo';
  if (score >= 75) return 'caliente';
  return 'tibio';
}

export const DealCard: React.FC<DealCardProps> = ({
  deal,
  stageIds,
  onEdit,
  onDragStart,
}) => {
  const { contacts, properties, projects, agents, moveDealStage, deleteDeal, addNotification } = useCRM();

  const contact = (contacts || []).find((c) => c && c.id === deal.leadId);
  const agent = (agents || []).find((a) => a && a.id === deal.agentId);

  const leadName = useMemo(() => {
    if (contact?.name && contact.name.trim()) return contact.name.trim();
    return 'Cliente sin asignar';
  }, [contact?.name]);

  const propertyInfo = useMemo(() => {
    const targetId = deal.propertyId || contact?.interestedProperty;
    if (!targetId) return { code: '', label: 'Sin inmueble asignado' };

    const prop = (properties || []).find(
      (p) =>
        p &&
        (p.id === targetId ||
          (p.code && p.code.toLowerCase() === targetId.toLowerCase()) ||
          (p.title && p.title.toLowerCase() === targetId.toLowerCase()))
    );
    if (prop) {
      return {
        code: prop.code || '',
        label: prop.title || prop.projectName || 'Inmueble',
      };
    }

    const proj = (projects || []).find(
      (p) => p && (p.id === targetId || (p.name && p.name.toLowerCase() === targetId.toLowerCase()))
    );
    if (proj) {
      return { code: '', label: proj.name };
    }

    return { code: '', label: targetId };
  }, [deal.propertyId, contact?.interestedProperty, properties, projects]);

  const { score, bucket } = useMemo(() => {
    let computedScore = deal.probability || 50;
    if (contact) {
      const evalData = evaluateScoreCriteria(contact);
      computedScore = contact.leadScore || evalData.score;
    }
    computedScore = Math.max(0, Math.min(100, Math.round(computedScore)));
    return {
      score: computedScore,
      bucket: getDealTemperatureBucket(computedScore, contact?.statusFollowUp),
    };
  }, [contact, deal.probability]);

  const bucketStyle = {
    caliente: {
      label: 'Caliente',
      cls: 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
    },
    tibio: {
      label: 'Tibio',
      cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    },
    en_riesgo: {
      label: 'En Riesgo',
      cls: 'bg-red-50 text-red-600 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800',
    },
  }[bucket];

  const dealValue = Number(deal.value) || 0;
  const currencyCode = (deal.currency || 'USD').toUpperCase() === 'PEN' || deal.currency === 'S/' ? 'S/' : 'USD';
  const formattedValue =
    currencyCode === 'S/'
      ? `S/ ${dealValue.toLocaleString('en-US')}`
      : `$ ${dealValue.toLocaleString('en-US')} USD`;

  const shortDate = useMemo(() => {
    const raw = deal.expectedCloseDate || deal.createdAt;
    if (!raw) return 'Hoy';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return 'Hoy';
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  }, [deal.expectedCloseDate, deal.createdAt]);

  const currentStageIndex = stageIds.indexOf(deal.stage);

  const handleMovePrev = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentStageIndex > 0) {
      const prevStage = stageIds[currentStageIndex - 1];
      await moveDealStage(deal.id, prevStage);
      addNotification('Etapa Actualizada', `"${deal.title}" movido a etapa anterior.`, 'info');
    }
  };

  const handleMoveNext = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (currentStageIndex >= 0 && currentStageIndex < stageIds.length - 1) {
      const nextStage = stageIds[currentStageIndex + 1];
      await moveDealStage(deal.id, nextStage);
      addNotification('Etapa Actualizada', `"${deal.title}" avanzado a la siguiente etapa.`, 'info');
    }
  };

  const handleOpenWhatsApp = (e: React.MouseEvent) => {
    e.stopPropagation();
    const digits = (contact?.phone || '').replace(/\D/g, '');
    if (digits) {
      window.open(`https://wa.me/${digits}`, '_blank');
    } else {
      window.location.hash = '#/messages';
    }
  };

  const advisorName = agent?.name || 'Sin asignar';
  const advisorInitial = advisorName.trim().charAt(0).toUpperCase() || 'A';
  const nextActionText =
    deal.notes?.trim() ||
    contact?.notes?.trim() ||
    (bucket === 'en_riesgo'
      ? 'Contactar de urgencia: sin respuesta reciente.'
      : 'Programar seguimiento comercial con el cliente.');

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, deal.id)}
      onClick={() => onEdit(deal)}
      className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:shadow-md hover:border-blue-300/80 dark:hover:border-blue-700/60 transition-all duration-150 cursor-grab active:cursor-grabbing group space-y-2"
    >
      {/* 1. Título de Oportunidad + Monto en Azul */}
      <div className="flex items-start justify-between gap-2">
        <h4
          className="font-bold text-[12px] text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#1154FF] dark:group-hover:text-blue-400 transition-colors"
          title={deal.title}
        >
          {deal.title}
        </h4>
        <span className="font-bold text-[11.5px] text-[#1154FF] dark:text-[#38BDF8] tabular-nums whitespace-nowrap shrink-0">
          {formattedValue}
        </span>
      </div>

      {/* 2. Cliente + Acceso rápido WhatsApp/Chat */}
      <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1.5 min-w-0">
          <User className="w-3 h-3 text-slate-400 shrink-0" />
          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate" title={leadName}>
            {leadName}
          </span>
        </div>
        <button
          type="button"
          onClick={handleOpenWhatsApp}
          title={contact?.phone ? `Escribir a ${contact.phone}` : 'Abrir Mensajes'}
          className="text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 shrink-0 cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 3. Código y Nombre de Inmueble / Proyecto */}
      <div className="flex items-center gap-1.5 px-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
        <Home className="w-3 h-3 text-slate-400 shrink-0" />
        <span className="truncate" title={propertyInfo.code ? `${propertyInfo.code} — ${propertyInfo.label}` : propertyInfo.label}>
          {propertyInfo.code ? (
            <>
              <span className="font-semibold text-slate-600 dark:text-slate-300">{propertyInfo.code}</span>
              {' — '}
              {propertyInfo.label}
            </>
          ) : (
            propertyInfo.label
          )}
        </span>
      </div>

      {/* 4. Asesor Asignado */}
      <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100/70 dark:border-blue-900/40">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-4 h-4 rounded-full bg-blue-100 dark:bg-blue-900 text-[#1154FF] dark:text-blue-300 text-[9px] font-bold flex items-center justify-center shrink-0">
            {advisorInitial}
          </span>
          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate">
            {advisorName}
          </span>
        </div>
        <span className="text-[9px] font-bold tracking-wider uppercase text-[#1154FF] dark:text-blue-400 shrink-0">
          ASESOR
        </span>
      </div>

      {/* 5. Score + Estado + Próxima Acción */}
      <div className="rounded-lg bg-slate-50/90 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700/60 p-2 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 text-[11px] font-bold text-slate-800 dark:text-slate-100 tabular-nums">
            <Flame className="w-3 h-3 text-amber-500 shrink-0" />
            <span>Score: {score}/100</span>
          </div>
          <span className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold border leading-none ${bucketStyle.cls}`}>
            {bucketStyle.label}
          </span>
        </div>

        <div className="flex items-center gap-1 text-[10.5px] text-slate-500 dark:text-slate-400">
          {bucket === 'en_riesgo' && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
          <span className="truncate" title={nextActionText}>
            {nextActionText}
          </span>
        </div>
      </div>

      {/* 6. Footer: Fecha + Acciones Rápidas */}
      <div
        className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1 text-[10.5px] text-slate-400 tabular-nums">
          <Clock className="w-3 h-3" />
          <span>{shortDate}</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(deal)}
            title="Ver detalle / notas"
            className="p-1 rounded text-blue-600/80 hover:text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
          >
            <FileText className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              window.location.hash = '#/calendar';
            }}
            title="Ir a agenda"
            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Calendar className="w-3 h-3" />
          </button>

          {currentStageIndex > 0 && (
            <button
              type="button"
              onClick={handleMovePrev}
              title="Etapa anterior"
              className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3 h-3" />
            </button>
          )}

          {currentStageIndex >= 0 && currentStageIndex < stageIds.length - 1 && (
            <button
              type="button"
              onClick={handleMoveNext}
              title="Avanzar etapa"
              className="p-1 rounded text-[#1154FF] hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-3 h-3" />
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              if (window.confirm(`¿Eliminar la oportunidad "${deal.title}"?`)) {
                try {
                  await deleteDeal(deal.id);
                  addNotification('Oportunidad Eliminada', `"${deal.title}" ha sido eliminada.`, 'info');
                } catch (err: any) {
                  addNotification('Error al eliminar', err.message || 'No se pudo eliminar la oportunidad.', 'error');
                }
              }
            }}
            title="Eliminar oportunidad"
            className="p-1 rounded text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:text-slate-600 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};
