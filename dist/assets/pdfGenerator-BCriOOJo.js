const t=e=>String(e||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");function k(e,o){var $,y,w,S;const s=o.companyName||"CasaYa Inmobiliaria",a=e.currency==="PEN"||e.currency==="S/"?"S/":"USD",n=Number(e.price)||0,l=Number(o.discountPct)||0,r=Math.round(n*l/100),d=Math.max(n-r,0),b=o.paymentMode==="contado"?100:o.downPaymentPct??20,g=Math.round(d*b/100),p=Math.max(d-g,0),i=Math.max(Number(o.termMonths)||36,1),c=Number(o.teaPct)||0;let u=0;if(o.paymentMode!=="contado"&&p>0)if(c>0){const v=Math.pow(1+c/100,.08333333333333333)-1;u=Math.round(p*(v*Math.pow(1+v,i))/(Math.pow(1+v,i)-1))}else u=Math.round(p/i);const P=o.validityDays??7,m=new Date,D=new Date(m.getTime()+P*864e5),C=m.toLocaleDateString("es-PE",{day:"2-digit",month:"long",year:"numeric"}),z=D.toLocaleDateString("es-PE",{day:"2-digit",month:"long",year:"numeric"}),x=`PRF-${m.getFullYear()}${String(m.getMonth()+1).padStart(2,"0")}-${String(m.getTime()).slice(-4)}`,h=(($=e.images)==null?void 0:$[0])||o.projectImage||"",N=o.paymentMode==="contado"?"Pago al Contado":o.paymentMode==="directo"?"Financiamiento Directo":"CrÃ©dito Hipotecario Bancario",U=`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Proforma ${t(x)} - ${t(e.title)}</title>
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
      ${o.logoUrl?`<img class="brand-logo" src="${t(o.logoUrl)}" alt="${t(s)}" />`:""}
      <div>
        <div class="brand">${t(s)}</div>
        <span class="doc-badge">Proforma / CotizaciÃ³n Comercial</span>
      </div>
    </div>
    <div class="meta">
      <div><strong>NÂ° Proforma:</strong> ${t(x)}</div>
      <div><strong>EmisiÃ³n:</strong> ${t(C)}</div>
      <div><strong>VÃ¡lida hasta:</strong> ${t(z)}</div>
    </div>
  </div>

  <div class="grid-2">
    <div class="box">
      <div class="box-title">Datos del Cliente</div>
      <div><strong>Nombre:</strong> ${t(o.clientName||"Cliente Preferente")}</div>
      ${o.clientPhone?`<div><strong>TelÃ©fono:</strong> ${t(o.clientPhone)}</div>`:""}
      ${o.clientEmail?`<div><strong>Correo:</strong> ${t(o.clientEmail)}</div>`:""}
    </div>
    <div class="box">
      <div class="box-title">Inmueble Cotizado</div>
      <div><strong>Unidad:</strong> ${t(e.title)} (${t(e.code||e.id)})</div>
      ${e.projectName?`<div><strong>Proyecto:</strong> ${t(e.projectName)}</div>`:"<div><strong>Modalidad:</strong> Propiedad Independiente</div>"}
      <div><strong>UbicaciÃ³n:</strong> ${t(o.locationText||[e.address,e.zone,e.city].filter(Boolean).join(", ")||"Arequipa")}</div>
    </div>
  </div>

  ${h?`<img class="hero" src="${t(h)}" alt="${t(e.title)}" />`:""}

  <div class="summary-cards">
    <div class="card">
      <div class="card-label">Ãrea Total</div>
      <div class="card-val">${Number(e.areaTotal||0).toLocaleString("en-US")} mÂ²</div>
    </div>
    <div class="card">
      <div class="card-label">Tipo</div>
      <div class="card-val" style="text-transform:capitalize;">${t((e.type||"Inmueble").replace("_"," "))}</div>
    </div>
    <div class="card">
      <div class="card-label">Modalidad</div>
      <div class="card-val" style="font-size:12px;">${t(N)}</div>
    </div>
    <div class="card highlight">
      <div class="card-label">Precio Final</div>
      <div class="card-val">${a} ${d.toLocaleString("en-US")}</div>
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
        <td class="text-right">${a} ${n.toLocaleString("en-US")}</td>
      </tr>
      ${l>0?`
      <tr>
        <td>Descuento Comercial (${l}%)</td>
        <td class="text-right" style="color:#059669;">- ${a} ${r.toLocaleString("en-US")}</td>
      </tr>`:""}
      <tr class="total-row">
        <td>Precio Neto de Venta</td>
        <td class="text-right">${a} ${d.toLocaleString("en-US")}</td>
      </tr>
      ${o.paymentMode!=="contado"?`
      <tr>
        <td>Cuota Inicial (${b}%)</td>
        <td class="text-right"><strong>${a} ${g.toLocaleString("en-US")}</strong></td>
      </tr>
      <tr>
        <td>Saldo a Financiar (${i} meses${c>0?` Â· TEA ${c}%`:" Â· Sin intereses"})</td>
        <td class="text-right">${a} ${p.toLocaleString("en-US")}</td>
      </tr>
      <tr class="total-row">
        <td>Cuota Mensual Estimada (${i} cuotas)</td>
        <td class="text-right">${a} ${u.toLocaleString("en-US")} / mes</td>
      </tr>`:`
      <tr>
        <td>Forma de Pago</td>
        <td class="text-right"><strong>100% al Contado a la firma de minuta / contrato</strong></td>
      </tr>`}
    </tbody>
  </table>

  ${o.notes?`<div class="notes"><strong>Observaciones y condiciones:</strong><br/>${t(o.notes)}</div>`:""}

  <div class="footer">
    <div>
      <strong>Asesor Comercial:</strong> ${t(((y=o.agent)==null?void 0:y.name)||"Equipo Comercial")}<br/>
      ${(w=o.agent)!=null&&w.phone?`Tel: ${t(o.agent.phone)}`:""} ${(S=o.agent)!=null&&S.email?`â€¢ ${t(o.agent.email)}`:""}
    </div>
    <div style="text-align:right;">
      Esta proforma es referencial y no constituye reserva del inmueble.<br/>
      Disponibilidad sujeta a confirmaciÃ³n al momento de la separaciÃ³n.
    </div>
  </div>
</body>
</html>`,f=window.open("","_blank","width=920,height=800");if(!f){alert("Por favor permite ventanas emergentes para generar la proforma PDF.");return}f.document.open(),f.document.write(U),f.document.close()}function E(e,o="CasaYa Inmobiliaria"){const s=e.currency==="PEN"||e.currency==="S/"?"S/":"USD",a=new Date().toLocaleDateString("es-PE",{day:"2-digit",month:"long",year:"numeric"}),n=!!(e.spouseName&&e.spouseName.trim()),l=`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Contrato ${t(e.code)} - ${t(e.client)}</title>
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
    .signs { margin-top: 56px; display: grid; grid-template-columns: ${n?"repeat(3, 1fr)":"repeat(2, 1fr)"}; gap: 20px; text-align: center; font-family: system-ui, sans-serif; font-size: 11px; }
    .sign-line { border-top: 1px solid #334155; padding-top: 6px; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print"><button class="btn" onclick="window.print()">Imprimir / Guardar PDF</button></div>

  <div class="header">
    <div class="brand">${t(o)}</div>
    <div class="doc-title">Contrato Privado de ${t(e.type||"Compraventa / SeparaciÃ³n")}</div>
    <div class="code">NÂ° ${t(e.code)} Â· Emitido el ${t(a)}</div>
  </div>

  <p>Conste por el presente documento el <strong>Contrato de ${t(e.type)}</strong> que celebran de una parte <strong>${t(o)}</strong>, en adelante <strong>LA INMOBILIARIA</strong>, y de la otra parte:</p>

  <div class="box">
    <div><strong>COMPRADOR / TITULAR:</strong> ${t(e.client)}</div>
    <div><strong>Documento (DNI/RUC):</strong> ${t(e.clientDniRuc||"Por consignar")} &nbsp;Â·&nbsp; <strong>Estado Civil:</strong> ${t(e.clientMaritalStatus||"Soltero/a")}</div>
    <div><strong>Domicilio:</strong> ${t(e.clientAddress||"Por consignar")} &nbsp;Â·&nbsp; <strong>TelÃ©fono:</strong> ${t(e.clientPhone||"-")}</div>
    ${n?`<div style="margin-top:6px;padding-top:6px;border-top:1px dashed #cbd5e1;"><strong>CÃ“NYUGE / INTERVINIENTE:</strong> ${t(e.spouseName||"")} &nbsp;Â·&nbsp; <strong>DNI:</strong> ${t(e.spouseDni||"Por consignar")}</div>`:""}
  </div>

  <h3>ClÃ¡usula Primera â€” Objeto e Inmueble</h3>
  <p>Por el presente instrumento, <strong>EL COMPRADOR</strong> manifiesta su voluntad firme de adquirir / separar el inmueble identificado como <strong>${t(e.unit)}</strong>, cuyas caracterÃ­sticas, linderos y medidas perimÃ©tricas constan en la ficha tÃ©cnica y plano del proyecto.</p>

  <h3>ClÃ¡usula Segunda â€” Precio y Condiciones EconÃ³micas</h3>
  <p>El monto pactado para la presente operaciÃ³n de <strong>${t(e.type)}</strong> asciende a <strong>${s} ${Number(e.amount||0).toLocaleString("en-US",{minimumFractionDigits:2})}</strong>, pagadero conforme al cronograma acordado entre las partes y acreditado mediante comprobante bancario oficial.</p>

  ${e.notes?`<h3>ClÃ¡usula Tercera â€” Observaciones y Acuerdos Especiales</h3><p>${t(e.notes)}</p>`:""}

  <h3>Conformidad y SuscripciÃ³n</h3>
  <p>En seÃ±al de plena conformidad con todas las clÃ¡usulas que anteceden, las partes suscriben el presente documento en la ciudad de Arequipa, a los ${t(a)}.</p>

  <div class="signs">
    <div class="sign-line">
      <strong>${t(o)}</strong><br/>Representante Legal
    </div>
    <div class="sign-line">
      <strong>${t(e.client)}</strong><br/>DNI/RUC: ${t(e.clientDniRuc||"________")}<br/>EL COMPRADOR
    </div>
    ${n?`<div class="sign-line"><strong>${t(e.spouseName||"")}</strong><br/>DNI: ${t(e.spouseDni||"________")}<br/>CÃ“NYUGE</div>`:""}
  </div>
</body>
</html>`,r=window.open("","_blank","width=900,height=820");if(!r){alert("Por favor permite ventanas emergentes para generar el contrato PDF.");return}r.document.open(),r.document.write(l),r.document.close()}function I(e,o="CasaYa Inmobiliaria"){const s=e.currency==="USD"?"USD":"S/",a=`REC-${String(e.id||Date.now()).slice(-6).toUpperCase()}`,n=new Date().toLocaleDateString("es-PE",{day:"2-digit",month:"long",year:"numeric"}),l=Math.max((Number(e.amount)||0)-(Number(e.paidAmount)||0),0),r=`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Recibo de Pago ${t(a)}</title>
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
        <div class="brand">${t(o)}</div>
        <div style="font-size:11px;color:#64748b;">Comprobante Interno de Pago Â· ${t(n)}</div>
      </div>
      <div class="rec-no">${t(a)}</div>
    </div>
    <div class="grid">
      <div><strong>Recibimos de:</strong><br/>${t(e.clientName||"Cliente")} ${e.clientDocument?`(${t(e.clientDocument)})`:""}</div>
      <div><strong>Inmueble / Contrato:</strong><br/>${t(e.propertyTitle||"Inmueble")} ${e.contractCode?`Â· ${t(e.contractCode)}`:""}</div>
      <div><strong>Concepto:</strong><br/>${t(e.concept)} (Venc: ${t(e.dueDate)})</div>
      <div><strong>MÃ©todo / OperaciÃ³n:</strong><br/>${t(e.paymentMethod||"Transferencia")} ${e.voucherRef?`Â· Ref: ${t(e.voucherRef)}`:""}</div>
    </div>
    <div class="amount-box">
      <div>
        <div style="font-size:10px;text-transform:uppercase;font-weight:700;color:#065f46;">Monto Recibido</div>
        <div class="amount-val">${s} ${Number(e.paidAmount||0).toLocaleString("en-US",{minimumFractionDigits:2})}</div>
      </div>
      <div style="text-align:right;font-size:11px;color:#475569;">
        <div><strong>Cuota total:</strong> ${s} ${Number(e.amount||0).toLocaleString("en-US",{minimumFractionDigits:2})}</div>
        <div><strong>Saldo cuota:</strong> ${s} ${l.toLocaleString("en-US",{minimumFractionDigits:2})}</div>
      </div>
    </div>
  </div>
</body>
</html>`,d=window.open("","_blank","width=820,height=540");if(!d){alert("Por favor permite ventanas emergentes para generar el recibo PDF.");return}d.document.open(),d.document.write(r),d.document.close()}function F(e,o,s="CasaYa Inmobiliaria"){var p;const a=new Date().toLocaleDateString("es-PE",{day:"2-digit",month:"long",year:"numeric"}),n=((p=o[0])==null?void 0:p.currency)==="USD"?"USD":"S/",l=o.reduce((i,c)=>i+(Number(c.amount)||0),0),r=o.reduce((i,c)=>i+(Number(c.paidAmount)||0),0),d=Math.max(l-r,0),b=`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Estado de Cuenta - ${t(e.fullName)}</title>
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
      <div class="brand">${t(s)}</div>
      <div style="font-weight:700;color:#334155;">Estado de Cuenta del Cliente</div>
    </div>
    <div style="text-align:right;font-size:11px;color:#475569;">
      <div><strong>Cliente:</strong> ${t(e.fullName)}</div>
      ${e.documentNumber?`<div><strong>Doc:</strong> ${t(e.documentNumber)}</div>`:""}
      <div><strong>Fecha:</strong> ${t(a)}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Total Programado</div><div class="kpi-val">${n} ${l.toLocaleString("en-US",{minimumFractionDigits:2})}</div></div>
    <div class="kpi"><div class="kpi-label">Total Pagado</div><div class="kpi-val" style="color:#059669;">${n} ${r.toLocaleString("en-US",{minimumFractionDigits:2})}</div></div>
    <div class="kpi"><div class="kpi-label">Saldo Pendiente</div><div class="kpi-val" style="color:#004aad;">${n} ${d.toLocaleString("en-US",{minimumFractionDigits:2})}</div></div>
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
      ${o.map(i=>`<tr>
            <td>${t(i.dueDate)}</td>
            <td><strong>${t(i.concept)}</strong>${i.propertyTitle?` Â· ${t(i.propertyTitle)}`:""}</td>
            <td class="right">${n} ${Number(i.amount||0).toLocaleString("en-US",{minimumFractionDigits:2})}</td>
            <td class="right">${n} ${Number(i.paidAmount||0).toLocaleString("en-US",{minimumFractionDigits:2})}</td>
            <td style="text-transform:uppercase;font-weight:700;">${t(i.status)}</td>
            <td>${t(i.voucherRef||"-")}</td>
          </tr>`).join("")}
    </tbody>
  </table>
</body>
</html>`,g=window.open("","_blank","width=900,height=800");if(!g){alert("Por favor permite ventanas emergentes para generar el estado de cuenta PDF.");return}g.document.open(),g.document.write(b),g.document.close()}export{E as a,F as b,I as c,k as g};
