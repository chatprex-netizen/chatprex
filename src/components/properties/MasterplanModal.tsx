import React, { useState, useEffect, useRef } from 'react';
import { X, Map as MapIcon, Upload, Save, Trash2, Loader2, CheckCircle2 } from 'lucide-react';
import { Project, Property } from '../../types';
import { apiClient } from '../../lib/api-client';
import { useCRM } from '../../context/CRMContext';

interface MasterplanModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project | null;
}

export const MasterplanModal: React.FC<MasterplanModalProps> = ({
  isOpen,
  onClose,
  project,
}) => {
  const { properties, updateProject, fetchProperties, addNotification } = useCRM();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const imgContainerRef = useRef<HTMLDivElement | null>(null);

  const [masterplanUrl, setMasterplanUrl] = useState('');
  const [pins, setPins] = useState<Record<string, { mapX: number; mapY: number }>>({});
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const projectUnits: Property[] = (properties || []).filter(
    (p) =>
      p &&
      project &&
      (p.projectId === project.id ||
        (p.projectName && p.projectName.toLowerCase() === project.name.toLowerCase()))
  );

  useEffect(() => {
    if (!isOpen || !project) return;
    setMasterplanUrl(project.masterplanUrl || '');
    const initialPins: Record<string, { mapX: number; mapY: number }> = {};
    projectUnits.forEach((u) => {
      if (u.mapX !== null && u.mapX !== undefined && u.mapY !== null && u.mapY !== undefined) {
        initialPins[u.id] = { mapX: Number(u.mapX), mapY: Number(u.mapY) };
      }
    });
    setPins(initialPins);
    setSelectedUnitId(projectUnits[0]?.id || '');
  }, [isOpen, project?.id]);

  if (!isOpen || !project) return null;

  const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1600;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, w, h);
        setMasterplanUrl(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(ev.target?.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!selectedUnitId || !imgContainerRef.current) return;
    const rect = imgContainerRef.current.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 10000) / 100;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 10000) / 100;
    const clampedX = Math.min(Math.max(x, 1), 99);
    const clampedY = Math.min(Math.max(y, 1), 99);

    setPins((prev) => ({
      ...prev,
      [selectedUnitId]: { mapX: clampedX, mapY: clampedY },
    }));
  };

  const handleRemovePin = (unitId: string) => {
    setPins((prev) => {
      const next = { ...prev };
      delete next[unitId];
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const pinPayload = projectUnits.map((u) => ({
        propertyId: u.id,
        mapX: pins[u.id]?.mapX ?? null,
        mapY: pins[u.id]?.mapY ?? null,
      }));
      await apiClient.put(`/projects/${project.id}/masterplan`, {
        masterplanUrl,
        pins: pinPayload,
      });
      await updateProject(project.id, { masterplanUrl });
      await fetchProperties(1, '', '', 50);
      addNotification(
        'Plano Interactivo Guardado',
        `Se guardó el plano y ${Object.keys(pins).length} lotes ubicados en "${project.name}".`,
        'success'
      );
      onClose();
    } catch (err: any) {
      addNotification('Error', err?.message || 'No se pudo guardar el plano interactivo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const pinColor = (status?: string) => {
    const s = (status || 'disponible').toLowerCase();
    if (s === 'vendida') return 'bg-rose-500 border-white text-white';
    if (s === 'reservada' || s === 'en_negociacion') return 'bg-amber-500 border-white text-white';
    return 'bg-emerald-500 border-white text-white';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fade-in font-sans">
      <div className="w-full max-w-5xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#004aad] dark:text-[#38BDF8]">
              <MapIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Plano / Lotizador Interactivo — {project.name}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Sube el plano del proyecto, selecciona un lote a la derecha y haz clic sobre el plano para ubicar su pin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          {/* Izquierda: Plano interactivo */}
          <div className="lg:col-span-2 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[10.5px] font-semibold">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Disponible</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Separado</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Vendido</span>
              </div>

              <div className="flex items-center gap-2">
                <input ref={fileRef} type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{masterplanUrl ? 'Cambiar Plano' : 'Subir Imagen del Plano'}</span>
                </button>
              </div>
            </div>

            {masterplanUrl ? (
              <div
                ref={imgContainerRef}
                onClick={handleMapClick}
                className="relative w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 cursor-crosshair select-none"
              >
                <img src={masterplanUrl} alt="Plano del proyecto" className="w-full h-auto block max-h-[520px] object-contain mx-auto" />
                {projectUnits.map((u) => {
                  const pos = pins[u.id];
                  if (!pos) return null;
                  const isSel = u.id === selectedUnitId;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedUnitId(u.id);
                      }}
                      style={{ left: `${pos.mapX}%`, top: `${pos.mapY}%` }}
                      title={`${u.title} (${u.areaTotal || '-'} m² · ${u.currency === 'USD' ? 'USD' : 'S/'} ${Number(u.price || 0).toLocaleString('en-US')})`}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-full border-2 text-[9.5px] font-bold shadow-md transition-transform cursor-pointer ${pinColor(u.status)} ${
                        isSel ? 'scale-125 ring-2 ring-[#004aad] z-20' : 'hover:scale-110 z-10'
                      }`}
                    >
                      {u.code || u.title.slice(0, 6)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="h-80 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-center p-6 text-slate-400 gap-2">
                <MapIcon className="w-10 h-10 text-slate-300" />
                <p className="font-semibold text-slate-600 dark:text-slate-300">Sube la imagen del plano de lotización</p>
                <p className="text-[11px] max-w-sm">
                  Luego podrás hacer clic sobre cada manzana/lote para ubicar pines interactivos visibles en el CRM y en el portal público.
                </p>
              </div>
            )}
          </div>

          {/* Derecha: Lista de unidades para ubicar */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col overflow-hidden max-h-[540px]">
            <div className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
              <span>Unidades ({projectUnits.length})</span>
              <span className="text-[10.5px] text-emerald-600 dark:text-emerald-400">
                {Object.keys(pins).length} ubicadas
              </span>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {projectUnits.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-[11px]">
                  Este proyecto aún no tiene unidades cargadas. Usa "Cargar lotes" primero.
                </div>
              ) : (
                projectUnits.map((u) => {
                  const hasPin = Boolean(pins[u.id]);
                  const isSel = u.id === selectedUnitId;
                  return (
                    <div
                      key={u.id}
                      onClick={() => setSelectedUnitId(u.id)}
                      className={`px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSel ? 'bg-blue-50 dark:bg-blue-950/50' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-white truncate">{u.title}</div>
                        <div className="text-[10px] text-slate-500">
                          {u.areaTotal || 0} m² · {u.currency === 'USD' ? 'USD' : 'S/'} {Number(u.price || 0).toLocaleString('en-US')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {hasPin ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemovePin(u.id);
                              }}
                              className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                              title="Quitar pin"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        ) : (
                          <span className="text-[9.5px] text-slate-400">Sin pin</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 rounded-xl bg-[#004aad] hover:bg-[#003b8a] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Guardar Plano Interactivo</span>
          </button>
        </div>
      </div>
    </div>
  );
};
