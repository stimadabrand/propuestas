// Propuesta de perfiles de Stimada para marcas.
// Los datos viajan en el propio enlace (#p=… comprimido); no se guarda nada en el servidor.
// Lo que marca la marca se queda en su navegador (localStorage) y la selección final se envía por detrás.
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 });
const FILTRO_DESDE = 12;
const MOV = !matchMedia('(prefers-reduced-motion: reduce)').matches;
// Dirección del envío (Google Apps Script de Stimada). Vacía = modo de prueba: simula el envío.
const ENDPOINT = 'https://script.google.com/macros/s/AKfycbziQ1wCxFRgjV1Esu6APsdvKCPz-n_70yOpRPwphXCVQ32ooYzdT4FGl9Af21mYmNKWZg/exec';

let P = null, sel = {}, com = {}, enviado = null, filtro = 'todos', KEY = '';
const abiertos = new Set(); // perfiles con el campo de comentario desplegado
const slide = {};           // publicación visible en cada tarjeta

// ---------- Datos ----------
async function decodificar(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4));
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text());
}

function demo(n) {
  const nombres = ['Lucía Martín', 'Carla Ortega', 'Marta Ruiz', 'Paula Gil', 'Irene Soto', 'Sara Vidal', 'Elena Prieto', 'Nerea Cano', 'Laura Peña', 'Alba Moreno', 'Claudia Rey', 'Inés Lara'];
  const ciudades = ['Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Bilbao', 'Málaga'];
  const motivos = ['Contenido de moda muy natural, con buen ritmo en vídeo y estética cuidada.', 'Graba en casa con luz natural; encaja con un tono cercano y cotidiano.', 'Muy buena delante de cámara: habla con soltura y transmite confianza.', 'Estilo limpio y minimalista; sus vídeos de producto funcionan muy bien.'];
  return {
    marca: 'Marca de ejemplo', titulo: 'Campaña de primavera', pedidos: Math.round(n / 2),
    para: { nombre: 'Fuen', email: 'hola@stimada.com' },
    nota: 'Hemos seleccionado perfiles con experiencia en moda y vídeo vertical. Todos pueden grabar en marzo.',
    demo: true,
    perfiles: Array.from({ length: n }, (_, i) => ({
      id: 'd' + i, n: nombres[i % nombres.length] + (i >= nombres.length ? ' ' + (Math.floor(i / nombres.length) + 1) : ''),
      ig: 'usuario' + (i + 1), tt: i % 3 ? 'usuario' + (i + 1) : '',
      sig: 4000 + ((i * 7919) % 90000), stt: i % 3 ? 2000 + ((i * 3571) % 120000) : 0,
      c: ciudades[i % ciudades.length], t: motivos[i % motivos.length],
      p: i % 4 === 3 ? ['demo:1'] : ['demo:1', 'demo:2']
    }))
  };
}

// ---------- Publicaciones ----------
function embed(url) {
  if (String(url).startsWith('demo:')) return { demo: true };
  let m = String(url).match(/instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/i);
  if (m) return { src: `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1].toLowerCase()}/${m[2]}/embed/`, url };
  m = String(url).match(/tiktok\.com\/.*video\/(\d+)/i);
  if (m) return { src: `https://www.tiktok.com/embed/v2/${m[1]}`, url, tiktok: true };
  return { url };
}

function postHTML(url, nombre, i) {
  const e = embed(url);
  if (e.demo) return `<div class="post"><div class="ph"><div><b>Publicación ${i + 1}</b>Aquí se reproduce el vídeo o la foto de Instagram</div></div></div>`;
  if (!e.src) return `<div class="post"><div class="ph"><a href="${esc(url)}" target="_blank" rel="noopener">Ver publicación</a></div></div>`;
  return `<div class="post"><iframe src="${esc(e.src)}" title="Publicación de ${esc(nombre)}" loading="lazy" allowfullscreen scrolling="no" allow="autoplay; encrypted-media; picture-in-picture"></iframe></div>`;
}

