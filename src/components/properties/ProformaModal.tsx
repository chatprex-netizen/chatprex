import React, { useState, useEffect, useMemo } from 'react';
import { X, FileText, MessageCircle, Calculator, User, Calendar } from 'lucide-react';
import { Property } from '../../types';
import { useCRM } from '../../context/CRMContext';
import { generateProformaPDF } from '../../lib/pdfGenerator';

interface ProformaModalProps {
  isOpen: boolean;
  onClose: () => void;
  property: Property | null;
}

export const ProformaModal: React.FC<ProformaModalProps> = ({
  isOpen,
  onClose,
  property,
}) => {
  const { contacts, projects, currentAgent, appBranding } = useCRM();

  const [selectedContactId, setSelectedContactId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [paymentMode, setPaymentMode] = useState<'contado' | 'directo' | 'hipotecario'>('directo');
  const [discountPct, setDiscountPct] = useState<number>(0);
  const [downPaymentPct, setDownPaymentPct] = useState<number>(20);
  const [termMonths, setTermMonths] = useState<number>(36);
  const [teaPct, setTeaPct] = useState<number>(0);
  const [validityDays, setValidityDays] = useState<number>(7);
  const [notes, setNotes] = useState('Incluye asesoría legal y acompañamiento hasta la firma en notaría.');

  useEffect(() => {
    if (isOpen) {
      setSelectedContactId('');
      setClientName('');
      setClientPhone('');
      setClientEmail('');
      setPaymentMode('directo');
      setDiscountPct(0);
      setDownPaymentPct(20);
      setTermMonths(36);
      setTeaPct(0);
      setValidityDays(7);
      setNotes('Incluye asesoría legal y acompañamiento hasta la firma en notaría.');
    }
  }, [isOpen, property?.id]);

  const projectObj = useMemo(() => {
    if (!property) return null;
    return (
      projects.find(
        (p) =>
          p.id === property.projectId ||
          (p.name && p.name.toLowerCase() === (property.projectName || '').toLowerCase())
      ) || null
    );
  }, [projects, property]);

  const calc = useMemo(() => {
    const listPrice = Number(property?.price) || 0;
    const discountAmount = Math.round((listPrice * (Number(discountPct) || 0)) / 100);
    const finalPrice = Math.max(listPrice - discountAmount, 0);
    const effDownPct = paymentMode === 'contado' ? 100 : Math.min(Math.max(Number(downPaymentPct) || 0, 0), 100);
    const downPayment = Math.round((finalPrice * effDownPct) / 100);
    const financed = Math.max(finalPrice - downPayment, 0);
    const months = Math.max(Number(termMonths) || 1, 1);
    const tea = Number(teaPct) || 0;

    let monthly = 0;
    if (paymentMode !== 'contado' && financed > 0) {
      if (tea > 0) {
        const tem = Math.pow(1 + tea / 100, 1 / 12) - 1;
        monthly = Math.round((financed * (tem * Math.pow(1 + tem, months))) / (Math.pow(1 + tem, months) - 1));
      } else {
        monthly = Math.round(financed / months);
      }
    }

    return { listPrice, discountAmount, finalPrice, downPayment, financed, monthly, months };
  }, [property?.price, discountPct, paymentMode, downPaymentPct, termMonths, teaPct]);

  if (!isOpen || !property) return null;

  const currSymbol = property.currency === 'PEN' || (property.currency as string) === 'S/' ? 'S/' : 'USD';
  const locationText = projectObj
    ? [projectObj.address, projectObj.zone, projectObj.city].filter(Boolean).join(', ')
    : [property.address, property.zone, property.city].filter(Boolean).join(', ') || 'Arequipa';

  const handleGeneratePDF = () => {
    generateProformaPDF(property, {
      companyName: appBranding?.appName || 'CasaYa Inmobiliaria',
      logoUrl: appBranding?.logoUrl,
      agent: currentAgent,
      clientName: clientName.trim() || 'Cliente Preferente',
      clientPhone: clientPhone.trim(),
      clientEmail: clientEmail.trim(),
      projectImage: projectObj?.images?.[0],
      locationText,
      paymentMode,
      discountPct,
      downPaymentPct,
      termMonths,
      teaPct,
      validityDays,
      notes: notes.trim(),
    });
  };

  const handleSendWhatsApp = () => {
    const cleanPhone = clientPhone.replace(/\D/g, '');
    const modeLabel =
      paymentMode === 'contado'
        ? 'Contado'
        : paymentMode === 'directo'
        ? `Financiamiento Directo (${calc.months} meses)`
        : `Crédito Hipotecario (${calc.months} meses · TEA ${teaPct}%)`;

    const lines = [
      `Hola ${clientName.trim() || ''}! Te comparto tu *Proforma Oficial* de *${appBranding?.appName || 'CasaYa'}*:`,
      ``,
      `🏠 *Unidad:* ${property.title}${property.code ? ` (${property.code})` : ''}`,
      property.projectName ? `🏢 *Proyecto:* ${property.projectName}` : `🏡 *Modalidad:* Propiedad Independiente`,
      `📍 *Ubicación:* ${locationText}`,
      `📐 *Área Total:* ${Number(property.areaTotal || 0).toLocaleString('en-US')} m²`,
      ``,
      `💰 *Precio Final:* ${currSymbol} ${calc.finalPrice.toLocaleString('en-US')}${discountPct > 0 ? ` (incluye ${discountPct}% dscto.)` : ''}`,
      `📋 *Modalidad:* ${modeLabel}`,
      ...(paymentMode !== 'contado'
        ? [
            `✅ *Inicial (${downPaymentPct}%):* ${currSymbol} ${calc.downPayment.toLocaleString('en-US')}`,
            `📅 *Cuota Mensual Est.:* ${currSymbol} ${calc.monthly.toLocaleString('en-US')} / mes`,
          ]
        : []),
      ``,
      `⏳ *Vigencia de oferta:* ${validityDays} días.`,
      notes.trim() ? `📝 ${notes.trim()}` : '',
    ].filter(Boolean);

    const encoded = encodeURIComponent(lines.join('\n'));
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm animate-fade-in font-sans">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#004aad] dark:text-[#38BDF8]">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Generar Proforma / Cotización
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {property.title} {property.projectName ? `· ${property.projectName}` : '· Independiente'}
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
          {/* Cliente */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
              <User className="w-3.5 h-3.5 text-[#004aad]" />
              <span>Datos del Cliente</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Seleccionar Contacto CRM
                </label>
                <select
                  value={selectedContactId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedContactId(id);
                    const found = contacts.find((c) => c.id === id);
                    if (found) {
                      setClientName(found.name || '');
                      setClientPhone(found.phone || '');
                      setClientEmail(found.email || '');
                    }
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                >
                  <option value="">-- Cliente nuevo / libre --</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Nombre Completo
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Ej. María Quispe"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  WhatsApp / Teléfono
                </label>
                <input
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="51987654321"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Condiciones Económicas */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
              <Calculator className="w-3.5 h-3.5 text-[#004aad]" />
              <span>Condiciones Económicas y Financiamiento</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'contado', label: 'Al Contado' },
                { id: 'directo', label: 'Financ. Directo' },
                { id: 'hipotecario', label: 'Crédito Hipotecario' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setPaymentMode(m.id as any);
                    if (m.id === 'hipotecario') {
                      setTermMonths(180);
                      setTeaPct(9.5);
                    } else if (m.id === 'directo') {
                      setTermMonths(36);
                      setTeaPct(0);
                    }
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    paymentMode === m.id
                      ? 'bg-[#004aad] text-white border-[#004aad]'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Descuento (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={discountPct}
                  onChange={(e) => setDiscountPct(parseFloat(e.target.value) || 0)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                />
              </div>

              {paymentMode !== 'contado' && (
                <>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Inicial (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={downPaymentPct}
                      onChange={(e) => setDownPaymentPct(parseFloat(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Plazo (meses)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={termMonths}
                      onChange={(e) => setTermMonths(parseInt(e.target.value, 10) || 1)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      TEA (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={40}
                      step="0.1"
                      value={teaPct}
                      onChange={(e) => setTeaPct(parseFloat(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Validez (días)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={validityDays}
                  onChange={(e) => setValidityDays(parseInt(e.target.value, 10) || 7)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Resumen en vivo */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500">Precio Final</span>
              <div className="text-sm font-extrabold text-[#004aad] dark:text-[#38BDF8] tabular-nums">
                {currSymbol} {calc.finalPrice.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500">Cuota Inicial</span>
              <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {currSymbol} {calc.downPayment.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500">Saldo a Financiar</span>
              <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                {currSymbol} {calc.financed.toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500">Cuota Mensual</span>
              <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {paymentMode === 'contado' ? 'Contado' : `${currSymbol} ${calc.monthly.toLocaleString('en-US')}`}
              </div>
            </div>
          </div>

          {/* Observaciones */}
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Observaciones / Condiciones en la Proforma
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 outline-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={handleSendWhatsApp}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Enviar por WhatsApp</span>
          </button>
          <button
            type="button"
            onClick={handleGeneratePDF}
            className="px-4 py-2 rounded-xl bg-[#004aad] hover:bg-[#003b8a] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Descargar / Imprimir PDF</span>
          </button>
        </div>
      </div>
    </div>
  );
};
