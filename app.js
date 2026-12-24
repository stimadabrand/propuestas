// Propuesta de perfiles de Stimada para marcas.
// Los datos viajan en el propio enlace (#p=… comprimido); no se guarda nada en el servidor.
// La selección de la marca se queda en su navegador (localStorage) y se envía por correo.
{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 });
const FILTRO_DESDE = 12;
// Dirección del envío (Google Apps Script de Stimada). Vacía = modo de prueba: simula el envío.
const ENDPOINT = '';

let P = null, sel = {}, com = {}, enviado = null, filtro = 'todos', KEY = '', abiertos = new Set();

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
  const motivos = ['Contenido de moda muy natural, con buen ritmo en vídeo y estética cuidada.', 'Graba en casa con luz natural; encaja con un tono cercano y cotidiano.', 'Muy buena delante de cámara: habla a cámara con soltura y transmite confianza.', 'Estilo limpio y minimalista; sus vídeos de producto funcionan muy bien.'];
  return {
    marca: 'Marca de ejemplo', titulo: 'Campaña de primavera', pedidos: Math.round(n / 2),
    para: { nombre: 'Valle', email: 'hola@stimada.com' },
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

function postHTML(url, nombre) {
  const e = embed(url);
  if (e.demo) return `<div class="post"><div class="ph"><div><b>Publicación de Instagram</b>Aquí se reproduce el vídeo o la foto</div></div></div>`;
  if (!e.src) return `<div class="post"><div class="ph"><a href="${esc(url)}" target="_blank" rel="noopener">Ver publicación</a></div></div>`;
  return `<div class="post"><iframe src="${esc(e.src)}" title="Publicación de ${esc(nombre)}" loading="lazy" allowfullscreen scrolling="no" allow="autoplay; encrypted-media; picture-in-picture"></iframe></div>`;
}

// Instagram avisa de la altura real de cada publicación: ajustamos el marco para que no sobre ni falte.
addEventListener('message', ev => {
  let host = '';
  try { host = new URL(ev.origin).hostname; } catch { return; }
  if (!/(^|\.)instagram\.com$/.test(host)) return;
  let d = ev.data;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return; } }
  const h = d && d.type === 'MEASURE' && d.details && Number(d.details.height);
  if (!h) return;
  for (const f of document.querySelectorAll('.post iframe')) if (f.contentWindow === ev.source) f.style.height = Math.min(Math.max(h, 300), 1200) + 'px';
});

// ---------- Pintar ----------
function redes(p) {
  const r = [];
  if (p.ig) r.push(`<a href="https://www.instagram.com/${encodeURIComponent(p.ig)}/" target="_blank" rel="noopener">Instagram @${esc(p.ig)}</a>${p.sig ? ` <span>${nf.format(p.sig)}</span>` : ''}`);
  if (p.tt) r.push(`<a href="https://www.tiktok.com/@${encodeURIComponent(p.tt)}" target="_blank" rel="noopener">TikTok @${esc(p.tt)}</a>${p.stt ? ` <span>${nf.format(p.stt)}</span>` : ''}`);
  if (p.c) r.push(`<span>${esc(p.c)}</span>`);
  return r.map(x => `<div>${x}</div>`).join('');
}

function tarjeta(p, i) {
  const s = sel[p.id];
  if (s === 'no' && filtro !== 'no') return `<article class="card mini" data-id="${esc(p.id)}"><div class="fila-mini"><span><b>${esc(p.n)}</b> · descartada</span><button type="button" data-act="deshacer">Deshacer</button></div></article>`;
  const posts = (p.p || []).slice(0, 3);
  return `<article class="card${s === 'si' ? ' si' : ''}" data-id="${esc(p.id)}">
    <div class="cab">
      <h2>${esc(p.n)}${s === 'si' ? '<span class="chip">Seleccionada</span>' : ''}</h2>
      <div class="datos">${redes(p)}</div>
      ${p.t ? `<p class="porque">${esc(p.t)}</p>` : ''}
      ${abiertos.has(p.id) || com[p.id] ? `<label class="com">Tu comentario sobre ${esc(p.n.split(' ')[0])}<textarea data-com="${esc(p.id)}" rows="2" placeholder="Opcional. Lo verá tu contacto de Stimada.">${esc(com[p.id] || '')}</textarea></label>` : `<button type="button" class="mas" data-act="com">+ Añadir comentario</button>`}
    </div>
    ${posts.length ? `<div class="posts">${posts.map(u => postHTML(u, p.n)).join('')}</div>` : '<div></div>'}
    <div class="acciones">
      <button type="button" class="no" data-act="no" aria-pressed="${s === 'no'}">No encaja</button>
      <button type="button" class="si" data-act="si" aria-pressed="${s === 'si'}">${s === 'si' ? '✓ Me interesa' : 'Me interesa'}</button>
    </div>
  </article>`;
}

