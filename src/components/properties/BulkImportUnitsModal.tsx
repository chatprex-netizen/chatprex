import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { apiClient } from '../../lib/api-client';

export const FIXED_TEMPLATE_HEADERS = [
  'codigo',
  'titulo',
  'tipo',
  'operacion',
  'moneda',
  'precio',
  'area_total_m2',
  'area_construida_m2',
  'dormitorios',
  'banos',
  'estacionamientos',
  'estado',
  'caracteristica',
  'comision_pct',
  'descripcion',
] as const;

const ALLOWED_TYPES = new Set([
  'terreno',
  'departamento',
  'casa',
  'penthouse',
  'oficina',
  'local_comercial',
]);

const ALLOWED_OPERATIONS = new Set(['venta', 'preventa', 'alquiler']);
const ALLOWED_STATUSES = new Set([
  'disponible',
  'en_negociacion',
  'reservada',
  'vendida',
  'alquilada',
]);

interface ParsedUnitRow {
  rowNumber: number;
  code: string;
  title: string;
  type: string;
  operation: string;
  currency: 'PEN' | 'USD';
  price: number;
  areaTotal: number;
  areaBuilt: number;
  bedrooms: number;
  bathrooms: number;
  parkingSpots: number;
  status: string;
  unitFeature: string;
  commissionPct: number;
  description: string;
  errors: string[];
}

interface BulkImportUnitsModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultProjectId?: string;
  onSuccess?: () => void;
}

/** Parser CSV robusto que respeta comillas y autodetecta delimitador (, o ;) */
function parseCSVText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstLine = text.split('\n').find((l) => l.trim().length > 0) || '';
  const semicolonCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semicolonCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentVal = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentVal += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentVal += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentVal.trim());
        currentVal = '';
      } else if (ch === '\n') {
        currentRow.push(currentVal.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentVal = '';
      } else {
        currentVal += ch;
      }
    }
  }

  currentRow.push(currentVal.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_')
    .trim();
}

