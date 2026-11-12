'use strict';
const $ = s => document.querySelector(s);
const COLORES = ['#ffe14d', '#22e6ff', '#ff2e88', '#3dff8a', '#b26bff', '#ff8a2e', '#4dd2ff', '#ff5ec4'];
const mapa = L.map('mapa', { zoomControl: false, preferCanvas: true }).setView([-17.785, -63.182], 13);
L.control.zoom({ position: 'topright' }).addTo(mapa);
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16, attribution: 'Base © Esri · Rutas © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16 }).addTo(mapa);

let RUTAS = [], LINEAS = [], capa = L.layerGroup().addTo(mapa), fondo = L.layerGroup().addTo(mapa);
let A = null, B = null, eligiendo = 'A', marcadores = {}, elegida = null;

// ---------- geometría (metros, aproximación plana: sirve a escala de ciudad) ----------
const KX = 111320 * Math.cos(-17.78 * Math.PI / 180), KY = 110570;
const xy = ([lat, lon]) => [lon * KX, lat * KY];
function distSeg(p, a, b) {
  const [px, py] = p, [ax, ay] = a, [bx, by] = b, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function cercania(ruta, p) { // distancia mínima y punto más cercano
  const q = xy(p); let best = Infinity;
  for (const l of ruta.xy) for (let i = 1; i < l.length; i++) best = Math.min(best, distSeg(q, l[i - 1], l[i]));
  return best;
}
function encuentro(r1, r2) { // dónde se acercan más dos rutas
  let best = Infinity, en = null;
  for (const l of r1.xy) for (const p of l) for (const m of r2.xy) for (let i = 1; i < m.length; i++) {
    const d = distSeg(p, m[i - 1], m[i]); if (d < best) { best = d; en = p; }
  }
  return { d: best, en: en && [en[1] / KY, en[0] / KX] };
}

// ---------- datos ----------
fetch('datos/rutas.json').then(r => r.json()).then(d => {
  RUTAS = d.rutas.map((r, i) => ({ ...r, i, xy: r.lineas.map(l => l.map(xy)) }));
  const grupos = {};
  RUTAS.forEach(r => (grupos[r.ref || r.nombre] ||= []).push(r));
  LINEAS = Object.entries(grupos).map(([ref, rs], k) => ({ ref, rutas: rs, color: COLORES[k % COLORES.length], km: Math.max(...rs.map(r => r.km)), tipo: rs[0].tipo }))
    .sort((a, b) => (parseInt(a.ref) || 999) - (parseInt(b.ref) || 999));
  LINEAS.forEach(l => l.rutas.forEach(r => r.color = l.color));
  dibujarFondo(); lista(); leerHash();
});

const nombreLinea = l => /^\d+$/.test(l.ref) ? `Línea ${l.ref}` : l.ref;
const tipoTxt = t => ({ bus: 'micro', share_taxi: 'trufi', minibus: 'minibús', trolleybus: 'trole' }[t] || t);

function dibujarFondo() {
  fondo.clearLayers();
  RUTAS.forEach(r => L.polyline(r.lineas, { color: r.color, weight: 2, opacity: .18, interactive: false }).addTo(fondo));
}

function lista() {
  const q = $('#buscar').value.trim().toLowerCase();
  $('#lista').innerHTML = LINEAS.filter(l => !q || l.ref.toLowerCase().includes(q) || l.rutas.some(r => (r.nombre + r.desde + r.hasta + r.operador).toLowerCase().includes(q)))
    .map(l => `<div class="chip${elegida === l ? ' on' : ''}" style="--c:${l.color}" data-ref="${l.ref}">${l.ref}<small>${tipoTxt(l.tipo)} · ${l.km} km</small></div>`).join('') || '<p class="aviso">Ninguna línea con ese nombre.</p>';
  document.querySelectorAll('.chip').forEach(c => c.onclick = () => mostrarLinea(LINEAS.find(l => l.ref === c.dataset.ref)));
}
$('#buscar').oninput = lista;

function mostrarLinea(l, ajustar = true) {
  elegida = elegida === l ? null : l; capa.clearLayers(); lista();
  if (!elegida) { fondo.eachLayer(x => x.setStyle({ opacity: .18 })); return; }
  fondo.eachLayer(x => x.setStyle({ opacity: .07 }));
  const grupo = L.featureGroup();
  l.rutas.forEach(r => {
    L.polyline(r.lineas, { color: '#000', weight: 9, opacity: .6 }).addTo(grupo);
    L.polyline(r.lineas, { color: l.color, weight: 5 }).bindPopup(popup(r)).addTo(grupo);
  });
  grupo.addTo(capa);
  if (ajustar) mapa.fitBounds(grupo.getBounds(), { padding: [30, 30] });
  history.replaceState(null, '', '#linea=' + encodeURIComponent(l.ref));
}
const popup = r => `<b style="color:${r.color}">${r.nombre || 'Línea ' + r.ref}</b><br>${r.desde ? r.desde + ' → ' + r.hasta + '<br>' : ''}${r.operador ? r.operador + '<br>' : ''}${tipoTxt(r.tipo)} · ${r.km} km`;

// ---------- elegir A y B ----------
function pin(letra, color) { return L.divIcon({ className: '', html: `<div class="pin" style="background:${color};color:${color}"><b>${letra}</b></div>`, iconSize: [26, 26], iconAnchor: [13, 26] }); }
function poner(cual, latlng) {
  const p = [latlng.lat, latlng.lng];
  if (cual === 'A') A = p; else B = p;
  marcadores[cual]?.remove();
  marcadores[cual] = L.marker(latlng, { icon: pin(cual, cual === 'A' ? '#3dff8a' : '#ff2e88'), draggable: true }).addTo(mapa)
    .on('dragend', e => { const ll = e.target.getLatLng(); if (cual === 'A') A = [ll.lat, ll.lng]; else B = [ll.lat, ll.lng]; buscarViaje(); });
  const b = $('#p' + cual); b.classList.add('listo'); b.querySelector('span').textContent = `${p[0].toFixed(4)}, ${p[1].toFixed(4)}`;
  eligiendo = cual === 'A' && !B ? 'B' : null; marcar();
  buscarViaje();
}
function marcar() { $('#pA').classList.toggle('activo', eligiendo === 'A'); $('#pB').classList.toggle('activo', eligiendo === 'B'); }
$('#pA').onclick = () => { eligiendo = 'A'; marcar(); };
$('#pB').onclick = () => { eligiendo = 'B'; marcar(); };
mapa.on('click', e => { if (eligiendo) poner(eligiendo, e.latlng); });
$('#limpiar').onclick = () => {
  A = B = null; eligiendo = 'A'; Object.values(marcadores).forEach(m => m.remove()); marcadores = {};
  $('#resultados').innerHTML = ''; capa.clearLayers(); elegida = null; lista(); fondo.eachLayer(x => x.setStyle({ opacity: .18 }));
  $('#pA span').textContent = 'Toca el mapa: desde dónde'; $('#pB span').textContent = 'Toca el mapa: hasta dónde';
  document.querySelectorAll('.punto').forEach(b => b.classList.remove('listo')); marcar(); history.replaceState(null, '', location.pathname);
};
$('#cam').onchange = () => buscarViaje();

// ---------- buscar viaje ----------
let opciones = [];
function buscarViaje() {
  if (!A || !B) return;
  const max = +$('#cam').value;
  const dA = RUTAS.map(r => cercania(r, A)), dB = RUTAS.map(r => cercania(r, B));
  const directas = {};
  RUTAS.forEach((r, i) => {
    if (dA[i] <= max && dB[i] <= max) {
      const k = r.ref || r.nombre, cam = dA[i] + dB[i];
      if (!directas[k] || directas[k].cam > cam) directas[k] = { tipo: 1, rutas: [r], cam, txt: `camina ${Math.round(dA[i])} m + ${Math.round(dB[i])} m` };
    }
  });
  opciones = Object.values(directas).sort((a, b) => a.cam - b.cam).slice(0, 6);
  if (opciones.length < 3) { // con un transbordo
    const cercaA = RUTAS.filter((r, i) => dA[i] <= max), cercaB = RUTAS.filter((r, i) => dB[i] <= max);
    const combos = [];
    for (const r1 of cercaA) for (const r2 of cercaB) {
      if ((r1.ref || r1.nombre) === (r2.ref || r2.nombre)) continue;
      const e = encuentro(r1, r2);
      if (e.d <= 250) combos.push({ tipo: 2, rutas: [r1, r2], en: e.en, cam: dA[r1.i] + dB[r2.i] + e.d * 2, txt: `transbordo caminando ${Math.round(e.d)} m` });
    }
    const vistos = new Set();
    combos.sort((a, b) => a.cam - b.cam).forEach(c => { const k = c.rutas.map(r => r.ref).join('>'); if (!vistos.has(k) && opciones.length < 6) { vistos.add(k); opciones.push(c); } });
  }
  $('#resultados').innerHTML = opciones.length ? opciones.map((o, i) => `<div class="res" data-i="${i}" style="--c:${o.rutas[0].color}">
      ${o.rutas.map(r => `<b style="color:${r.color}">${/^\d+$/.test(r.ref) ? 'Línea ' + r.ref : r.ref || r.nombre}</b>`).join(' → ')}
      <small>${o.tipo === 1 ? 'directo' : '1 transbordo'} · ${o.txt}</small></div>`).join('')
    : `<p class="aviso">No hay líneas a menos de ${max} m de los dos puntos. Prueba con más distancia o mueve A y B.</p>`;
  document.querySelectorAll('.res').forEach(e => e.onclick = () => verOpcion(+e.dataset.i));
  if (opciones.length) verOpcion(0);
  history.replaceState(null, '', `#a=${A.map(x => x.toFixed(5)).join(',')}&b=${B.map(x => x.toFixed(5)).join(',')}`);
}

function verOpcion(i) {
  const o = opciones[i]; capa.clearLayers(); elegida = null; lista();
  document.querySelectorAll('.res').forEach(e => e.classList.toggle('on', +e.dataset.i === i));
  fondo.eachLayer(x => x.setStyle({ opacity: .07 }));
  const g = L.featureGroup();
  o.rutas.forEach(r => { L.polyline(r.lineas, { color: '#000', weight: 9, opacity: .6 }).addTo(g); L.polyline(r.lineas, { color: r.color, weight: 5 }).bindPopup(popup(r)).addTo(g); });
  if (o.en) L.circleMarker(o.en, { radius: 9, color: '#fff', weight: 3, fillColor: '#ffe14d', fillOpacity: 1 }).bindTooltip('Transbordo', { permanent: true, direction: 'top' }).addTo(g);
  [A, B].forEach(p => L.circle(p, { radius: +$('#cam').value, color: '#fff', weight: 1, opacity: .4, fillOpacity: .04, dashArray: '4 6' }).addTo(g));
  g.addTo(capa); mapa.fitBounds(g.getBounds(), { padding: [30, 30] });
}

function leerHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('linea')) { const l = LINEAS.find(x => x.ref === h.get('linea')); if (l) mostrarLinea(l); }
  if (h.get('a') && h.get('b')) {
    const [a, b] = ['a', 'b'].map(k => h.get(k).split(',').map(Number));
    poner('A', L.latLng(a)); poner('B', L.latLng(b));
  }
}
marcar();
$('#verPanel').onclick = () => $('#panel').classList.toggle('oculto');