// Instagram avisa de la altura real de cada publicación: ajustamos el marco.
addEventListener('message', ev => {
  let host = '';
  try { host = new URL(ev.origin).hostname; } catch { return; }
  if (!/(^|\.)instagram\.com$/.test(host)) return;
  let d = ev.data;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return; } }
  const h = d && d.type === 'MEASURE' && d.details && Number(d.details.height);
  if (!h) return;
  for (const f of document.querySelectorAll('.post iframe')) if (f.contentWindow === ev.source) f.style.height = Math.min(Math.max(h, 300), 1100) + 'px';
});

// ---------- Piezas ----------
function iniciales(n) { return String(n || '?').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase(); }
function avatar(p, cls = '') {
  const src = p.f || (p.ig && !P.demo ? `https://unavatar.io/instagram/${encodeURIComponent(p.ig)}?fallback=false` : '');
  return `<span class="av ${cls}" aria-hidden="true"><span>${esc(iniciales(p.n))}</span>${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</span>`;
}
function redes(p) {
  const r = [];
  if (p.ig) r.push(`<a href="https://www.instagram.com/${encodeURIComponent(p.ig)}/" target="_blank" rel="noopener">@${esc(p.ig)}</a>${p.sig ? ` <span>${nf.format(p.sig)} IG</span>` : ''}`);
  if (p.tt) r.push(`<a href="https://www.tiktok.com/@${encodeURIComponent(p.tt)}" target="_blank" rel="noopener">TikTok</a>${p.stt ? ` <span>${nf.format(p.stt)}</span>` : ''}`);
  if (p.c) r.push(`<span>${esc(p.c)}</span>`);
  return r.map(x => `<span class="red">${x}</span>`).join('');
}
function comentario(p) {
  const id = esc(p.id), t = com[p.id] || '';
  if (abiertos.has(p.id)) return `<div class="com"><textarea data-com="${id}" rows="2" placeholder="Tu comentario sobre ${esc(p.n.split(' ')[0])}. Lo verá tu contacto de Stimada.">${esc(t)}</textarea><button type="button" class="link" data-act="cerrarcom">${t.trim() ? 'Listo' : 'Cerrar'}</button></div>`;
  if (t.trim()) return `<p class="com-ver"><span>“${esc(t)}”</span> <button type="button" class="link" data-act="com">Editar</button></p>`;
  return `<button type="button" class="link mas" data-act="com">+ Añadir comentario</button>`;
}

// Tarjeta grande (por revisar)
function tarjeta(p) {
  const posts = (p.p || []).slice(0, 4), k = Math.min(slide[p.id] || 0, Math.max(posts.length - 1, 0));
  return `<article class="card" data-id="${esc(p.id)}">
    <div class="cab">
      ${avatar(p)}
      <div><h2>${esc(p.n)}</h2><div class="datos">${redes(p)}</div></div>
    </div>
    ${p.t ? `<p class="porque">${esc(p.t)}</p>` : ''}
    ${posts.length ? `<div class="posts">
      <div class="pista" style="transform:translateX(-${k * 100}%)">${posts.map((u, i) => postHTML(u, p.n, i)).join('')}</div>
      ${posts.length > 1 ? `<button type="button" class="flecha izq" data-act="prev" aria-label="Publicación anterior"${k === 0 ? ' disabled' : ''}>‹</button><button type="button" class="flecha der" data-act="next" aria-label="Publicación siguiente"${k === posts.length - 1 ? ' disabled' : ''}>›</button><div class="puntos">${posts.map((_, i) => `<i${i === k ? ' class="on"' : ''}></i>`).join('')}</div>` : ''}
    </div>` : ''}
    <div class="pie-card">${comentario(p)}</div>
    <div class="acciones">
      <button type="button" class="no" data-act="no"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>No encaja</button>
      <button type="button" class="si" data-act="si"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Me interesa</button>
    </div>
  </article>`;
}

// Ficha pequeña (ya revisada)
function ficha(p) {
  const s = sel[p.id];
  return `<article class="ficha ${s}" data-id="${esc(p.id)}">
    <div class="ficha-cab">
      ${avatar(p, 'peq')}
      <div class="ficha-txt"><b>${esc(p.n)}</b><span>${p.ig ? '@' + esc(p.ig) : ''}${p.sig ? ' · ' + nf.format(p.sig) : ''}</span></div>
      <button type="button" class="link" data-act="deshacer">${s === 'si' ? 'Quitar' : 'Recuperar'}</button>
    </div>
    ${s === 'si' ? `<div class="ficha-com">${comentario(p)}</div>` : ''}
  </article>`;
}

