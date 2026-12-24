/**
 * Stimada · Recepción de selecciones de la web de propuestas (stimadabrand.github.io/propuestas).
 *
 * Qué hace: recibe la selección que envía la marca y manda un correo a la persona de Stimada
 * que pidió la propuesta. Además apunta cada envío en una hoja de cálculo («Propuestas · selecciones
 * de marcas») como copia de seguridad, para que ninguna selección se pierda aunque falle el correo.
 *
 * Seguridad:
 *  - Solo envía a direcciones @stimada.com. Si la dirección no es de Stimada, va a RESPALDO.
 *  - Limita los envíos por hora para que nadie pueda usarlo para mandar correo en masa.
 *  - Cada propuesta solo se puede enviar una vez, aunque se abra en otro navegador o dispositivo.
 *  - No guarda nada sensible: solo nombres y usuarios públicos de las creadoras y los comentarios.
 */
const DOMINIO = 'stimada.com';
const RESPALDO = 'luis@stimada.com';
const MAX_POR_HORA = 30;

function doPost(e) {
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!Array.isArray(d.elegidas) || !d.elegidas.length || d.elegidas.length > 300) return json_({ ok: false, error: 'datos' });

    // Una sola selección por propuesta: la propuesta se identifica por su enlace.
    const clave = huella_(d.enlace);
    const props = PropertiesService.getScriptProperties();
    if (clave && props.getProperty(clave)) return json_({ ok: false, error: 'ya_enviada' });

    const cache = CacheService.getScriptCache();
    const n = Number(cache.get('envios') || 0);
    if (n >= MAX_POR_HORA) return json_({ ok: false, error: 'limite' });
    cache.put('envios', String(n + 1), 3600);

    const email = String((d.para && d.para.email) || '').trim().toLowerCase();
    const para = new RegExp('^[^@\\s]+@' + DOMINIO.replace('.', '\\.') + '$').test(email) ? email : RESPALDO;

    registrar_(d, para);
    MailApp.sendEmail({
      to: para,
      subject: asunto_(d),
      htmlBody: html_(d),
      body: texto_(d),
      name: 'Propuestas Stimada'
    });
    if (clave) props.setProperty(clave, new Date().toISOString());
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'interno' });
  }
}

// Para comprobar que está activo al abrir la dirección en el navegador.
function doGet() { return json_({ ok: true, servicio: 'propuestas' }); }

// Asunto fácil de localizar: proyecto, marca, quién lo envía y cuántos perfiles.
function asunto_(d) {
  const pr = d.proyecto || {};
  return 'Selección de perfiles · ' + (pr.id ? pr.id + ' · ' : '') + (pr.nombre || d.titulo || 'Propuesta') + ' · ' + (d.marca || 'Marca')
    + ' · enviada por ' + (d.quien || 'la marca') + ' · ' + d.elegidas.length + (d.pedidos ? ' de ' + d.pedidos : '') + ' perfiles';
}

// Identificador corto de la propuesta a partir de lo que va detrás de «#» en su enlace.
function huella_(enlace) {
  const h = String(enlace || '').split('#')[1] || '';
  if (!h || h.startsWith('demo')) return '';
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h, Utilities.Charset.UTF_8);
  return 'env_' + Utilities.base64EncodeWebSafe(b).slice(0, 22);
}

function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function lim_(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s; }

