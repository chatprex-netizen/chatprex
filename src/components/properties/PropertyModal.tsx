import React, { useState, useEffect, useRef } from 'react';
import { Modal } from '../common/Modal';
import { Property, PropertyType, PropertyOperation, PropertyStatus } from '../../types';
import { useCRM } from '../../context/CRMContext';
import { Building2, Home, MapPin, DollarSign, UserCheck, Sparkles, Tag, Upload, Trash2, Star, Image as ImageIcon, Globe } from 'lucide-react';

const MAX_PROPERTY_IMAGES = 4;

interface PropertyModalProps {
  isOpen: boolean;
  onClose: () => void;
  propertyToEdit?: Property | null;
}

const PROPERTY_TYPES: { id: PropertyType; label: string }[] = [
  { id: 'terreno', label: 'Lote / Terreno' },
  { id: 'departamento', label: 'Departamento' },
  { id: 'casa', label: 'Casa' },
  { id: 'penthouse', label: 'Penthouse' },
  { id: 'oficina', label: 'Oficina' },
  { id: 'local_comercial', label: 'Local Comercial' },
];

const PROPERTY_OPERATIONS: { id: PropertyOperation; label: string }[] = [
  { id: 'venta', label: 'Venta' },
  { id: 'alquiler', label: 'Alquiler' },
  { id: 'preventa', label: 'Preventa' },
];

const PROPERTY_STATUSES: { id: PropertyStatus; label: string }[] = [
  { id: 'disponible', label: 'Disponible' },
  { id: 'en_negociacion', label: 'En Negociación' },
  { id: 'reservada', label: 'Reservada' },
  { id: 'vendida', label: 'Vendida' },
  { id: 'alquilada', label: 'Alquilada' },
];

// Sugerencias rápidas de características según el tipo de inmueble
const LAND_FEATURE_SUGGESTIONS = [
  'Frente a Parque',
  'Esquina',
  'Frontera Exterior',
  'Av. Principal',
  'Cerca al Pórtico',
  'Frente a Área Verde',
  'Calle Secundaria',
  'Cerca al Club House',
  'Zona Comercial',
];

const BUILDING_FEATURE_SUGGESTIONS = [
  'Flat',
  'Dúplex',
  'Triplex',
  'Vista Exterior (Calle)',
  'Vista Interior',
  'Piso 1 con Terraza/Patio',
  'Piso Alto con Balcón',
  'Frente a Ascensor',
  'Penthouse con Terraza',
  'Vista Panorámica',
];

