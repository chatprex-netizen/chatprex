import React from 'react';
import { MapPin, Maximize2, MessageCircle } from 'lucide-react';

interface PropertyCardProps {
  property: any;
  currency?: 'S/' | 'USD';
  onSelect: (item: any) => void;
  onWhatsAppClick: (item: any) => void;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  onSelect,
  onWhatsAppClick,
}) => {
  if (!property) return null;

  const title = property.name || property.title || 'Desarrollo Inmobiliario';
  const rawPriceMin = Number(property.priceMin !== undefined ? property.priceMin : property.price) || 0;
  const rawPriceMax = Number(property.priceMax) || 0;

  // Respetar estrictamente la moneda con la que se ingresó la propiedad (Soles o Dólares)
  const isUSD = (property.currency || '').toUpperCase() === 'USD';
  const currSymbol = isUSD ? 'USD' : 'S/';

  const formatPrice = (val: number) => `${currSymbol} ${val.toLocaleString('en-US')}`;

  const pType = (property.type || '').toLowerCase();
  const isProject = property.isProject !== false && (property.isProject === true || pType === 'proyecto_preventa');

  // Precios compactos (una sola línea legible)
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

  // Área compacta
  const displayArea = (() => {
    if (isProject && rawAreaMax > rawAreaMin) {
      return `${rawAreaMin} – ${rawAreaMax} m²`;
    }
    if (rawAreaMin > 0) {
      return `${rawAreaMin} m²`;
    }
    return '';
  })();

  const monthlyEstimate = (() => {
    const saldo = rawPriceMin * 0.7;
    const cuota = Math.round(saldo / 36);
    return `${currSymbol} ${cuota.toLocaleString('en-US')}`;
  })();

  const soldPct =
    isProject && property.soldPercentage !== undefined && property.soldPercentage !== null && Number(property.soldPercentage) > 0
      ? Number(property.soldPercentage)
      : undefined;

  const statusConfig = (() => {
    const s = (property.status || 'disponible').toLowerCase();
    if (s === 'vendida' || s === 'vendido') {
      return { label: 'Vendido', bg: 'bg-rose-600/90 text-white', dot: 'bg-rose-200' };
    }
    if (s === 'en_negociacion' || s === 'reservada' || s === 'separado' || s === 'separada') {
      return { label: 'Separado', bg: 'bg-amber-600/90 text-white', dot: 'bg-amber-200' };
    }
    if (s === 'alquilada' || s === 'alquilado') {
      return { label: 'Alquilado', bg: 'bg-indigo-600/90 text-white', dot: 'bg-indigo-200' };
    }
    return { label: 'Disponible', bg: 'bg-emerald-600/90 text-white', dot: 'bg-emerald-200' };
  })();

  const images = Array.isArray(property.images) ? property.images : [];
  const mainImage =
    images.length > 0
      ? images[0]
      : 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&auto=format&fit=crop&q=80';

  return (
    <div className="group bg-white dark:bg-[#151821] rounded-xl border border-[#E5E7EB] dark:border-white/[0.08] hover:dark:border-[#38BDF8]/40 shadow-sm hover:shadow-md dark:hover:shadow-black/40 transition-all duration-200 flex flex-col overflow-hidden font-sans">
      {/* Contenedor de Imagen */}
      <div className="relative aspect-[16/10] w-full overflow-hidden cursor-pointer" onClick={() => onSelect(property)}>
        <img
          src={mainImage}
          alt={title}
          className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500 ease-out"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

        {/* Badges superiores compactos */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none gap-1">
          <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold ${statusConfig.bg} flex items-center gap-1 backdrop-blur-sm`}>
            <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
            <span>{statusConfig.label}</span>
          </span>

          <div className="flex items-center gap-1">
            {property.category && (
              <span className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-slate-900/75 text-white backdrop-blur-sm capitalize">
                {String(property.category).replace(/_/g, ' ')}
              </span>
            )}
            {isProject && soldPct !== undefined && soldPct > 0 && (
              <span className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-amber-500/95 text-white backdrop-blur-sm tabular-nums">
                {Math.round(soldPct)}% vendido
              </span>
            )}
            {property.featured && (
              <span className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-[#1154FF]/95 text-white">
                Destacado
              </span>
            )}
          </div>
        </div>

        {/* Ubicación Inferior en la Imagen */}
        <div className="absolute bottom-1.5 left-2 right-2 text-white pointer-events-none">
          <div className="flex items-center gap-1 text-[10.5px] font-medium text-slate-100 drop-shadow">
            <MapPin className="w-3 h-3 text-rose-400 shrink-0" />
            <span className="truncate">
              {property.zone ? `${property.zone}, ${property.city}` : property.city || 'Arequipa'}
            </span>
          </div>
        </div>
      </div>

      {/* Contenido Compacto de la Ficha */}
      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-1">
          {/* Título */}
          <h3
            onClick={() => onSelect(property)}
            className="font-manrope font-bold text-[12.5px] sm:text-[13.5px] text-[#202020] dark:text-white group-hover:text-[#1154FF] dark:group-hover:text-[#38BDF8] transition-colors line-clamp-1 cursor-pointer leading-tight"
          >
            {title}
          </h3>

          {/* Área */}
          {displayArea && (
            <div className="flex items-center gap-1 text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
              <Maximize2 className="w-2.5 h-2.5 text-slate-400 shrink-0" />
              <span className="font-medium text-slate-700 dark:text-slate-300">{displayArea}</span>
            </div>
          )}

          {/* Características compactas */}
          {Array.isArray(property.features) && property.features.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {property.features.slice(0, 2).map((feat: string, idx: number) => (
                <span
                  key={idx}
                  className="px-1.5 py-0.5 rounded bg-[#F4F5F7] dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 text-[9.5px] font-medium leading-none"
                >
                  {feat}
                </span>
              ))}
              {property.features.length > 2 && (
                <span className="px-1.5 py-0.5 rounded bg-[#F4F5F7] dark:bg-white/[0.06] text-slate-400 text-[9.5px] leading-none">
                  +{property.features.length - 2}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Bloque Inferior: Precio Compacto + Botón */}
        <div className="pt-2 border-t border-[#F1F3F5] dark:border-white/[0.08] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="font-manrope font-bold text-[12px] sm:text-[13px] text-[#1154FF] dark:text-[#38BDF8] leading-tight tabular-nums truncate">
              {displayPrice}
            </div>
            <div className="text-[9.5px] text-slate-400 font-medium tabular-nums truncate mt-0.5">
              Desde {monthlyEstimate}/mes
            </div>
          </div>

          <button
            onClick={() => onWhatsAppClick(property)}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
            title="Consultar por WhatsApp"
          >
            <MessageCircle className="w-3 h-3" />
            <span className="hidden sm:inline">Consultar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