function html_(d) {
  const fila = p => '<tr><td style="padding:8px 12px 8px 0;border-bottom:1px solid #eee"><b>' + esc_(lim_(p.n, 80)) + '</b>'
    + (p.ig ? ' · <a href="https://www.instagram.com/' + encodeURIComponent(p.ig) + '/">@' + esc_(p.ig) + '</a>' : '')
    + (p.com ? '<br><span style="color:#555">“' + esc_(lim_(p.com, 1000)) + '”</span>' : '') + '</td></tr>';
  const h = [];
  h.push('<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.45;color:#000;max-width:640px">');
  h.push('<p><b>' + esc_(d.quien || 'La marca') + '</b> ha enviado su selección de la propuesta <b>' + esc_(d.titulo || '') + '</b> para <b>' + esc_(d.marca || '') + '</b>.</p>');
  h.push('<p style="font-size:20px;margin:16px 0"><b>' + d.elegidas.length + '</b>' + (d.pedidos ? ' de ' + d.pedidos + ' pedidos' : '') + ' · ' + (d.total || '') + ' propuestos</p>');
  if (d.comentario) h.push('<p style="background:#f4f4f4;border-left:3px solid #00ff00;padding:10px 12px"><b>Comentario:</b><br>' + esc_(lim_(d.comentario, 3000)).replace(/\n/g, '<br>') + '</p>');
  h.push('<h3 style="margin:20px 0 4px">Les interesan</h3><table style="border-collapse:collapse;width:100%">' + d.elegidas.map(fila).join('') + '</table>');
  if (d.descartadas && d.descartadas.length) h.push('<h3 style="margin:20px 0 4px">Descartadas</h3><table style="border-collapse:collapse;width:100%">' + d.descartadas.map(fila).join('') + '</table>');
  if (d.sin_decidir && d.sin_decidir.length) h.push('<p style="color:#555">Sin revisar: ' + esc_(d.sin_decidir.slice(0, 200).join(', ')) + '</p>');
  h.push('<p style="color:#888;font-size:12px;margin-top:24px">Para procesarlo automáticamente (crear las participaciones en Notion):</p><pre style="font-size:12px;background:#f4f4f4;padding:10px;white-space:pre-wrap">' + esc_(JSON.stringify(maquina_(d), null, 1)) + '</pre>');
  if (d.enlace && /^https:\/\/stimadabrand\.github\.io\//.test(d.enlace)) h.push('<p><a href="' + esc_(d.enlace) + '">Abrir la propuesta</a></p>');
  h.push('</div>');
  return h.join('');
}

// Bloque estructurado para que una IA cree las participaciones sin interpretar texto.
function maquina_(d) {
  const pr = d.proyecto || {};
  const c = p => ({ nombre: p.n, instagram: p.ig || '', id_creadora: p.cm || '', comentario: p.com || '' });
  return { proyecto: pr.nombre || d.titulo || '', id_proyecto: pr.id || '', notion_proyecto: pr.notion || '', marca: d.marca || '', enviado_por: d.quien || '',
    pedidos: d.pedidos || null, elegidas: d.elegidas.map(c), descartadas: (d.descartadas || []).map(c), comentario: d.comentario || '' };
}

function texto_(d) {
  const l = [(d.quien || 'La marca') + ' ha enviado su selección de ' + (d.marca || '') + (d.titulo ? ' · ' + d.titulo : ''), ''];
  l.push('Les interesan (' + d.elegidas.length + (d.pedidos ? ' de ' + d.pedidos : '') + '):');
  d.elegidas.forEach((p, i) => l.push((i + 1) + '. ' + p.n + (p.ig ? ' · @' + p.ig : '') + (p.com ? ' · “' + p.com + '”' : '')));
  if (d.comentario) l.push('', 'Comentario: ' + d.comentario);
  l.push('', 'Datos para procesar:', JSON.stringify(maquina_(d)));
  return l.join('\n');
}

function registrar_(d, para) {
  try {
    const props = PropertiesService.getScriptProperties();
    let id = props.getProperty('HOJA');
    let ss;
    try { ss = id && SpreadsheetApp.openById(id); } catch (e) { ss = null; }
    if (!ss) {
      ss = SpreadsheetApp.create('Propuestas · selecciones de marcas');
      ss.getSheets()[0].appendRow(['Fecha', 'Marca', 'Propuesta', 'Enviado por', 'Para', 'Elegidas', 'Pedidos', 'Propuestos', 'Perfiles elegidos', 'Comentario', 'Enlace']);
      props.setProperty('HOJA', ss.getId());
    }
    ss.getSheets()[0].appendRow([new Date(), lim_(d.marca, 200), lim_(d.titulo, 200), lim_(d.quien, 200), para, d.elegidas.length, d.pedidos || '', d.total || '',
      d.elegidas.map(p => p.n + (p.ig ? ' (@' + p.ig + ')' : '') + (p.com ? ': ' + p.com : '')).join('\n').slice(0, 45000), lim_(d.comentario, 5000), lim_(d.enlace, 40000)]);
  } catch (err) { console.error('hoja', err); }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Ejecútala una vez a mano desde el editor para conceder permisos y comprobar que llega el correo.
function prueba() {
  const r = doPost({ postData: { contents: JSON.stringify({
    marca: 'Marca de prueba', titulo: 'Prueba', proyecto: { nombre: 'Proyecto de prueba', id: 'PR-00000' }, pedidos: 2, total: 4, quien: 'Prueba', comentario: 'Esto es una prueba.',
    para: { nombre: 'Luis', email: RESPALDO },
    elegidas: [{ n: 'Creadora Uno', ig: 'usuario1', com: 'Comentario de prueba' }, { n: 'Creadora Dos', ig: 'usuario2', com: '' }],
    descartadas: [{ n: 'Creadora Tres', ig: 'usuario3', com: '' }], sin_decidir: ['Creadora Cuatro']
  }) } });
  console.log(r.getContent());
}