// ---------- Pintar ----------
function cuentas() {
  const c = { todos: P.perfiles.length, si: 0, no: 0, pend: 0 };
  for (const p of P.perfiles) sel[p.id] === 'si' ? c.si++ : sel[p.id] === 'no' ? c.no++ : c.pend++;
  return c;
}

function pintarFiltros(c) {
  const nav = $('#filtros');
  if (P.perfiles.length < FILTRO_DESDE) { nav.hidden = true; return; }
  nav.hidden = false;
  const ops = [['todos', 'Todas', c.todos], ['pend', 'Por revisar', c.pend], ['si', 'Me interesan', c.si], ['no', 'Descartadas', c.no]];
  nav.querySelector('.fila').innerHTML = ops.map(([k, t, n]) => `<button type="button" data-f="${k}" aria-pressed="${filtro === k}">${t} <span>${n}</span></button>`).join('');
}

function seccion(clave, titulo, lista, html) {
  if (filtro !== 'todos' && filtro !== clave) return '';
  if (!lista.length && filtro === 'todos') return '';
  return `<section class="bloque bloque-${clave}"><h3>${titulo} <span>${lista.length}</span></h3><div class="${clave === 'pend' ? 'rejilla' : 'fichas'}">${lista.length ? lista.map(html).join('') : '<p class="vacio">No hay perfiles aquí.</p>'}</div></section>`;
}

function pintar() {
  const c = cuentas();
  pintarFiltros(c);
  const pend = P.perfiles.filter(p => !sel[p.id]), si = P.perfiles.filter(p => sel[p.id] === 'si'), no = P.perfiles.filter(p => sel[p.id] === 'no');
  let fin = '';
  if (enviado) fin = `<div class="fin"><b>Selección enviada.</b><span>${esc(P.para?.nombre || 'Tu contacto en Stimada')} ya la tiene. Si necesitas cambiar algo, escríbele directamente.</span></div>`;
  else
  if (!pend.length && (filtro === 'todos' || filtro === 'pend')) fin = `<div class="fin"><b>Has revisado todos los perfiles.</b><span>Repasa tu selección y envíala cuando quieras.</span>${c.si ? '<button type="button" data-act="enviar">Enviar mi selección</button>' : ''}</div>`;
  document.body.classList.toggle('enviado', !!enviado);
  $('#lista').innerHTML = fin
    + seccion('pend', 'Por revisar', pend, tarjeta)
    + seccion('si', 'Me interesan', si, ficha)
    + seccion('no', 'Descartadas', no, ficha);
  pintarBarra(c);
}

function pintarBarra(c) {
  $('#barra').hidden = false;
  const obj = P.pedidos || c.todos;
  $('#cuenta').textContent = c.si;
  $('#cuentatxt').textContent = P.pedidos ? ` de ${P.pedidos} perfiles elegidos` : (c.si === 1 ? ' seleccionada' : ' seleccionadas') + ` de ${c.todos}`;
  $('#faltan').textContent = enviado ? ' · selección enviada' : c.pend ? ` · ${c.pend} por revisar` : '';
  $('#progreso').style.width = Math.min(100, c.si / obj * 100) + '%';
  $('#progreso').classList.toggle('pasado', !!P.pedidos && c.si > P.pedidos);
  $('#enviar').disabled = c.si === 0 || !!enviado;
  $('#enviar').textContent = enviado ? 'Selección enviada' : 'Enviar mi selección';
}

function latido() {
  if (!MOV) return;
  const el = $('#cuenta'); el.classList.remove('late'); void el.offsetWidth; el.classList.add('late');
}

// Al decidir, la tarjeta sale con un pequeño movimiento y pasa a su sección.
function decidir(id, act, el) {
  if (act === 'deshacer' || sel[id] === act) delete sel[id]; else sel[id] = act;
  guardar();
  const card = el.closest('.card');
  if (card && MOV) {
    card.classList.add(act === 'si' ? 'sale-si' : 'sale-no');
    card.addEventListener('animationend', () => { pintar(); latido(); }, { once: true });
  } else { pintar(); latido(); }
}

