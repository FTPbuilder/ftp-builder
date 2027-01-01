"use strict";
// FTP Builder · fond de carte du Fil : notre style sur les tuiles vectorielles OpenFreeMap (gratuites, sans clé), en clair et en sombre.
// Une seule carte MapLibre, hors écran, photographie chaque parcours : net sur les écrans des téléphones, et un seul contexte WebGL pour tout le Fil.
const MapSnap = (() => {
  const CSS = 480, TILES = 'https://tiles.openfreemap.org'; // carte de 480 px, réduite à l'affichage : plus de rues qu'à l'échelle 1
  const CREDIT = 'OpenFreeMap © OpenMapTiles · données OpenStreetMap';
  const PAL = {
    dark: { bg:'#1a202d', town:'#1e2534', wood:'#173a30', park:'#1a4236', water:'#17415d', build:'#242c3d', path:'#4f6b62', cycle:'#3f9a72', minor:'#333c4f', mid:'#465168', main:'#5b6781', high:'#727e99', edge:'#151a25', rail:'#39425a', txt:'#eef1f7', sub:'#8d97ac', wtxt:'#74b3db', peak:'#d9c08c', halo:'#141925', line:'#ff6a2b', rim:'rgba(9,12,19,.9)' },
    light: { bg:'#f4f2ed', town:'#eeebe4', wood:'#cde3c5', park:'#d8ebce', water:'#a8d2ea', build:'#e6e2d9', path:'#b9ab93', cycle:'#4aa97c', minor:'#ffffff', mid:'#ffffff', main:'#ffe3a6', high:'#ffcf85', edge:'#d8d3c8', rail:'#c9c5bd', txt:'#2c3342', sub:'#7b8190', wtxt:'#3c7ea8', peak:'#8a6a35', halo:'#ffffff', line:'#f04e14', rim:'rgba(255,255,255,.95)' },
  };
  const theme = () => { const t = document.documentElement.dataset.theme; return t === 'light' || t === 'dark' ? t : matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; };
  function style(k){
    const c = PAL[k], src = { source:'omt' }, W = (...z) => ['interpolate', ['exponential', 1.5], ['zoom'], ...z], cls = (...v) => ['in', ['get', 'class'], ['literal', v]];
    const name = ['coalesce', ['get', 'name:fr'], ['get', 'name:latin'], ['get', 'name']];
    const fill = (id, sl, filter, color, o = {}) => ({ id, type:'fill', ...src, 'source-layer':sl, ...(filter ? { filter } : {}), ...o, paint:{ 'fill-color':color, 'fill-antialias':true } });
    const line = (id, sl, filter, color, width, o = {}) => ({ id, type:'line', ...src, 'source-layer':sl, filter: sl === 'transportation' ? ['all', filter, ['!=', ['get', 'brunnel'], 'tunnel']] : filter, ...(o.minzoom ? { minzoom:o.minzoom } : {}), layout:{ 'line-cap':o.dash ? 'butt' : 'round', 'line-join':'round' }, paint:{ 'line-color':color, 'line-width':width, ...(o.dash ? { 'line-dasharray':o.dash } : {}) } });
    const text = (id, sl, filter, color, size, o = {}) => ({ id, type:'symbol', ...src, 'source-layer':sl, filter, ...(o.minzoom ? { minzoom:o.minzoom } : {}), layout:{ 'text-field':o.field || name, 'text-font':[o.font || 'Noto Sans Regular'], 'text-size':size, 'text-max-width':8, 'text-padding':o.pad ?? 6, ...(o.layout || {}) }, paint:{ 'text-color':color, 'text-halo-color':c.halo, 'text-halo-width':1.6 } });
    const road = [['mid', cls('secondary', 'tertiary'), W(9, .6, 12, 2, 16, 11)], ['main', cls('primary', 'trunk'), W(7, .7, 12, 3, 16, 14)], ['high', cls('motorway'), W(6, .8, 12, 3.6, 16, 16)]];
    return { version:8, glyphs:`${TILES}/fonts/{fontstack}/{range}.pbf`, sources:{ omt:{ type:'vector', url:`${TILES}/planet` } }, layers:[
      { id:'bg', type:'background', paint:{ 'background-color':c.bg } },
      fill('town', 'landuse', cls('residential', 'commercial', 'industrial', 'retail'), c.town),
      fill('grass', 'landcover', cls('grass', 'wetland'), c.park), fill('park', 'park', null, c.park, { minzoom:10 }), fill('wood', 'landcover', cls('wood'), c.wood),
      fill('water', 'water', null, c.water), line('river', 'waterway', cls('river', 'canal', 'stream'), c.water, W(8, .8, 14, 3)),
      fill('build', 'building', null, c.build, { minzoom:14 }),
      line('rail', 'transportation', cls('rail', 'transit'), c.rail, W(10, .7, 15, 2), { minzoom:10, dash:[3, 2] }),
      line('path', 'transportation', cls('path', 'track'), c.path, W(12, .7, 16, 2.2), { minzoom:12, dash:[2.5, 1.8] }),
      line('minor-e', 'transportation', cls('minor', 'service'), c.edge, W(12, 1.2, 16, 9.5), { minzoom:12.5 }), line('minor', 'transportation', cls('minor', 'service'), c.minor, W(11, .5, 13, 1.4, 16, 8), { minzoom:11 }),
      ...road.map(([id, f, w]) => line(id + '-e', 'transportation', f, c.edge, ['interpolate', ['exponential', 1.5], ['zoom'], ...w.slice(3).map((v, i) => i % 2 ? v*1.25 + .8 : v)])),
      ...road.map(([id, f, w]) => line(id, 'transportation', f, c[id], w)),
      line('cycle', 'transportation', ['==', ['get', 'subclass'], 'cycleway'], c.cycle, W(12, .9, 16, 2.6), { minzoom:12 }),
      text('wname', 'water_name', ['has', 'name'], c.wtxt, 14, { font:'Noto Sans Italic' }),
      text('rname', 'waterway', cls('river'), c.wtxt, 13, { font:'Noto Sans Italic', minzoom:11, layout:{ 'symbol-placement':'line', 'symbol-spacing':400 } }),
      text('peak', 'mountain_peak', ['all', ['has', 'name'], ['has', 'ele']], c.peak, 13, { minzoom:9, field:['concat', '▲ ', name, '\n', ['to-string', ['get', 'ele']], ' m'] }),
      text('sub', 'place', cls('suburb', 'quarter', 'neighbourhood', 'hamlet'), c.sub, 12, { minzoom:12, pad:12, layout:{ 'text-transform':'uppercase', 'text-letter-spacing':.08, 'symbol-sort-key':['get', 'rank'] } }),
      text('village', 'place', cls('village'), c.txt, W(9, 12, 14, 17), { minzoom:9.5, pad:10, layout:{ 'symbol-sort-key':['get', 'rank'] } }),
      text('city', 'place', cls('city', 'town'), c.txt, W(7, 14, 13, 23), { font:'Noto Sans Bold', pad:10, layout:{ 'symbol-sort-key':['get', 'rank'] } }),
    ] };
  }
  let map = null, mapTheme = null, queue = Promise.resolve(), idle = 0;
  function close(){ const m = map; map = null; if (m) { const el = m.getContainer(); m.remove(); el.remove(); } }
  async function ensure(k){
    const ML = await Library.loadML();
    if (map && mapTheme !== k) close();
    if (map) return;
    const el = document.createElement('div'); el.className = 'fsnap'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el);
    try { map = new ML.Map({ container:el, style:style(k), center:[2.3, 48.8], zoom:10, interactive:false, attributionControl:false, fadeDuration:0, preserveDrawingBuffer:true, pixelRatio:2 }); }
    catch (e) { el.remove(); throw e; }
    mapTheme = k; map.on('error', e => console.warn('fond du Fil', e?.error?.message || e));
  }
  // dessine le fond centré sur (lon, lat) ; span = pixels de la carte pour un tour du monde, à l'échelle du carré affiché. Renvoie false si le fond n'est pas disponible.
  function shot({ lon, lat, span, size, k, want, draw }){
    return queue = queue.then(async () => {
      if (!want()) return null; // déjà sorti de l'écran
      clearTimeout(idle);
      try {
        await ensure(k); const m = map;
        m.jumpTo({ center:[lon, lat], zoom:Math.log2(span*CSS/size/512) });
        const ok = await new Promise(res => { const t = setTimeout(() => res(false), 12000); m.once('idle', () => { clearTimeout(t); res(true); }); m.triggerRepaint(); });
        if (!ok || !m.queryRenderedFeatures().length) { close(); return false; } // rien de dessiné : tuiles injoignables (une police ou une tuile manquante n'empêche pas le reste)
        draw(m.getCanvas()); return true;
      } catch (e) { console.warn('fond du Fil', e); close(); return false; }
      finally { idle = setTimeout(close, 20000); } // libère la mémoire graphique
    });
  }
  return { shot, style, theme, PAL, CREDIT };
})();
