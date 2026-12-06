'use strict';
// Colección de cartas (página web): lee datos.json (que genera el juego) y muestra el leaderboard, los logros
// y la colección de cada viewer. Direcciones: ./ (leaderboard), ?tabla=logros, ?ver=logros (todos los logros),
// ?u=nombre (colección de alguien) y ?u=nombre&ver=logros (sus logros).
// rarezas de menos a más valiosa (los nombres de la izquierda son los de los archivos)
const VERSIONES = ['monochrome', 'color', 'diamante', 'holo', 'oro', 'galaxia'];
const ESPECIALES = ['diamante', 'holo', 'oro', 'galaxia'];
const NOMBRE = { monochrome: 'Monochrome', color: 'Normal', diamante: 'Rare', holo: 'Super Rare', oro: 'Ultra Rare', galaxia: 'Rare Galaxy' };
const CORTO = { diamante: 'R', holo: 'SR', oro: 'UR', galaxia: 'RG' };
const NIVELES = ['bronce', 'plata', 'oro', 'platino'];
const ICONO = { bronce: '🥉', plata: '🥈', oro: '🥇', platino: '🏆' };
const NOMBRE_NIVEL = { bronce: 'Bronce', plata: 'Plata', oro: 'Oro', platino: 'Platino' };
const $ = id => document.getElementById(id);
let D = null, actual = null, filtro = 'todas', tabla = 'mes';

// imagen de una carta: las cartas con copias livianas usan .webp (y una miniatura en la lista); las demás, .png
const img = (c, v, mini) => `cartas/${encodeURIComponent(c.id)}_${v}${c.web ? (mini ? '_mini' : '') + '.webp' : '.png'}`;
const mejor = vs => [...VERSIONES].reverse().find(v => vs && vs[v]) || null;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const estrella = '<img src="starchip.svg" alt="" class="estrella">';
const mayuscula = s => s.charAt(0).toUpperCase() + s.slice(1);
const fecha = iso => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
const nombreConColor = u => `<span${u.luce?.color ? ` style="color:${u.luce.color}"` : ''}>${esc(u.nombre)}</span>`;
const tituloDe = u => u.luce?.titulo ? `<span class="titulo-u">${esc(u.luce.titulo)}</span>` : '';
const nLogros = u => D.logros.filter(l => u.logros?.[l.id]).length;

