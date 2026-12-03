import { Property, Agent } from '../types';

const escapeHtml = (str: string) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Genera una Ficha TÃ©cnica y CotizaciÃ³n Inmobiliaria en formato A4 lista para imprimir o guardar como PDF.
 */
export function generatePropertyPDF(
  property: Property,
  options?: {
    agent?: Agent;
    companyName?: string;
    downPaymentPct?: number;
  }
) {
  const companyName = options?.companyName || 'CasaYa Inmobiliaria';
  const downPaymentPct = options?.downPaymentPct ?? 20;
  const price = Number(property.price) || 0;
  const currencySymbol = property.currency === 'PEN' || property.currency === 'S/' ? 'S/' : 'USD';
  const downPayment = Math.round((price * downPaymentPct) / 100);
  const financedAmount = Math.max(price - downPayment, 0);

  const plans = [12, 24, 36, 60].map((months) => {
    const monthly = months > 0 ? Math.round(financedAmount / months) : 0;
    return { months, monthly };
  });

  const mainImage = property.images?.[0] || '';
  const extraImages = (property.images || []).slice(1, 4);
  const features = Array.isArray(property.features) ? property.features : [];
  const today = new Date().toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Ficha TÃ©cnica - ${escapeHtml(property.title)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
    body { margin: 0; color: #0f172a; background: #ffffff; font-size: 12px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #004aad; padding-bottom: 10px; margin-bottom: 14px; }
    .brand { font-size: 20px; font-weight: 800; color: #004aad; letter-spacing: -0.5px; }
    .meta { text-align: right; font-size: 11px; color: #475569; }
    .hero { width: 100%; height: 220px; object-fit: cover; border-radius: 10px; margin-bottom: 10px; }
    .thumbs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
    .thumbs img { width: 100%; height: 74px; object-fit: cover; border-radius: 6px; }
    .title-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 12px; }
    .title { font-size: 18px; font-weight: 800; margin: 0 0 4px 0; color: #0f172a; }
    .subtitle { font-size: 12px; color: #475569; margin: 0; }
    .price-box { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 10px 14px; text-align: right; min-width: 170px; }
    .price-label { font-size: 10px; text-transform: uppercase; color: #1d4ed8; font-weight: 700; }
    .price-value { font-size: 20px; font-weight: 800; color: #0f172a; }
    .specs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0; }
    .spec { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; text-align: center; }
    .spec-label { font-size: 10px; color: #64748b; text-transform: uppercase; }
    .spec-val { font-size: 14px; font-weight: 700; color: #0f172a; margin-top: 2px; }
    .section-title { font-size: 12px; font-weight: 800; text-transform: uppercase; color: #004aad; margin: 14px 0 6px; letter-spacing: 0.4px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 4px; }
    .chip { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 999px; padding: 3px 10px; font-size: 11px; color: #334155; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    th { background: #f8fafc; color: #334155; font-weight: 700; }
    .footer { margin-top: 18px; padding-top: 10px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #475569; }
    .no-print { text-align: right; margin-bottom: 10px; }
    .btn-print { background: #004aad; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn-print" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>

  <div class="header">
    <div>
      <div class="brand">${escapeHtml(companyName)}</div>
      <div style="font-size:11px;color:#64748b;">Ficha TÃ©cnica &amp; CotizaciÃ³n Oficial</div>
    </div>
    <div class="meta">
      <div><strong>CÃ³digo:</strong> ${escapeHtml(property.code || property.id)}</div>
      <div><strong>Fecha:</strong> ${escapeHtml(today)}</div>
    </div>
  </div>

  ${mainImage ? `<img class="hero" src="${escapeHtml(mainImage)}" alt="${escapeHtml(property.title)}" />` : ''}
  ${extraImages.length > 0 ? `<div class="thumbs">${extraImages.map((img) => `<img src="${escapeHtml(img)}" />`).join('')}</div>` : ''}

  <div class="title-row">
    <div>
      <h1 class="title">${escapeHtml(property.title)}</h1>
      <p class="subtitle">${escapeHtml([property.address, property.zone, property.city].filter(Boolean).join(' â€¢ '))}</p>
    </div>
    <div class="price-box">
      <div class="price-label">Precio (${escapeHtml(property.operation || 'venta')})</div>
      <div class="price-value">${currencySymbol} ${price.toLocaleString()}</div>
    </div>
  </div>

  <div class="specs">
    <div class="spec"><div class="spec-label">Ãrea Total</div><div class="spec-val">${property.areaTotal || 0} mÂ²</div></div>
    <div class="spec"><div class="spec-label">Ãrea Const.</div><div class="spec-val">${property.areaBuilt || 0} mÂ²</div></div>
    <div class="spec"><div class="spec-label">Dormitorios</div><div class="spec-val">${property.bedrooms || 0}</div></div>
    <div class="spec"><div class="spec-label">BaÃ±os / Estac.</div><div class="spec-val">${property.bathrooms || 0} / ${property.parkingSpots || 0}</div></div>
  </div>

  ${property.description ? `<div class="section-title">DescripciÃ³n</div><p style="margin:0;">${escapeHtml(property.description)}</p>` : ''}

  ${features.length > 0 ? `<div class="section-title">CaracterÃ­sticas Destacadas</div><div class="chips">${features.map((f) => `<span class="chip">${escapeHtml(f)}</span>`).join('')}</div>` : ''}

  <div class="section-title">SimulaciÃ³n Referencial de Financiamiento Directo (Inicial ${downPaymentPct}%)</div>
  <table>
    <thead>
      <tr>
        <th>Plazo</th>
        <th>Cuota Inicial (${downPaymentPct}%)</th>
        <th>Saldo a Financiar</th>
        <th>Cuota Mensual Estimada</th>
      </tr>
    </thead>
    <tbody>
      ${plans
        .map(
          (p) => `<tr>
            <td><strong>${p.months} meses</strong></td>
            <td>${currencySymbol} ${downPayment.toLocaleString()}</td>
            <td>${currencySymbol} ${financedAmount.toLocaleString()}</td>
            <td><strong>${currencySymbol} ${p.monthly.toLocaleString()} / mes</strong></td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>

  <div class="footer">
    <div>
      <strong>Asesor Comercial:</strong> ${escapeHtml(options?.agent?.name || 'Equipo Comercial')}<br/>
      ${options?.agent?.phone ? `Tel: ${escapeHtml(options.agent.phone)}` : ''} ${options?.agent?.email ? `â€¢ ${escapeHtml(options.agent.email)}` : ''}
    </div>
    <div style="text-align:right;">
      Precios y disponibilidad sujetos a confirmaciÃ³n.<br/>
      Generado por ${escapeHtml(companyName)}
    </div>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=780');
  if (!win) {
    alert('Por favor permite ventanas emergentes para generar la ficha PDF.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export interface ProformaOptions {
  companyName?: string;
  logoUrl?: string | null;
  agent?: Agent;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
  projectImage?: string;
  locationText?: string;
  paymentMode: 'contado' | 'directo' | 'hipotecario';
  discountPct?: number;
  downPaymentPct?: number;
  termMonths?: number;
  teaPct?: number;
  validityDays?: number;
  notes?: string;
}

/**
 * Genera una Proforma / CotizaciÃ³n Comercial Oficial en formato A4 lista para imprimir o guardar como PDF.
 */
export function generateProformaPDF(property: Property, options: ProformaOptions) {
  const companyName = options.companyName || 'CasaYa Inmobiliaria';
  const currencySymbol = property.currency === 'PEN' || (property.currency as string) === 'S/' ? 'S/' : 'USD';
  const listPrice = Number(property.price) || 0;
  const discountPct = Number(options.discountPct) || 0;
  const discountAmount = Math.round((listPrice * discountPct) / 100);
  const finalPrice = Math.max(listPrice - discountAmount, 0);

  const downPaymentPct = options.paymentMode === 'contado' ? 100 : (options.downPaymentPct ?? 20);
  const downPayment = Math.round((finalPrice * downPaymentPct) / 100);
  const financedAmount = Math.max(finalPrice - downPayment, 0);
  const termMonths = Math.max(Number(options.termMonths) || 36, 1);
  const teaPct = Number(options.teaPct) || 0;

  let monthlyPayment = 0;
  if (options.paymentMode !== 'contado' && financedAmount > 0) {
    if (teaPct > 0) {
      const tem = Math.pow(1 + teaPct / 100, 1 / 12) - 1;
      monthlyPayment = Math.round(
        (financedAmount * (tem * Math.pow(1 + tem, termMonths))) / (Math.pow(1 + tem, termMonths) - 1)
      );
    } else {
      monthlyPayment = Math.round(financedAmount / termMonths);
    }
  }

  const validityDays = options.validityDays ?? 7;
  const now = new Date();
  const validUntil = new Date(now.getTime() + validityDays * 86400000);
  const todayStr = now.toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' });
  const validUntilStr = validUntil.toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' });
  const proformaCode = `PRF-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getTime()).slice(-4)}`;

  const mainImage = property.images?.[0] || options.projectImage || '';
  const modeLabel =
    options.paymentMode === 'contado'
      ? 'Pago al Contado'
      : options.paymentMode === 'directo'
      ? 'Financiamiento Directo'
      : 'CrÃ©dito Hipotecario Bancario';

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Proforma ${escapeHtml(proformaCode)} - ${escapeHtml(property.title)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; }
    body { margin: 0; color: #0f172a; background: #fff; font-size: 12px; line-height: 1.45; }
    .no-print { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 12px; }
    .btn-print { background: #004aad; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #004aad; padding-bottom: 12px; margin-bottom: 14px; }
    .brand-wrap { display: flex; align-items: center; gap: 10px; }
    .brand-logo { height: 38px; object-fit: contain; }
    .brand { font-size: 20px; font-weight: 800; color: #004aad; letter-spacing: -0.4px; }
    .doc-badge { display: inline-block; background: #eff6ff; color: #004aad; border: 1px solid #bfdbfe; padding: 2px 8px; border-radius: 6px; font-size: 10px; font-weight: 700; text-transform: uppercase; }
    .meta { text-align: right; font-size: 11px; color: #475569; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 14px; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; }
    .box-title { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #004aad; letter-spacing: 0.4px; margin-bottom: 6px; }
    .hero { width: 100%; height: 185px; object-fit: cover; border-radius: 10px; margin-bottom: 14px; }
    .summary-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; text-align: center; background: #fff; }
    .card.highlight { background: #eff6ff; border-color: #93c5fd; }
    .card-label { font-size: 9.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .card-val { font-size: 15px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .card.highlight .card-val { color: #004aad; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11.5px; }
    th, td { border: 1px solid #e2e8f0; padding: 7px 10px; text-align: left; }
    th { background: #f1f5f9; color: #334155; font-weight: 700; }
    .text-right { text-align: right; }
    .total-row td { background: #eff6ff; font-weight: 800; color: #004aad; font-size: 12.5px; }
    .notes { margin-top: 12px; padding: 10px 12px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; font-size: 11px; color: #78350f; }
    .footer { margin-top: 22px; padding-top: 10px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #475569; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button class="btn-print" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>

  <div class="header">
    <div class="brand-wrap">
      ${options.logoUrl ? `<img class="brand-logo" src="${escapeHtml(options.logoUrl)}" alt="${escapeHtml(companyName)}" />` : ''}
      <div>
        <div class="brand">${escapeHtml(companyName)}</div>
        <span class="doc-badge">Proforma / CotizaciÃ³n Comercial</span>
      </div>
    </div>
    <div class="meta">
      <div><strong>NÂ° Proforma:</strong> ${escapeHtml(proformaCode)}</div>
      <div><strong>EmisiÃ³n:</strong> ${escapeHtml(todayStr)}</div>
      <div><strong>VÃ¡lida hasta:</strong> ${escapeHtml(validUntilStr)}</div>
    </div>
  </div>

  <div class="grid-2">
    <div class="box">
      <div class="box-title">Datos del Cliente</div>
      <div><strong>Nombre:</strong> ${escapeHtml(options.clientName || 'Cliente Preferente')}</div>
      ${options.clientPhone ? `<div><strong>TelÃ©fono:</strong> ${escapeHtml(options.clientPhone)}</div>` : ''}
      ${options.clientEmail ? `<div><strong>Correo:</strong> ${escapeHtml(options.clientEmail)}</div>` : ''}
    </div>
    <div class="box">
      <div class="box-title">Inmueble Cotizado</div>
      <div><strong>Unidad:</strong> ${escapeHtml(property.title)} (${escapeHtml(property.code || property.id)})</div>
      ${property.projectName ? `<div><strong>Proyecto:</strong> ${escapeHtml(property.projectName)}</div>` : '<div><strong>Modalidad:</strong> Propiedad Independiente</div>'}
      <div><strong>UbicaciÃ³n:</strong> ${escapeHtml(options.locationText || [property.address, property.zone, property.city].filter(Boolean).join(', ') || 'Arequipa')}</div>
    </div>
  </div>

  ${mainImage ? `<img class="hero" src="${escapeHtml(mainImage)}" alt="${escapeHtml(property.title)}" />` : ''}

  <div class="summary-cards">
    <div class="card">
      <div class="card-label">Ãrea Total</div>
      <div class="card-val">${Number(property.areaTotal || 0).toLocaleString('en-US')} mÂ²</div>
    </div>
    <div class="card">
      <div class="card-label">Tipo</div>
      <div class="card-val" style="text-transform:capitalize;">${escapeHtml((property.type || 'Inmueble').replace('_', ' '))}</div>
    </div>
    <div class="card">
      <div class="card-label">Modalidad</div>
      <div class="card-val" style="font-size:12px;">${escapeHtml(modeLabel)}</div>
    </div>
    <div class="card highlight">
      <div class="card-label">Precio Final</div>
      <div class="card-val">${currencySymbol} ${finalPrice.toLocaleString('en-US')}</div>
    </div>
  </div>

  <div class="box-title" style="margin-top:4px;">Desglose EconÃ³mico y Cronograma Referencial</div>
  <table>
    <thead>
      <tr>
        <th>Concepto</th>
        <th class="text-right">Detalle / Monto</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>Precio de Lista</td>
        <td class="text-right">${currencySymbol} ${listPrice.toLocaleString('en-US')}</td>
      </tr>
      ${discountPct > 0 ? `
      <tr>
        <td>Descuento Comercial (${discountPct}%)</td>
        <td class="text-right" style="color:#059669;">- ${currencySymbol} ${discountAmount.toLocaleString('en-US')}</td>
      </tr>` : ''}
      <tr class="total-row">
        <td>Precio Neto de Venta</td>
        <td class="text-right">${currencySymbol} ${finalPrice.toLocaleString('en-US')}</td>
      </tr>
      ${options.paymentMode !== 'contado' ? `
      <tr>
        <td>Cuota Inicial (${downPaymentPct}%)</td>
        <td class="text-right"><strong>${currencySymbol} ${downPayment.toLocaleString('en-US')}</strong></td>
      </tr>
      <tr>
        <td>Saldo a Financiar (${termMonths} meses${teaPct > 0 ? ` Â· TEA ${teaPct}%` : ' Â· Sin intereses'})</td>
        <td class="text-right">${currencySymbol} ${financedAmount.toLocaleString('en-US')}</td>
      </tr>
      <tr class="total-row">
        <td>Cuota Mensual Estimada (${termMonths} cuotas)</td>
        <td class="text-right">${currencySymbol} ${monthlyPayment.toLocaleString('en-US')} / mes</td>
      </tr>` : `
      <tr>
        <td>Forma de Pago</td>
        <td class="text-right"><strong>100% al Contado a la firma de minuta / contrato</strong></td>
      </tr>`}
    </tbody>
  </table>

  ${options.notes ? `<div class="notes"><strong>Observaciones y condiciones:</strong><br/>${escapeHtml(options.notes)}</div>` : ''}

  <div class="footer">
    <div>
      <strong>Asesor Comercial:</strong> ${escapeHtml(options.agent?.name || 'Equipo Comercial')}<br/>
      ${options.agent?.phone ? `Tel: ${escapeHtml(options.agent.phone)}` : ''} ${options.agent?.email ? `â€¢ ${escapeHtml(options.agent.email)}` : ''}
    </div>
    <div style="text-align:right;">
      Esta proforma es referencial y no constituye reserva del inmueble.<br/>
      Disponibilidad sujeta a confirmaciÃ³n al momento de la separaciÃ³n.
    </div>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=920,height=800');
  if (!win) {
    alert('Por favor permite ventanas emergentes para generar la proforma PDF.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

/**
 * Genera un Documento Legal A4 de Contrato / Minuta de SeparaciÃ³n o Compraventa
 * con datos completos del Titular y su CÃ³nyuge (si es casado/conviviente).
 */
export function generateContractLegalPDF(
  contract: {
    code: string;
    type: string;
    amount: number;
    currency: string;
    unit: string;
    client: string;
    clientDniRuc?: string;
    clientPhone?: string;
    clientAddress?: string;
    clientMaritalStatus?: string;
    spouseName?: string;
    spouseDni?: string;
    createdDate?: string;
    notes?: string;
  },
  companyName = 'CasaYa Inmobiliaria'
) {
  const currSymbol = contract.currency === 'PEN' || contract.currency === 'S/' ? 'S/' : 'USD';
  const today = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' });
  const hasSpouse = Boolean(contract.spouseName && contract.spouseName.trim());

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Contrato ${escapeHtml(contract.code)} - ${escapeHtml(contract.client)}</title>
  <style>
    @page { size: A4; margin: 18mm; }
    * { box-sizing: border-box; font-family: 'Georgia', 'Times New Roman', serif; }
    body { margin: 0; color: #111827; font-size: 12.5px; line-height: 1.65; }
    .no-print { font-family: system-ui, sans-serif; text-align: right; margin-bottom: 14px; }
    .btn { background: #004aad; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 12px; }
    .header { text-align: center; border-bottom: 2px solid #004aad; padding-bottom: 10px; margin-bottom: 18px; }
    .brand { font-family: system-ui, sans-serif; font-size: 18px; font-weight: 800; color: #004aad; text-transform: uppercase; letter-spacing: 0.6px; }
    .doc-title { font-size: 15px; font-weight: 700; text-transform: uppercase; margin: 6px 0 2px; }
    .code { font-family: monospace; font-size: 11px; color: #475569; }
    h3 { font-family: system-ui, sans-serif; font-size: 11.5px; text-transform: uppercase; color: #004aad; margin: 16px 0 6px; border-bottom: 1px solid #e2e8f0; padding-bottom: 3px; }
    p { margin: 0 0 10px; text-align: justify; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; margin: 10px 0; font-family: system-ui, sans-serif; font-size: 11.5px; }
    .signs { margin-top: 56px; display: grid; grid-template-columns: ${hasSpouse ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)'}; gap: 20px; text-align: center; font-family: system-ui, sans-serif; font-size: 11px; }
    .sign-line { border-top: 1px solid #334155; padding-top: 6px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print"><button class="btn" onclick="window.print()">Imprimir / Guardar PDF</button></div>

  <div class="header">
    <div class="brand">${escapeHtml(companyName)}</div>
    <div class="doc-title">Contrato Privado de ${escapeHtml(contract.type || 'Compraventa / SeparaciÃ³n')}</div>
    <div class="code">NÂ° ${escapeHtml(contract.code)} Â· Emitido el ${escapeHtml(today)}</div>
  </div>

  <p>Conste por el presente documento el <strong>Contrato de ${escapeHtml(contract.type)}</strong> que celebran de una parte <strong>${escapeHtml(companyName)}</strong>, en adelante <strong>LA INMOBILIARIA</strong>, y de la otra parte:</p>

  <div class="box">
    <div><strong>COMPRADOR / TITULAR:</strong> ${escapeHtml(contract.client)}</div>
    <div><strong>Documento (DNI/RUC):</strong> ${escapeHtml(contract.clientDniRuc || 'Por consignar')} &nbsp;Â·&nbsp; <strong>Estado Civil:</strong> ${escapeHtml(contract.clientMaritalStatus || 'Soltero/a')}</div>
    <div><strong>Domicilio:</strong> ${escapeHtml(contract.clientAddress || 'Por consignar')} &nbsp;Â·&nbsp; <strong>TelÃ©fono:</strong> ${escapeHtml(contract.clientPhone || '-')}</div>
    ${hasSpouse ? `<div style="margin-top:6px;padding-top:6px;border-top:1px dashed #cbd5e1;"><strong>CÃ“NYUGE / INTERVINIENTE:</strong> ${escapeHtml(contract.spouseName || '')} &nbsp;Â·&nbsp; <strong>DNI:</strong> ${escapeHtml(contract.spouseDni || 'Por consignar')}</div>` : ''}
  </div>

  <h3>ClÃ¡usula Primera â€” Objeto e Inmueble</h3>
  <p>Por el presente instrumento, <strong>EL COMPRADOR</strong> manifiesta su voluntad firme de adquirir / separar el inmueble identificado como <strong>${escapeHtml(contract.unit)}</strong>, cuyas caracterÃ­sticas, linderos y medidas perimÃ©tricas constan en la ficha tÃ©cnica y plano del proyecto.</p>

  <h3>ClÃ¡usula Segunda â€” Precio y Condiciones EconÃ³micas</h3>
  <p>El monto pactado para la presente operaciÃ³n de <strong>${escapeHtml(contract.type)}</strong> asciende a <strong>${currSymbol} ${Number(contract.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>, pagadero conforme al cronograma acordado entre las partes y acreditado mediante comprobante bancario oficial.</p>

  ${contract.notes ? `<h3>ClÃ¡usula Tercera â€” Observaciones y Acuerdos Especiales</h3><p>${escapeHtml(contract.notes)}</p>` : ''}

  <h3>Conformidad y SuscripciÃ³n</h3>
  <p>En seÃ±al de plena conformidad con todas las clÃ¡usulas que anteceden, las partes suscriben el presente documento en la ciudad de Arequipa, a los ${escapeHtml(today)}.</p>

  <div class="signs">
    <div class="sign-line">
      <strong>${escapeHtml(companyName)}</strong><br/>Representante Legal
    </div>
    <div class="sign-line">
      <strong>${escapeHtml(contract.client)}</strong><br/>DNI/RUC: ${escapeHtml(contract.clientDniRuc || '________')}<br/>EL COMPRADOR
    </div>
    ${hasSpouse ? `<div class="sign-line"><strong>${escapeHtml(contract.spouseName || '')}</strong><br/>DNI: ${escapeHtml(contract.spouseDni || '________')}<br/>CÃ“NYUGE</div>` : ''}
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=820');
  if (!win) {
    alert('Por favor permite ventanas emergentes para generar el contrato PDF.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

/**
 * Genera un Recibo de Pago Oficial en PDF para una cuota cobrada.
 */
export function generatePaymentReceiptPDF(
  payment: {
    id: string;
    clientName?: string;
    clientDocument?: string;
    propertyTitle?: string;
    contractCode?: string;
    concept: string;
    dueDate: string;
    amount: number;
    paidAmount: number;
    currency: string;
    paymentMethod?: string;
    voucherRef?: string;
  },
  companyName = 'CasaYa Inmobiliaria'
) {
  const sym = payment.currency === 'USD' ? 'USD' : 'S/';
  const receiptNo = `REC-${String(payment.id || Date.now()).slice(-6).toUpperCase()}`;
  const today = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' });
  const remaining = Math.max((Number(payment.amount) || 0) - (Number(payment.paidAmount) || 0), 0);

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Recibo de Pago ${escapeHtml(receiptNo)}</title>
  <style>
    @page { size: A5 landscape; margin: 12mm; }
    * { box-sizing: border-box; font-family: 'Segoe UI', system-ui, sans-serif; }
    body { margin: 0; color: #0f172a; font-size: 12px; }
    .no-print { text-align: right; margin-bottom: 10px; }
    .btn { background: #004aad; color: #fff; border: none; padding: 7px 14px; border-radius: 8px; font-weight: 700; cursor: pointer; }
    .card { border: 2px solid #004aad; border-radius: 12px; padding: 18px 22px; }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; margin-bottom: 12px; }
    .brand { font-size: 18px; font-weight: 800; color: #004aad; }
    .rec-no { background: #eff6ff; color: #004aad; padding: 4px 10px; border-radius: 6px; font-weight: 800; font-family: monospace; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
    .amount-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 10px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; margin-top: 10px; }
    .amount-val { font-size: 20px; font-weight: 800; color: #047857; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print"><button class="btn" onclick="window.print()">Imprimir / Guardar Recibo PDF</button></div>
  <div class="card">
    <div class="top">
      <div>
        <div class="brand">${escapeHtml(companyName)}</div>
        <div style="font-size:11px;color:#64748b;">Comprobante Interno de Pago Â· ${escapeHtml(today)}</div>
      </div>
      <div class="rec-no">${escapeHtml(receiptNo)}</div>
    </div>
    <div class="grid">
      <div><strong>Recibimos de:</strong><br/>${escapeHtml(payment.clientName || 'Cliente')} ${payment.clientDocument ? `(${escapeHtml(payment.clientDocument)})` : ''}</div>
      <div><strong>Inmueble / Contrato:</strong><br/>${escapeHtml(payment.propertyTitle || 'Inmueble')} ${payment.contractCode ? `Â· ${escapeHtml(payment.contractCode)}` : ''}</div>
      <div><strong>Concepto:</strong><br/>${escapeHtml(payment.concept)} (Venc: ${escapeHtml(payment.dueDate)})</div>
      <div><strong>MÃ©todo / OperaciÃ³n:</strong><br/>${escapeHtml(payment.paymentMethod || 'Transferencia')} ${payment.voucherRef ? `Â· Ref: ${escapeHtml(payment.voucherRef)}` : ''}</div>
    </div>
    <div class="amount-box">
      <div>
        <div style="font-size:10px;text-transform:uppercase;font-weight:700;color:#065f46;">Monto Recibido</div>
        <div class="amount-val">${sym} ${Number(payment.paidAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
      </div>
      <div style="text-align:right;font-size:11px;color:#475569;">
        <div><strong>Cuota total:</strong> ${sym} ${Number(payment.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
        <div><strong>Saldo cuota:</strong> ${sym} ${remaining.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=820,height=540');
  if (!win) {
    alert('Por favor permite ventanas emergentes para generar el recibo PDF.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

/**
 * Genera el Estado de Cuenta completo en PDF de un Cliente (cuotas pagadas y pendientes).
 */
export function generateAccountStatementPDF(
  client: { fullName: string; documentNumber?: string; phone?: string },
  rows: Array<{
    concept: string;
    dueDate: string;
    amount: number;
    paidAmount: number;
    currency: string;
    status: string;
    voucherRef?: string;
    propertyTitle?: string;
  }>,
  companyName = 'CasaYa Inmobiliaria'
) {
  const today = new Date().toLocaleDateString('es-PE', { day: '2-digit', month: 'long', year: 'numeric' });
  const sym = rows[0]?.currency === 'USD' ? 'USD' : 'S/';
  const totalScheduled = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const totalPaid = rows.reduce((s, r) => s + (Number(r.paidAmount) || 0), 0);
  const totalBalance = Math.max(totalScheduled - totalPaid, 0);

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Estado de Cuenta - ${escapeHtml(client.fullName)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; font-family: 'Segoe UI', system-ui, sans-serif; }
    body { margin: 0; color: #0f172a; font-size: 11.5px; }
    .no-print { text-align: right; margin-bottom: 10px; }
    .btn { background: #004aad; color: #fff; border: none; padding: 7px 14px; border-radius: 8px; font-weight: 700; cursor: pointer; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #004aad; padding-bottom: 10px; margin-bottom: 14px; }
    .brand { font-size: 18px; font-weight: 800; color: #004aad; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 12px; }
    .kpi-label { font-size: 9.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .kpi-val { font-size: 16px; font-weight: 800; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th, td { border: 1px solid #e2e8f0; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    .right { text-align: right; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print"><button class="btn" onclick="window.print()">Imprimir / Guardar PDF</button></div>
  <div class="header">
    <div>
      <div class="brand">${escapeHtml(companyName)}</div>
      <div style="font-weight:700;color:#334155;">Estado de Cuenta del Cliente</div>
    </div>
    <div style="text-align:right;font-size:11px;color:#475569;">
      <div><strong>Cliente:</strong> ${escapeHtml(client.fullName)}</div>
      ${client.documentNumber ? `<div><strong>Doc:</strong> ${escapeHtml(client.documentNumber)}</div>` : ''}
      <div><strong>Fecha:</strong> ${escapeHtml(today)}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Total Programado</div><div class="kpi-val">${sym} ${totalScheduled.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div></div>
    <div class="kpi"><div class="kpi-label">Total Pagado</div><div class="kpi-val" style="color:#059669;">${sym} ${totalPaid.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div></div>
    <div class="kpi"><div class="kpi-label">Saldo Pendiente</div><div class="kpi-val" style="color:#004aad;">${sym} ${totalBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}</div></div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Vencimiento</th>
        <th>Concepto / Inmueble</th>
        <th class="right">Cuota</th>
        <th class="right">Pagado</th>
        <th>Estado</th>
        <th>Referencia</th>
      </tr>
    </thead>
    <tbody>
      ${rows
        .map(
          (r) => `<tr>
            <td>${escapeHtml(r.dueDate)}</td>
            <td><strong>${escapeHtml(r.concept)}</strong>${r.propertyTitle ? ` Â· ${escapeHtml(r.propertyTitle)}` : ''}</td>
            <td class="right">${sym} ${Number(r.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            <td class="right">${sym} ${Number(r.paidAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</td>
            <td style="text-transform:uppercase;font-weight:700;">${escapeHtml(r.status)}</td>
            <td>${escapeHtml(r.voucherRef || '-')}</td>
          </tr>`
        )
        .join('')}
    </tbody>
  </table>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=800');
  if (!win) {
    alert('Por favor permite ventanas emergentes para generar el estado de cuenta PDF.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