function cuentas() {
  const c = { todos: P.perfiles.length, si: 0, no: 0, pend: 0 };
  for (const p of P.perfiles) sel[p.id] === 'si' ? c.si++ : sel[p.id] === 'no' ? c.no++ : c.pend++;
  return c;
}

function pintarFiltros(c) {
  const nav = $('#filtros');
  if (P.perfiles.length < FILTRO_DESDE) { nav.hidden = true; return; }
  nav.hidden = false;
  const ops = [['todos', 'Todas', c.todos], ['si', 'Me interesan', c.si], ['pend', 'Sin decidir', c.pend], ['no', 'Descartadas', c.no]];
  nav.querySelector('.fila').innerHTML = ops.map(([k, t, n]) => `<button type="button" data-f="${k}" aria-pressed="${filtro === k}">${t} (${n})</button>`).join('');
}

function visibles() {
  return P.perfiles.filter(p => filtro === 'todos' || (filtro === 'pend' ? !sel[p.id] : sel[p.id] === filtro));
}

function pintar() {
  const c = cuentas();
  pintarFiltros(c);
  const v = visibles();
  $('#lista').innerHTML = v.length ? v.map(tarjeta).join('') : `<p class="vacio">${filtro === 'si' ? 'Aún no has marcado ningún perfil.' : 'No hay perfiles aquí.'}</p>`;
  pintarBarra(c);
}

// Repinta solo una tarjeta para no recargar los vídeos de las demás.
function repintarTarjeta(id) {
  const p = P.perfiles.find(x => x.id === id);
  const el = document.querySelector(`.card[data-id="${CSS.escape(id)}"]`);
  const c = cuentas();
  pintarFiltros(c); pintarBarra(c);
  if (!el || !p) return pintar();
  const fuera = filtro !== 'todos' && !(filtro === 'pend' ? !sel[id] : sel[id] === filtro);
  if (fuera) { el.remove(); if (!document.querySelector('#lista .card')) pintar(); return; }
  el.outerHTML = tarjeta(p);
}

function pintarBarra(c) {
  $('#barra').hidden = false;
  $('#cuenta').textContent = c.si;
  $('#cuentatxt').textContent = P.pedidos ? ` de ${P.pedidos} perfiles elegidos` : (c.si === 1 ? ' seleccionada' : ' seleccionadas') + ` de ${c.todos}`;
  $('#faltan').textContent = enviado ? ' · enviada, puedes cambiarla y volver a enviar' : c.pend && c.pend < c.todos ? ` · ${c.pend} sin revisar` : '';
  $('#enviar').disabled = c.si === 0;
}

// ---------- Guardar en el navegador ----------
function guardar() { try { localStorage.setItem(KEY, JSON.stringify({ sel, com, enviado })); } catch {} }
function cargar() { try { const d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; sel = d.sel || {}; com = d.com || {}; enviado = d.enviado || null; } catch {} }
function huella(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); }