export const PropertyModal: React.FC<PropertyModalProps> = ({
  isOpen,
  onClose,
  propertyToEdit,
}) => {
  const { addProperty, updateProperty, addNotification, agents, projects, contacts } = useCRM();
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const [formData, setFormData] = useState({
    code: '',
    title: '',
    projectId: '',
    projectName: '',
    portfolioType: 'propio' as 'propio' | 'corretaje' | 'desarrollador',
    ownerContactId: '',
    ownerName: '',
    ownerPhone: '',
    exclusivityType: 'no_exclusivo' as 'exclusivo' | 'no_exclusivo',
    exclusivityUntil: '',
    unitFeature: '',
    description: '',
    type: 'terreno' as PropertyType,
    operation: 'venta' as PropertyOperation,
    price: '' as string | number,
    currency: 'PEN' as 'USD' | 'EUR' | 'MXN' | 'PEN',
    areaTotal: '' as string | number,
    areaBuilt: '' as string | number,
    bedrooms: '' as string | number,
    bathrooms: '' as string | number,
    parkingSpots: '' as string | number,
    address: '',
    zone: '',
    city: 'Arequipa',
    status: 'disponible' as PropertyStatus,
    agentId: '',
    commissionPct: 4.0,
    isPublic: true,
    featured: false,
    images: [] as string[],
    notes: '',
  });

  const isLand = formData.type === 'terreno';

  useEffect(() => {
    if (propertyToEdit) {
      setFormData({
        code: propertyToEdit.code || '',
        title: propertyToEdit.title || '',
        projectId: propertyToEdit.projectId || '',
        projectName: propertyToEdit.projectName || '',
        portfolioType: propertyToEdit.portfolioType || (propertyToEdit.projectId ? 'desarrollador' : 'corretaje'),
        ownerContactId: propertyToEdit.ownerContactId || '',
        ownerName: propertyToEdit.ownerName || '',
        ownerPhone: propertyToEdit.ownerPhone || '',
        exclusivityType: propertyToEdit.exclusivityType || 'no_exclusivo',
        exclusivityUntil: propertyToEdit.exclusivityUntil || '',
        unitFeature: propertyToEdit.unitFeature || (propertyToEdit.features && propertyToEdit.features[0]) || '',
        description: propertyToEdit.description || '',
        type: propertyToEdit.type || 'terreno',
        operation: propertyToEdit.operation || 'venta',
        price: propertyToEdit.price || '',
        currency: propertyToEdit.currency || 'PEN',
        areaTotal: propertyToEdit.areaTotal || '',
        areaBuilt: propertyToEdit.areaBuilt || '',
        bedrooms: propertyToEdit.bedrooms || '',
        bathrooms: propertyToEdit.bathrooms || '',
        parkingSpots: propertyToEdit.parkingSpots || '',
        address: propertyToEdit.address || '',
        zone: propertyToEdit.zone || '',
        city: propertyToEdit.city || 'Arequipa',
        status: propertyToEdit.status || 'disponible',
        agentId: propertyToEdit.agentId || '',
        commissionPct: propertyToEdit.commissionPct ?? 4.0,
        isPublic: propertyToEdit.isPublic !== false,
        featured: Boolean(propertyToEdit.featured),
        images: Array.isArray(propertyToEdit.images) ? propertyToEdit.images.slice(0, MAX_PROPERTY_IMAGES) : [],
        notes: propertyToEdit.notes || '',
      });
    } else {
      const codeNumber = Math.floor(100 + Math.random() * 900);
      const defaultProj = projects[0];
      setFormData({
        code: `UND-${new Date().getFullYear()}-${codeNumber}`,
        title: '',
        projectId: defaultProj?.id || '',
        projectName: defaultProj?.name || '',
        portfolioType: defaultProj ? (defaultProj.portfolioType || 'desarrollador') : 'corretaje',
        ownerContactId: '',
        ownerName: '',
        ownerPhone: '',
        exclusivityType: 'no_exclusivo',
        exclusivityUntil: '',
        unitFeature: '',
        description: '',
        type: 'terreno',
        operation: 'venta',
        price: '',
        currency: 'PEN',
        areaTotal: '',
        areaBuilt: '',
        bedrooms: '',
        bathrooms: '',
        parkingSpots: '',
        address: '',
        zone: '',
        city: 'Arequipa',
        status: 'disponible',
        agentId: '',
        commissionPct: defaultProj?.commissionPct ?? 4.0,
        isPublic: true,
        featured: false,
        images: [],
        notes: '',
      });
    }
  }, [propertyToEdit, isOpen, agents, projects]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const remainingSlots = MAX_PROPERTY_IMAGES - formData.images.length;
    if (remainingSlots <= 0) {
      addNotification('Límite alcanzado', `Solo se permiten hasta ${MAX_PROPERTY_IMAGES} imágenes por propiedad.`, 'warning');
      e.target.value = '';
      return;
    }

    const filesToProcess = Array.from(files).slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      addNotification('Máximo 4 imágenes', `Se cargaron las primeras ${remainingSlots} fotos para respetar el límite de ${MAX_PROPERTY_IMAGES}.`, 'info');
    }

    filesToProcess.forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxDim = 1200;
          let width = img.width;
          let height = img.height;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);

          setFormData((prev) => {
            if (prev.images.length >= MAX_PROPERTY_IMAGES) return prev;
            return { ...prev, images: [...prev.images, compressed].slice(0, MAX_PROPERTY_IMAGES) };
          });
        };
        img.src = String(ev.target?.result || '');
      };
      reader.readAsDataURL(file);
    });

    e.target.value = '';
  };

  const handleRemoveImage = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index),
    }));
  };

  const handleSetCoverImage = (index: number) => {
    if (index === 0) return;
    setFormData((prev) => {
      const next = [...prev.images];
      const [chosen] = next.splice(index, 1);
      next.unshift(chosen);
      return { ...prev, images: next };
    });
  };

  const handleProjectSelect = (projId: string) => {
    const selected = projects.find(p => p.id === projId);
    setFormData(prev => ({
      ...prev,
      projectId: projId,
      projectName: selected ? selected.name : '',
      currency: (selected?.currency as any) || prev.currency,
      portfolioType: selected ? (selected.portfolioType || 'desarrollador') : 'corretaje',
      commissionPct: selected && selected.commissionPct ? Number(selected.commissionPct) : prev.commissionPct,
    }));
  };

  const handleSelectFeatureChip = (chip: string) => {
    setFormData(prev => {
      if (!prev.unitFeature.trim()) {
        return { ...prev, unitFeature: chip };
      }
      if (prev.unitFeature.includes(chip)) {
        const cleaned = prev.unitFeature
          .split(',')
          .map(s => s.trim())
          .filter(s => s !== chip)
          .join(', ');
        return { ...prev, unitFeature: cleaned };
      }
      return { ...prev, unitFeature: `${prev.unitFeature}, ${chip}` };
    });
  };

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!formData.title.trim()) {
      setErrorMsg('Por favor completa el nombre o identificador de la unidad (ej. Lote 14 Mz B).');
      return;
    }

    try {
      setIsSubmitting(true);
      const payload: Partial<Property> = {
        ...formData,
        price: formData.price === '' ? 0 : Number(formData.price.toString().replace(/,/g, '')),
        areaTotal: formData.areaTotal === '' ? 0 : Number(formData.areaTotal),
        areaBuilt: formData.areaBuilt === '' ? 0 : Number(formData.areaBuilt),
        bedrooms: formData.bedrooms === '' ? 0 : Number(formData.bedrooms),
        bathrooms: formData.bathrooms === '' ? 0 : Number(formData.bathrooms),
        parkingSpots: formData.parkingSpots === '' ? 0 : Number(formData.parkingSpots),
        commissionPct: Number(formData.commissionPct) || 0,
        agentId: (formData.agentId || null) as any,
        isPublic: Boolean(formData.isPublic),
        featured: Boolean(formData.featured),
        images: formData.images.slice(0, MAX_PROPERTY_IMAGES),
        features: formData.unitFeature ? formData.unitFeature.split(',').map(s => s.trim()).filter(Boolean) : [],
      };

      if (propertyToEdit) {
        await updateProperty(propertyToEdit.id, payload);
        addNotification('Unidad Actualizada', `Se guardaron los cambios de "${payload.title}".`, 'success');
      } else {
        await addProperty(payload as Omit<Property, 'id' | 'createdAt'>);
        addNotification('Unidad Registrada', `La unidad "${payload.title}" fue registrada con éxito.`, 'success');
      }
      onClose();
    } catch (err: any) {
      console.error('Error al guardar unidad:', err);
      setErrorMsg(err.message || 'Error al guardar los cambios de la unidad');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentSuggestions = isLand ? LAND_FEATURE_SUGGESTIONS : BUILDING_FEATURE_SUGGESTIONS;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={propertyToEdit ? 'Editar Unidad Inmobiliaria' : 'Registrar Nueva Unidad (Inventario)'}
      subtitle="Gestiona el lote, departamento o inmueble individual para el CRM y contratos"
      maxWidth="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 text-xs font-sans">
        {errorMsg && (
          <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded-xl text-xs border border-rose-200 dark:border-rose-800">
            {errorMsg}
          </div>
        )}

        {/* Visibilidad en Portal Público y Destacado */}
        <div className="p-2.5 bg-blue-50/70 dark:bg-slate-800/70 rounded-xl border border-blue-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.isPublic}
              onChange={(e) => setFormData({ ...formData, isPublic: e.target.checked })}
              className="w-4 h-4 rounded text-[#1154FF] cursor-pointer"
            />
            <Globe className="w-3.5 h-3.5 text-[#1154FF]" />
            <span>Activa / Visible en Portal Público</span>
          </label>

          <label className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-400 cursor-pointer">
            <input
              type="checkbox"
              checked={formData.featured}
              onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
              className="w-4 h-4 rounded text-amber-500 cursor-pointer"
            />
            <Star className="w-3.5 h-3.5" />
            <span>Destacada en Portada</span>
          </label>
        </div>

        {/* Galería de Imágenes (Máximo 4 imágenes) */}
        <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#1154FF]" />
                <span>Fotografías de la Propiedad ({formData.images.length} / {MAX_PROPERTY_IMAGES})</span>
              </span>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                {formData.isPublic
                  ? 'Estas imágenes se mostrarán en el portal público (máx. 4 fotos).'
                  : 'Oculta en el portal público: activa "Visible en Portal Público" para publicarlas.'}
              </p>
            </div>

            <div>
              <input
                ref={imageInputRef}
                type="file"
                multiple
                accept="image/png, image/jpeg, image/webp"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                disabled={formData.images.length >= MAX_PROPERTY_IMAGES}
                onClick={() => imageInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-[#1154FF] hover:bg-[#0c43cc] disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{formData.images.length >= MAX_PROPERTY_IMAGES ? 'Límite 4/4' : 'Subir Fotos'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {formData.images.map((imgUrl, idx) => (
              <div
                key={idx}
                className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900 group"
              >
                <img src={imgUrl} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
                {idx === 0 && (
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#1154FF] text-white text-[9px] font-bold">
                    Portada
                  </span>
                )}
                <div className="absolute top-1 right-1 flex items-center gap-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  {idx !== 0 && (
                    <button
                      type="button"
                      onClick={() => handleSetCoverImage(idx)}
                      className="p-1 rounded-md bg-black/70 hover:bg-amber-500 text-white cursor-pointer"
                      title="Establecer como portada"
                    >
                      <Star className="w-3 h-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(idx)}
                    className="p-1 rounded-md bg-black/70 hover:bg-rose-600 text-white cursor-pointer"
                    title="Eliminar foto"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}

            {Array.from({ length: Math.max(0, MAX_PROPERTY_IMAGES - formData.images.length) }).map((_, emptyIdx) => (
              <button
                key={`empty-${emptyIdx}`}
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="aspect-[4/3] rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#1154FF] flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-[#1154FF] transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span className="text-[10px] font-medium">Foto {formData.images.length + emptyIdx + 1}</span>
              </button>
            ))}
          </div>
        </div>
        
        {/* Selector de Proyecto Perteneciente + Línea de Negocio */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#1154FF]" />
              <span>Proyecto / Desarrollo Perteneciente</span>
            </label>
            <select
              value={formData.projectId}
              onChange={(e) => handleProjectSelect(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100 font-semibold"
            >
              <option value="">(Ninguno - Propiedad Independiente)</option>
              {projects.map((proj) => (
                <option key={proj.id} value={proj.id}>
                  {proj.name} ({proj.developer || 'Desarrollo'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Línea de Negocio / Cartera
            </label>
            <select
              value={formData.portfolioType}
              onChange={(e) => setFormData({ ...formData, portfolioType: e.target.value as any })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100 font-semibold"
            >
              <option value="propio">Propio (Inmobiliaria)</option>
              <option value="corretaje">Corretaje Independiente (3% - 5%)</option>
              <option value="desarrollador">Desarrollador Tercero</option>
            </select>
          </div>
        </div>

        {/* Ubicación directa (solo cuando es Propiedad Independiente) */}
        {!formData.projectId && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80">
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-rose-500" />
                <span>Dirección</span>
              </label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Av. / Calle / Urb."
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-[#1154FF]"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Distrito / Zona
              </label>
              <input
                type="text"
                value={formData.zone}
                onChange={(e) => setFormData({ ...formData, zone: e.target.value })}
                placeholder="Ej. Cayma, Yanahuara, Cerro Colorado"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-[#1154FF]"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Ciudad
              </label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                placeholder="Arequipa"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none focus:border-[#1154FF]"
              />
            </div>
          </div>
        )}

        {/* Código y Nombre/Identificador */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Código de Unidad *
            </label>
            <input
              type="text"
              required
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              placeholder="Ej. LOTE-14B"
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Identificador / Título *
            </label>
            <input
              type="text"
              required
              placeholder="Ej. Lote 08, Mz B"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100 font-semibold"
            />
          </div>
        </div>

        {/* Campo de Características / Atributo Clave para Identificación Rápida */}
        <div className="p-3 rounded-2xl bg-blue-50/60 dark:bg-[#1E2333]/40 border border-blue-100 dark:border-blue-900/30 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#1154FF] dark:text-[#38BDF8]" />
              <span>Características & Ubicación Específica de la Unidad</span>
            </label>
            <span className="text-[10px] text-slate-400">
              {isLand ? 'Para Lotes de Proyecto' : 'Para Departamentos / Casas'}
            </span>
          </div>

          <input
            type="text"
            placeholder={isLand ? 'Ej. Frente a Parque, Esquina, Frontera Exterior...' : 'Ej. Flat, Dúplex, Vista Exterior a Calle, Piso 1 con Jardín...'}
            value={formData.unitFeature}
            onChange={(e) => setFormData({ ...formData, unitFeature: e.target.value })}
            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-[#12151E] border border-blue-200 dark:border-blue-800/60 focus:border-[#1154FF] outline-none text-slate-900 dark:text-white"
          />

          {/* Chips de selección rápida de 1 clic */}
          <div className="space-y-1">
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              Selección rápida de 1 clic:
            </span>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {currentSuggestions.map((chip, idx) => {
                const isSelected = formData.unitFeature.includes(chip);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectFeatureChip(chip)}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1154FF] text-white shadow-xs scale-102'
                        : 'bg-white dark:bg-[#12151E] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-[#1154FF]'
                    }`}
                  >
                    {isSelected ? '✓ ' : '+ '}{chip}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Tipo, Operación y Estado */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tipo
            </label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value as PropertyType })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100"
            >
              {PROPERTY_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Operación
            </label>
            <select
              value={formData.operation}
              onChange={(e) => setFormData({ ...formData, operation: e.target.value as PropertyOperation })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100"
            >
              {PROPERTY_OPERATIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Estado Comercial
            </label>
            <select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as PropertyStatus })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100 font-semibold"
            >
              {PROPERTY_STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Precio, Moneda y Área */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Precio de Venta *
            </label>
            <input
              type="number"
              required
              min={0}
              placeholder="Ej. 18500"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100 font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Moneda
            </label>
            <select
              value={formData.currency}
              onChange={(e) => setFormData({ ...formData, currency: e.target.value as any })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100"
            >
              <option value="PEN">Soles (S/)</option>
              <option value="USD">Dólares (USD $)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Área Total (m²) *
            </label>
            <input
              type="number"
              required
              min={0}
              placeholder="Ej. 120"
              value={formData.areaTotal}
              onChange={(e) => setFormData({ ...formData, areaTotal: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100 font-bold"
            />
          </div>
        </div>

        {/* Habitaciones / Baños si no es terreno */}
        {!isLand && (
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Habitaciones
              </label>
              <input
                type="number"
                min={0}
                value={formData.bedrooms}
                onChange={(e) => setFormData({ ...formData, bedrooms: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Baños
              </label>
              <input
                type="number"
                min={0}
                value={formData.bathrooms}
                onChange={(e) => setFormData({ ...formData, bathrooms: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Cocheras
              </label>
              <input
                type="number"
                min={0}
                value={formData.parkingSpots}
                onChange={(e) => setFormData({ ...formData, parkingSpots: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        )}

        {/* Asesor Responsable y Comisión */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
              <UserCheck className="w-3.5 h-3.5 text-[#1154FF]" />
              <span>Asesor Asignado</span>
            </label>
            <select
              value={formData.agentId}
              onChange={(e) => setFormData({ ...formData, agentId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100"
            >
              <option value="">Todos los asesores habilitados</option>
              {agents
                .filter((ag) => ag.active !== false)
                .map((ag) => (
                  <option key={ag.id} value={ag.id}>
                    {ag.name} ({ag.role})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Comisión de Venta (%)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={formData.commissionPct}
                onChange={(e) => setFormData({ ...formData, commissionPct: parseFloat(e.target.value) || 0 })}
                className="w-20 px-2.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100 font-bold"
              />
              {[3, 3.5, 4, 5].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setFormData({ ...formData, commissionPct: pct })}
                  className={`px-2 py-1.5 rounded-lg text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                    Number(formData.commissionPct) === pct
                      ? 'bg-[#004aad] text-white border-[#004aad]'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Ficha de Propietario y Exclusividad (Corretaje) */}
        {formData.portfolioType === 'corretaje' && (
          <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                Ficha de Corretaje — Propietario y Exclusividad
              </span>
              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                Comisión: {formData.commissionPct}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Vincular Contacto (Opcional)
                </label>
                <select
                  value={formData.ownerContactId}
                  onChange={(e) => {
                    const cId = e.target.value;
                    const found = (contacts || []).find((c) => c.id === cId);
                    setFormData((prev) => ({
                      ...prev,
                      ownerContactId: cId,
                      ownerName: found ? found.name : prev.ownerName,
                      ownerPhone: found ? (found.phone || prev.ownerPhone) : prev.ownerPhone,
                    }));
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                >
                  <option value="">-- Seleccionar contacto --</option>
                  {(contacts || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nombre del Propietario
                </label>
                <input
                  type="text"
                  value={formData.ownerName}
                  onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                  placeholder="Ej. Sr. Juan Pérez"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Teléfono del Propietario
                </label>
                <input
                  type="text"
                  value={formData.ownerPhone}
                  onChange={(e) => setFormData({ ...formData, ownerPhone: e.target.value })}
                  placeholder="+51 999 888 777"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tipo de Contrato de Corretaje
                </label>
                <select
                  value={formData.exclusivityType}
                  onChange={(e) => setFormData({ ...formData, exclusivityType: e.target.value as any })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold outline-none"
                >
                  <option value="exclusivo">Exclusivo</option>
                  <option value="no_exclusivo">No Exclusivo</option>
                </select>
              </div>

              <div>
                <label className="block text-[10.5px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Vigencia del Contrato Hasta
                </label>
                <input
                  type="date"
                  value={formData.exclusivityUntil}
                  onChange={(e) => setFormData({ ...formData, exclusivityUntil: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {/* Notas Internas */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Notas Internas (CRM)
          </label>
          <textarea
            rows={2}
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            placeholder="Información adicional del lote, colindancias, número de partida electrónica..."
            className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 focus:border-[#1154FF] outline-none text-slate-900 dark:text-slate-100"
          />
        </div>

        {/* Footer con Botones */}
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-[#1154FF] hover:bg-[#0043D6] text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all cursor-pointer"
          >
            {propertyToEdit ? 'Guardar Cambios' : 'Registrar Unidad'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
