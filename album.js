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
let orden = 'numero', busqueda = '', modoDeck = false, elegidas = [], apoyos = [], umbralVista = null, BASE = Date.UTC(2026, 0, 1);

// imagen de una carta: las cartas con copias livianas usan .webp (y una miniatura en la lista); las demás, .png
const img = (c, v, mini) => `cartas/${encodeURIComponent(c.id)}_${v}${c.web ? (mini ? '_mini' : '') + '.webp' : '.png'}`;
const mejor = vs => [...VERSIONES].reverse().find(v => vs && vs[v]) || null;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const estrella = '<img src="starchip.svg" alt="" class="estrella">';
const mayuscula = s => s.charAt(0).toUpperCase() + s.slice(1);
const fecha = iso => new Date(iso).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
// lucimiento de la tienda (lucimiento.js): nombre con su color, título en su cinta y foto con su marco
const nombreConColor = u => Lucimiento.nombre(u.nombre, u.luce);
const tituloDe = u => u.luce?.titulo ? `<span class="titulo-u">${Lucimiento.titulo(u.luce)}</span>` : '';
const plataforma = () => D?.plataforma || 'Twitch';
const nLogros = u => D.logros.filter(l => u.logros?.[l.id]).length;

/** Foto con el marco que tenga puesto (tienda de lucimiento). */
function avatar(u, clase = '') {
  const m = Lucimiento.marco(u.luce, true), html = foto(u, clase);
  return m ? `<span class="marco ${clase} ${m.clase}" style="${m.estilo}">${m.extra}${html}</span>` : html;
}
/** Foto de perfil (la sirve Twitch, en 70×70, o Kick) o, si no hay, la inicial del nombre. */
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
  if (D.baseFechas) BASE = Date.parse(D.baseFechas);
  for (const u of D.usuarios) { u.logros ||= {}; u.puntos ||= { cartas: 0, logros: 0, total: 0, mes: 0, mesUltimo: '' }; }
  const nombre = `Colección de cartas · ${D.juego}${D.plataforma ? ' · ' + D.plataforma : ''}`;
  document.title = nombre; $('titulo').textContent = nombre;
  if (D.plataforma) {     // la página del juego de Kick
    document.querySelectorAll('[data-plataforma]').forEach(e => { e.textContent = D.plataforma; });
    document.querySelectorAll('[data-moneda]').forEach(e => { e.textContent = D.moneda; });
    $('quien').placeholder = `Escribe tu nombre de ${D.plataforma}`;
  }
  $('actualizado').textContent = 'Actualizado: ' + new Date(D.generado).toLocaleString('es');
  $('nombres').innerHTML = D.usuarios.map(u => `<option value="${esc(u.nombre)}">`).join('');
  pintarPremio(); pintarGanadores(); pintarTodosLosLogros(); pintarTienda();
  document.querySelector('[data-menu="tienda"]').hidden = !(D.tienda || []).length;
  document.querySelector('[data-tabla="duelistas"]').hidden = !D.duelos;   // colecciones exportadas antes de los duelos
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
  if (u) return mostrarUsuario(u, ver === 'logros' || ver === 'deck' ? ver : 'cartas');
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
    nota: () => `Puntos de ${D.leaderboard.nombreMes || 'este mes'}: cartas nuevas y logros conseguidos este mes${D.leaderboard.desde ? ` (desde el comienzo de la temporada, el ${new Date(D.leaderboard.desde).toLocaleDateString('es', { day: 'numeric', month: 'long' })})` : ''}. En un empate gana quien llegó primero.`,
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
  duelistas: {
    valor: u => u.duelista && u.duelista.v + u.duelista.d > 0 ? u.duelista.nivel : 0,
    texto: u => `Nv ${u.duelista.nivel}`,
    orden: (a, b) => b.duelista.nivel - a.duelista.nivel || b.duelista.xp - a.duelista.xp || b.duelista.v - a.duelista.v,
    sub: u => { const d = u.duelista; return `${esc(d.rango)} · ${d.v} V · ${d.d} D${d.racha > 1 ? ` · mejor racha ${d.racha}` : ''}`; },
    nota: () => `Nivel de duelista: sube con la XP de los duelos (${D.duelos?.recompensa ? `se piden en el stream con la recompensa de puntos «${D.duelos.recompensa}»${D.duelos.bits ? ` o con ${D.duelos.bits} ${D.moneda || 'bits'} y !duelo @nombre` : ''}` : 'en el chat: !duelo @alguien'}). Ganar da más XP, y más todavía contra alguien de nivel más alto.`,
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
    const valor = t.barra ? `${u.distintas}/${total}` : t.texto ? t.texto(u) : `${t.valor(u)}${t.unidad ? ' ' + t.unidad : ''}`;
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
  const grupos = [['titulo', 'Títulos', 'Se ven debajo de tu nombre.'], ['color', 'Colores de nombre', 'Tu nombre en ese color; los más caros, en degradado o con movimiento.'], ['marco', 'Marcos', `Un marco para tu foto de ${plataforma()}, cada uno con su adorno.`]];
  $('tienda-lista').innerHTML = grupos.filter(([tipo]) => lista.some(o => o.tipo === tipo)).map(([tipo, titulo, nota]) =>
    `<section class="grupo-logros"><h3>${titulo}</h3><p class="nota">${nota}</p><div class="logros tienda">${lista.filter(o => o.tipo === tipo).map(o => {
      const u = { ...muestra, luce: o.luce || { [tipo]: o.valor } };
      const vista = tipo === 'marco' ? avatar(u, 'grande') : `<span class="muestra"><b>${nombreConColor(u)}</b>${tituloDe(u)}</span>`;
      const precio = o.logro ? `Exclusivo: se gana con el logro «${esc(o.logroNombre)}»`
        : o.exclusivo ? `Exclusivo: ${esc(o.exclusivo)}`
        : o.rango ? `Exclusivo: se gana y se pone solo al llegar al rango «${esc(o.rango)}» (nivel ${o.desde} de duelista)`
        : o.premio ? `Premio del leaderboard: para ${o.premio === 'campeon' ? 'el 1.º' : 'el 2.º y el 3.º'} de cada mes (con el nombre de ese mes)` : `${o.precio} ${estrella}`;
      return `<div class="objeto${o.logro || o.premio || o.rango || o.exclusivo ? ' exclusivo' : ''}"><div class="vista">${vista}</div>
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
  const antes = actual?.login;
  actual = buscarUsuario(q);
  if (!actual) { $('vista-error').hidden = false; return; }
  if (actual.login !== antes) { elegidas = [...(actual.deck || [])]; apoyos = [...(actual.apoyos || [])]; umbralVista = null; if (filtro === 'nuevas') filtro = 'todas'; }
  modoDeck = ver === 'deck'; if (modoDeck) ver = 'cartas';
  $('vista-usuario').hidden = false;
  $('quien').value = actual.nombre;
  const total = D.cartas.length, pct = Math.round(100 * actual.distintas / total);
  $('avatar-caja').innerHTML = avatar(actual, 'grande');
  $('nombre').innerHTML = nombreConColor(actual);
  $('titulo-usuario').hidden = !actual.luce?.titulo; $('titulo-usuario').innerHTML = Lucimiento.titulo(actual.luce);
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
  const du = actual.duelista;                                    // nivel de duelista
  $('duelista').hidden = !du;
  if (du) {
    const jugados = du.v + du.d;
    $('duelista-nivel').textContent = `Nv ${du.nivel}`;
    $('duelista-rango').textContent = du.rango;
    $('duelista-record').textContent = jugados ? `${du.v} V · ${du.d} D${du.racha > 1 ? ` · mejor racha: ${du.racha}` : ''}` : 'Todavía sin duelos';
    $('barra-xp').style.width = (du.xpSig ? Math.round(100 * du.xp / du.xpSig) : 100) + '%';
    $('duelista-xp').textContent = `${du.xpSig ? `XP ${du.xp}/${du.xpSig} para el Nv ${du.nivel + 1}` : '¡Nivel máximo!'} · Límite de estrellas de tus cartas: ${du.limite}⭐`;
  }
  const cuenta = cuentaRarezas(actual);
  $('versiones').innerHTML = VERSIONES.map(v => `<li><b class="v-${v}">${cuenta[v]}</b><span>${NOMBRE[v]}</span></li>`).join('');
  document.querySelectorAll('[data-ver]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.ver === ver)));
  $('parte-cartas').hidden = ver !== 'cartas'; $('parte-logros').hidden = ver !== 'logros';
  if (ver === 'logros') $('logros-usuario').innerHTML = `<p class="nota resumen-logros">${esc(actual.nombre)} tiene ${nl} de ${D.logros.length} logros (${actual.puntos.logros} puntos de logro).</p>` + tarjetasLogros(actual);
  else pintarCartas();
}

// ---- «Nuevas»: lo que consiguió desde la última vez que se abrió esa pestaña en este navegador
// las páginas de Twitch y Kick comparten dirección (github.io) y por eso también lo guardado en el navegador: cada una con su clave
const claveVisto = () => (D.plataforma ? D.plataforma.toLowerCase() + ':' : '') + 'nuevas-visto:' + actual.login;
const guardado = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const fechaDe = id => actual.fechas?.[id];                       // segundos desde D.baseFechas
const segundosAhora = () => (Date.now() - BASE) / 1000;
function umbralNuevas() {                                       // la primera vez: lo de los últimos 7 días
  const v = guardado.get(claveVisto());
  return v != null && Number.isFinite(Number(v)) ? Number(v) : segundosAhora() - 7 * 24 * 3600;
}
function esNueva(id) {
  const f = fechaDe(id); if (f == null || !actual.cartas[id]) return false;
  return f > (umbralVista ?? umbralNuevas());
}
function marcarNuevasVistas() {                                 // al abrir la pestaña: se ven marcadas mientras estés en ella
  umbralVista = umbralNuevas();
  const ultima = Math.max(umbralVista, ...Object.values(actual.fechas || {}));
  guardado.set(claveVisto(), String(ultima));
}

// ---- lupa (nombre de las que tienes, o número de cualquiera) y orden
const normal = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
function coincide(c, q) {
  if (!q) return true;
  if (/^\d+$/.test(q)) return Number(c.numero) === Number(q);
  if (!actual.cartas[c.id]) return false;                       // de las que no tiene no se revela el nombre
  const n = normal(c.nombre); if (n.includes(q)) return true;
  const ws = n.split(' ');
  return q.split(' ').every(p => ws.some(w => w.startsWith(p)));
}
const ORDENES = {
  numero: (a, b) => a.numero - b.numero,
  nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
  atk: (a, b) => (b.atk ?? -1) - (a.atk ?? -1),
  def: (a, b) => (b.def ?? -1) - (a.def ?? -1),
  ultimas: (a, b) => (fechaDe(b.id) ?? -1e12) - (fechaDe(a.id) ?? -1e12),
};
function ordenar(lista) {
  const f = ORDENES[orden] || ORDENES.numero;
  return lista.sort((a, b) => {
    const ta = !!actual.cartas[a.id], tb = !!actual.cartas[b.id];
    if (orden !== 'numero' && ta !== tb) return ta ? -1 : 1;     // las que no tiene van al final, por número (no se revela nada de ellas)
    if (orden !== 'numero' && !ta) return a.numero - b.numero;
    return f(a, b) || a.numero - b.numero;
  });
}

const esMonstruo = c => !c.tipo || c.tipo === 'Monstruo';
/** Trampas, equipos, magias y rituales que sirven en los duelos (c.apoyo): van aparte de los monstruos, cada clase en sus lugares, y no gastan estrellas. */
const CLASES = { trampa: { icono: '🪤', uno: 'trampa', varios: 'trampas', una: 'una' }, equipo: { icono: '🗡️', uno: 'equipo', varios: 'equipos', una: 'uno' }, magia: { icono: '🔮', uno: 'magia', varios: 'magias', una: 'una' }, ritual: { icono: '🕯️', uno: 'ritual', varios: 'rituales', una: 'uno' } };
const esApoyo = c => !!CLASES[c?.apoyo], cuantas = (n, k) => `${n} ${n === 1 ? CLASES[k].uno : CLASES[k].varios}`, listaY = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' y ' + l.at(-1) : l[0] || '';
const deClase = (ids, k) => ids.filter(id => cartaPorId(id)?.apoyo === k);
/** ¿Ese monstruo acepta ese equipo? */
const acepta = (equipo, monstruo) => (equipo.equipaA ||= new Set((equipo.equipa || '').split(' '))).has(monstruo.id);
/** Lo que ese campo le suma (o le quita) a ese monstruo, por su tipo. */
const campoDa = (campo, m) => campo.tipos?.[m.clase] || 0;
/** ¿El campo sube a más de esas cartas de las que baja? (las demás magias le sirven a cualquiera; la misma cuenta que leSirveMagia en servidor/magias.js) */
const leSirve = (c, cartas) => !c.tipos || cartas.reduce((a, m) => a + Math.sign(campoDa(c, m)), 0) > 0;
/** De los tres monstruos que sacrifica ese ritual, los que te faltan (con nombre); Ultimate Dragon pide tres copias del mismo. */
const faltanPara = c => { const van = {}; return c.pide.filter(id => (van[id] = (van[id] || 0) + 1) > Object.values(actual.cartas[id] || {}).reduce((a, b) => a + b, 0)); };
const conNombre = ids => listaY([...new Set(ids)].map(id => { const n = ids.filter(x => x === id).length, m = cartaPorId(id)?.nombre || id; return n > 1 ? `${n} ${m}` : m; }));
const ritualListo = c => c.pide.length - faltanPara(c).length >= (D.duelos?.sacrificios || 3);
const tusMonstruos = f => D.cartas.filter(m => actual.cartas[m.id] && esMonstruo(m) && f(m)).map(m => m.nombre);
const algunos = l => listaY(l.length > 8 ? [...l.slice(0, 7), `${l.length - 7} más`] : l);
/** Las cartas de apoyo solo se activan si su dueño no va ganando (duelos.apoyos.solo_si_no_va_ganando); las trampas que responden a otra carta, siempre. */
const reglaApoyos = () => D.duelos?.soloSinVentaja ? 'Las trampas, los equipos, las magias y los rituales solo se activan si no vas ganando el duelo: con los LP empatados o por debajo.' : '';
const cuandoSale = c => !D.duelos?.soloSinVentaja ? '' : c.responde ? ' Sale aunque vayas ganando.' : ' Solo se activa si no vas ganando.';
/** Lo que hace la carta de apoyo con su mejor rareza; de un equipo o un campo, también a cuáles de tus monstruos les sirve, y de un ritual, qué te falta. */
const efectoEnTuDeck = (c, vs) => {
  if (c.tipos) { const sube = tusMonstruos(m => campoDa(c, m) > 0), baja = tusMonstruos(m => campoDa(c, m) < 0);
    return `${efectoDe(c, vs)} ${sube.length ? `De los tuyos sube a ${algunos(sube)}` : 'No sube a ninguno de tus monstruos'}${baja.length ? ` y baja a ${algunos(baja)}` : ''}.`; }
  if (c.pide) { const faltan = faltanPara(c); return `${efectoDe(c, vs)} ${ritualListo(c) ? 'Lo puedes hacer: sus sacrificios van solos al duelo.' : `Te falta ${conNombre(faltan)}.`}`; }
  if (c.apoyo !== 'equipo') return efectoDe(c, vs);
  const tuyos = tusMonstruos(m => acepta(c, m));
  return `${efectoDe(c, vs)} ${tuyos.length ? `De los tuyos: ${algunos(tuyos)}.` : 'Ninguno de tus monstruos lo acepta todavía.'}`; };
const efectoDe = (c, vs) => c.efectos?.[mejor(vs)] || c.efectos?.color || '';
const cartaPorId = id => D.cartas.find(x => x.id === id);
const estrellasDe = ids => ids.reduce((a, id) => a + (Number(cartaPorId(id)?.nivel) || 0), 0);
/** Cuántas cartas se eligen (n), su límite de estrellas, de cuántas es la deck del duelo y cuántos monstruos tiene. */
function limitesDeck() {
  const du = actual.duelista, total = D.duelos?.cartasDeck || 10;
  return { lim: du?.limite ?? 999, n: D.duelos?.cartasElegidas || 5, total, min: Math.min(D.duelos?.minimoMonstruos ?? 5, total),
    mons: D.cartas.filter(c => actual.cartas[c.id] && esMonstruo(c)).length,
    lugares: D.duelos?.lugares || {}, misApoyos: D.cartas.filter(c => actual.cartas[c.id] && esApoyo(c)) };
}
/** Aviso de cuántos monstruos tiene: los que le presta el juego en cada duelo, el mínimo y los lugares vacíos. '' si está todo bien. */
function avisoMonstruos() {
  const { total, min, mons } = limitesDeck(), presta = Math.max(0, (D.duelos?.prestaHasta || 0) - mons);
  if (presta && mons + presta >= total) return `Tienes ${mons} ${mons === 1 ? 'monstruo' : 'monstruos'}: ya puedes duelear. En cada duelo el juego te presta ${presta === 1 ? 'el que falta' : `los ${presta} que faltan`} para llegar a ${total}, al azar entre los más comunes; con los tuyos te irá mejor.`;
  if (mons + presta < min) return `Para duelear necesitas al menos ${min} monstruos y tienes ${mons} (se recomiendan ${total}). Consigue más abriendo sobres.`;
  if (mons < total) return `Tienes ${mons} monstruos: ya puedes duelear${presta ? ` con ${presta} ${presta === 1 ? 'prestado' : 'prestados'}` : ''}, pero te ${total - mons - presta === 1 ? 'quedará 1 lugar vacío' : `quedarán ${total - mons - presta} lugares vacíos`} en la deck (pierden siempre). Se recomiendan ${total}.`;
  return '';
}
/** ATK que suma en los duelos la mejor rareza que tiene de una carta (0 si no suma). */
const bonoRareza = id => D.duelos?.bonos?.[mejor(actual?.cartas[id])] || 0;
const textoBonos = () => ESPECIALES.filter(v => D.duelos?.bonos?.[v]).map(v => `${NOMBRE[v]} +${D.duelos.bonos[v]}`).join(', ');
/** Tus monstruos más fuertes (más ATK sumado, con el bono de su rareza) que entran en el límite, como mucho n (lo mismo que hace !deck auto). */
function deckAutomatica(monstruos, limite, n) {
  const atk = c => (Number(c.atk) || 0) + bonoRareza(c.id);
  const W = Math.max(0, Math.floor(limite)) + 1, NEG = -Infinity;
  const items = monstruos.map(c => ({ c, k: Math.max(0, Math.floor(Number(c.nivel) || 0)), v: atk(c) * 10 + (Number(c.def) || 0) / 1000 }));
  n = Math.min(n, items.length); if (!n) return [];
  let dp = Array.from({ length: n + 1 }, (_, k) => new Float64Array(W).fill(k ? NEG : 0)); const toma = [];
  for (const { k: ki, v } of items) {
    const t = new Uint8Array((n + 1) * W), nuevo = dp.map(f => f.slice());
    for (let k = 1; k <= n; k++) for (let s = ki; s < W; s++) { const p = dp[k - 1][s - ki]; if (p > NEG && p + v > nuevo[k][s]) { nuevo[k][s] = p + v; t[k * W + s] = 1; } }
    toma.push(t); dp = nuevo;
  }
  let mk = 0, ms = 0; for (let k = 1; k <= n; k++) for (let s = 0; s < W; s++) if (dp[k][s] > dp[mk][ms]) { mk = k; ms = s; }
  const r = []; for (let i = items.length - 1, k = mk, s = ms; i >= 0 && k > 0; i--) if (toma[i][k * W + s]) { r.push(items[i].c); s -= items[i].k; k--; }
  return r.sort((a, b) => atk(b) - atk(a)).map(c => c.id);
}

function pintarCartas() {
  const enDeck = new Set([...(actual.deck || []), ...(actual.apoyos || [])]), nMons = (actual.deck || []).length;
  const { lim, n, total, mons, lugares, misApoyos } = limitesDeck(), usadas = estrellasDe(elegidas), equipos = deClase(apoyos, 'equipo').map(cartaPorId), campos = deClase(apoyos, 'magia').map(cartaPorId).filter(c => c.tipos), sacrificios = new Set(deClase(apoyos, 'ritual').flatMap(id => cartaPorId(id).pide));
  let lista = D.cartas.filter(c => {
    const vs = actual.cartas[c.id];
    if (modoDeck) return !!vs && (esMonstruo(c) || esApoyo(c));   // armando deck: tus monstruos y tus cartas de apoyo
    if (filtro === 'tengo') return !!vs;
    if (filtro === 'faltan') return !vs;
    if (filtro === 'brillantes') return vs && ESPECIALES.some(v => vs[v]);
    if (filtro === 'nuevas') return esNueva(c.id);
    if (filtro === 'deck') return enDeck.has(c.id);
    return true;
  }).filter(c => coincide(c, busqueda));
  lista = ordenar(lista);
  const van = c => [...Object.keys(CLASES), undefined].indexOf(c.apoyo);
  if (modoDeck) lista.sort((a, b) => van(a) - van(b));              // las cartas de apoyo primero (son pocas y quedarían al final)
  const nuevas = D.cartas.filter(c => esNueva(c.id)).length;
  $('cuenta-nuevas').hidden = !nuevas; $('cuenta-nuevas').textContent = nuevas;
  document.querySelector('.botones').hidden = modoDeck; $('armar-deck').hidden = modoDeck; $('barra-deck').hidden = !modoDeck;
  $('parte-cartas').classList.toggle('modo-deck', modoDeck);
  const azar = Math.max(0, Math.min(total, mons) - nMons);
  const nivel = actual.duelista ? ` (tu límite en el Nv ${actual.duelista.nivel})` : '';
  const nota = modoDeck ? [`Elige hasta ${n} monstruos que sumen como mucho ${lim}⭐${nivel}. En cada duelo se suman ${total - n} cartas al azar de tu colección. Las que ya no entran se ven apagadas.${misApoyos.length ? ` Aparte llevas hasta ${listaY(Object.keys(CLASES).filter(k => lugares[k] && misApoyos.some(c => c.apoyo === k)).map(k => cuantas(lugares[k], k)))}, sin gastar estrellas: están al principio.${misApoyos.some(c => c.apoyo === 'equipo') ? ' Los monstruos con 🗡️ aceptan el equipo que elegiste.' : ''}${misApoyos.some(c => c.tipos) ? ' Los que tienen 🔮 suben con el campo que elegiste.' : ''}${misApoyos.some(c => c.pide) ? ' Los que tienen 🕯️ son los sacrificios de tu ritual: van solos, no hace falta elegirlos.' : ''}` : ''}`, misApoyos.length && reglaApoyos(), avisoMonstruos()]
    : filtro === 'deck' ? [!nMons ? `Todavía no elegiste tus ${n} cartas: en los duelos salen ${total} cartas al azar de tu colección. Toca «⚔ Armar deck» o escribe !deck en el chat.`
        : `Tus ${nMons} cartas elegidas (${estrellasDe(actual.deck || [])}/${lim}⭐)${enDeck.size > nMons ? `, más ${listaY(Object.keys(CLASES).map(k => [deClase(actual.apoyos || [], k).length, k]).filter(([q]) => q).map(([q, k]) => cuantas(q, k)))}` : ''}.${azar ? ` En cada duelo ${azar === 1 ? "se suma 1 carta" : `se suman ${azar} cartas`} al azar de tu colección.` : ''} Si las cambiaste hace poco, pueden tardar unos minutos en verse aquí.`, misApoyos.length && reglaApoyos(), avisoMonstruos()]
    : filtro === 'nuevas' ? ['Las cartas (o rarezas) que conseguiste desde la última vez que abriste esta pestaña en este navegador.'] : [];
  $('nota-lista').hidden = !nota.length; $('nota-lista').textContent = nota.filter(Boolean).join(' ');
  $('cartas').innerHTML = lista.map(c => {
    const vs = actual.cartas[c.id], m = mejor(vs);
    const cant = vs ? Object.values(vs).reduce((a, b) => a + b, 0) : 0;
    const k = CLASES[c.apoyo], suyas = k ? deClase(apoyos, c.apoyo) : elegidas, pos = modoDeck ? suyas.indexOf(c.id) : -1, conEquipo = modoDeck && !k && equipos.some(e => acepta(e, c)), conCampo = modoDeck && !k && campos.some(e => campoDa(e, c) > 0), conRitual = modoDeck && !k && sacrificios.has(c.id);
    const noEntra = modoDeck && pos < 0 && (k ? suyas.length >= (lugares[c.apoyo] || 0) : elegidas.length >= n || usadas + (Number(c.nivel) || 0) > lim);
    const marcas = modoDeck ? (pos >= 0 ? `<span class="pos-deck">${pos + 1}</span>` : '') + `<span class="estrellas-carta"${conEquipo || conCampo || conRitual ? ` title="${[conRitual && 'Sacrificio de tu ritual', conEquipo && 'Acepta tu equipo', conCampo && 'Sube con tu campo'].filter(Boolean).join(' · ')}"` : ''}>${k ? k.icono : `${conRitual ? CLASES.ritual.icono + ' ' : ''}${conCampo ? CLASES.magia.icono + ' ' : ''}${conEquipo ? CLASES.equipo.icono + ' ' : ''}${Number(c.nivel) || 0}⭐`}</span>`
      : (cant > 1 ? `<span class="cant">×${cant}</span>` : '') + (enDeck.has(c.id) ? '<span class="en-deck" title="Elegida para tus duelos">⚔ deck</span>' : '');
    return `<button class="carta${vs ? '' : ' falta'}${pos >= 0 ? ' elegida' : ''}${noEntra ? ' no-entra' : ''}" data-id="${esc(c.id)}"${modoDeck ? ` aria-pressed="${pos >= 0}"${k ? ` title="${esc(efectoDe(c, vs))}"` : ''}` : ''} aria-label="${esc(vs ? c.nombre + (modoDeck ? ` (${k ? `${k.uno}: ${efectoDe(c, vs).replace(/\.$/, '')}` : `${Number(c.nivel) || 0} estrellas${conEquipo ? ', acepta tu equipo' : ''}${conCampo ? ', sube con tu campo' : ''}${conRitual ? ', sacrificio de tu ritual' : ''}`}${noEntra ? ', no entra' : ''})` : '') : 'Carta ' + num(c) + ' (no la tienes)')}">
      ${vs ? `<img loading="lazy" src="${img(c, m, true)}" alt="" onerror="this.onerror=null;this.src='${img(c, 'color', true)}'">`
        : '<span class="incognita" aria-hidden="true">?</span>'}
      <span class="num">#${num(c)}</span>${marcas}
      ${vs && esNueva(c.id) && !modoDeck ? '<span class="nuevo">NEW</span>' : ''}
      <span class="pie">${vs ? esc(c.nombre) : '???'}</span>
      <span class="chips">${vs ? VERSIONES.filter(v => vs[v]).map(v => `<i class="chip ${v}" title="${NOMBRE[v]}: ${vs[v]}"></i>`).join('') : ''}</span>
    </button>`;
  }).join('') || `<p class="nota">${busqueda ? 'Ninguna carta coincide con la búsqueda.' : filtro === 'nuevas' && !modoDeck ? 'No hay cartas nuevas desde la última vez que abriste esta pestaña.' : modoDeck ? 'Todavía no tienes monstruos.' : filtro === 'deck' ? 'Todavía no hay cartas elegidas.' : 'No hay cartas en esta lista.'}</p>`;
  if (modoDeck) pintarBarraDeck();
}

// ---- armar deck con clics: el comando que se copia usa los números de las cartas
function pintarBarraDeck() {
  const { lim, n, mons, lugares, misApoyos } = limitesDeck(), usadas = estrellasDe(elegidas);
  $('deck-bonos').textContent = textoBonos() ? ` La rareza suma ATK: ${textoBonos()}.` : '';
  $('deck-cuenta').textContent = `(${elegidas.length}/${n} · ${usadas}/${lim}⭐${Object.entries(CLASES).filter(([k]) => lugares[k] && misApoyos.some(c => c.apoyo === k)).map(([k, x]) => ` · ${x.icono} ${deClase(apoyos, k).length}/${lugares[k]}`).join('')})`;
  $('deck-elegidas').innerHTML = [...elegidas, ...apoyos].map(id => { const c = cartaPorId(id); return c ? `<button data-quitar="${esc(id)}" title="Quitar">${esc(c.nombre)} ${esApoyo(c) ? CLASES[c.apoyo].icono : `${Number(c.nivel) || 0}⭐`} ✕</button>` : ''; }).join('')
    || '<span class="nota">Todavía no elegiste ninguna carta.</span>';
  const cmd = comandoDeck();
  $('deck-comando').textContent = cmd || '!deck …';
  $('deck-copiar').disabled = !cmd;
  $('deck-auto').disabled = !mons;
}
/** «Automática»: tus monstruos más fuertes que entran en tu límite. */
function deckAuto() {
  const { lim, n } = limitesDeck();
  return deckAutomatica(D.cartas.filter(c => actual.cartas[c.id] && esMonstruo(c)), lim, n);
}
function comandoDeck() {
  const nums = [...elegidas, ...apoyos].map(id => D.cartas.find(x => x.id === id)?.numero).filter(Boolean);
  return nums.length ? '!deck ' + nums.join(' ') : '';
}
/** Las trampas, la magia y el ritual (de los que puede hacer) más fuertes que tiene (el juego manda la fuerza de cada una en D.duelos.fuerzaApoyos, la de Raigeki, Crush Card, Harpie's Feather Duster y Swords of Revealing Light según su rareza; un campo, solo si le sirve a esa deck) y el equipo que más le sirve
 *  a esa deck: cuánto suma por la probabilidad de que salga un monstruo que lo acepte (la misma cuenta que valorEquipo en servidor/equipos.js). */
function apoyosAuto() {
  const { lugares, misApoyos, total } = limitesDeck(), fuerzas = D.duelos?.fuerzaApoyos || {}, f = id => (typeof fuerzas[id] === 'object' ? fuerzas[id][mejor(actual.cartas[id])] : fuerzas[id]) || 0, tuyas = k => misApoyos.filter(c => c.apoyo === k), mejores = (l, v, n) => l.sort((a, b) => v(b) - v(a)).slice(0, n || 0).map(c => c.id);
  const otros = D.cartas.filter(c => actual.cartas[c.id] && esMonstruo(c) && !elegidas.includes(c.id)), salen = Math.min(1, Math.max(0, total - elegidas.length) / Math.max(1, otros.length));
  const v = new Map(tuyas('equipo').map(e => [e, e.suma * (1 - 0.35 ** (elegidas.filter(id => acepta(e, cartaPorId(id))).length + salen * otros.filter(c => acepta(e, c)).length))]));
  return [...mejores(tuyas('trampa'), c => f(c.id) + bonoRareza(c.id) / 1000, lugares.trampa), ...mejores(tuyas('equipo').filter(e => v.get(e) > 0), e => v.get(e), lugares.equipo),
    ...mejores(tuyas('magia').filter(c => leSirve(c, elegidas.map(cartaPorId))), c => f(c.id), lugares.magia),
    ...mejores(tuyas('ritual').filter(ritualListo), c => f(c.id), lugares.ritual)];
}
function elegirApoyo(c) {
  const k = c.apoyo, max = limitesDeck().lugares[k] || 0, i = apoyos.indexOf(c.id);
  if (i >= 0) { apoyos.splice(i, 1); $('deck-aviso').textContent = ''; }
  else if (deClase(apoyos, k).length >= max) { $('deck-aviso').textContent = `Ya elegiste ${cuantas(max, k)}: ${max === 1 ? (CLASES[k].una === 'uno' ? 'quítalo' : 'quítala') : `quita ${CLASES[k].una}`} primero.`; return; }
  else { apoyos.push(c.id); $('deck-aviso').textContent = `${CLASES[k].icono} ${c.nombre}: ${efectoEnTuDeck(c, actual.cartas[c.id])}${cuandoSale(c)}`; }
  pintarCartas();
}
function elegir(id) {
  if (esApoyo(cartaPorId(id))) return elegirApoyo(cartaPorId(id));
  const i = elegidas.indexOf(id);
  const { lim, n } = limitesDeck(), c = cartaPorId(id), k = Number(c?.nivel) || 0, usadas = estrellasDe(elegidas);
  if (i >= 0) elegidas.splice(i, 1);
  else if (elegidas.length >= n) { $('deck-aviso').textContent = `Ya elegiste ${n} cartas: quita una primero.`; return; }
  else if (usadas + k > lim) {
    $('deck-aviso').textContent = `${c.nombre} (${k}⭐) no entra: te ${lim - usadas === 1 ? 'queda 1 estrella' : `quedan ${lim - usadas} estrellas`} de tu límite de ${lim}⭐. Quita otra carta, o sube de nivel en los duelos para elegir cartas más grandes.`;
    return;
  }
  else elegidas.push(id);
  $('deck-aviso').textContent = '';
  pintarCartas();
}
async function copiarComando() {
  const cmd = comandoDeck(); if (!cmd) return;
  let ok = false;
  try { await navigator.clipboard.writeText(cmd); ok = true; } catch {}
  if (!ok) {                                                     // navegadores viejos: se selecciona el texto para copiarlo a mano
    const r = document.createRange(); r.selectNodeContents($('deck-comando'));
    const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    try { ok = document.execCommand('copy'); } catch {}
  }
  $('deck-aviso').textContent = ok ? `¡Copiado! Pégalo en el chat de ${plataforma()} para guardar tu deck.` : 'Selecciona el comando y cópialo (Ctrl+C).';
}

// número que ve el viewer: el lugar de la carta en el orden (lo eliges en «Mis cartas»)
const num = c => String(c.numero ?? c.id).padStart(3, '0');

/** De los equipos que tienes, cuáles acepta ese monstruo. */
function equiposDe(m) {
  const l = limitesDeck().misApoyos.filter(e => e.apoyo === 'equipo' && acepta(e, m)).map(e => e.nombre);
  return l.length ? `Acepta ${l.length === 1 ? 'tu equipo' : 'tus equipos'} ${listaY(l)}.` : '';
}
/** De los rituales que tienes, cuáles piden sacrificar a ese monstruo. */
function ritualesDe(m) {
  const l = limitesDeck().misApoyos.filter(r => r.pide?.includes(m.id)).map(r => r.nombre);
  return l.length ? `Es un sacrificio de tu ritual ${listaY(l)}.` : '';
}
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
  // las cartas que subes desde el panel pueden no tener clase u otro dato: se muestra solo lo que hay
  const atributo = c.atributo ? `${c.icono ? `<img class="icono-atributo" src="atributos/${esc(c.icono)}.svg" alt="">` : ''}${esc(c.atributo)}` : '';
  $('m-tipo').innerHTML = (!c.tipo || c.tipo === 'Monstruo'
    ? [[c.clase && esc(c.clase), atributo].filter(Boolean).join(' / '), c.nivel != null && `Nivel ${esc(c.nivel)}`, c.atk != null && `ATK ${esc(c.atk)}${bonoRareza(id) ? ` (+${bonoRareza(id)} en duelos por ${NOMBRE[mejor(vs)]})` : ''}`, c.def != null && `DEF ${esc(c.def)}`]
    : [`Carta de ${esc(c.tipo)}`]).filter(Boolean).join(' · ');
  $('m-desc').textContent = [c.descripcion, esApoyo(c) && `En los duelos: ${efectoEnTuDeck(c, vs)}${cuandoSale(c)}`, esMonstruo(c) && equiposDe(c), esMonstruo(c) && ritualesDe(c), c.sinUso && `En los duelos no se puede llevar: ${c.sinUso}.`].filter(Boolean).join(' ');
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
  const antes = filtro; filtro = b.dataset.filtro;
  if (filtro === 'nuevas' && antes !== 'nuevas') { marcarNuevasVistas(); orden = 'ultimas'; $('orden').value = orden; }
  if (filtro !== 'nuevas') umbralVista = null;                  // al salir de «Nuevas», ya no se marcan
  document.querySelectorAll('.botones button').forEach(x => x.classList.toggle('activo', x === b));
  pintarCartas();
});
$('buscar-carta').addEventListener('input', e => { busqueda = normal(e.target.value).replace(/^#\s*/, ''); pintarCartas(); });
$('orden').addEventListener('change', e => { orden = e.target.value; pintarCartas(); });
$('armar-deck').addEventListener('click', () => ir({ u: actual.login, ver: 'deck' }));
$('deck-salir').addEventListener('click', () => ir({ u: actual.login }));
$('deck-vaciar').addEventListener('click', () => { elegidas = []; apoyos = []; $('deck-aviso').textContent = ''; pintarCartas(); });
$('deck-auto').addEventListener('click', () => { elegidas = deckAuto(); apoyos = apoyosAuto(); $('deck-aviso').textContent = elegidas.length ? '' : 'No encontré una deck que entre en tu límite.'; pintarCartas(); });
$('deck-copiar').addEventListener('click', copiarComando);
$('deck-elegidas').addEventListener('click', e => { const b = e.target.closest('[data-quitar]'); if (b) elegir(b.dataset.quitar); });
$('cartas').addEventListener('click', e => { const b = e.target.closest('.carta'); if (!b) return; if (modoDeck) elegir(b.dataset.id); else abrirCarta(b.dataset.id); });
$('modal').addEventListener('click', e => { if (e.target === $('modal') || e.target.closest('.cerrar')) cerrarModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarModal(); });
window.addEventListener('popstate', ruta);
iniciar();
