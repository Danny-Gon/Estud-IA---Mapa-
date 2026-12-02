/* dash-lite: carga los datos del mapa y vuelve a dibujar la página cuando cambian los filtros.
   Reemplaza en el sitio estático las funciones que el tablero usaba dentro de Claude. */
(function () {
  const FILES = {
    conteos: { url: 'data/conteos.csv', type: 'csv' },
    perfil: { url: 'data/perfil.csv', type: 'csv' },
    barrios: { url: 'data/barrios.csv', type: 'csv' },
    geo: { url: 'data/comunas.geojson', type: 'json' },
  };
  const DEFAULTS = { capa: '', linea: '', comuna: '' };
  const store = {}, failed = {}, calcs = {}, draws = [], onDatas = [];
  let cache = {};

  const readHash = () => {
    const p = { ...DEFAULTS };
    const h = new URLSearchParams(location.hash.slice(1));
    for (const k of Object.keys(DEFAULTS)) if (h.has(k)) p[k] = h.get(k);
    return p;
  };
  const writeHash = () => {
    const h = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) h.set(k, v);
    const s = h.toString();
    history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
  };
  let params = readHash();

  const rerun = () => {
    cache = {};
    for (const f of onDatas) { try { f(); } catch (e) { console.error('onData', e); } }
    for (const [name, f] of draws)
      for (const el of document.querySelectorAll(`[data-draw="${name}"]`)) {
        try { f(el); } catch (e) { console.error('draw ' + name, e); }
      }
  };

  window.dash = {
    colors: ['var(--accent)'],
    params: () => ({ ...params }),
    setParams(p) {
      for (const [k, v] of Object.entries(p)) params[k] = v == null ? '' : String(v);
      writeHash(); rerun();
    },
    resetParams() { params = { ...DEFAULTS }; writeHash(); rerun(); },
    calc(id, o) { calcs[id] = o; },
    draw(name, f) { draws.push([name, f]); },
    onData(f) { onDatas.push(f); },
    data(id) {
      if (id in FILES) {
        if (id in store) return { status: 'ok', data: store[id] };
        return { status: failed[id] ? 'error' : 'loading', data: [] };
      }
      const c = calcs[id];
      if (!c) return { status: 'missing', data: null };
      if (id in cache) return cache[id];
      const ins = c.inputs.map((i) => dash.data(i));
      let r;
      if (ins.some((i) => i.status === 'error')) r = { status: 'error', data: null };
      else if (ins.some((i) => i.status !== 'ok')) r = { status: 'loading', data: null };
      else r = { status: 'ok', data: c.fn(...ins.map((i) => i.data)) };
      cache[id] = r;
      return r;
    },
  };

  const start = () => {
    rerun();
    Promise.all(Object.entries(FILES).map(([id, f]) =>
      (f.type === 'csv' ? d3.csv(f.url) : d3.json(f.url))
        .then((d) => { store[id] = d; })
        .catch((e) => { failed[id] = true; console.error('No se pudo cargar ' + f.url, e); })
    )).then(rerun);
    let t;
    let lastW = window.innerWidth;
    window.addEventListener('resize', () => {
      if (window.innerWidth === lastW) return;
      lastW = window.innerWidth;
      clearTimeout(t); t = setTimeout(rerun, 150);
    });
    window.addEventListener('hashchange', () => { params = readHash(); rerun(); });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