// ---------- Guardar en el navegador ----------
function guardar() { try { localStorage.setItem(KEY, JSON.stringify({ sel, com, enviado })); } catch {} }
function cargar() { try { const d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; sel = d.sel || {}; com = d.com || {}; enviado = d.enviado || null; } catch {} }
function huella(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }

// ---------- Enviar ----------
// Se envía por detrás (sin abrir el correo de la marca) a la persona de Stimada que pidió la propuesta.
function datosEnvio() {
  const f = p => ({ n: p.n, ig: p.ig || '', tt: p.tt || '', cm: p.cm || '', com: (com[p.id] || '').trim() });
  return {
    marca: P.marca || '', titulo: P.titulo || '', proyecto: P.proyecto || null, para: P.para || {}, pedidos: P.pedidos || null, total: P.perfiles.length,
    quien: $('#quien').value.trim(), comentario: $('#coment').value.trim(),
    elegidas: P.perfiles.filter(p => sel[p.id] === 'si').map(f),
    descartadas: P.perfiles.filter(p => sel[p.id] === 'no').map(f),
    sin_decidir: P.perfiles.filter(p => !sel[p.id]).map(p => p.n),
    enlace: location.href
  };
}
function abrirDialogo() {
  const el = P.perfiles.filter(p => sel[p.id] === 'si');
  const n = el.length, ped = P.pedidos;
  $('#dlgtit').textContent = `¿Enviar ${n} ${n === 1 ? 'perfil' : 'perfiles'}${ped ? ` de los ${ped} que buscas` : ''}?`;
  let aviso = '', precio = '', ph = 'Algo que quieras que tengamos en cuenta.';
  if (ped && n < ped) {
    aviso = `${ped - n === 1 ? 'Te falta 1' : `Te faltan ${ped - n}`} para llegar a ${ped}. Puedes enviar así o seguir eligiendo.`;
    ph = 'Algo que quieras que tengamos en cuenta. Por ejemplo, si te bastan estos perfiles o prefieres que te propongamos más.';
  } else if (ped && n > ped) {
    aviso = `Has elegido ${n - ped === 1 ? '1 perfil más' : `${n - ped} perfiles más`} de los ${ped} que buscabas.`;
  }
  if (ped && n !== ped) precio = 'Como el número de perfiles es distinto al acordado, el precio se ajustará a los perfiles que elijas.';
  $('#dlgaviso').textContent = aviso; $('#dlgaviso').hidden = !aviso;
  $('#dlgprecio').textContent = precio; $('#dlgprecio').hidden = !precio;
  $('#coment').placeholder = ph;
  $('#dlgpara').textContent = P.para?.nombre || 'tu contacto en Stimada';
  $('#dlglista').innerHTML = el.map(p => `<li>${avatar(p, 'mini')}<span><b>${esc(p.n)}</b>${com[p.id] ? `<em>${esc(com[p.id])}</em>` : ''}</span></li>`).join('');
  $('#paso1').hidden = false; $('#paso2').hidden = true; $('#dlgerror').hidden = true;
  $('#confirmar').disabled = false; $('#confirmar').textContent = 'Confirmar y enviar';
  $('#dlg').showModal();
}
async function enviar() {
  const b = $('#confirmar'); b.disabled = true; b.textContent = 'Enviando…'; $('#dlgerror').hidden = true;
  try {
    const d = datosEnvio();
    if (!ENDPOINT || P.demo) await new Promise(r => setTimeout(r, 700));
    else {
      const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(d) });
      const j = await r.json().catch(() => ({}));
      if (j.error === 'ya_enviada') {
        enviado = enviado || new Date().toISOString(); guardar();
        $('#gracias').textContent = `Esta selección ya se había enviado. Si necesitas cambiar algo, escribe a ${P.para?.nombre || 'tu contacto en Stimada'}.`;
        $('#paso1').hidden = true; $('#paso2').hidden = false; pintar();
        return;
      }
      if (!r.ok || j.ok !== true) throw new Error(j.error || 'envío');
    }
    enviado = new Date().toISOString(); guardar();
    $('#gracias').textContent = `${P.para?.nombre || 'Tu contacto en Stimada'} ya tiene tu selección y te escribirá con los siguientes pasos.`;
    $('#paso1').hidden = true; $('#paso2').hidden = false;
    pintar();
  } catch {
    b.disabled = false; b.textContent = 'Reintentar';
    $('#dlgerror').hidden = false;
    $('#dlgerror').textContent = `No se ha podido enviar. Prueba de nuevo en un momento${P.para?.email ? ` o escribe a ${P.para.email}` : ''}.`;
  }
}