/** Foto con el marco que tenga puesto (tienda de lucimiento). */
function avatar(u, clase = '') {
  const m = u.luce?.marco, html = foto(u, clase);
  return Array.isArray(m) && m.length ? `<span class="marco ${clase}" style="--marco:linear-gradient(135deg,${m.join(',')});--brillo:${m[2] || m[0]}">${html}</span>` : html;
}
/** Foto de Twitch (la sirve Twitch, en 70×70) o, si no hay, la inicial del nombre. */
function foto(u, clase = '') {
  const inicial = esc((u.nombre || '?').charAt(0).toUpperCase());
  const tono = [...(u.login || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  const letra = `<span class="avatar ${clase}" style="--tono:${tono}" aria-hidden="true">${inicial}</span>`;
  if (!u.foto || !/^https:\/\//.test(u.foto)) return letra;
  const chica = u.foto.replace(/-\d+x\d+\.(png|jpe?g|webp)$/i, '-70x70.$1');
  // si la de 70×70 no existe se usa la original; si tampoco carga, la inicial
  return `<img class="avatar ${clase}" src="${esc(chica)}" alt="" loading="lazy" referrerpolicy="no-referrer"
    onerror="if(this.src!=='${esc(u.foto)}'){this.src='${esc(u.foto)}'}else{this.outerHTML=this.dataset.letra}" data-letra="${esc(letra)}">`;
}

async function iniciar() {
  try {
    const r = await fetch('datos.json?' + Date.now());
    D = await r.json();
  } catch (e) {
    document.querySelector('main').innerHTML = '<div class="tarjeta"><h2>No pude cargar la colección</h2><p class="nota">Inténtalo de nuevo en un rato.</p></div>';
    return;
  }
  D.logros ||= []; D.leaderboard ||= { ganadores: [], puntosCarta: {} };
  for (const u of D.usuarios) { u.logros ||= {}; u.puntos ||= { cartas: 0, logros: 0, total: 0, mes: 0, mesUltimo: '' }; }
  document.title = `Colección de cartas · ${D.juego}`;
  $('titulo').textContent = `Colección de cartas · ${D.juego}`;
  $('actualizado').textContent = 'Actualizado: ' + new Date(D.generado).toLocaleString('es');
  $('nombres').innerHTML = D.usuarios.map(u => `<option value="${esc(u.nombre)}">`).join('');
  pintarPremio(); pintarGanadores(); pintarTodosLosLogros(); pintarTienda();
  document.querySelector('[data-menu="tienda"]').hidden = !(D.tienda || []).length;
  const pc = D.leaderboard.puntosCarta || {};
  $('como-puntos').innerHTML = Object.keys(pc).length
    ? `Puntaje del leaderboard: cada carta nueva, o una rareza nueva de una carta que ya tenías, suma ${VERSIONES.map(v => `${NOMBRE[v]} ${pc[v]}`).join(' · ')}. Más los puntos de tus logros. Las copias repetidas no suman.` : '';
  ruta();
}

// ---------------- navegación
function ruta() {
  const p = new URLSearchParams(location.search);
  const u = p.get('u'), ver = p.get('ver');
  tabla = TABLAS[p.get('tabla')] ? p.get('tabla') : 'mes';
  for (const id of ['vista-inicio', 'vista-logros', 'vista-tienda', 'vista-usuario', 'vista-error']) $(id).hidden = true;
  document.querySelectorAll('[data-menu]').forEach(a => a.removeAttribute('aria-current'));
  if (u) return mostrarUsuario(u, ver === 'logros' ? 'logros' : 'cartas');
  actual = null;
  if (ver === 'logros' || ver === 'tienda') { $('vista-' + ver).hidden = false; document.querySelector(`[data-menu="${ver}"]`).setAttribute('aria-current', 'page'); return; }
  $('vista-inicio').hidden = false; document.querySelector('[data-menu="inicio"]').setAttribute('aria-current', 'page');
  pintarRanking();
}
function ir(params) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
  history.pushState(null, '', q.toString() ? '?' + q : './');
  ruta();
}

// ---------------- leaderboard
const TABLAS = {
  mes: {
    valor: u => u.puntos.mes, unidad: 'pts',
    orden: (a, b) => b.puntos.mes - a.puntos.mes || (a.puntos.mesUltimo || '').localeCompare(b.puntos.mesUltimo || ''),
    nota: () => `Puntos de ${D.leaderboard.nombreMes || 'este mes'}: cartas nuevas y logros conseguidos este mes. En un empate gana quien llegó primero.`,
  },
  historico: { valor: u => u.puntos.total, unidad: 'pts', nota: () => 'Lo mismo que el mes, pero desde siempre: cartas nuevas más logros.' },
  logros: {
    valor: u => u.puntos.logros, unidad: 'pts', sub: u => `${nLogros(u)} ${nLogros(u) === 1 ? 'logro' : 'logros'}`,
    nota: () => 'Puntos de logro: ' + NIVELES.map(n => { const l = D.logros.find(x => x.nivel === n); return l ? `${ICONO[n]} ${l.puntos}` : ''; }).filter(Boolean).join(' · ') + '.',
  },
  coleccion: { valor: u => u.distintas, unidad: '', barra: true, nota: () => 'Cartas distintas, en cualquier rareza.' },
  rarezas: {
    valor: u => u.puntos.cartas, unidad: 'pts',
    sub: u => { const c = cuentaRarezas(u); return [...ESPECIALES].reverse().filter(v => c[v]).map(v => `<span class="v-${v}">${CORTO[v]} ${c[v]}</span>`).join(' · '); },
    nota: () => 'Puntos de las cartas: cada carta en cada rareza suma una vez, y más cuanto más rara.',
  },
};
function cuentaRarezas(u) {
  const c = Object.fromEntries(VERSIONES.map(v => [v, 0]));
  for (const vs of Object.values(u.cartas)) for (const v of VERSIONES) if (vs[v]) c[v]++;
  return c;
}
function ordenados(clave) {
  const t = TABLAS[clave];
  return D.usuarios.filter(u => t.valor(u) > 0).sort((a, b) => (t.orden ? t.orden(a, b) : t.valor(b) - t.valor(a)) || a.nombre.localeCompare(b.nombre));
}
/** Puesto de cada viewer en la tabla del mes (tu canal y los viewers de prueba no ocupan puesto: no compiten por el premio). */
function puestosDelMes() {
  const r = new Map(); let n = 0;
  for (const u of ordenados('mes')) r.set(u.login, u.sinPremio || u.prueba ? null : ++n);
  return r;
}

function pintarRanking() {
  const t = TABLAS[tabla], total = D.cartas.length, lista = ordenados(tabla).slice(0, 50);
  document.querySelectorAll('[data-tabla]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tabla === tabla)));
  $('premio').hidden = tabla !== 'mes' || !D.leaderboard.premio;
  $('tabla-nota').textContent = t.nota();
  $('sin-datos').hidden = lista.length > 0;
  const puestos = tabla === 'mes' ? puestosDelMes() : null;
  let n = 0;
  $('ranking').innerHTML = lista.map(u => {
    const pos = puestos ? puestos.get(u.login) : ++n;
    const medalla = puestos && pos && pos <= 3 ? ` medalla-${pos}` : '';
    const valor = t.barra ? `${u.distintas}/${total}` : `${t.valor(u)}${t.unidad ? ' ' + t.unidad : ''}`;
    const sub = t.barra ? `<span class="mini"><i style="width:${(100 * u.distintas / total).toFixed(1)}%"></i></span>` : t.sub ? `<span class="sub">${t.sub(u)}</span>` : '';
    const etiqueta = u.prueba ? ' <small class="nota">(prueba)</small>' : tabla === 'mes' && u.sinPremio ? ' <small class="etiqueta">streamer · fuera del premio</small>' : '';
    return `<li class="fila${medalla}"><a href="?u=${encodeURIComponent(u.login)}">
      <span class="pos">${pos ?? '—'}</span>${avatar(u)}
      <span class="quien-fila"><span class="nom">${nombreConColor(u)}${etiqueta}</span>${tituloDe(u)}${sub}</span>
      <span class="num">${valor}</span></a></li>`;
  }).join('');
}

function pintarPremio() {
  const lb = D.leaderboard;
  $('premio-texto').textContent = lb.premio || '';
  $('premio-reclamar').textContent = lb.comoReclamar || '';
  const d = /^https:\/\//.test(lb.discord || '') ? lb.discord : '';
  $('premio-discord').hidden = !d; if (d) $('premio-discord').href = d;
}

function pintarGanadores() {
  const meses = (D.leaderboard.ganadores || []).filter(m => m.puestos.length);
  $('ganadores').hidden = !meses.length;
  $('ganadores-lista').innerHTML = meses.map(m => `<div class="mes-ganadores"><h3>${esc(mayuscula(m.nombre))}</h3><ol class="ranking compacto">
    ${m.puestos.map((g, i) => `<li class="fila medalla-${i + 1}"><a${g.login ? ` href="?u=${encodeURIComponent(g.login)}"` : ''}><span class="pos">${i + 1}</span>${avatar(g)}
      <span class="quien-fila"><span class="nom">${esc(g.nombre)}</span></span><span class="num">${g.puntos} pts</span></a></li>`).join('')}</ol></div>`).join('');
}

// ---------------- logros
function porcentaje(id) {
  const n = D.usuarios.length; if (!n) return '';
  const k = D.usuarios.filter(u => u.logros[id]).length, p = 100 * k / n;
  return `${k ? (p < 1 ? '<1' : Math.round(p)) : 0} % de los jugadores`;
}
function tarjetasLogros(u) {
  const grupos = [];
  for (const l of D.logros) { let g = grupos.find(x => x.nombre === l.grupo); if (!g) grupos.push(g = { nombre: l.grupo, lista: [] }); g.lista.push(l); }
  return grupos.map(g => `<section class="grupo-logros"><h3>${esc(g.nombre)}</h3><div class="logros">
    ${g.lista.map(l => {
      const cuando = u?.logros[l.id];
      return `<div class="logro nivel-${l.nivel}${u ? (cuando ? ' tiene' : ' falta') : ''}">
        <span class="trofeo" title="${NOMBRE_NIVEL[l.nivel]}" aria-label="${NOMBRE_NIVEL[l.nivel]}">${ICONO[l.nivel]}</span>
        <div><b>${esc(l.nombre)}</b><p>${esc(l.descripcion)}</p>
          <small>+${l.starchips} ${estrella} · ${l.puntos} pts · ${porcentaje(l.id)}${l.fueraDelPlatino ? ' · no cuenta para el Platino' : ''}</small>
          ${(D.tienda || []).filter(o => o.logro === l.id).map(o => `<small class="titulo-premio">Desbloquea «${esc(o.nombre)}» (${TIPO_TIENDA[o.tipo]})</small>`).join('')}
          ${cuando ? `<small class="fecha">Conseguido el ${fecha(cuando)}</small>` : ''}</div></div>`;
    }).join('')}</div></section>`).join('');
}
function pintarTodosLosLogros() { $('logros-todos').innerHTML = tarjetasLogros(null); }

// ---------------- tienda
const TIPO_TIENDA = { titulo: 'título', color: 'color de nombre', marco: 'marco' };
function pintarTienda() {
  const lista = D.tienda || [], muestra = { nombre: 'TuNombre', login: 'tunombre' };
  const grupos = [['titulo', 'Títulos', 'Se ven debajo de tu nombre.'], ['color', 'Colores de nombre', 'Tu nombre en ese color.'], ['marco', 'Marcos', 'Un marco para tu foto de Twitch.']];
  $('tienda-lista').innerHTML = grupos.filter(([tipo]) => lista.some(o => o.tipo === tipo)).map(([tipo, titulo, nota]) =>
    `<section class="grupo-logros"><h3>${titulo}</h3><p class="nota">${nota}</p><div class="logros tienda">${lista.filter(o => o.tipo === tipo).map(o => {
      const u = { ...muestra, luce: { [tipo]: o.valor } };
      const vista = tipo === 'marco' ? avatar(u, 'grande') : `<span class="muestra"><b>${nombreConColor(u)}</b>${tituloDe(u)}</span>`;
      const precio = o.logro ? `Exclusivo: se gana con el logro «${esc(o.logroNombre)}»`
        : o.premio ? `Premio del leaderboard: para ${o.premio === 'campeon' ? 'el 1.º' : 'el 2.º y el 3.º'} de cada mes (con el nombre de ese mes)` : `${o.precio} ${estrella}`;
      return `<div class="objeto${o.logro || o.premio ? ' exclusivo' : ''}"><div class="vista">${vista}</div>
        <div><b>${esc(o.nombre)}</b><p>${precio}</p><code>!usar ${esc(o.codigo)}</code></div></div>`;
    }).join('')}</div></section>`).join('');
}

// ---------------- un viewer
function buscarUsuario(q) {
  if (!q) return null;
  q = q.trim().replace(/^@/, '').toLowerCase();
  return D.usuarios.find(u => u.login.toLowerCase() === q || u.nombre.toLowerCase() === q) || null;
}

function mostrarUsuario(q, ver) {
  actual = buscarUsuario(q);
  if (!actual) { $('vista-error').hidden = false; return; }
  $('vista-usuario').hidden = false;
  $('quien').value = actual.nombre;
  const total = D.cartas.length, pct = Math.round(100 * actual.distintas / total);
  $('avatar-caja').innerHTML = avatar(actual, 'grande');
  $('nombre').innerHTML = nombreConColor(actual);
  $('titulo-usuario').hidden = !actual.luce?.titulo; $('titulo-usuario').textContent = actual.luce?.titulo || '';
  const puesto = puestosDelMes().get(actual.login);
  $('detalle').textContent = [`${actual.sobres} ${actual.sobres === 1 ? 'sobre abierto' : 'sobres abiertos'}`,
    puesto ? `#${puesto} en ${D.leaderboard.nombreMes || 'el mes'}` : ''].filter(Boolean).join(' · ');
  $('barra').style.width = pct + '%';
  $('porcentaje').textContent = `${actual.distintas} de ${total} cartas (${pct} %)`;
  const nl = nLogros(actual);
  $('cifras').innerHTML = [
    [`${actual.starchips || 0}`, `${estrella} Starchips`],
    [`${nl}/${D.logros.length}`, 'Logros'],
    [`${actual.puntos.mes}`, 'Puntos del mes'],
    [`${actual.puntos.total}`, 'Puntos totales'],
  ].map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('');
  const cuenta = cuentaRarezas(actual);
  $('versiones').innerHTML = VERSIONES.map(v => `<li><b class="v-${v}">${cuenta[v]}</b><span>${NOMBRE[v]}</span></li>`).join('');
  document.querySelectorAll('[data-ver]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.ver === ver)));
  $('parte-cartas').hidden = ver !== 'cartas'; $('parte-logros').hidden = ver !== 'logros';
  if (ver === 'logros') $('logros-usuario').innerHTML = `<p class="nota resumen-logros">${esc(actual.nombre)} tiene ${nl} de ${D.logros.length} logros (${actual.puntos.logros} puntos de logro).</p>` + tarjetasLogros(actual);
  else pintarCartas();
}

function pintarCartas() {
  const lista = D.cartas.filter(c => {
    const vs = actual.cartas[c.id];
    if (filtro === 'tengo') return !!vs;
    if (filtro === 'faltan') return !vs;
    if (filtro === 'brillantes') return vs && ESPECIALES.some(v => vs[v]);
    return true;
  });
  $('cartas').innerHTML = lista.map(c => {
    const vs = actual.cartas[c.id], m = mejor(vs);
    const cant = vs ? Object.values(vs).reduce((a, b) => a + b, 0) : 0;
    return `<button class="carta${vs ? '' : ' falta'}" data-id="${esc(c.id)}" aria-label="${esc(vs ? c.nombre : 'Carta ' + num(c) + ' (no la tienes)')}">
      ${vs ? `<img loading="lazy" src="${img(c, m, true)}" alt="" onerror="this.onerror=null;this.src='${img(c, 'color', true)}'">`
        : '<span class="incognita" aria-hidden="true">?</span>'}
      <span class="num">#${num(c)}</span>${cant > 1 ? `<span class="cant">×${cant}</span>` : ''}
      <span class="pie">${vs ? esc(c.nombre) : '???'}</span>
      <span class="chips">${vs ? VERSIONES.filter(v => vs[v]).map(v => `<i class="chip ${v}" title="${NOMBRE[v]}: ${vs[v]}"></i>`).join('') : ''}</span>
    </button>`;
  }).join('') || '<p class="nota">No hay cartas en esta lista.</p>';
}

// número que ve el viewer: el lugar de la carta en el orden (lo eliges en «Mis cartas»)
const num = c => String(c.numero ?? c.id).padStart(3, '0');

function abrirCarta(id) {
  const c = D.cartas.find(x => x.id === id), vs = actual?.cartas[id];
  if (!c || !vs) return;            // las que no tiene no se pueden abrir
  let v = mejor(vs);
  const pinta = () => {
    $('m-img').src = img(c, v); $('m-img').alt = `${c.nombre} (${NOMBRE[v]})`;
    $('m-img').onerror = () => { $('m-img').onerror = null; $('m-img').src = img(c, 'color'); };
    $('m-versiones').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  };
  $('m-nombre').textContent = c.nombre;
  $('m-tipo').textContent = c.tipo === 'Monstruo'
    ? `${c.clase} / ${c.atributo} · Nivel ${c.nivel} · ATK ${c.atk} · DEF ${c.def}` : c.tipo ? `Carta de ${c.tipo}` : '';
  $('m-desc').textContent = c.descripcion || '';
  $('m-versiones').innerHTML = VERSIONES.map(x => `<button data-v="${x}" ${vs[x] ? '' : 'disabled'}>${NOMBRE[x]}${vs[x] ? ' ×' + vs[x] : ''}</button>`).join('');
  $('m-versiones').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { v = b.dataset.v; pinta(); } };
  pinta();
  $('modal').hidden = false; document.querySelector('.cerrar').focus();
}
function cerrarModal() { $('modal').hidden = true; }

// ---------------- eventos
$('buscar').addEventListener('submit', e => {
  e.preventDefault();
  const u = buscarUsuario($('quien').value);
  ir({ u: u ? u.login : $('quien').value.trim() });
});
document.querySelectorAll('[data-menu]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); ir(a.dataset.menu === 'inicio' ? {} : { ver: a.dataset.menu }); }));
document.querySelectorAll('[data-tabla]').forEach(b => b.addEventListener('click', () => ir(b.dataset.tabla === 'mes' ? {} : { tabla: b.dataset.tabla })));
document.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => ir({ u: actual.login, ver: b.dataset.ver === 'logros' ? 'logros' : '' })));
document.querySelector('.botones').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  filtro = b.dataset.filtro;
  document.querySelectorAll('.botones button').forEach(x => x.classList.toggle('activo', x === b));
  pintarCartas();
});
$('cartas').addEventListener('click', e => { const b = e.target.closest('.carta'); if (b) abrirCarta(b.dataset.id); });
$('modal').addEventListener('click', e => { if (e.target === $('modal') || e.target.closest('.cerrar')) cerrarModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarModal(); });
window.addEventListener('popstate', ruta);
iniciar();
