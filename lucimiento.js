// Dibujo del lucimiento de la tienda: la cinta del título, el color del nombre y el marco de la foto con su adorno.
// Lo usan la colección web (album.js), el duelo (overlay/duelo.html) y el top 3 (overlay/top3.html); los estilos están en lucimiento.css.
// El cartel del stream al abrir sobres es pixel art y lo dibuja aparte overlay/sobres-vertical.html (con los mismos nombres).
// luce: { titulo, placa, color, degradado: ['#..', …], efecto, marco: ['#..', …], adorno } (servidor/tienda.js → lucimiento).
(() => {
  const HEX = c => /^#[0-9a-f]{6}$/i.test(c || '');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PLACAS = ['piedra', 'bronce', 'plata', 'oro', 'lapis', 'malaquita', 'amatista', 'faraon', 'rey', 'galaxia', 'campeon'];
  const EFECTOS = ['brillo', 'arcoiris', 'galaxia', 'fuego'];
  const ADORNOS = ['remaches', 'grabado', 'alas', 'prisma', 'aurora', 'llamas', 'ojo', 'escarabajo'];

  /** La cinta del título (HTML), o '' si no lleva título. */
  function titulo(luce) {
    if (!luce?.titulo) return '';
    const p = PLACAS.includes(luce.placa) ? luce.placa : 'oro';
    return `<span class="lu-placa lu-p-${p}">${p === 'rey' || p === 'campeon' ? '<i>✦</i>' : ''}<span>${esc(luce.titulo)}</span></span>`;
  }

  /** El nombre con su color: liso, en degradado o animado (HTML). */
  function nombre(texto, luce) {
    const t = esc(texto), g = Array.isArray(luce?.degradado) ? luce.degradado.filter(HEX) : [];
    const ef = EFECTOS.includes(luce?.efecto) ? luce.efecto : null;
    if (g.length >= 2) {
      const vuelta = [...g, g[0]].join(',');   // para que el degradado que corre no tenga un salto
      const fondo = ef === 'fuego' ? `linear-gradient(0deg,${g.join(',')})` : ef === 'arcoiris' || ef === 'galaxia' ? `linear-gradient(90deg,${vuelta})` : `linear-gradient(90deg,${g.join(',')})`;
      return `<span class="lu-n${ef ? ' lu-e-' + ef : ''}" style="--g:${fondo}">${t}</span>`;
    }
    return HEX(luce?.color) ? `<span style="color:${luce.color}">${t}</span>` : `<span>${t}</span>`;
  }

  // ---------------- adornos de los marcos (dibujos en SVG, a la escala de la foto)
  const remaches = redondo => {
    const pos = redondo ? [0, 45, 90, 135, 180, 225, 270, 315].map(a => [50 + 46.5 * Math.cos(a * Math.PI / 180), 50 + 46.5 * Math.sin(a * Math.PI / 180), a % 90 ? 2.6 : 3.4])
      : [[4, 4, 3.4], [96, 4, 3.4], [96, 96, 3.4], [4, 96, 3.4], [50, 4, 2.6], [96, 50, 2.6], [50, 96, 2.6], [4, 50, 2.6]];
    return `<svg class="lu-orn lu-cubre" viewBox="0 0 100 100" aria-hidden="true">${pos.map(([x, y, r]) =>
      `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="#ffd2a0" stroke="#3a1a06" stroke-width="1.3"/><circle cx="${(x - r * .3).toFixed(1)}" cy="${(y - r * .3).toFixed(1)}" r="${(r * .35).toFixed(1)}" fill="#fff3e0"/>`).join('')}</svg>`;
  };
  const grabado = redondo => {
    let l = '';
    if (redondo) for (let i = 0; i < 32; i++) { const a = i * 11.25 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); l += `M${(50 + 45.3 * c).toFixed(1)} ${(50 + 45.3 * s).toFixed(1)}L${(50 + 48.6 * c).toFixed(1)} ${(50 + 48.6 * s).toFixed(1)}`; }
    else for (let i = 8; i <= 92; i += 7) l += `M${i} 1.5L${i} 5M${i} 95L${i} 98.5M1.5 ${i}L5 ${i}M95 ${i}L98.5 ${i}`;
    return `<svg class="lu-orn lu-cubre" viewBox="0 0 100 100" aria-hidden="true"><path d="${l}" stroke="#4a5263" stroke-width="1" fill="none"/></svg>`;
  };
  // cada dibujo con degradados lleva sus propios id (si se repitieran, uno dentro de una parte oculta de la página dejaría a los otros sin color)
  let cuenta = 0;
  const uid = () => 'lu' + (++cuenta);
  // disco solar alado: dos alas de tres filas de plumas
  const ALA = lado => {
    const id = uid(), a = 13;
    const filas = [[6, 60, '#fff3b0', '#d9a21c'], [20, 50, '#ffe27a', '#c98a00'], [33, 40, '#f0c23a', '#a87400']];
    const defs = filas.map(([, , c1, c2], k) => `<linearGradient id="${id}-${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`).join('');
    const cuerpo = filas.map(([y, L], k) =>
      `<path d="M0 ${y} C${L * .45} ${y - a * .9} ${L * .85} ${y - a * .6} ${L} ${y - a * .15} L${L * .92} ${y + a * .55} C${L * .6} ${y + a * .5} ${L * .3} ${y + a * .65} 0 ${y + a * .7}Z" fill="url(#${id}-${k})" stroke="#4a3000" stroke-width="1.1"/>`
      + [0, 1, 2, 3, 4].map(j => { const x = L * (.25 + j * .15); return `<path d="M${x.toFixed(1)} ${(y - a * .2).toFixed(1)}L${(x * .97).toFixed(1)} ${(y + a * .5).toFixed(1)}" stroke="#7a5200" stroke-width=".8" opacity=".7"/>`; }).join('')).join('');
    return `<svg class="lu-orn lu-ala lu-ala-${lado}" viewBox="0 0 62 48" aria-hidden="true"><defs>${defs}</defs>${cuerpo}</svg>`;
  };
  const alas = () => ALA('izq') + ALA('der');
  const prisma = () => `<svg class="lu-orn lu-destello" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 0L6 4L10 5L6 6L5 10L4 6L0 5L4 4Z" fill="#fff"/></svg>`;
  const aurora = () => '<span class="lu-orn lu-chispa" aria-hidden="true"></span>';
  // corona de fuego: 12 llamas alrededor (en el redondo) o 3 por lado (en el cuadrado), detrás del aro
  const llamas = redondo => {
    const id = uid();
    const llama = (k, d) => `<path class="lu-llama" style="animation-delay:-${(k * .13 % .45).toFixed(2)}s" d="${d}" fill="url(#${id})"/>`;
    const forma = x => `M${x - 5.5} 18C${x - 6.5} 11 ${x - 2} 8 ${x} 1.5C${x + 2} 8 ${x + 6.5} 11 ${x + 5.5} 18Z`;
    const piezas = redondo ? Array.from({ length: 12 }, (_, k) => `<g transform="rotate(${k * 30} 50 50)">${llama(k, forma(50))}</g>`)
      : [0, 90, 180, 270].flatMap((r, s) => [30, 50, 70].map((x, j) => `<g transform="rotate(${r} 50 50)">${llama(s * 3 + j, forma(x))}</g>`));
    return `<svg class="lu-orn lu-llamas" viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="${id}" cx=".5" cy=".85" r=".8">
      <stop offset="0" stop-color="#fff3a0"/><stop offset=".35" stop-color="#ffb02e"/><stop offset=".7" stop-color="#ff4a00"/><stop offset="1" stop-color="#b01800"/></radialGradient></defs>${piezas.join('')}</svg>`;
  };
  const ojo = () => `<svg class="lu-orn lu-ojo" viewBox="0 0 70 42" aria-hidden="true">
    <path d="M4 20C18 4 52 4 66 20C52 30 18 30 4 20Z" fill="#fff3d0" stroke="#2e1e00" stroke-width="3"/>
    <circle cx="35" cy="19" r="7.5" fill="#10206b" stroke="#2e1e00" stroke-width="2"/><circle cx="32.5" cy="16.5" r="2" fill="#fff"/>
    <path d="M6 8C22-1 48-1 64 8" fill="none" stroke="#2e1e00" stroke-width="6.5" stroke-linecap="round"/><path d="M6 8C22-1 48-1 64 8" fill="none" stroke="#ffd75a" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M30 28L28 40M44 27C48 34 56 38 62 34C64 31 60 28 57 31" fill="none" stroke="#2e1e00" stroke-width="6" stroke-linecap="round"/>
    <path d="M30 28L28 40M44 27C48 34 56 38 62 34C64 31 60 28 57 31" fill="none" stroke="#ffd75a" stroke-width="3" stroke-linecap="round"/></svg>`;
  const escarabajo = () => `<svg class="lu-orn lu-escarabajo" viewBox="0 0 125 50" aria-hidden="true">
    <path d="M62 22C44 10 18 8 2 20C18 22 34 28 52 34Z" fill="#3a5cff" stroke="#070f38" stroke-width="2.2"/>
    <path d="M63 22C81 10 107 8 123 20C107 22 91 28 73 34Z" fill="#3a5cff" stroke="#070f38" stroke-width="2.2"/>
    <path d="M10 19C24 15 38 17 50 25M115 19C101 15 87 17 75 25" stroke="#8fb0ff" stroke-width="1.5" fill="none"/>
    <ellipse cx="62.5" cy="30" rx="11" ry="14" fill="#2a4bd6" stroke="#070f38" stroke-width="2.2"/>
    <path d="M62.5 20V43" stroke="#070f38" stroke-width="1.6"/><path d="M56 26Q62.5 22 69 26" stroke="#8fb0ff" stroke-width="1.2" fill="none"/>
    <circle cx="62.5" cy="13" r="6.5" fill="#ffd75a" stroke="#2e1e00" stroke-width="2"/></svg>`;
  const DIBUJO = { remaches, grabado, alas, prisma, aurora, llamas, ojo, escarabajo };

  /**
   * Las partes del marco para el elemento que rodea la foto: { clase, estilo, extra } (null si no lleva marco).
   * El elemento se queda con su tamaño y su relleno (el grosor del aro); extra va dentro, antes de la foto.
   * redondo: la foto es redonda (la web); si no, cuadrada (los overlays).
   */
  function marco(luce, redondo) {
    const m = Array.isArray(luce?.marco) ? luce.marco.filter(HEX) : [];
    if (!m.length) return null;
    const a = ADORNOS.includes(luce.adorno) ? luce.adorno : null;
    const lineal = `linear-gradient(135deg,${m.join(',')})`, conico = `conic-gradient(from 30deg,${[...m, ...m.slice(0, -1).reverse()].join(',')})`;
    return {
      clase: `lu-m${a ? ' lu-m-' + a : ''}${redondo ? ' lu-redondo' : ''}`,
      estilo: `--marco:${lineal};--mc:${a ? conico : lineal};--brillo:${m[2] || m[1] || m[0]}`,
      extra: `<span class="lu-aro" aria-hidden="true"></span>${a ? DIBUJO[a](redondo) : ''}`,
    };
  }

  // ---------------- nombres y títulos largos en los overlays (Twitch deja nombres de hasta 25 letras)
  const ZWSP = '\u200b';   // espacio invisible: deja partir el nombre ahí
  const textos = el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), r = []; while (w.nextNode()) r.push(w.currentNode); return r; };
  /** Deja que el nombre se parta en un solo lugar: el más cercano al medio entre los naturales
   *  (después de _ - o ., antes de una mayúscula que sigue a una minúscula, entre letras y números); si no hay ninguno cerca, por la mitad. */
  function partir(el) {
    const nodos = textos(el); nodos.forEach(n => { n.data = n.data.split(ZWSP).join(''); });
    const t = nodos.map(n => n.data).join(''), medio = t.length / 2;
    if (t.length < 6) return;
    let mejor = -1, dist = Infinity;
    for (let i = 2; i < t.length - 1; i++) {
      const a = t[i - 1], b = t[i];
      const natural = /[_.\-]/.test(a) || (/\p{Ll}/u.test(a) && /\p{Lu}/u.test(b)) || (/\d/.test(a) !== /\d/.test(b) && /[\p{L}\d]/u.test(a) && /[\p{L}\d]/u.test(b));
      if (natural && Math.abs(i - medio) < dist) { dist = Math.abs(i - medio); mejor = i; }
    }
    if (mejor < 0 || dist > t.length * 0.3) mejor = Math.round(medio);
    for (const n of nodos) { if (mejor <= n.data.length) { n.data = n.data.slice(0, mejor) + ZWSP + n.data.slice(mejor); return; } mejor -= n.data.length; }
  }
  /**
   * Hace entrar un nombre largo en su caja: primero lo achica en una línea (de max a min px); si igual no entra,
   * lo parte en dos líneas por un lugar natural (ver partir) y lo achica de max2 a min2. Devuelve 1 o 2 (las líneas que usa).
   * El elemento tiene que estar en la página y con su ancho (puede estar con visibility: hidden, no con display: none).
   */
  function ajustarNombre(el, { max, min, max2 = min, min2 = min }) {
    el.classList.remove('lu-2l', 'lu-2l-corta'); textos(el).forEach(n => { n.data = n.data.split(ZWSP).join(''); });
    const sobra = () => el.scrollWidth > el.clientWidth + 1;
    let px = max; el.style.fontSize = px + 'px';
    while (px > min && sobra()) el.style.fontSize = (px -= 2) + 'px';
    if (!sobra()) return 1;
    partir(el);
    for (px = max2; ; px -= 2) {
      el.style.fontSize = px + 'px'; el.classList.remove('lu-2l');
      const alto1 = el.scrollHeight;                       // una línea a este tamaño
      el.classList.add('lu-2l');
      if ((el.scrollHeight <= alto1 * 2 + 2 && !sobra()) || px - 2 < min2) break;
    }
    if (el.scrollHeight > el.clientHeight + 2) el.classList.add('lu-2l-corta');   // ni así: dos líneas y lo demás no se ve
    return 2;
  }
  /** Achica la cinta del título (dentro de el) de max a min px hasta que se lea entera. */
  function ajustarTitulo(el, max, min) {
    const t = el.querySelector('.lu-placa > span'); if (!t) return;
    for (let px = max; ; px -= 1) { el.style.fontSize = px + 'px'; if (t.scrollWidth <= t.clientWidth + 1 || px <= min) break; }
  }

  window.Lucimiento = { titulo, nombre, marco, ajustarNombre, ajustarTitulo, PLACAS, EFECTOS, ADORNOS };
})();
