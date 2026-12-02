/* Dibujo del mapa y la ficha de Estud-IA. Requiere d3 y dash-lite.js. */
{
  const L = d3.formatLocale({decimal: ',', thousands: '.', grouping: [3], currency: ['$', '']});
  window.emInt = L.format(',d');
  window.emPct = (v) => (v == null || isNaN(v)) ? '—' : (v > 0 && v < 0.1) ? '< 0,1 %' : L.format(',.1f')(v).replace(/,0$/, '') + ' %';
  window.emOk = (...ids) => ids.every((id) => dash.data(id).status === 'ok');
  window.emFail = (...ids) => ids.some((id) => dash.data(id).status === 'error');
  window.emDash = (el, ...ids) => { el.textContent = emFail(...ids) ? 'No se pudo cargar' : '—'; };
  window.emFill = (p) => `color-mix(in oklab, ${dash.colors[0]} ${Math.round(p)}%, var(--color-bg))`;

  dash.calc('por_comuna', {
    title: 'Estudiantes por zona (con filtros)',
    description: 'Suma de estudiantes por comuna o corregimiento según la capa y la línea elegidas, con su porcentaje del total y su puesto.',
    inputs: ['conteos'],
    fn: (conteos) => {
      const {capa = '', linea = ''} = dash.params();
      const m = new Map();
      for (const r of conteos) {
        const k = +r.cod;
        if (!m.has(k)) m.set(k, {cod: k, comuna: r.comuna, tipo: r.tipo, estudiantes: 0});
        if ((!capa || r.capa === capa) && (!linea || r.linea === linea)) m.get(k).estudiantes += +r.estudiantes;
      }
      const rows = [...m.values()];
      const total = d3.sum(rows, (d) => d.estudiantes);
      rows.sort((a, b) => (a.cod === 0) - (b.cod === 0) || b.estudiantes - a.estudiantes || a.cod - b.cod);
      rows.forEach((d, i) => { d.pct = total ? Math.round(d.estudiantes / total * 1000) / 10 : 0; d.puesto = d.cod === 0 ? null : i + 1; });
      return rows;
    }
  });

  dash.calc('resumen', {
    title: 'Resumen de concentración',
    description: 'Total de estudiantes, zona con más estudiantes y peso de las cinco primeras zonas, con los filtros aplicados.',
    inputs: ['por_comuna'],
    fn: (porComuna) => {
      const total = d3.sum(porComuna, (d) => d.estudiantes);
      const zonas = porComuna.filter((d) => d.cod !== 0);
      const sin_comuna = total - d3.sum(zonas, (d) => d.estudiantes);
      const top = zonas[0] || {};
      const top5 = d3.sum(zonas.slice(0, 5), (d) => d.estudiantes);
      return [{total, sin_comuna, top_comuna: top.comuna ?? '', top_pct: top.pct ?? 0, top5_pct: total ? Math.round(top5 / total * 1000) / 10 : 0}];
    }
  });

  dash.calc('sel', {
    title: 'Zona seleccionada',
    description: 'Estudiantes, porcentaje del total y puesto de la zona elegida, o el total de la ciudad si no hay zona elegida.',
    inputs: ['por_comuna'],
    fn: (porComuna) => {
      const {comuna = ''} = dash.params();
      const total = d3.sum(porComuna, (d) => d.estudiantes);
      const r = porComuna.find((d) => String(d.cod) === String(comuna));
      if (!r) return [{nombre: 'Toda la ciudad', estudiantes: total, pct: 100, puesto: null}];
      return [{nombre: r.comuna, estudiantes: r.estudiantes, pct: r.pct, puesto: r.puesto}];
    }
  });

  dash.calc('lineas_sel', {
    title: 'Líneas de formación de la selección',
    description: 'Estudiantes por línea de formación en la zona y la capa elegidas, con su porcentaje.',
    inputs: ['conteos'],
    fn: (conteos) => {
      const {capa = '', comuna = ''} = dash.params();
      const rows = d3.rollups(conteos.filter((r) => (!capa || r.capa === capa) && (!comuna || String(r.cod) === String(comuna))),
        (v) => d3.sum(v, (r) => +r.estudiantes), (r) => r.linea).map(([linea, estudiantes]) => ({linea, estudiantes}));
      const total = d3.sum(rows, (d) => d.estudiantes);
      rows.forEach((d) => { d.pct = total ? Math.round(d.estudiantes / total * 1000) / 10 : 0; });
      return rows.sort((a, b) => b.estudiantes - a.estudiantes);
    }
  });

  dash.calc('perfil_sel', {
    title: 'Perfil de la selección',
    description: 'Estudiantes por categoría de sexo, edad, estrato, nivel educativo y condiciones de inscripción, con su porcentaje dentro de cada dimensión.',
    inputs: ['perfil'],
    fn: (perfil) => {
      const {capa = '', linea = '', comuna = ''} = dash.params();
      const cats = new Map();
      for (const r of perfil) cats.set(r.dimension + '|' + r.categoria, {dimension: r.dimension, categoria: r.categoria, orden: +r.orden, estudiantes: 0});
      for (const r of perfil) {
        if ((!capa || r.capa === capa) && (!linea || r.linea === linea) && (!comuna || String(r.cod) === String(comuna)))
          cats.get(r.dimension + '|' + r.categoria).estudiantes += +r.estudiantes;
      }
      const rows = [...cats.values()];
      const tot = d3.rollup(rows, (v) => d3.sum(v, (d) => d.estudiantes), (d) => d.dimension);
      rows.forEach((d) => { const t = tot.get(d.dimension); d.pct = t ? Math.round(d.estudiantes / t * 1000) / 10 : 0; });
      return rows.sort((a, b) => d3.ascending(a.dimension, b.dimension) || a.orden - b.orden);
    }
  });

  dash.calc('barrios_sel', {
    title: 'Barrios con más estudiantes',
    description: 'Los diez barrios con más estudiantes en la selección, con su porcentaje del total seleccionado.',
    inputs: ['barrios'],
    fn: (barrios) => {
      const {capa = '', linea = '', comuna = ''} = dash.params();
      const f = barrios.filter((r) => (!capa || r.capa === capa) && (!linea || r.linea === linea) && (!comuna || String(r.cod) === String(comuna)));
      const total = d3.sum(f, (r) => +r.estudiantes);
      const rows = d3.rollups(f, (v) => d3.sum(v, (r) => +r.estudiantes), (r) => r.barrio)
        .map(([barrio, estudiantes]) => ({barrio, estudiantes, pct: total ? Math.round(estudiantes / total * 1000) / 10 : 0}));
      return rows.sort((a, b) => b.estudiantes - a.estudiantes).slice(0, 10);
    }
  });

  const pick = (cod) => {
    const cur = String(dash.params().comuna ?? '');
    dash.setParams({comuna: String(cod) === cur ? '' : String(cod)});
  };
  window.emPick = pick;

  for (const s of document.querySelectorAll('#f-capa')) s.addEventListener('change', () => dash.setParams({capa: s.value}));
  for (const s of document.querySelectorAll('#f-linea')) s.addEventListener('change', () => dash.setParams({linea: s.value}));
  for (const s of document.querySelectorAll('#f-comuna')) s.addEventListener('change', () => dash.setParams({comuna: s.value}));
  for (const b of document.querySelectorAll('#f-reset')) b.addEventListener('click', () => dash.resetParams());

  dash.onData(() => {
    const p = dash.params();
    for (const [id, k] of [['#f-capa', 'capa'], ['#f-linea', 'linea'], ['#f-comuna', 'comuna']])
      for (const s of document.querySelectorAll(id)) if (document.activeElement !== s) s.value = String(p[k] ?? '');
    const st = dash.data('por_comuna').status;
    if (st !== 'loading') for (const el of document.querySelectorAll('.dash-skeleton')) el.classList.remove('dash-skeleton');
    const s = dash.data('sel');
    const few = s.status === 'ok' && s.data[0] && s.data[0].estudiantes < 30;
    for (const el of document.querySelectorAll('#aviso-pocos')) el.hidden = !few;
    const lin = !!p.linea;
    for (const el of document.querySelectorAll('#h-lineas')) el.hidden = lin;
    const rs = dash.data('resumen');
    const sinC = rs.status === 'ok' && rs.data[0] ? rs.data[0].sin_comuna : 0;
    for (const el of document.querySelectorAll('#sin-comuna')) el.hidden = !sinC;
  });

  const txt = (name, src, f) => dash.draw(name, (el) => {
    const d = dash.data(src);
    if (d.status !== 'ok' || !d.data[0]) return emDash(el, src);
    el.textContent = f(d.data[0]);
  });
  txt('t_top', 'resumen', (r) => r.top_comuna);
  txt('t_toppct', 'resumen', (r) => emPct(r.top_pct));
  txt('t_top5', 'resumen', (r) => emPct(r.top5_pct));
  txt('t_total', 'resumen', (r) => emInt(r.total));
  txt('t_sin', 'resumen', (r) => emInt(r.sin_comuna));
  txt('sel_nombre', 'sel', (r) => r.nombre);
  txt('sel_est', 'sel', (r) => emInt(r.estudiantes));
  txt('sel_pct', 'sel', (r) => emPct(r.pct));
  txt('sel_pos', 'sel', (r) => r.puesto == null ? '—' : String(r.puesto));

  dash.draw('filtro', (el) => {
    const {capa = '', linea = ''} = dash.params();
    const parts = [capa ? 'capa ' + capa : 'todas las capas', linea ? 'línea ' + linea : 'todas las líneas'];
    el.textContent = 'Mostrando ' + parts.join(' y ') + '. Lugar de residencia según el formulario de inscripción.';
  });

  dash.draw('mapa', (el) => {
    const g = dash.data('geo'), c = dash.data('por_comuna');
    if (g.status !== 'ok' || c.status !== 'ok' || !g.data || !g.data.features) return emDash(el, 'geo', 'por_comuna');
    const sel = String(dash.params().comuna ?? '');
    const byCod = new Map(c.data.map((d) => [d.cod, d]));
    const max = d3.max(c.data.filter((d) => d.cod !== 0), (d) => d.estudiantes) || 1;
    const W = el.clientWidth || 600, H = Math.max(300, Math.min(W * 0.86, 640));
    const proj = d3.geoIdentity().reflectY(true).fitExtent([[6, 6], [W - 6, H - 6]], g.data);
    const path = d3.geoPath(proj);
    const fill = (d) => { const r = byCod.get(+d.properties.cod); return emFill(r && r.estudiantes ? 10 + 90 * Math.sqrt(r.estudiantes / max) : 4); };
    el.replaceChildren();
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H)
      .attr('role', 'img').attr('aria-label', 'Mapa de Medellín con la cantidad de estudiantes por comuna y corregimiento');
    const tip = d3.select(el).append('div').attr('class', 'em-tip').style('display', 'none');
    const feats = g.data.features.slice().sort((a, b) => (String(a.properties.cod) === sel) - (String(b.properties.cod) === sel));
    svg.append('g').selectAll('path').data(feats).join('path')
      .attr('d', path).attr('class', (d) => String(d.properties.cod) === sel ? 'on' : null)
      .style('fill', fill).attr('tabindex', 0)
      .attr('aria-label', (d) => { const r = byCod.get(+d.properties.cod); return `${d.properties.nombre}: ${r ? emInt(r.estudiantes) : 0} estudiantes`; })
      .on('click', (e, d) => emPick(d.properties.cod))
      .on('keydown', (e, d) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); emPick(d.properties.cod); } })
      .on('mousemove', (e, d) => {
        const r = byCod.get(+d.properties.cod) || {estudiantes: 0, pct: 0, puesto: '—'};
        const [x, y] = d3.pointer(e, el);
        tip.style('display', null).selectAll('*').remove();
        tip.append('div').style('font-weight', 600).text(`${d.properties.cod} · ${d.properties.nombre}`);
        tip.append('div').text(`${emInt(r.estudiantes)} estudiantes · ${emPct(r.pct)}`);
        tip.append('div').attr('class', 'em-muted').text(`Puesto ${r.puesto} de 21`);
        const tw = tip.node().offsetWidth, th = tip.node().offsetHeight;
        tip.style('left', Math.max(0, Math.min(W - tw, x + 12)) + 'px').style('top', Math.max(0, y - th - 10) + 'px');
      })
      .on('mouseleave', () => tip.style('display', 'none'));
    if (W >= 480) {
      svg.append('g').selectAll('text').data(g.data.features).join('text')
        .attr('transform', (d) => `translate(${path.centroid(d)})`).attr('text-anchor', 'middle').attr('dy', '0.35em')
        .text((d) => { const r = byCod.get(+d.properties.cod); return r ? emInt(r.estudiantes) : ''; });
    }
    const leg = d3.select(el).append('div').attr('class', 'em-leg');
    leg.append('span').text('0');
    leg.append('i').style('background', `linear-gradient(90deg, ${emFill(4)}, ${emFill(55)}, ${emFill(100)})`);
    leg.append('span').text(emInt(max) + ' estudiantes');
  });

  const bars = (el, rows, label, hiKey) => {
    el.replaceChildren();
    const max = d3.max(rows, (d) => d.pct) || 1;
    for (const d of rows) {
      const row = document.createElement('div'); row.className = 'em-bar' + (hiKey && hiKey(d) ? ' hi' : '');
      const a = document.createElement('span'); a.textContent = label(d);
      const t = document.createElement('div'); t.className = 't';
      const s = document.createElement('span'); s.style.width = (d.pct / max * 100) + '%'; s.style.background = dash.colors[0]; t.append(s);
      const v = document.createElement('span'); v.className = 'v'; v.textContent = emPct(d.pct); v.title = emInt(d.estudiantes) + ' estudiantes';
      row.append(a, t, v); el.append(row);
    }
  };

  dash.draw('lineas', (el) => {
    const d = dash.data('lineas_sel');
    if (d.status !== 'ok') return emDash(el, 'lineas_sel');
    bars(el, d.data, (r) => r.linea);
  });

  dash.draw('perfil', (el) => {
    const d = dash.data('perfil_sel');
    if (d.status !== 'ok') return emDash(el, 'perfil_sel');
    el.replaceChildren();
    for (const dim of ['Sexo', 'Edad', 'Estrato', 'Nivel educativo']) {
      const rows = d.data.filter((r) => r.dimension === dim && !(r.categoria === 'Sin dato' || r.categoria === 'No reporta') || (r.dimension === dim && r.estudiantes > 0 && (r.categoria === 'Sin dato' || r.categoria === 'No reporta')));
      const h = document.createElement('div'); h.className = 'em-muted'; h.style.margin = '10px 0 4px'; h.textContent = dim;
      const box = document.createElement('div'); box.className = 'em-bars';
      el.append(h, box);
      bars(box, rows, (r) => r.categoria, (r) => dim === 'Edad' && r.categoria === '18 a 28');
    }
  });

  dash.draw('ind', (el) => {
    const d = dash.data('perfil_sel');
    if (d.status !== 'ok') return emDash(el, 'perfil_sel');
    const r = d.data.find((x) => x.dimension === el.dataset.dim && x.categoria === 'Sí');
    el.textContent = r ? emPct(r.pct) : '—';
    el.title = r ? emInt(r.estudiantes) + ' estudiantes' : '';
  });

  dash.draw('ranking', (el) => {
    const d = dash.data('por_comuna');
    if (d.status !== 'ok') { el.replaceChildren(); return; }
    const sel = String(dash.params().comuna ?? '');
    const max = d3.max(d.data.filter((r) => r.cod !== 0), (r) => r.estudiantes) || 1;
    el.replaceChildren();
    for (const r of d.data) {
      if (r.cod === 0 && !r.estudiantes) continue;
      const tr = document.createElement('tr'); tr.className = 'em-row' + (String(r.cod) === sel ? ' on' : ''); tr.dataset.key = String(r.cod); tr.tabIndex = 0;
      const c0 = document.createElement('td'); c0.className = 'n'; c0.textContent = r.puesto ?? '';
      const c1 = document.createElement('td'); c1.textContent = r.comuna + ' ';
      const tag = document.createElement('span'); tag.className = 'em-tag'; tag.textContent = r.cod === 0 ? 'fuera del mapa' : r.tipo === 'Corregimiento' ? 'correg.' : 'C' + r.cod; c1.append(tag);
      const c2 = document.createElement('td'); c2.className = 'n'; c2.textContent = emInt(r.estudiantes);
      const c3 = document.createElement('td'); c3.className = 'n'; c3.textContent = emPct(r.pct);
      const c4 = document.createElement('td'); c4.className = 'bar';
      const s = document.createElement('span'); s.style.width = (r.estudiantes / max * 100) + '%'; s.style.background = emFill(r.estudiantes ? 10 + 90 * Math.sqrt(r.estudiantes / max) : 4); c4.append(s);
      tr.append(c0, c1, c2, c3, c4);
      if (r.cod !== 0) {
        tr.addEventListener('click', () => emPick(r.cod));
        tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') emPick(r.cod); });
      } else { tr.className = ''; tr.tabIndex = -1; }
      el.append(tr);
    }
  });

  dash.draw('barrios_ambito', (el) => {
    const s = dash.data('sel');
    el.textContent = s.status === 'ok' && s.data[0] ? 'Ámbito: ' + s.data[0].nombre + '.' : '—';
  });

  dash.draw('barrios', (el) => {
    const d = dash.data('barrios_sel');
    el.replaceChildren();
    if (d.status !== 'ok') return;
    for (const r of d.data) {
      const tr = document.createElement('tr'); tr.dataset.key = r.barrio.replace(/[%&=]/g, encodeURIComponent);
      const a = document.createElement('td'); a.textContent = r.barrio;
      const b = document.createElement('td'); b.className = 'n'; b.textContent = emInt(r.estudiantes);
      const c = document.createElement('td'); c.className = 'n'; c.textContent = emPct(r.pct);
      tr.append(a, b, c); el.append(tr);
    }
  });
}
