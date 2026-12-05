'use strict';
// Colección de cartas (página web): lee datos.json (que genera el juego) y muestra el progreso de cada viewer.
// rarezas de menos a más valiosa (los nombres de la izquierda son los de los archivos)
const VERSIONES = ['monochrome', 'color', 'diamante', 'holo', 'oro', 'galaxia'];
const ESPECIALES = ['diamante', 'holo', 'oro', 'galaxia'];
const NOMBRE = { monochrome: 'Monochrome', color: 'Normal', diamante: 'Rare', holo: 'Super Rare', oro: 'Ultra Rare', galaxia: 'Rare Galaxy' };
const $ = id => document.getElementById(id);
let D = null, actual = null, filtro = 'todas';

// imagen de una carta: las cartas con copias livianas usan .webp (y una miniatura en la lista); las demás, .png
const img = (c, v, mini) => `cartas/${encodeURIComponent(c.id)}_${v}${c.web ? (mini ? '_mini' : '') + '.webp' : '.png'}`;
const mejor = vs => [...VERSIONES].reverse().find(v => vs && vs[v]) || null;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function iniciar() {
  try {
    const r = await fetch('datos.json?' + Date.now());
    D = await r.json();
  } catch (e) {
    document.querySelector('main').innerHTML = '<div class="tarjeta"><h2>No pude cargar la colección</h2><p class="nota">Inténtalo de nuevo en un rato.</p></div>';
    return;
  }
  document.title = `Colección de cartas · ${D.juego}`;
  $('titulo').textContent = `Colección de cartas · ${D.juego}`;
  $('actualizado').textContent = 'Actualizado: ' + new Date(D.generado).toLocaleString('es');
  $('nombres').innerHTML = D.usuarios.map(u => `<option value="${esc(u.nombre)}">`).join('');
  pintarRanking();
  mostrar(new URLSearchParams(location.search).get('u'));
}

function pintarRanking() {
  const total = D.cartas.length;
  $('sin-datos').hidden = D.usuarios.length > 0;
  $('ranking').innerHTML = D.usuarios.slice(0, 50).map(u => `
    <li><a href="?u=${encodeURIComponent(u.login)}">
      <span><span class="nom">${esc(u.nombre)}${u.prueba ? ' <small class="nota">(prueba)</small>' : ''}</span>
        <span class="mini"><i style="width:${(100 * u.distintas / total).toFixed(1)}%"></i></span></span>
      <span class="num">${u.distintas}/${total}</span></a></li>`).join('');
}

function buscarUsuario(q) {
  if (!q) return null;
  q = q.trim().replace(/^@/, '').toLowerCase();
  return D.usuarios.find(u => u.login.toLowerCase() === q || u.nombre.toLowerCase() === q) || null;
}

function mostrar(q) {
  $('vista-inicio').hidden = !!q; $('vista-usuario').hidden = true; $('vista-error').hidden = true;
  if (!q) { actual = null; return; }
  actual = buscarUsuario(q);
  if (!actual) { $('vista-error').hidden = false; return; }
  $('vista-usuario').hidden = false;
  $('quien').value = actual.nombre;
  const total = D.cartas.length, pct = Math.round(100 * actual.distintas / total);
  $('nombre').textContent = actual.nombre;
  $('detalle').textContent = `${actual.sobres} ${actual.sobres === 1 ? 'sobre abierto' : 'sobres abiertos'}`;
  $('barra').style.width = pct + '%';
  $('porcentaje').textContent = `${actual.distintas} de ${total} cartas (${pct} %)`;
  const cuenta = Object.fromEntries(VERSIONES.map(v => [v, 0]));
  for (const vs of Object.values(actual.cartas)) for (const v of VERSIONES) if (vs[v]) cuenta[v]++;
  $('versiones').innerHTML = VERSIONES.map(v => `<li><b class="v-${v}">${cuenta[v]}</b><span>${NOMBRE[v]}</span></li>`).join('');
  pintarCartas();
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

$('buscar').addEventListener('submit', e => {
  e.preventDefault();
  const u = buscarUsuario($('quien').value);
  const q = u ? u.login : $('quien').value.trim();
  history.pushState(null, '', q ? '?u=' + encodeURIComponent(q) : './');
  mostrar(q);
});
document.querySelector('.botones').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  filtro = b.dataset.filtro;
  document.querySelectorAll('.botones button').forEach(x => x.classList.toggle('activo', x === b));
  pintarCartas();
});
$('cartas').addEventListener('click', e => { const b = e.target.closest('.carta'); if (b) abrirCarta(b.dataset.id); });
$('modal').addEventListener('click', e => { if (e.target === $('modal') || e.target.closest('.cerrar')) cerrarModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarModal(); });
window.addEventListener('popstate', () => mostrar(new URLSearchParams(location.search).get('u')));
iniciar();
