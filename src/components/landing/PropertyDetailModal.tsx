import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, MapPin, MessageCircle, ChevronLeft, ChevronRight, ShieldCheck, Layers, Search, Loader2, Share2, Check
} from 'lucide-react';
import { fetchPublicApi } from '../../lib/api-client';
import { Property } from '../../types';

interface PropertyDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  property: any;
  currency: 'S/' | 'USD';
  onWhatsAppClick: (property: any, customMessage?: string) => void;
}

export const PropertyDetailModal: React.FC<PropertyDetailModalProps> = ({
  isOpen,
  onClose,
  property,
  onWhatsAppClick,
}) => {
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [leftStageMode, setLeftStageMode] = useState<'photos' | 'masterplan'>('photos');
  const [copiedLink, setCopiedLink] = useState(false);
  const [projectUnits, setProjectUnits] = useState<Property[]>([]);
  const [loadingUnits, setLoadingUnits] = useState(false);
  const [unitSearch, setUnitSearch] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(true);

  const pTypeEarly = (property?.type || '').toLowerCase();
  const isProjectEarly = Boolean(
    property && property.isProject !== false && (property.isProject === true || pTypeEarly === 'proyecto_preventa')
  );

  useEffect(() => {
    setActiveImageIdx(0);
    setLeftStageMode('photos');
    setUnitSearch('');
    setOnlyAvailable(true);
    setProjectUnits([]);

    if (!isOpen || !property?.id || !isProjectEarly) return;

    let cancelled = false;
    setLoadingUnits(true);
    fetchPublicApi<{ data: Property[]; total: number }>(`/projects/${encodeURIComponent(property.id)}/units`)
      .then((res) => {
        if (!cancelled && Array.isArray(res?.data)) {
          setProjectUnits(res.data);
        }
      })
      .catch(() => {
        if (!cancelled) setProjectUnits([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingUnits(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, property?.id, isProjectEarly]);

  const unitStats = useMemo(() => {
    let available = 0;
    let reserved = 0;
    let sold = 0;
    projectUnits.forEach((u) => {
      const s = (u.status || 'disponible').toLowerCase();
      if (s === 'disponible') available++;
      else if (s === 'vendida') sold++;
      else reserved++;
    });
    return { total: projectUnits.length, available, reserved, sold };
  }, [projectUnits]);

  const filteredUnits = useMemo(() => {
    return projectUnits.filter((u) => {
      const s = (u.status || 'disponible').toLowerCase();
      if (onlyAvailable && s !== 'disponible') return false;
      if (unitSearch.trim()) {
        const q = unitSearch.toLowerCase().trim();
        const match =
          (u.title || '').toLowerCase().includes(q) ||
          (u.code || '').toLowerCase().includes(q) ||
          (u.unitFeature || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [projectUnits, onlyAvailable, unitSearch]);

  if (!isOpen || !property) return null;

  const images = Array.isArray(property.images) && property.images.length > 0 
    ? property.images 
    : ['https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&auto=format&fit=crop&q=80'];

  const title = property.name || property.title || 'Desarrollo Inmobiliario';
  const rawPriceMin = Number(property.priceMin !== undefined ? property.priceMin : property.price) || 0;
  const rawPriceMax = Number(property.priceMax) || 0;
  
  // Respetar estrictamente la moneda con la que se ingresó la propiedad (Soles o Dólares)
  const isUSD = (property.currency || '').toUpperCase() === 'USD';
  const currSymbol = isUSD ? 'USD $' : 'S/';

  const formatPrice = (val: number) => {
    return `${currSymbol} ${val.toLocaleString('en-US')}`;
  };

  const pType = (property.type || '').toLowerCase();
  
  // Exclusivo: Solo es Proyecto si está marcado explícitamente como proyecto o tipo proyecto_preventa
  const isProject = property.isProject !== false && (property.isProject === true || pType === 'proyecto_preventa');

  const displayPrice = (() => {
    if (isProject && rawPriceMax > rawPriceMin) {
      return `${formatPrice(rawPriceMin)} – ${rawPriceMax.toLocaleString('en-US')}`;
    }
    if (isProject && rawPriceMin > 0) {
      return `Desde ${formatPrice(rawPriceMin)}`;
    }
    return formatPrice(rawPriceMin);
  })();

  const rawAreaMin = Number(property.areaMin !== undefined ? property.areaMin : property.areaTotal) || 0;
  const rawAreaMax = Number(property.areaMax) || 0;

  const displayArea = (() => {
    if (isProject && rawAreaMax > rawAreaMin) {
      return `${rawAreaMin} - ${rawAreaMax} m²`;
    }
    if (rawAreaMin > 0) {
      return `${rawAreaMin} m²`;
    }
    return '-';
  })();

  // % de ventas: EXCLUSIVO para proyectos (nunca para propiedades individuales)
  const soldPct = (isProject && property.soldPercentage !== undefined && property.soldPercentage !== null && Number(property.soldPercentage) > 0)
    ? Number(property.soldPercentage)
    : undefined;

  // Estado del Inmueble
  const statusConfig = (() => {
    const s = (property.status || 'disponible').toLowerCase();
    if (s === 'vendida' || s === 'vendido') {
      return { label: 'Vendido', bg: 'bg-rose-500 text-white', dot: 'bg-rose-200' };
    }
    if (s === 'en_negociacion' || s === 'reservada' || s === 'separado' || s === 'separada') {
      return { label: 'Separado', bg: 'bg-amber-500 text-white', dot: 'bg-amber-200' };
    }
    if (s === 'alquilada' || s === 'alquilado') {
      return { label: 'Alquilado', bg: 'bg-indigo-500 text-white', dot: 'bg-indigo-200' };
    }
    return { label: 'Disponible', bg: 'bg-emerald-600 text-white', dot: 'bg-emerald-200' };
  })();

  const handleQuickWhatsApp = () => {
    const msg = `¡Hola CasaYa! Vi en la web el inmueble "${title}" (${displayPrice}). Deseo coordinar una visita y conocer facilidades de pago.`;
    onWhatsAppClick(property, msg);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-md animate-fade-in font-sans"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl md:max-w-5xl bg-white dark:bg-[#151821] rounded-t-3xl sm:rounded-2xl border border-[#E5E7EB] dark:border-white/[0.1] shadow-2xl overflow-hidden max-h-[92vh] sm:max-h-[88vh] flex flex-col transition-colors"
      >
        {/* Header Compacto */}
        <div className="shrink-0 z-20 flex items-center justify-between gap-2 px-4 py-2 bg-white/95 dark:bg-[#151821]/95 backdrop-blur-md border-b border-[#F1F3F5] dark:border-white/[0.08]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${statusConfig.bg} flex items-center gap-1 shrink-0`}>
              <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
              <span>{statusConfig.label}</span>
            </span>

            {isProject && soldPct !== undefined && soldPct > 0 && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500 text-white shrink-0">
                {Math.round(soldPct)}% vendido
              </span>
            )}

            {property.category && (
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300 capitalize truncate">
                {String(property.category).replace(/_/g, ' ')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/#/catalogo?id=${encodeURIComponent(property.id)}`;
                navigator.clipboard?.writeText(url).catch(() => {});
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2200);
              }}
              className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#1E2333] hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-600 dark:text-slate-300 hover:text-[#1154FF] text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              title="Copiar enlace directo para compartir en WhatsApp o Ads"
            >
              {copiedLink ? <Check className="w-3 h-3 text-emerald-500" /> : <Share2 className="w-3 h-3" />}
              <span className="hidden sm:inline">{copiedLink ? 'Copiado' : 'Compartir'}</span>
            </button>

            <button
              onClick={onClose}
              className="w-7 h-7 rounded-full bg-slate-100 dark:bg-[#1E2333] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Cerrar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Cuerpo Responsive: Galería Protagonista (7 cols ~60%) + Detalles Compactos (5 cols ~40%) */}
        <div className="flex-1 overflow-y-auto md:overflow-hidden grid grid-cols-1 md:grid-cols-12">
          
          {/* COLUMNA IZQUIERDA (PROTAGONISTA): Galería Grande + Plano Interactivo + Miniaturas */}
          <div className="md:col-span-7 p-3 sm:p-4 md:border-r border-[#F1F3F5] dark:border-white/[0.08] flex flex-col gap-2.5 bg-slate-50/60 dark:bg-[#10131C]/70">
            {/* Switch Fotos / Plano Interactivo si el proyecto tiene plano */}
            {isProject && property.masterplanUrl && (
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex p-0.5 rounded-lg bg-slate-200/70 dark:bg-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => setLeftStageMode('photos')}
                    className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      leftStageMode === 'photos'
                        ? 'bg-white dark:bg-[#151821] text-[#1154FF] dark:text-[#38BDF8] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Fotos ({images.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeftStageMode('masterplan')}
                    className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer ${
                      leftStageMode === 'masterplan'
                        ? 'bg-white dark:bg-[#151821] text-[#1154FF] dark:text-[#38BDF8] shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Plano Interactivo
                  </button>
                </div>

                {leftStageMode === 'masterplan' && (
                  <div className="flex items-center gap-2 text-[9.5px] font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Disp.</span>
                    <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" /> Sep.</span>
                    <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500" /> Vend.</span>
                  </div>
                )}
              </div>
            )}

            {/* Visor Principal Grande */}
            {leftStageMode === 'masterplan' && isProject && property.masterplanUrl ? (
              <div className="relative h-64 sm:h-80 md:h-[380px] w-full rounded-xl overflow-hidden border border-slate-200/80 dark:border-white/[0.08] bg-slate-900 flex items-center justify-center">
                <img
                  src={property.masterplanUrl}
                  alt={`Plano ${title}`}
                  className="w-full h-full object-contain"
                />
                {projectUnits
                  .filter((u) => u.mapX !== null && u.mapX !== undefined && u.mapY !== null && u.mapY !== undefined)
                  .map((u) => {
                    const s = (u.status || 'disponible').toLowerCase();
                    const bg = s === 'vendida' ? 'bg-rose-500' : s === 'disponible' ? 'bg-emerald-500 hover:scale-125' : 'bg-amber-500';
                    const uCurr = (u.currency || '').toUpperCase() === 'USD' ? 'USD' : 'S/';
                    const uPrice = `${uCurr} ${(Number(u.price) || 0).toLocaleString('en-US')}`;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        disabled={s !== 'disponible'}
                        onClick={() =>
                          onWhatsAppClick(
                            property,
                            `¡Hola CasaYa! Vi en el plano interactivo la unidad "${u.title || u.code}" (${u.areaTotal || '-'} m², ${uPrice}) del proyecto "${title}". ¿Está disponible para separar?`
                          )
                        }
                        style={{ left: `${u.mapX}%`, top: `${u.mapY}%` }}
                        title={`${u.title} · ${u.areaTotal || '-'} m² · ${uPrice} (${s})`}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-full border border-white text-white text-[9px] font-bold shadow transition-transform ${bg} ${
                          s === 'disponible' ? 'cursor-pointer' : 'cursor-default opacity-80'
                        }`}
                      >
                        {u.code || u.title.slice(0, 5)}
                      </button>
                    );
                  })}
              </div>
            ) : (
              <>
                <div className="relative h-60 sm:h-72 md:h-[380px] w-full rounded-xl bg-slate-950 overflow-hidden border border-slate-200/70 dark:border-white/[0.08]">
                  <img
                    src={images[activeImageIdx]}
                    alt={`${title} - Foto ${activeImageIdx + 1}`}
                    className="w-full h-full object-cover transition-opacity duration-200"
                  />

                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveImageIdx(prev => (prev === 0 ? images.length - 1 : prev - 1))}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Foto anterior"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveImageIdx(prev => (prev === images.length - 1 ? 0 : prev + 1))}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-colors cursor-pointer"
                        aria-label="Foto siguiente"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/65 backdrop-blur-sm text-white text-[10px] font-semibold tabular-nums">
                        {activeImageIdx + 1} / {images.length}
                      </span>
                    </>
                  )}
                </div>

                {/* Tira de Miniaturas Compacta */}
                {images.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                    {images.map((imgUrl: string, idx: number) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveImageIdx(idx)}
                        className={`relative w-14 h-10 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                          idx === activeImageIdx
                            ? 'border-[#1154FF] ring-2 ring-[#1154FF]/20 opacity-100'
                            : 'border-transparent opacity-60 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt={`Miniatura ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* COLUMNA DERECHA (DETALLES COMPACTOS ~40%) */}
          <div className="md:col-span-5 p-3.5 sm:p-4 md:overflow-y-auto space-y-3">
            {/* Título y Ubicación compactos */}
            <div className="space-y-0.5">
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-[#1154FF] dark:text-[#38BDF8]">
                {property.developer || 'Inmobiliaria CasaYa'}
              </span>
              <h2 className="font-manrope font-extrabold text-sm sm:text-[15px] text-slate-900 dark:text-white leading-snug">
                {title}
              </h2>
              <div className="flex items-center gap-1 text-[10.5px] text-slate-500 dark:text-slate-400">
                <MapPin className="w-3 h-3 text-rose-500 shrink-0" />
                <span className="truncate">
                  {property.address ? `${property.address} • ` : ''}
                  {property.zone ? `${property.zone}, ${property.city}` : property.city || 'Arequipa'}
                </span>
              </div>
            </div>

            {/* Cuadro de Precio y Área compacto (sin truncar) */}
            <div className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-white/[0.04] border border-blue-100 dark:border-white/[0.08] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[9px] uppercase font-bold text-slate-400 tracking-wider block">
                  {isProject ? 'Precio de Preventa' : 'Precio de Venta'}
                </span>
                <div className="font-manrope font-extrabold text-[13px] sm:text-sm text-[#1154FF] dark:text-[#38BDF8] leading-tight tabular-nums">
                  {displayPrice}
                </div>
              </div>

              <div className="text-right shrink-0 pl-2.5 border-l border-blue-100 dark:border-white/[0.08]">
                <span className="text-[9px] uppercase font-bold text-slate-400 block">Área</span>
                <span className="font-bold text-[11px] text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                  {displayArea}
                </span>
              </div>
            </div>

            {/* Amenidades en Micro-Chips */}
            {Array.isArray(property.features) && property.features.length > 0 && (
              <div className="space-y-1">
                <h3 className="font-bold text-[10px] uppercase tracking-wider text-slate-400">
                  Amenidades
                </h3>
                <div className="flex flex-wrap gap-1">
                  {property.features.map((feat: string, idx: number) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F4F6F9] dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.07] text-[10px] font-medium text-slate-700 dark:text-slate-300"
                    >
                      <ShieldCheck className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                      <span>{feat}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

          {/* Tabla Resumen de Lotes / Unidades Disponibles (Solo Proyectos) */}
          {isProject && (loadingUnits || projectUnits.length > 0) && (
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#1154FF] dark:text-[#38BDF8]" />
                  <span>Lotes / Unidades del Proyecto</span>
                </h3>
                {!loadingUnits && unitStats.total > 0 && (
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                      {unitStats.available} disponibles
                    </span>
                    {unitStats.reserved > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                        {unitStats.reserved} sep.
                      </span>
                    )}
                    {unitStats.sold > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                        {unitStats.sold} vend.
                      </span>
                    )}
                  </div>
                )}
              </div>

              {loadingUnits ? (
                <div className="flex items-center justify-center gap-2 py-4 rounded-xl bg-[#F7F8FA] dark:bg-white/[0.03] text-[11px] text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1154FF]" />
                  <span>Cargando unidades disponibles...</span>
                </div>
              ) : (
                <div className="rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] overflow-hidden bg-white dark:bg-[#10131C]">
                  {/* Barra compacta de filtro si hay varias unidades */}
                  {(projectUnits.length > 5 || unitStats.total !== unitStats.available) && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#F7F8FA] dark:bg-white/[0.03] border-b border-[#E5E7EB] dark:border-white/[0.06]">
                      <div className="relative flex-1 max-w-[200px]">
                        <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={unitSearch}
                          onChange={(e) => setUnitSearch(e.target.value)}
                          placeholder="Buscar lote o tipología..."
                          className="w-full pl-6 pr-2 py-1 text-[10.5px] rounded-lg bg-white dark:bg-[#151821] border border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 outline-none focus:border-[#1154FF]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setOnlyAvailable((v) => !v)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer ${
                          onlyAvailable
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200/70 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {onlyAvailable ? 'Solo disponibles' : 'Ver todas'}
                      </button>
                    </div>
                  )}

                  <div className="max-h-52 overflow-y-auto">
                    <table className="w-full text-left text-[11px]">
                      <thead className="sticky top-0 bg-slate-50 dark:bg-[#161A26] text-[10px] text-slate-500 dark:text-slate-400 font-semibold border-b border-[#E5E7EB] dark:border-white/[0.06]">
                        <tr>
                          <th className="py-1.5 px-2.5">Unidad / Lote</th>
                          <th className="py-1.5 px-2">Área</th>
                          <th className="py-1.5 px-2">Precio</th>
                          <th className="py-1.5 px-2">Estado</th>
                          <th className="py-1.5 px-2 text-right">Cotizar</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                        {filteredUnits.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-4 text-center text-[11px] text-slate-400">
                              No hay unidades que coincidan con el filtro.
                            </td>
                          </tr>
                        ) : (
                          filteredUnits.map((u) => {
                            const uCurr = (u.currency || '').toUpperCase() === 'USD' ? 'USD' : 'S/';
                            const uPrice = `${uCurr} ${(Number(u.price) || 0).toLocaleString('en-US')}`;
                            const uStatus = (u.status || 'disponible').toLowerCase();
                            const badgeCls =
                              uStatus === 'disponible'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : uStatus === 'vendida'
                                ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300';
                            const statusLabel =
                              uStatus === 'disponible'
                                ? 'Disponible'
                                : uStatus === 'vendida'
                                ? 'Vendido'
                                : 'Separado';

                            return (
                              <tr key={u.id} className="hover:bg-blue-50/40 dark:hover:bg-white/[0.03]">
                                <td className="py-1.5 px-2.5">
                                  <div className="font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                                    {u.title || u.code}
                                  </div>
                                  {u.unitFeature && (
                                    <div className="text-[9.5px] text-slate-400 truncate max-w-[140px]">
                                      {u.unitFeature}
                                    </div>
                                  )}
                                </td>
                                <td className="py-1.5 px-2 whitespace-nowrap text-slate-600 dark:text-slate-300 tabular-nums">
                                  {u.areaTotal ? `${Number(u.areaTotal).toLocaleString('en-US')} m²` : '-'}
                                </td>
                                <td className="py-1.5 px-2 whitespace-nowrap font-bold text-[#1154FF] dark:text-[#38BDF8] tabular-nums">
                                  {uPrice}
                                </td>
                                <td className="py-1.5 px-2 whitespace-nowrap">
                                  <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold ${badgeCls}`}>
                                    {statusLabel}
                                  </span>
                                </td>
                                <td className="py-1.5 px-2 text-right whitespace-nowrap">
                                  {uStatus === 'disponible' ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onWhatsAppClick(
                                          property,
                                          `¡Hola CasaYa! Me interesa la unidad "${u.title || u.code}" (${u.areaTotal || '-'} m², ${uPrice}) del proyecto "${title}". ¿Me brindan disponibilidad y opciones de financiamiento?`
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-semibold transition-colors cursor-pointer"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      <span>Info</span>
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">—</span>
                                  )}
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
            </div>
          )}

          {/* Descripción */}
          {property.description && (
            <div className="space-y-1">
              <h3 className="font-bold text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Descripción
              </h3>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {property.description}
              </p>
            </div>
          )}
          </div>
        </div>

        {/* Footer Compacto con Botón WhatsApp */}
        <div className="px-4 py-2.5 bg-white dark:bg-[#151821] border-t border-[#F1F3F5] dark:border-white/[0.08] flex items-center justify-between gap-3">
          <div className="hidden sm:block">
            <span className="text-[9.5px] text-slate-400 block">Atención Inmediata</span>
            <span className="font-bold text-[11.5px] text-slate-800 dark:text-slate-200">
              {property.contactPhone || '+51 958 716 850'}
            </span>
          </div>

          <button
            onClick={handleQuickWhatsApp}
            className="flex-1 sm:flex-none px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[11.5px] flex items-center justify-center gap-1.5 shadow-sm shadow-emerald-500/20 transition-all active:scale-98 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Consultar por WhatsApp</span>
          </button>
        </div>
      </div>
    </div>
  );
};