// ---------- Enviar ----------
// Se envía por detrás (sin abrir el correo de la marca) a la persona de Stimada que pidió la propuesta.
function datosEnvio() {
  const f = p => ({ n: p.n, ig: p.ig || '', tt: p.tt || '', com: (com[p.id] || '').trim() });
  return {
    marca: P.marca || '', titulo: P.titulo || '', para: P.para || {}, pedidos: P.pedidos || null, total: P.perfiles.length,
    quien: $('#quien').value.trim(), comentario: $('#coment').value.trim(),
    elegidas: P.perfiles.filter(p => sel[p.id] === 'si').map(f),
    descartadas: P.perfiles.filter(p => sel[p.id] === 'no').map(f),
    sin_decidir: P.perfiles.filter(p => !sel[p.id]).map(p => p.n),
    enlace: location.href
  };
}
function abrirDialogo() {
  const el = P.perfiles.filter(p => sel[p.id] === 'si');
  const n = el.length;
  $('#dlgtit').textContent = `¿Enviar ${n} ${n === 1 ? 'perfil' : 'perfiles'}${P.pedidos ? ` de los ${P.pedidos} que buscas` : ''}?`;
  let aviso = '';
  if (P.pedidos && n < P.pedidos) aviso = `${P.pedidos - n === 1 ? 'Te falta 1' : `Te faltan ${P.pedidos - n}`} para llegar a ${P.pedidos}. Puedes enviar así o seguir eligiendo.`;
  else if (P.pedidos && n > P.pedidos) aviso = `Has elegido ${n - P.pedidos} más de los ${P.pedidos} que buscabas. Puedes enviarlos igualmente.`;
  $('#dlgaviso').textContent = aviso; $('#dlgaviso').hidden = !aviso;
  $('#dlgpara').textContent = P.para?.nombre || 'tu contacto en Stimada';
  $('#dlglista').innerHTML = el.map(p => `<li><b>${esc(p.n)}</b>${com[p.id] ? `<span class="muted"> · ${esc(com[p.id])}</span>` : ''}</li>`).join('');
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
      if (!r.ok || j.ok === false) throw new Error(j.error || 'envío');
    }
    enviado = new Date().toISOString(); guardar();
    $('#gracias').textContent = `${P.para?.nombre || 'Tu contacto en Stimada'} ya tiene tu selección y te escribirá con los siguientes pasos.`;
    $('#paso1').hidden = true; $('#paso2').hidden = false;
    pintarBarra(cuentas());
  } catch {
    b.disabled = false; b.textContent = 'Reintentar';
    $('#dlgerror').hidden = false;
    $('#dlgerror').textContent = `No se ha podido enviar. Prueba de nuevo en un momento${P.para?.email ? ` o escribe a ${P.para.email}` : ''}.`;
  }
}

// ---------- Eventos ----------
$('#lista').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const id = b.closest('.card').dataset.id, act = b.dataset.act;
  if (act === 'com') { abiertos.add(id); repintarTarjeta(id); document.querySelector(`textarea[data-com="${CSS.escape(id)}"]`)?.focus(); return; }
  if (act === 'deshacer' || sel[id] === act) delete sel[id]; else sel[id] = act;
  guardar(); repintarTarjeta(id);
});
$('#filtros').addEventListener('click', e => {
  const b = e.target.closest('button[data-f]'); if (!b) return;
  filtro = b.dataset.f; pintar(); scrollTo({ top: $('#filtros').offsetTop, behavior: 'smooth' });
});
$('#enviar').addEventListener('click', abrirDialogo);
$('#lista').addEventListener('input', e => {
  const t = e.target.closest('textarea[data-com]'); if (!t) return;
  com[t.dataset.com] = t.value; guardar();
});
$('#confirmar').addEventListener('click', enviar);
$('#dlg').addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) $('#dlg').close(); });

// ---------- Arranque ----------
async function iniciar() {
  const h = location.hash.slice(1);
  try {
    if (h === 'demo' || (!h && !/github\.io$/.test(location.hostname))) P = demo(8);
    else if (h === 'demo60') P = demo(60);
    else if (h.startsWith('p=')) P = await decodificar(h.slice(2));
  } catch (err) { P = null; }
  if (!P || !Array.isArray(P.perfiles) || !P.perfiles.length) {
    $('#titulo').textContent = 'Propuesta de perfiles';
    $('#error').hidden = false;
    $('#error').textContent = 'Este enlace no está completo. Pide a tu contacto de Stimada que te lo vuelva a enviar.';
    return;
  }
  P.perfiles.forEach((p, i) => { if (!p.id) p.id = 'p' + i; });
  KEY = 'stimada_prop_' + huella(h);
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