// ---------- Eventos ----------
$('#lista').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'enviar') return enviado ? null : abrirDialogo();
  if (enviado && ['si', 'no', 'deshacer'].includes(act)) return;
  const box = b.closest('[data-id]'), id = box?.dataset.id; if (!id) return;
  if (act === 'com') { abiertos.add(id); pintar(); document.querySelector(`textarea[data-com="${CSS.escape(id)}"]`)?.focus(); return; }
  if (act === 'cerrarcom') { abiertos.delete(id); if (!(com[id] || '').trim()) { delete com[id]; guardar(); } pintar(); return; }
  if (act === 'prev' || act === 'next') {
    const n = box.querySelectorAll('.post').length;
    slide[id] = Math.max(0, Math.min(n - 1, (slide[id] || 0) + (act === 'next' ? 1 : -1)));
    const k = slide[id], wrap = box.querySelector('.posts');
    wrap.querySelector('.pista').style.transform = `translateX(-${k * 100}%)`;
    wrap.querySelectorAll('.puntos i').forEach((d, i) => d.classList.toggle('on', i === k));
    wrap.querySelector('.izq').disabled = k === 0; wrap.querySelector('.der').disabled = k === n - 1;
    return;
  }
  if (act === 'si' || act === 'no' || act === 'deshacer') decidir(id, act, b);
});
$('#lista').addEventListener('input', e => {
  const t = e.target.closest('textarea[data-com]'); if (!t) return;
  com[t.dataset.com] = t.value; guardar();
});
$('#filtros').addEventListener('click', e => {
  const b = e.target.closest('button[data-f]'); if (!b) return;
  filtro = b.dataset.f; pintar();
  const top = $('#filtros').offsetTop; if (scrollY > top) scrollTo({ top, behavior: MOV ? 'smooth' : 'auto' });
});
$('#enviar').addEventListener('click', () => { if (!enviado) abrirDialogo(); });
$('#confirmar').addEventListener('click', enviar);
$('#dlg').addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) $('#dlg').close(); });

// ---------- Arranque ----------
async function iniciar() {
  const h = location.hash.slice(1);
  try {
    if (h === 'demo' || (!h && !/github\.io$/.test(location.hostname))) P = demo(8);
    else if (h === 'demo60') P = demo(60);
    else if (h.startsWith('p=')) P = await decodificar(h.slice(2));
  } catch { P = null; }
  if (!P || !Array.isArray(P.perfiles) || !P.perfiles.length) {
    $('#error').hidden = false;
    $('#error').textContent = 'Este enlace no está completo. Pide a tu contacto de Stimada que te lo vuelva a enviar.';
    return;
  }
  P.perfiles.forEach((p, i) => { if (!p.id) p.id = 'p' + i; });
  KEY = 'stimada_prop_' + huella(h || 'demo');
  cargar();
  document.title = `Propuesta de perfiles${P.marca ? ' · ' + P.marca : ''} · Stimada`;
  $('#titulo').textContent = P.marca ? `Perfiles para ${P.marca}` : 'Propuesta de perfiles';
  const n = P.perfiles.length;
  $('#intro').innerHTML = `${P.titulo ? esc(P.titulo) + '. ' : ''}Te proponemos <b>${n} ${n === 1 ? 'perfil' : 'perfiles'}</b>${P.pedidos ? ` para que elijas ${P.pedidos}` : ''}. Marca «Me interesa» en los que te encajen y pulsa «Enviar mi selección»${P.para?.nombre ? `: le llegará directamente a ${esc(P.para.nombre)}` : ''}.`;
  if (P.nota) { $('#nota').hidden = false; $('#nota').textContent = P.nota; }
  pintar();
}
iniciar();
}