export const BulkImportUnitsModal: React.FC<BulkImportUnitsModalProps> = ({
  isOpen,
  onClose,
  defaultProjectId = 'independent',
  onSuccess,
}) => {
  const { projects, fetchProperties, addNotification } = useCRM();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedProjectId, setSelectedProjectId] = useState<string>(defaultProjectId);
  const [portfolioType, setPortfolioType] = useState<'propio' | 'corretaje' | 'desarrollador'>(
    defaultProjectId !== 'independent' ? 'desarrollador' : 'corretaje'
  );
  const [fileName, setFileName] = useState<string>('');
  const [headerError, setHeaderError] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedUnitRow[]>([]);
  const [showOnlyErrors, setShowOnlyErrors] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedProjectId(defaultProjectId);
      setPortfolioType(defaultProjectId !== 'independent' ? 'desarrollador' : 'corretaje');
    }
  }, [isOpen, defaultProjectId]);

  if (!isOpen) return null;

  const validRows = parsedRows.filter((r) => r.errors.length === 0);
  const errorRows = parsedRows.filter((r) => r.errors.length > 0);
  const displayedRows = showOnlyErrors ? errorRows : parsedRows;

  const handleDownloadTemplate = () => {
    const selectedProj = projects.find((p) => p.id === selectedProjectId);
    const defaultCurr = selectedProj?.currency || 'PEN';
    const defaultType = selectedProj?.type && ALLOWED_TYPES.has(String(selectedProj.type)) ? selectedProj.type : 'terreno';

    const exampleRows = [
      [
        'MZ-A-L01',
        'Mz. A - Lote 01',
        defaultType,
        'venta',
        defaultCurr,
        '85000',
        '160',
        '0',
        '0',
        '0',
        '0',
        'disponible',
        'Esquina frente a parque',
        '4',
        'Lote plano con servicios completos',
      ],
      [
        'MZ-A-L02',
        'Mz. A - Lote 02',
        defaultType,
        'preventa',
        defaultCurr,
        '79500',
        '150',
        '0',
        '0',
        '0',
        '0',
        'disponible',
        'Calle principal',
        '4',
        'Financiamiento directo disponible',
      ],
    ];

    const csvLines = [
      FIXED_TEMPLATE_HEADERS.join(','),
      ...exampleRows.map((row) =>
        row.map((val) => `"${String(val).replace(/"/g, '""')}"`).join(',')
      ),
    ];

    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const slug = selectedProj
      ? selectedProj.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')
      : 'unidades';
    link.download = `plantilla_carga_${slug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleClearFile = () => {
    setFileName('');
    setHeaderError('');
    setParsedRows([]);
    setShowOnlyErrors(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setHeaderError('');
    setParsedRows([]);

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const matrix = parseCSVText(text);

      if (matrix.length < 2) {
        setHeaderError('El archivo está vacío o solo contiene encabezados. Agrega al menos una fila de datos.');
        return;
      }

      const rawHeaders = matrix[0].map(normalizeHeader);
      const missingHeaders = FIXED_TEMPLATE_HEADERS.filter((req) => !rawHeaders.includes(req));

      if (missingHeaders.length > 0) {
        setHeaderError(
          `La plantilla no coincide con los campos fijos requeridos. Faltan columnas: ${missingHeaders.join(', ')}. Descarga la plantilla oficial e intenta nuevamente.`
        );
        return;
      }

      const idxMap: Record<string, number> = {};
      rawHeaders.forEach((h, idx) => {
        idxMap[h] = idx;
      });

      const dataRows = matrix.slice(1);
      if (dataRows.length > 500) {
        setHeaderError(`El archivo contiene ${dataRows.length} filas. El máximo permitido por carga es 500 unidades.`);
        return;
      }

      const seenCodes = new Set<string>();
      const validated: ParsedUnitRow[] = dataRows.map((cols, i) => {
        const get = (colName: string) => (cols[idxMap[colName]] || '').trim();
        const errors: string[] = [];

        const code = get('codigo');
        const title = get('titulo');
        const rawType = get('tipo').toLowerCase();
        const rawOp = get('operacion').toLowerCase();
        const rawCurr = get('moneda').toUpperCase();
        const rawPrice = get('precio').replace(/,/g, '');
        const rawAreaTotal = get('area_total_m2').replace(/,/g, '');
        const rawAreaBuilt = get('area_construida_m2').replace(/,/g, '');
        const rawBeds = get('dormitorios');
        const rawBaths = get('banos');
        const rawPark = get('estacionamientos');
        const rawStatus = get('estado').toLowerCase() || 'disponible';
        const unitFeature = get('caracteristica');
        const rawComm = get('comision_pct').replace(/%/g, '').replace(/,/g, '');
        const description = get('descripcion');

        if (!title) errors.push('Falta título/identificador');

        if (code) {
          const codeKey = code.toLowerCase();
          if (seenCodes.has(codeKey)) {
            errors.push(`Código duplicado (${code})`);
          }
          seenCodes.add(codeKey);
        }

        if (!ALLOWED_TYPES.has(rawType)) {
          errors.push(`Tipo inválido ("${rawType || 'vacío'}")`);
        }

        if (!ALLOWED_OPERATIONS.has(rawOp)) {
          errors.push(`Operación inválida ("${rawOp || 'vacío'}")`);
        }

        let currency: 'PEN' | 'USD' = 'PEN';
        if (rawCurr === 'PEN' || rawCurr === 'S/' || rawCurr === 'SOLES') {
          currency = 'PEN';
        } else if (rawCurr === 'USD' || rawCurr === '$' || rawCurr === 'DOLARES') {
          currency = 'USD';
        } else {
          errors.push(`Moneda inválida ("${rawCurr || 'vacío'}"), use PEN o USD`);
        }

        const price = Number(rawPrice);
        if (rawPrice === '' || Number.isNaN(price) || price < 0) {
          errors.push('Precio inválido');
        }

        const areaTotal = Number(rawAreaTotal);
        if (rawAreaTotal === '' || Number.isNaN(areaTotal) || areaTotal <= 0) {
          errors.push('Área total inválida (> 0)');
        }

        const areaBuilt = rawAreaBuilt ? Number(rawAreaBuilt) : 0;
        if (rawAreaBuilt && (Number.isNaN(areaBuilt) || areaBuilt < 0)) {
          errors.push('Área construida inválida');
        }

        if (!ALLOWED_STATUSES.has(rawStatus)) {
          errors.push(`Estado inválido ("${rawStatus}")`);
        }

        const commissionPct = rawComm ? Number(rawComm) : 0;
        if (rawComm && (Number.isNaN(commissionPct) || commissionPct < 0 || commissionPct > 100)) {
          errors.push('Comisión % inválida (0-100)');
        }

        return {
          rowNumber: i + 2,
          code,
          title,
          type: rawType,
          operation: rawOp,
          currency,
          price: Number.isNaN(price) ? 0 : price,
          areaTotal: Number.isNaN(areaTotal) ? 0 : areaTotal,
          areaBuilt: Number.isNaN(areaBuilt) ? 0 : areaBuilt,
          bedrooms: parseInt(rawBeds, 10) || 0,
          bathrooms: parseInt(rawBaths, 10) || 0,
          parkingSpots: parseInt(rawPark, 10) || 0,
          status: rawStatus,
          unitFeature,
          commissionPct: Number.isNaN(commissionPct) ? 0 : commissionPct,
          description,
          errors,
        };
      });

      setParsedRows(validated);
    };

    reader.readAsText(file, 'UTF-8');
  };

  const handleConfirmImport = async () => {
    if (parsedRows.length === 0 || errorRows.length > 0) return;

    setIsImporting(true);
    try {
      const payload = {
        projectId: selectedProjectId === 'independent' ? null : selectedProjectId,
        portfolioType,
        units: validRows.map(({ rowNumber: _rn, errors: _err, ...rest }) => rest),
      };

      const res = await apiClient.post<{ imported: number; message: string }>('/properties/bulk', payload);
      await fetchProperties(1, '', '', 50);
      addNotification(
        'Carga Masiva Exitosa',
        res?.message || `Se importaron ${validRows.length} unidades correctamente.`,
        'success'
      );
      handleClearFile();
      onSuccess?.();
      onClose();
    } catch (err: any) {
      addNotification(
        'Error en Carga Masiva',
        err?.message || 'No se pudieron importar las unidades. Revisa los datos e intenta nuevamente.',
        'error'
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm animate-fade-in font-sans">
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#004aad] dark:text-[#38BDF8]">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Carga Masiva de Unidades / Lotes
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Usa la plantilla con campos fijos para importar hasta 500 unidades sin errores.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* Paso 1: Destino y Modalidad */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                1. Proyecto Destino
              </label>
              <div className="relative">
                <Building2 className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <select
                  value={selectedProjectId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedProjectId(val);
                    if (val === 'independent') {
                      setPortfolioType('corretaje');
                    } else {
                      setPortfolioType('desarrollador');
                    }
                  }}
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold outline-none focus:border-[#004aad]"
                >
                  <option value="independent">🏠 Propiedades Independientes (Sin proyecto)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      🏢 {p.name} {p.developer ? `— ${p.developer}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-[10px] text-slate-500 mt-1">
                {selectedProjectId === 'independent'
                  ? 'Cada fila se mostrará como propiedad independiente en el portal.'
                  : 'Las unidades heredarán ubicación del proyecto y solo aparecerán dentro de su ficha.'}
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                2. Línea de Negocio / Cartera
              </label>
              <select
                value={portfolioType}
                onChange={(e) => setPortfolioType(e.target.value as any)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold outline-none focus:border-[#004aad]"
              >
                <option value="propio">Propio (Inmobiliaria)</option>
                <option value="corretaje">Corretaje Independiente (Comisión 3% - 5%)</option>
                <option value="desarrollador">Desarrollador Tercero (Proyecto)</option>
              </select>
              <p className="text-[10px] text-slate-500 mt-1">
                Permite diferenciar cartera propia, corretaje y desarrolladores terceros.
              </p>
            </div>
          </div>

          {/* Paso 2: Descargar Plantilla Fija + Subir Archivo */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Descargar Plantilla */}
            <div className="p-4 rounded-xl border border-blue-100 dark:border-blue-900/50 bg-blue-50/40 dark:bg-blue-950/20 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#004aad] dark:text-[#38BDF8]">
                  Paso A: Descarga la Plantilla Fija
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-[#004aad] dark:text-[#38BDF8] font-semibold">
                  CSV / Excel
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                No modifiques ni elimines los encabezados de la fila 1. Abre el archivo en Excel, completa tus lotes/unidades y guárdalo en formato <strong>CSV (UTF-8)</strong>.
              </p>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 space-y-0.5 bg-white/70 dark:bg-slate-900/60 p-2 rounded-lg border border-blue-100/80 dark:border-slate-800">
                <div><strong>tipo:</strong> terreno | departamento | casa | penthouse | oficina | local_comercial</div>
                <div><strong>operacion:</strong> venta | preventa | alquiler &nbsp;·&nbsp; <strong>moneda:</strong> PEN | USD</div>
                <div><strong>estado:</strong> disponible | reservada | en_negociacion | vendida | alquilada</div>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="w-full py-2 px-3 rounded-xl bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-[#004aad] dark:text-[#38BDF8] border border-blue-200 dark:border-blue-800 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar Plantilla con Campos Fijos (.csv)</span>
              </button>
            </div>

            {/* Subir Archivo */}
            <div className="p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#004aad] dark:hover:border-[#38BDF8] transition-colors flex flex-col items-center justify-center text-center gap-2.5 bg-slate-50/50 dark:bg-slate-800/30">
              <div className="p-2.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  Paso B: Sube tu archivo completado
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Validaremos cada fila antes de guardar en la base de datos.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-[#004aad] hover:bg-[#003b8a] text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  {fileName ? 'Cambiar archivo' : 'Seleccionar archivo CSV'}
                </button>
                {fileName && (
                  <button
                    type="button"
                    onClick={handleClearFile}
                    className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 transition-colors cursor-pointer"
                    title="Quitar archivo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {fileName && (
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate max-w-full">
                  Archivo: <strong>{fileName}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Error de Encabezados */}
          {headerError && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-start gap-2.5 text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <strong className="block mb-0.5">Estructura de plantilla inválida</strong>
                {headerError}
              </div>
            </div>
          )}

          {/* Vista Previa y Validación */}
          {parsedRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px]">
                    Total filas: {parsedRows.length}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Válidas: {validRows.length}
                  </span>
                  {errorRows.length > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-semibold text-[11px] flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Con errores: {errorRows.length}
                    </span>
                  )}
                </div>

                {errorRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowOnlyErrors((v) => !v)}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    {showOnlyErrors ? 'Mostrar todas las filas' : `Ver solo filas con error (${errorRows.length})`}
                  </button>
                )}
              </div>

              {errorRows.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-300">
                  Corrige las filas marcadas en rojo en tu archivo CSV y vuelve a subirlo para garantizar una carga sin errores.
                </div>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="max-h-60 overflow-auto">
                  <table className="w-full text-left text-[11px]">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="py-2 px-2.5">Fila</th>
                        <th className="py-2 px-2.5">Código</th>
                        <th className="py-2 px-2.5">Título / Lote</th>
                        <th className="py-2 px-2.5">Tipo</th>
                        <th className="py-2 px-2.5">Área</th>
                        <th className="py-2 px-2.5">Precio</th>
                        <th className="py-2 px-2.5">Estado</th>
                        <th className="py-2 px-2.5">Validación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {displayedRows.map((row) => {
                        const hasErr = row.errors.length > 0;
                        return (
                          <tr
                            key={row.rowNumber}
                            className={
                              hasErr
                                ? 'bg-rose-50/70 dark:bg-rose-950/20'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }
                          >
                            <td className="py-1.5 px-2.5 text-slate-400 font-mono">{row.rowNumber}</td>
                            <td className="py-1.5 px-2.5 text-slate-600 dark:text-slate-300">{row.code || 'Auto'}</td>
                            <td className="py-1.5 px-2.5 font-semibold text-slate-800 dark:text-white">{row.title || '—'}</td>
                            <td className="py-1.5 px-2.5 text-slate-600 dark:text-slate-300">{row.type || '—'}</td>
                            <td className="py-1.5 px-2.5 whitespace-nowrap">{row.areaTotal} m²</td>
                            <td className="py-1.5 px-2.5 whitespace-nowrap font-semibold">
                              {row.currency === 'PEN' ? 'S/' : 'USD'} {row.price.toLocaleString('en-US')}
                            </td>
                            <td className="py-1.5 px-2.5">{row.status}</td>
                            <td className="py-1.5 px-2.5">
                              {hasErr ? (
                                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                  {row.errors.join(' · ')}
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                                  <CheckCircle2 className="w-3 h-3" /> OK
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500">
            {parsedRows.length > 0 && errorRows.length === 0
              ? `Listo para importar ${validRows.length} unidades en una transacción segura.`
              : 'Sube una plantilla válida para habilitar la importación.'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={isImporting || validRows.length === 0 || errorRows.length > 0}
              className="px-4 py-2 rounded-xl bg-[#004aad] hover:bg-[#003b8a] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              {isImporting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Importando...</span>
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importar {validRows.length > 0 ? `(${validRows.length})` : ''}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
