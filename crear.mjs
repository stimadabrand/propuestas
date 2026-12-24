// Crea el enlace de una propuesta a partir de un JSON.
// Uso: node crear.mjs propuesta.json   →  imprime el enlace
// Formato: { marca, titulo, pedidos, proyecto:{nombre,id,notion},  para:{nombre,email}, nota, perfiles:[{ n, ig, tt, sig, stt, c, t, p:[url, url], f:urlFoto? }] }
// Solo datos públicos de las creadoras: nombre, redes, seguidores, ciudad, por qué encaja y sus publicaciones.
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';

const BASE = process.env.BASE || 'https://stimadabrand.github.io/propuestas/';
const datos = JSON.parse(readFileSync(process.argv[2] || 0, 'utf8'));
const PERMITIDOS = ['id', 'n', 'ig', 'tt', 'sig', 'stt', 'c', 't', 'p', 'f', 'cm'];
datos.perfiles = datos.perfiles.map((p, i) => Object.fromEntries(Object.entries({ id: 'p' + i, ...p }).filter(([k, v]) => PERMITIDOS.includes(k) && v !== '' && v != null)));
const z = deflateRawSync(Buffer.from(JSON.stringify(datos)), { level: 9 }).toString('base64url');
console.log(BASE + '#p=' + z);
