import { Property, Agent } from '../types';

const escapeHtml = (str: string) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Genera una Ficha Técnica y Cotización Inmobiliaria en formato A4 lista para imprimir o guardar como PDF.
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
  <title>Ficha Técnica - ${escapeHtml(property.title)}</title>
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
      <div style="font-size:11px;color:#64748b;">Ficha Técnica &amp; Cotización Oficial</div>
    </div>
    <div class="meta">
      <div><strong>Código:</strong> ${escapeHtml(property.code || property.id)}</div>
      <div><strong>Fecha:</strong> ${escapeHtml(today)}</div>
    </div>
  </div>

  ${mainImage ? `<img class="hero" src="${escapeHtml(mainImage)}" alt="${escapeHtml(property.title)}" />` : ''}
  ${extraImages.length > 0 ? `<div class="thumbs">${extraImages.map((img) => `<img src="${escapeHtml(img)}" />`).join('')}</div>` : ''}

  <div class="title-row">
    <div>
      <h1 class="title">${escapeHtml(property.title)}</h1>
      <p class="subtitle">${escapeHtml([property.address, property.zone, property.city].filter(Boolean).join(' • '))}</p>
    </div>
    <div class="price-box">
      <div class="price-label">Precio (${escapeHtml(property.operation || 'venta')})</div>
      <div class="price-value">${currencySymbol} ${price.toLocaleString()}</div>
    </div>
  </div>

  <div class="specs">
    <div class="spec"><div class="spec-label">Área Total</div><div class="spec-val">${property.areaTotal || 0} m²</div></div>
    <div class="spec"><div class="spec-label">Área Const.</div><div class="spec-val">${property.areaBuilt || 0} m²</div></div>
    <div class="spec"><div class="spec-label">Dormitorios</div><div class="spec-val">${property.bedrooms || 0}</div></div>
    <div class="spec"><div class="spec-label">Baños / Estac.</div><div class="spec-val">${property.bathrooms || 0} / ${property.parkingSpots || 0}</div></div>
  </div>

  ${property.description ? `<div class="section-title">Descripción</div><p style="margin:0;">${escapeHtml(property.description)}</p>` : ''}

  ${features.length > 0 ? `<div class="section-title">Características Destacadas</div><div class="chips">${features.map((f) => `<span class="chip">${escapeHtml(f)}</span>`).join('')}</div>` : ''}

  <div class="section-title">Simulación Referencial de Financiamiento Directo (Inicial ${downPaymentPct}%)</div>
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
      ${options?.agent?.phone ? `Tel: ${escapeHtml(options.agent.phone)}` : ''} ${options?.agent?.email ? `• ${escapeHtml(options.agent.email)}` : ''}
    </div>
    <div style="text-align:right;">
      Precios y disponibilidad sujetos a confirmación.<br/>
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
