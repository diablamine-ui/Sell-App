// Dilam B' — serveur Cloudflare (Worker)
// Rôle : seul point d'accès aux données. Le navigateur ne détient aucun secret.
//
// Secrets (saisis par le propriétaire dans le tableau de bord Cloudflare, jamais dans ce code) :
//   ADMIN_EMAIL      adresse qui reçoit les codes de connexion admin
//   RESEND_API_KEY   clé d'envoi d'emails (Resend)
//   META_CAPI_TOKEN  jeton Meta Conversions API
//   ADMIN_PIN        code PIN personnel exigé en plus du code email
// Variables facultatives : MAIL_FROM, META_PIXEL_ID, GRAPH_VERSION, FIRESTORE_BASE (tests), DEV (local uniquement)

import { indexPdf, stampTail } from './watermark.js';
import { QUESTIONS, SCALE, scoreAnswers, profileView, frTypo, mailJ0, mailJ2, mailJ5, BOOK_URL } from './alignement.js';
import { vapidKeys, saveSubscription, removeSubscription, countSubscriptions, pushAll } from './push.js';
import { questionsLiens, scoreLiens, vueLiens, mailResultat, mailLiens, messageWa, LIENS, LIENS_JOURS } from './liens.js';
import { PG_SLUG, PG_BOOK, PG_MAILS, PG_DAYS, PIEGES, scorePiege, piegeView, piegeQuestions } from './piege.js';

const PIXEL_DEFAULT = '1671688320192246';
const GRAPH_DEFAULT = 'v23.0';
const FIRESTORE_DEFAULT = 'https://firestore.googleapis.com/v1/projects/dilam-boutique/databases/(default)/documents';
// Clé web Firebase : publique par nature (elle figurait dans l'ancien site). Utilisée uniquement pour la migration.
const FIREBASE_WEB_KEY = 'AIzaSyDyOrVT9Zb2s37unS2ailL05YqH0WDnlks';

const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' https://connect.facebook.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; media-src 'self' blob:; connect-src 'self' https://www.facebook.com https://connect.facebook.net; frame-src https://www.youtube.com https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'";
const COLLECTIONS = new Set(['books', 'shop_config', 'stats', 'ventes', 'ebooks', 'gifts']);
const PUBLIC_READ = new Set(['books', 'shop_config', 'ebooks']);
const STAT_TYPES = new Set(['views', 'carts', 'orders']);
const PUBLIC_EVENTS = new Set(['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Lead', 'Contact', 'Search']);
const IMG_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

const SESSION_TTL = 12 * 3600;      // 12 h
const CODE_TTL = 10 * 60;           // 10 min
const DEVICE_TTL = 60 * 86400;      // appareil reconnu : 60 jours, renouvelés à chaque connexion
const DEVICE_MAX_FAILS = 5;         // au-delà, l'appareil est oublié et l'e-mail redevient obligatoire
const CODE_MAX_ATTEMPTS = 5;
const MAX_DOC_BYTES = 200 * 1024;
const MAX_IMG_BYTES = 10 * 1024 * 1024;
const MAX_VID_BYTES = 20 * 1024 * 1024; // une valeur KV plafonne à 25 Mio
const VID_TYPES = { 'video/mp4': 'mp4', 'video/webm': 'webm' };
const ID_RE = /^[A-Za-z0-9_.\-]{1,128}$/;

// ───────────────────────── utilitaires ─────────────────────────
const now = () => Math.floor(Date.now() / 1000);
const enc = new TextEncoder();

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function sha256hex(s) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
}
function randHex(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return hex(a);
}
function sixDigits() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 1000000).padStart(6, '0');
}
function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}
const err = (status, code) => json({ error: code }, status);
function clientIp(req) {
  return req.headers.get('CF-Connecting-IP') || '0.0.0.0';
}
function getCookie(req, name) {
  const c = req.headers.get('Cookie') || '';
  for (const part of c.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
async function readJson(req, max = MAX_DOC_BYTES) {
  const len = parseInt(req.headers.get('Content-Length') || '0', 10);
  if (len > max) throw Object.assign(new Error('too_large'), { status: 413 });
  const txt = await req.text();
  if (txt.length > max) throw Object.assign(new Error('too_large'), { status: 413 });
  try {
    return txt ? JSON.parse(txt) : {};
  } catch {
    throw Object.assign(new Error('bad_json'), { status: 400 });
  }
}
function maskEmail(e) {
  const [u, d] = String(e).split('@');
  return (u ? u[0] : '') + '•••@' + (d || '');
}

function withSecurityHeaders(res, req) {
  const h = new Headers(res.headers);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Strict-Transport-Security', 'max-age=31536000');
  if (new URL(req.url).hostname.endsWith('.workers.dev')) h.set('X-Robots-Tag', 'noindex, nofollow');
  if ((h.get('Content-Type') || '').includes('text/html')) h.set('Content-Security-Policy', CSP);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

// ───────────────────────── limiteur ─────────────────────────
async function rateOk(env, key, limit, windowSec) {
  const w = Math.floor(now() / windowSec);
  const row = await env.DB.prepare(
    'INSERT INTO rl(k,n,exp) VALUES(?1,1,?2) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n'
  ).bind(`${key}:${w}`, (w + 1) * windowSec).first();
  return row.n <= limit;
}
function cleanup(env, ctx) {
  if (Math.random() < 0.02) {
    const t = now();
    ctx.waitUntil(
      env.DB.batch([
        env.DB.prepare('DELETE FROM rl WHERE exp < ?').bind(t),
        env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(t),
        env.DB.prepare('DELETE FROM login_codes WHERE expires_at < ?').bind(t - 86400),
        env.DB.prepare('DELETE FROM devices WHERE expires_at < ?').bind(t),
      ]).catch(() => {})
    );
  }
}

// ───────────────────────── session admin ─────────────────────────
async function isAdmin(req, env) {
  const t = getCookie(req, 'dsess');
  if (!t || !/^[0-9a-f]{64}$/.test(t)) return false;
  const row = await env.DB.prepare('SELECT expires_at FROM sessions WHERE token_hash=?')
    .bind(await sha256hex(t)).first();
  return !!row && row.expires_at > now();
}
function sessionCookie(token, maxAge) {
  return `dsess=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

// Expéditeurs : le domaine dilamboutique.com est vérifié chez Resend.
const MAIL_SHOP = "Dilam B' <boutique@dilamboutique.com>";
const MAIL_AUTHOR = "Dilam B' <contact@dilamboutique.com>"; // livraison des fichiers, au nom de la boutique
const MAIL_LAMINE = 'Lamine Diabaté <lamine@dilamboutique.com>';
// Tous les e-mails aux clients partent de la même adresse. Une question ? Les e-mails renvoient vers WhatsApp.
const MAIL_BOUTIQUE = "Dilam B' <contact@dilamboutique.com>";
const SITE = 'https://dilamboutique.com';

async function sendMail(env, to, subject, text, from, headers) {
  if (!env.RESEND_API_KEY) {
    if (env.DEV === '1') {
      console.log(`[DEV] email à ${to} : ${subject} — ${text}`);
      return true;
    }
    return false;
  }
  const payload = { from: from || env.MAIL_FROM || MAIL_SHOP, to: [to], subject, text };
  // Les réponses des clients arrivent dans ta boîte Gmail.
  if (env.ADMIN_EMAIL && to !== env.ADMIN_EMAIL) payload.reply_to = env.ADMIN_EMAIL;
  if (headers) payload.headers = headers;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) console.error('resend', r.status, await r.text());
  return r.ok;
}

async function authRequest(req, env) {
  if (!env.ADMIN_EMAIL) return err(503, 'admin_email_missing');
  const ip = clientIp(req);
  if (!(await rateOk(env, 'auth-req:' + ip, 5, 3600)) || !(await rateOk(env, 'auth-req:all', 20, 3600))) {
    return err(429, 'too_many');
  }
  const code = sixDigits();
  const salt = randHex(16);
  const t = now();
  await env.DB.batch([
    env.DB.prepare('UPDATE login_codes SET used=1 WHERE used=0'),
    env.DB.prepare('INSERT INTO login_codes(code_hash,salt,created_at,expires_at) VALUES(?,?,?,?)')
      .bind(await sha256hex(code + ':' + salt), salt, t, t + CODE_TTL),
  ]);
  const ok = await sendMail(
    env,
    env.ADMIN_EMAIL,
    `Code de connexion Dilam B' : ${code}`,
    `Ton code de connexion à l'administration Dilam B' est : ${code}\n\nIl est valable 10 minutes et ne fonctionne qu'une fois.\nSi tu n'as rien demandé, ignore cet email : personne ne peut se connecter sans ce code.`
  );
  if (!ok) return err(502, 'mail_failed');
  return json({ ok: true, to: maskEmail(env.ADMIN_EMAIL) });
}

async function authVerify(req, env) {
  const ip = clientIp(req);
  if (!(await rateOk(env, 'auth-ver:' + ip, 10, 900))) return err(429, 'too_many');
  const body = await readJson(req, 1024);
  const code = String(body.code || '').replace(/\D/g, '');
  if (code.length !== 6) return err(400, 'bad_code');
  const row = await env.DB.prepare(
    'SELECT id,code_hash,salt,attempts FROM login_codes WHERE used=0 AND expires_at>? ORDER BY id DESC LIMIT 1'
  ).bind(now()).first();
  if (!row) return err(401, 'no_code');
  if (row.attempts >= CODE_MAX_ATTEMPTS) {
    await env.DB.prepare('UPDATE login_codes SET used=1 WHERE id=?').bind(row.id).run();
    return err(401, 'locked');
  }
  await env.DB.prepare('UPDATE login_codes SET attempts=attempts+1 WHERE id=?').bind(row.id).run();
  const codeOk = safeEqual(await sha256hex(code + ':' + row.salt), row.code_hash);
  // Deuxième facteur : code PIN personnel (secret ADMIN_PIN). On compare des empreintes de même longueur.
  let pinOk = true;
  if (env.ADMIN_PIN) {
    const pin = String(body.pin || '');
    pinOk = safeEqual(await sha256hex('pin:' + pin), await sha256hex('pin:' + String(env.ADMIN_PIN)));
  }
  // Message identique dans tous les cas : on ne dit jamais lequel des deux est faux.
  if (!codeOk || !pinOk) return err(401, 'wrong_code');

  const token = randHex(32);
  const t = now();
  await env.DB.batch([
    env.DB.prepare('UPDATE login_codes SET used=1 WHERE id=?').bind(row.id),
    env.DB.prepare('INSERT INTO sessions(token_hash,created_at,expires_at) VALUES(?,?,?)')
      .bind(await sha256hex(token), t, t + SESSION_TTL),
  ]);
  const res = json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token, SESSION_TTL) });
  // L'appareil est reconnu : les prochaines fois, le code PIN suffit.
  if (env.ADMIN_PIN) {
    const dev = randHex(32);
    await env.DB.prepare('INSERT INTO devices(token_hash,created_at,last_used,expires_at,fails) VALUES(?,?,?,?,0)')
      .bind(await sha256hex(dev), t, t, t + DEVICE_TTL).run();
    res.headers.append('Set-Cookie', deviceCookie(dev, DEVICE_TTL));
  }
  return res;
}

// ───────────────────────── appareil reconnu ─────────────────────────
// Le jeton d'appareil n'est envoyé qu'aux adresses /api/auth/ ; on ne garde que son empreinte.
function deviceCookie(token, maxAge) {
  return `ddev=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=${maxAge}`;
}
async function getDevice(req, env) {
  const t = getCookie(req, 'ddev');
  if (!t || !/^[0-9a-f]{64}$/.test(t)) return null;
  const h = await sha256hex(t);
  const row = await env.DB.prepare('SELECT token_hash,expires_at,fails FROM devices WHERE token_hash=?').bind(h).first();
  return row && row.expires_at > now() ? { hash: h, token: t, fails: row.fails } : null;
}
async function authPin(req, env) {
  const ip = clientIp(req);
  if (!(await rateOk(env, 'auth-pin:' + ip, 10, 900))) return err(429, 'too_many');
  if (!env.ADMIN_PIN) return err(400, 'pin_missing');
  const dev = await getDevice(req, env);
  if (!dev) return err(401, 'no_device');
  const body = await readJson(req, 1024);
  const ok = safeEqual(await sha256hex('pin:' + String(body.pin || '')), await sha256hex('pin:' + String(env.ADMIN_PIN)));
  if (!ok) {
    if (dev.fails + 1 >= DEVICE_MAX_FAILS) {
      await env.DB.prepare('DELETE FROM devices WHERE token_hash=?').bind(dev.hash).run();
      return json({ error: 'device_reset' }, 401, { 'Set-Cookie': deviceCookie('', 0) });
    }
    await env.DB.prepare('UPDATE devices SET fails=fails+1 WHERE token_hash=?').bind(dev.hash).run();
    return err(401, 'wrong_pin');
  }
  const token = randHex(32);
  const t = now();
  await env.DB.batch([
    env.DB.prepare('UPDATE devices SET fails=0, last_used=?, expires_at=? WHERE token_hash=?').bind(t, t + DEVICE_TTL, dev.hash),
    env.DB.prepare('INSERT INTO sessions(token_hash,created_at,expires_at) VALUES(?,?,?)')
      .bind(await sha256hex(token), t, t + SESSION_TTL),
  ]);
  const res = json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token, SESSION_TTL) });
  res.headers.append('Set-Cookie', deviceCookie(dev.token, DEVICE_TTL));
  return res;
}
async function authForget(req, env) {
  const dev = await getDevice(req, env);
  if (dev) await env.DB.prepare('DELETE FROM devices WHERE token_hash=?').bind(dev.hash).run();
  const t = getCookie(req, 'dsess');
  if (t && /^[0-9a-f]{64}$/.test(t)) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256hex(t)).run();
  }
  const res = json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  res.headers.append('Set-Cookie', deviceCookie('', 0));
  return res;
}

async function authLogout(req, env) {
  const t = getCookie(req, 'dsess');
  if (t && /^[0-9a-f]{64}$/.test(t)) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha256hex(t)).run();
  }
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
}

// ───────────────────────── documents ─────────────────────────
function rowToDoc(r) {
  let d = {};
  try { d = JSON.parse(r.data); } catch {}
  d._id = r.id;
  return d;
}
function cleanBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw Object.assign(new Error('bad_body'), { status: 400 });
  }
  const o = { ...body };
  delete o._id;
  return o;
}

async function dbRoute(req, env, col, id, admin) {
  if (!COLLECTIONS.has(col)) return err(404, 'unknown_collection');
  if (id !== null && !ID_RE.test(id)) return err(400, 'bad_id');
  const m = req.method;

  if (m === 'GET') {
    if (!PUBLIC_READ.has(col) && !admin) return err(401, 'auth');
    if (id === null) {
      const { results } = await env.DB.prepare('SELECT id,data FROM docs WHERE col=? ORDER BY rowid').bind(col).all();
      return json(results.map(rowToDoc));
    }
    const r = await env.DB.prepare('SELECT id,data FROM docs WHERE col=? AND id=?').bind(col, id).first();
    return r ? json(rowToDoc(r)) : err(404, 'not_found');
  }

  if (!admin) return err(401, 'auth');

  if (m === 'POST' && id === null) {
    const body = cleanBody(await readJson(req));
    const newId = randHex(10);
    await env.DB.prepare('INSERT INTO docs(col,id,data,updated_at) VALUES(?,?,?,?)')
      .bind(col, newId, JSON.stringify(body), now()).run();
    return json({ ...body, _id: newId }, 201);
  }
  if (m === 'PUT' && id !== null) {
    // Fusion : seuls les champs envoyés sont modifiés (corrige l'ancien comportement Firebase
    // qui remplaçait tout le document, par exemple lors du tri).
    const body = cleanBody(await readJson(req));
    const r = await env.DB.prepare('SELECT data FROM docs WHERE col=? AND id=?').bind(col, id).first();
    let cur = {};
    if (r) { try { cur = JSON.parse(r.data); } catch {} }
    const merged = { ...cur, ...body };
    const s = JSON.stringify(merged);
    if (s.length > MAX_DOC_BYTES) return err(413, 'too_large');
    await env.DB.prepare(
      'INSERT INTO docs(col,id,data,updated_at) VALUES(?,?,?,?) ON CONFLICT(col,id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at'
    ).bind(col, id, s, now()).run();
    return json({ ...merged, _id: id });
  }
  if (m === 'DELETE' && id !== null) {
    await env.DB.prepare('DELETE FROM docs WHERE col=? AND id=?').bind(col, id).run();
    return json({ ok: true });
  }
  return err(405, 'method');
}

// Compteurs publics : uniquement +1, jamais d'écriture libre.
async function statsHit(req, env) {
  if (!(await rateOk(env, 'stat:' + clientIp(req), 600, 3600))) return json({ ok: false }, 429);
  const body = await readJson(req, 512);
  const type = String(body.type || '');
  const bid = String(body.book_id ?? '');
  // Les livres sont identifiés par leur position (1 à 9999) : on refuse tout le reste.
  if (!STAT_TYPES.has(type) || !/^\d{1,4}$/.test(bid)) return err(400, 'bad_stat');
  const t = now();
  const path = '$.' + type; // type validé par liste blanche
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO docs(col,id,data,updated_at) VALUES('stats',?1,json_object('book_id',?2,'views',0,'carts',0,'orders',0),?3) ON CONFLICT(col,id) DO NOTHING"
    ).bind(bid, Number(bid), t),
    env.DB.prepare(
      "UPDATE docs SET data=json_set(data,?1,COALESCE(json_extract(data,?1),0)+1), updated_at=?2 WHERE col='stats' AND id=?3"
    ).bind(path, t, bid),
  ]);
  return json({ ok: true });
}

// ───────────────────────── images ─────────────────────────
async function uploadImage(req, env) {
  const ct = (req.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  const ext = IMG_TYPES[ct];
  if (!ext) return err(415, 'bad_type');
  const len = parseInt(req.headers.get('Content-Length') || '0', 10);
  if (len > MAX_IMG_BYTES) return err(413, 'too_large');
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_IMG_BYTES) return err(413, 'too_large');
  const key = `img/${Date.now()}-${randHex(4)}.${ext}`;
  await env.FILES.put(key, buf, { metadata: { ct } });
  return json({ url: '/media/' + key }, 201);
}

// Vidéos courtes des pages de vente (MP4 ou WebM, 20 Mo au plus).
async function uploadVideo(req, env) {
  const ct = (req.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  const ext = VID_TYPES[ct];
  if (!ext) return err(415, 'bad_type');
  const len = parseInt(req.headers.get('Content-Length') || '0', 10);
  if (len > MAX_VID_BYTES) return err(413, 'too_large');
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_VID_BYTES) return err(413, 'too_large');
  const b = new Uint8Array(buf.slice(0, 12));
  const isMp4 = String.fromCharCode(b[4], b[5], b[6], b[7]) === 'ftyp';
  const isWebm = b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
  if ((ext === 'mp4' && !isMp4) || (ext === 'webm' && !isWebm)) return err(415, 'not_video');
  const key = `vid/${Date.now()}-${randHex(4)}.${ext}`;
  await env.FILES.put(key, buf, { metadata: { ct, size: buf.byteLength } });
  return json({ url: '/media/' + key, size: buf.byteLength }, 201);
}
async function deleteVideo(env, url) {
  const key = (url.searchParams.get('url') || '').replace(/^\/media\//, '');
  if (!/^vid\/[0-9]+-[0-9a-f]{8}\.(mp4|webm)$/.test(key)) return err(400, 'bad_key');
  await env.FILES.delete(key);
  return json({ ok: true });
}

async function serveMedia(req, path, env) {
  const key = path.slice('/media/'.length);
  // Seules les images et les vidéos des pages de vente sont publiques. Les PDF (préfixe pdf/) ne sortent jamais par ici.
  const isImg = /^img\/[0-9]+-[0-9a-f]{8}\.(jpg|png|webp|gif)$/.test(key);
  const isVid = /^vid\/[0-9]+-[0-9a-f]{8}\.(mp4|webm)$/.test(key);
  if (!isImg && !isVid) return err(404, 'not_found');
  const cache = 'public, max-age=31536000, immutable';
  if (isImg) {
    const { value, metadata } = await env.FILES.getWithMetadata(key, { type: 'stream' });
    if (!value) return err(404, 'not_found');
    return new Response(value, { headers: { 'Content-Type': (metadata && metadata.ct) || 'application/octet-stream', 'Cache-Control': cache } });
  }
  // Vidéo : les lecteurs (Safari en particulier) demandent le fichier par morceaux (en-tête Range).
  const { value, metadata } = await env.FILES.getWithMetadata(key, { type: 'arrayBuffer', cacheTtl: 3600 });
  if (!value) return err(404, 'not_found');
  const total = value.byteLength;
  const h = { 'Content-Type': (metadata && metadata.ct) || 'video/mp4', 'Cache-Control': cache, 'Accept-Ranges': 'bytes' };
  const range = req.headers.get('Range');
  const m = range && range.match(/^bytes=(\d*)-(\d*)$/);
  if (m && (m[1] || m[2])) {
    let start, end;
    if (m[1]) { start = parseInt(m[1], 10); end = m[2] ? Math.min(parseInt(m[2], 10), total - 1) : total - 1; }
    else { start = Math.max(0, total - parseInt(m[2], 10)); end = total - 1; }
    if (start >= total || start > end) return new Response(null, { status: 416, headers: { ...h, 'Content-Range': `bytes */${total}` } });
    return new Response(req.method === 'HEAD' ? null : value.slice(start, end + 1), {
      status: 206,
      headers: { ...h, 'Content-Range': `bytes ${start}-${end}/${total}`, 'Content-Length': String(end - start + 1) },
    });
  }
  return new Response(req.method === 'HEAD' ? null : value, { headers: { ...h, 'Content-Length': String(total) } });
}

// ───────────────────────── Meta CAPI ─────────────────────────
async function sendToMeta(env, events) {
  const pixel = env.META_PIXEL_ID || PIXEL_DEFAULT;
  const ver = env.GRAPH_VERSION || GRAPH_DEFAULT;
  return fetch(`https://graph.facebook.com/${ver}/${pixel}/events?access_token=${encodeURIComponent(env.META_CAPI_TOKEN)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: events }),
  });
}

async function capiPublic(req, env, ctx) {
  if (!env.META_CAPI_TOKEN) return json({ ok: false, reason: 'not_configured' }, 202);
  if (!(await rateOk(env, 'capi:' + clientIp(req), 300, 3600))) return json({ ok: false }, 429);
  const b = await readJson(req, 4096);
  const name = String(b.event_name || '');
  if (!PUBLIC_EVENTS.has(name)) return err(400, 'event_not_allowed');
  const ud = { client_ip_address: clientIp(req), client_user_agent: req.headers.get('User-Agent') || '' };
  if (typeof b.fbp === 'string' && b.fbp.length < 200) ud.fbp = b.fbp;
  if (typeof b.fbc === 'string' && b.fbc.length < 400) ud.fbc = b.fbc;
  const ev = {
    event_name: name,
    event_time: now(),
    event_id: String(b.event_id || 'evt_' + randHex(6)).slice(0, 100),
    action_source: 'website',
    event_source_url: String(b.event_source_url || '').slice(0, 500),
    user_data: ud,
    custom_data: b.custom_data && typeof b.custom_data === 'object' ? b.custom_data : {},
  };
  ctx.waitUntil(sendToMeta(env, [ev]).then(async (r) => { if (!r.ok) console.error('capi', r.status, await r.text()); }).catch(() => {}));
  return json({ ok: true }, 202);
}

async function capiAdmin(req, env) {
  if (!env.META_CAPI_TOKEN) return err(503, 'capi_not_configured');
  const b = await readJson(req, 100 * 1024);
  if (!Array.isArray(b.data) || !b.data.length || b.data.length > 50) return err(400, 'bad_events');
  const r = await sendToMeta(env, b.data);
  return new Response(await r.text(), {
    status: r.status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

// ───────────────────────── migration Firebase → D1 ─────────────────────────
function fsParse(v) {
  if (!v) return null;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return parseInt(v.integerValue, 10);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fsParse);
  if ('mapValue' in v) {
    const o = {};
    for (const k of Object.keys(v.mapValue.fields || {})) o[k] = fsParse(v.mapValue.fields[k]);
    return o;
  }
  return null;
}
async function migrate(req, env) {
  const { col } = await readJson(req, 512);
  if (!COLLECTIONS.has(col)) return err(400, 'bad_collection');
  const base = env.FIRESTORE_BASE || FIRESTORE_DEFAULT;
  const rows = [];
  let pageToken = '';
  for (let page = 0; page < 20; page++) {
    const u = `${base}/${col}?pageSize=300&key=${FIREBASE_WEB_KEY}${pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : ''}`;
    const r = await fetch(u);
    if (!r.ok) return json({ error: 'firestore', status: r.status }, 502);
    const d = await r.json();
    for (const doc of d.documents || []) {
      const id = doc.name.split('/').pop();
      if (!ID_RE.test(id)) continue;
      const o = {};
      for (const k of Object.keys(doc.fields || {})) o[k] = fsParse(doc.fields[k]);
      // Les images du dépôt deviennent des chemins relatifs : elles suivent le site quel que soit le domaine.
      const s = JSON.stringify(o).replace(/https?:\/\/(www\.)?dilamboutique\.com\/public\//g, '/public/');
      rows.push([id, s]);
    }
    pageToken = d.nextPageToken || '';
    if (!pageToken) break;
  }
  const t = now();
  const stmts = rows.map(([id, s]) =>
    env.DB.prepare(
      'INSERT INTO docs(col,id,data,updated_at) VALUES(?,?,?,?) ON CONFLICT(col,id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at'
    ).bind(col, id, s, t)
  );
  for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
  return json({ ok: true, col, count: rows.length });
}

// ───────────────────────── aperçus de partage (WhatsApp, Facebook, Google) ─────────────────────────
// Une page livre partagée affiche son titre, son prix et sa couverture dans l'aperçu.
async function bookPage(req, env, url) {
  const co = canonOrigin(url);
  const asset = await env.ASSETS.fetch(new Request(new URL('/', url.origin), req));
  const slug = url.searchParams.get('livre').slice(0, 120);
  let row = null;
  try {
    row = await env.DB.prepare(
      "SELECT data FROM docs WHERE col='books' AND (json_extract(data,'$.slug')=?1 OR id=?1) LIMIT 1"
    ).bind(slug).first();
  } catch {}
  if (!row) return asset;
  let b = {};
  try { b = JSON.parse(row.data); } catch { return asset; }
  const price = (parseInt(b.price, 10) || 0).toLocaleString('fr-FR').replace(/\u202f/g, ' ');
  const title = `${b.title || 'Livre'} | ${price} F | Dilam B'`;
  const desc = plainText(b.description).slice(0, 180) ||
    `${b.title} : paiement à la livraison, livraison en 24 h à Abidjan.`;
  const img = b.image ? new URL(encodeURI(decodeURISafe(b.image)), co).href : co + '/public/images/logo.png';
  const set = (sel, val) => ({ element(el) { el.setAttribute('content', val); } });
  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', set('', desc))
    .on('meta[property="og:title"]', set('', title))
    .on('meta[property="og:description"]', set('', desc))
    .on('meta[property="og:image"]', set('', img))
    .on('head', {
      element(el) {
        const canon = `${co}/?livre=${encodeURIComponent(b.slug || slug)}`;
        const ld = {
          '@context': 'https://schema.org', '@type': ['Book', 'Product'],
          name: b.title, image: [img], description: desc, sku: b.slug || slug, url: canon,
          ...(b.author ? { author: { '@type': 'Person', name: b.author } } : {}),
          offers: {
            '@type': 'Offer', price: parseInt(b.price, 10) || 0, priceCurrency: 'XOF', url: canon,
            availability: b.out_of_stock ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
            itemCondition: 'https://schema.org/NewCondition', seller: { '@type': 'Organization', name: "Dilam B'" },
          },
        };
        el.append(`<link rel="canonical" href="${canon}">` + jsonLd(ld), { html: true });
      },
    })
    .on('#view', { element(el) {
      el.setInnerContent(ssrProduct({
        crumbHref: `/?cat=${encodeURIComponent(b.category || 'autre')}`, crumbLabel: CAT_LABEL[b.category] || 'Catalogue',
        title: b.title || '', byline: b.category === 'pack' ? 'Pack de deux livres' : (b.author || ''), price: fcfa(parseInt(b.price, 10) || 0),
        img: b.image || '', extra: '<p class="pdp-author">Paiement à la livraison. Livraison en 24 h à Abidjan.</p>',
        about: (b.description_html && htmlToText(b.description_html).trim()) || b.description || '', aboutTitle: 'À propos de ce livre',
      }), { html: true });
    } })
    .transform(asset);
}

// Données structurées : Google peut afficher le prix et la disponibilité dans ses résultats.
function jsonLd(o) { return `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`; }
function plainText(t) { return String(t || '').replace(/\*\*/g, '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim(); }

// Contenu écrit par le serveur dans la page : Google lit le titre, le prix et la description sans attendre
// le chargement du site (sinon toutes les fiches lui paraissent identiques). Le site le remplace ensuite.
// Description écrite dans l'éditeur (HTML) ramenée à du texte, pour Google et les aperçus de partage.
function htmlToText(h) {
  return String(h || '').replace(/<(\/(p|h[1-6]|li|blockquote)|br\s*\/?)>/gi, '\n\n').replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
}
function hasBody(e) { return !!(e && e.body && (htmlToText(e.body).trim() || /<(img|iframe|video)\b/i.test(e.body))); }
const CAT_LABEL = { finance: 'Finances', devperso: 'Développement personnel', productivite: 'Productivité', cheikh: 'Cheikh Anta Diop', pack: 'Packs', autre: 'Autres' };
function ssrParas(t) {
  return String(t || '').split(/\n\s*\n+/).map((x) => plainText(x)).filter(Boolean).slice(0, 10).map((x) => `<p>${escH(x)}</p>`).join('');
}
function ssrProduct(o) {
  return `<div class="wrap"><nav class="crumbs" aria-label="Tu es ici"><a href="/">Accueil</a><span class="crumbs-sep" aria-hidden="true">›</span><a href="${escH(o.crumbHref)}">${escH(o.crumbLabel)}</a></nav>` +
    `<article class="pdp"><div class="pdp-cover">${o.img ? `<img src="${escH(o.img)}" alt="Couverture : ${escH(o.title)}">` : ''}</div>` +
    `<div><h1>${escH(o.title)}</h1>${o.byline ? `<p class="pdp-author">${escH(o.byline)}</p>` : ''}<p class="price"><span class="now">${escH(o.price)}</span></p>${o.extra || ''}</div></article>` +
    (o.about ? `<section class="pdp-desc"><h2>${escH(o.aboutTitle)}</h2><div class="txt">${ssrParas(o.about)}</div></section>` : '') +
    (o.list && o.list.length ? `<section class="pdp-desc"><h2>${escH(o.listTitle)}</h2><ul>${o.list.map((l) => `<li>${escH(plainText(l))}</li>`).join('')}</ul></section>` : '') +
    '</div>';
}

// Fiche d'un PDF de la rubrique « PDF » : titre, description et image de partage pour WhatsApp, Facebook et Google.
async function pdfPage(req, env, url) {
  const co = canonOrigin(url);
  const asset = await env.ASSETS.fetch(new Request(new URL('/', url.origin), req));
  const slug = (url.searchParams.get('pdf') || '').slice(0, 80);
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return asset;
  const e = await getEbook(env, slug).catch(() => null);
  if (!isPdfItem(e) || e.active === false) return asset;
  const title = `${e.title} en PDF | Dilam B'`;
  const lead = plainText(hasBody(e) ? htmlToText(e.body) : (e.pitch || e.description || '')).slice(0, 150);
  const desc = `${e.title}${e.author ? ', ' + e.author : ''}. PDF à ${fcfa(parseInt(e.price, 10) || 0)}, reçu tout de suite après le paiement.${lead ? ' ' + lead : ''}`.slice(0, 300);
  const img = e.cover ? new URL(encodeURI(decodeURISafe(e.cover)), co).href : co + '/public/images/logo.png';
  const set = (val) => ({ element(el) { el.setAttribute('content', val); } });
  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', set(desc))
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:description"]', set(desc))
    .on('meta[property="og:image"]', set(img))
    .on('head', {
      element(el) {
        const canon = productUrl(co, slug, e);
        const ld = {
          '@context': 'https://schema.org', '@type': ['Book', 'Product'], name: e.title, image: [img], description: desc, sku: slug, url: canon,
          bookFormat: 'https://schema.org/EBook', inLanguage: 'fr', ...(e.author ? { author: { '@type': 'Person', name: e.author } } : {}),
          offers: { '@type': 'Offer', price: parseInt(e.price, 10) || 0, priceCurrency: 'XOF', availability: 'https://schema.org/InStock', url: canon, seller: { '@type': 'Organization', name: "Dilam B'" } },
        };
        el.append(`<link rel="canonical" href="${escH(canon)}">` + jsonLd(ld), { html: true });
      },
    })
    .on('#view', { element(el) {
      el.setInnerContent(ssrProduct({
        crumbHref: '/?vue=pdf', crumbLabel: 'PDF',
        title: e.title || '', byline: e.pack ? `Pack de ${(e.items || []).length} livres en PDF` : (e.author || ''), price: fcfa(parseInt(e.price, 10) || 0),
        img: e.cover || '', extra: '<p class="pdp-author">En PDF, reçu tout de suite après le paiement.</p>',
        about: hasBody(e) ? htmlToText(e.body) : (e.pitch || e.description || ''), aboutTitle: hasBody(e) || e.pitch ? (e.pack ? 'Pourquoi ce pack' : 'Pourquoi lire ce livre') : 'À propos de ce livre',
        list: hasBody(e) ? [] : (e.learn || []), listTitle: 'Ce que tu vas y trouver',
      }), { html: true });
    } })
    .transform(asset);
}

// Accueil : image de partage en adresse complète, données de la boutique.
async function homePage(req, env, url) {
  const co = canonOrigin(url);
  const asset = await env.ASSETS.fetch(req);
  if (url.search) return asset; // catalogue, catégories : rendus par le navigateur
  const logo = co + '/public/images/logo.png';
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: "Dilam B'", url: co + '/', logo,
      address: { '@type': 'PostalAddress', addressLocality: 'Abidjan', addressCountry: 'CI' } },
    { '@context': 'https://schema.org', '@type': 'WebSite', name: "Dilam B'", url: co + '/', inLanguage: 'fr' },
  ];
  // Livre à la une : ceux qui tapent seulement l'adresse de la boutique (vu dans une pub) le trouvent tout de suite.
  let une = '';
  try {
    const row = await env.DB.prepare("SELECT data FROM docs WHERE col='ebooks' AND id=?").bind(A_LA_UNE).first();
    const e = row && JSON.parse(row.data);
    if (e && e.active !== false && !e.hidden) {
      une = `<a class="une" href="/ebook/${A_LA_UNE}?depuis=une">`
        + (e.cover ? `<img class="une-cv" src="${escH(e.cover)}" alt="" width="44" height="66">` : '')
        + `<span class="une-txt"><span class="une-k">Nouveau</span><span class="une-t">${escH(e.title || '')} : mincir avec nos plats, ${escH(fcfa(parseInt(e.price, 10) || 0))}</span></span>`
        + `<span class="une-btn">Voir le guide</span></a>`;
      une = `<style>.une{display:flex;align-items:center;gap:12px;max-width:var(--maxw);margin:10px auto;padding:10px 12px;background:var(--blanc);color:var(--encre);border:1px solid var(--trait);border-radius:var(--r-m);text-decoration:none}@media(max-width:1112px){.une{margin:10px var(--gutter)}}.une-cv{width:44px;height:66px;object-fit:cover;border-radius:4px;flex:none;background:var(--cover-bg)}.une-txt{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}.une-k{font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--action)}.une-t{font-size:15px;font-weight:600;line-height:1.3}.une-btn{flex:none;background:var(--action);color:var(--blanc);font-weight:700;font-size:14px;padding:9px 12px;border-radius:999px;white-space:nowrap}.une:hover .une-btn,.une:focus-visible .une-btn{background:var(--action-d)}</style>` + une;
    }
  } catch {}
  return new HTMLRewriter()
    .on('meta[property="og:image"]', { element(el) { el.setAttribute('content', logo); } })
    .on('head', { element(el) { el.append(`<link rel="canonical" href="${co}/"><meta property="og:url" content="${co}/">` + jsonLd(ld), { html: true }); } })
    .on('main#main', { element(el) { if (une) el.before(une, { html: true }); } })
    .transform(asset);
}
const A_LA_UNE = 'mon-guide-minceur';

// Plan du site pour les moteurs de recherche.
async function sitemap(env, url) {
  const co = canonOrigin(url);
  const o = co;
  const ts = (t) => { const n = Number(t) || 0; const d = new Date(n > 1e12 ? n : n * 1000); return isNaN(d) || !n ? '' : `<lastmod>${d.toISOString().slice(0, 10)}</lastmod>`; };
  const u = (loc, t) => `<url><loc>${escH(loc)}</loc>${ts(t)}</url>`;
  const { results: books } = await env.DB.prepare("SELECT id, json_extract(data,'$.slug') slug, json_extract(data,'$.category') cat, updated_at t FROM docs WHERE col='books'").all();
  const { results: allEb } = await env.DB.prepare("SELECT id, updated_at t, json_extract(data,'$.kind') kind, json_array_length(json_extract(data,'$.files.items')) nf FROM docs WHERE col='ebooks' AND COALESCE(json_extract(data,'$.hidden'),0)=0 AND COALESCE(json_extract(data,'$.active'),1)=1").all();
  const ebooks = allEb.filter((e) => e.kind !== 'pdf');
  const pdfs = allEb.filter((e) => e.kind === 'pdf' && e.nf > 0);
  const cats = [...new Set(books.map((b) => b.cat).filter(Boolean))];
  const lines = [u(o + '/'), u(o + '/?vue=livres'), ...cats.map((c) => u(`${o}/?cat=${encodeURIComponent(c)}`)),
    ...ebooks.map((e) => u(`${o}/ebook/${e.id}`, e.t)),
    ...(pdfs.length ? [u(o + '/?vue=pdf')] : []), ...pdfs.map((e) => u(`${o}/?pdf=${encodeURIComponent(e.id)}`, e.t)),
    ...books.map((b) => u(`${o}/?livre=${encodeURIComponent(b.slug || b.id)}`, b.t)),
    u(o + '/qui-sommes-nous'), u(o + '/conditions'), u(o + '/confidentialite')];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${lines.join('')}</urlset>`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
// Pages de vente des ebooks : /ebook/<adresse>
async function ebookPage(req, env, url) {
  const co = canonOrigin(url);
  const slug = url.pathname.split('/')[2];
  const asset = await env.ASSETS.fetch(new Request(new URL('/ebook', url.origin), req));
  let e = null;
  try {
    const row = await env.DB.prepare("SELECT data FROM docs WHERE col='ebooks' AND id=?").bind(slug).first();
    if (row) e = JSON.parse(row.data);
  } catch {}
  if (!e || e.active === false) {
    const r = dlPage('Page introuvable', '<h1>Cette page n’existe pas ou n’est plus en ligne.</h1><p><a class="btn btn-primary" href="/">Retour à la boutique</a></p>');
    return new Response(r.body, { status: 404, headers: r.headers });
  }
  if (isPdfItem(e)) return Response.redirect(productUrl(url.origin, slug, e), 301);
  // Une page déposée en HTML reste servie telle quelle, sauf si un message de vente a été écrit dans l'éditeur.
  if (e.mode === 'html' && !hasBody(e)) return ebookHtmlPage(env, url, slug, e);
  // Venu du test d'alignement : le haut de page et la première scène parlent de son résultat, et le test n'est plus proposé.
  const lienTest = url.searchParams.get('lien') || '';
  if (e.variants && Object.hasOwn(e.variants, lienTest)) {
    e = { ...e, ...e.variants[lienTest], quiz: undefined };
    if (e.problem && Array.isArray(e.problem.items)) {
      const a = e.problem.items.filter((x) => x.key === lienTest), b = e.problem.items.filter((x) => x.key !== lienTest);
      e.problem = { ...e.problem, ...(e.problem.test || {}), items: [...a.map((x) => ({ ...x, on: true })), ...b] };
    }
  } else if (/^test-/.test(url.searchParams.get('depuis') || '')) e = { ...e, quiz: undefined };
  delete e.variants;
  const seo = e.seo || {};
  const title = seo.title || e.title || "Dilam B'";
  const desc = seo.description || e.subtitle || '';
  const img = e.cover ? new URL(e.cover, co).href : co + '/public/images/logo.png';
  // Aperçu WhatsApp et Facebook : la bannière si elle existe, plus parlante que la couverture seule.
  const share = e.banner ? new URL(e.banner, co).href : img;
  const set = (val) => ({ element(el) { el.setAttribute('content', val); } });
  return new HTMLRewriter()
    .on('title', { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', set(desc))
    .on('meta[property="og:title"]', set(title))
    .on('meta[property="og:description"]', set(desc))
    .on('meta[property="og:image"]', set(share))
    .on('head', {
      element(el) {
        const canon = `${co}/ebook/${slug}`;
        const ld = {
          '@context': 'https://schema.org', '@type': ['Book', 'Product'], name: e.title, image: [img], description: desc, sku: slug, url: canon,
          bookFormat: 'https://schema.org/EBook', inLanguage: 'fr', author: { '@type': 'Person', name: e.author_name || 'Lamine Diabaté' },
          offers: { '@type': 'Offer', price: parseInt(e.price, 10) || 0, priceCurrency: 'XOF', availability: 'https://schema.org/InStock', url: canon },
        };
        // Bannière : demandée dès la lecture de l'en-tête, en WebP allégé quand elle vient de /public/ebooks.
        if (/^\/public\/ebooks\/[^"<>]+\.(jpe?g|png)$/i.test(e.banner || '')) {
          el.append(`<link rel="preload" as="image" type="image/webp" fetchpriority="high" href="${escH(e.banner.replace(/\.(jpe?g|png)$/i, '.webp'))}">`, { html: true });
        }
        el.append(`<link rel="canonical" href="${canon}">` + (e.hidden ? '<meta name="robots" content="noindex, nofollow">' : jsonLd(ld)), { html: true });
      },
    })
    // Contenu injecté dans la page : un aller-retour réseau de moins au chargement.
    .on('body', { element(el) { el.append(`<script type="application/json" id="ebdata">${JSON.stringify({ ...e, slug }).replace(/</g, '\\u003c')}</script>`, { html: true }); } })
    .on('#eb', { element(el) {
      // La bannière s'affiche avant même le chargement du script de la page.
      const ban = /^\/public\/ebooks\/[^"<>]+\.(jpe?g|png)$/i.test(e.banner || '')
        ? `<section class="eb-hero has-ban"><div class="eb-ban-top"><span class="eb-ban-btn"><picture><source type="image/webp" srcset="${escH(e.banner.replace(/\.(jpe?g|png)$/i, '.webp'))}"><img src="${escH(e.banner)}" alt="${escH(e.title || '')}" width="1600" height="900" fetchpriority="high"></picture></span></div></section>`
        : '';
      el.setInnerContent(ban + `<div class="wrap"><h1>${escH(plainText(e.headline || e.title || ''))}</h1><p>${escH(e.title || '')}, ${escH(fcfa(parseInt(e.price, 10) || 0))} en PDF.</p>${ssrParas(e.subtitle || '')}${hasBody(e) ? ssrParas(htmlToText(e.body)) : ''}</div>`, { html: true });
    } })
    .transform(asset);
}

// ───────────────────────── paiement des ebooks (Paystack) ─────────────────────────
const PAYSTACK_DEFAULT = 'https://api.paystack.co';
const DL_HOURS = 24;          // durée de validité du lien de téléchargement
const DL_PER_FILE = 2;        // téléchargements autorisés par fichier (le 2e n'est proposé qu'en cas d'échec)
const MAX_PDF_BYTES = 25 * 1024 * 1024;
const WA_DEFAULT = '2250546494484';

async function hmacHex(alg, key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: alg }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
// Signature du lien de téléchargement : rien à stocker, impossible à deviner sans la clé.
async function dlSig(env, ref) {
  return (await hmacHex('SHA-256', (env.DL_SECRET || env.PAYSTACK_SECRET_KEY) + ':dl', ref)).slice(0, 32);
}
async function dlLink(env, origin, ref) {
  return `${origin}/telecharger/${ref}/${await dlSig(env, ref)}`;
}
async function getEbook(env, slug) {
  const row = await env.DB.prepare("SELECT data FROM docs WHERE col='ebooks' AND id=?").bind(slug).first();
  if (!row) return null;
  try { return JSON.parse(row.data); } catch { return null; }
}
// PDF de livres d'autres auteurs (rubrique « PDF ») : même stockage et même livraison que les ebooks,
// mais leur page est une fiche de la boutique (/?pdf=<adresse>) et non une page de vente d'auteur.
// Adresse officielle du site, utilisée pour les liens canoniques et le plan du site (sauf en local).
function canonOrigin(url) { return /^(127\.0\.0\.1|localhost)$/.test(url.hostname) ? url.origin : SITE; }
function isPdfItem(e) { return !!e && e.kind === 'pdf'; }
function productUrl(origin, slug, e) {
  return isPdfItem(e) ? `${origin}/?pdf=${encodeURIComponent(slug)}` : `${origin}/ebook/${slug}`;
}
const PDF_UPSELL = { slug: 'lire-autrement', text: "Lire Autrement t'aide à tirer une vraie décision de chaque livre que tu lis, au lieu de l'oublier trois semaines plus tard." };

// Livre suivant proposé après un achat (champ « upsell » de l'ebook), seulement s'il est en vente et pas déjà acheté.
async function upsellFor(env, e, email) {
  const u = e && (e.upsell || (isPdfItem(e) ? PDF_UPSELL : null));
  if (!u || !u.slug || !u.text) return null;
  const n = await getEbook(env, u.slug);
  if (!n || n.hidden || n.active === false) return null;
  const bought = await env.DB.prepare("SELECT 1 FROM orders WHERE email=? AND slug=? AND status='paid' LIMIT 1").bind(email, u.slug).first();
  if (bought) return null;
  return { slug: u.slug, title: frTypo(n.title), cover: n.cover || '', price: n.price, text: frTypo(u.text) };
}
// Fichier livré par le dépôt sous forme chiffrée (site/scelles/<adresse>-<n>.bin, AES-GCM), la clé restant dans D1
// (docs « sealed »). À la première demande, il est déchiffré et rangé à sa place habituelle ; ensuite tout passe par FILES.
async function unsealPdf(env, slug, i) {
  try {
    const row = await env.DB.prepare("SELECT data FROM docs WHERE col='sealed' AND id=?").bind(`${slug}/${i}`).first();
    if (!row) return { value: null };
    const d = JSON.parse(row.data);
    const b64 = (x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
    const r = await env.ASSETS.fetch(new Request(`${SITE}/scelles/${slug}-${i}.bin`));
    if (!r.ok) return { value: null };
    const key = await crypto.subtle.importKey('raw', b64(d.k), 'AES-GCM', false, ['decrypt']);
    const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(d.iv) }, key, await r.arrayBuffer());
    const head = new Uint8Array(buf.slice(0, 5));
    if (String.fromCharCode(...head) !== '%PDF-') return { value: null };
    const metadata = { name: d.name || `${i + 1}.pdf`, size: buf.byteLength, at: now() };
    await env.FILES.put(`pdf/${slug}/${i}.pdf`, buf, { metadata });
    return { value: buf, metadata };
  } catch (e) {
    console.error('fichier scellé', slug, i, e && e.message);
    return { value: null };
  }
}
// Fichiers d'une commande : ceux du produit, puis ceux de l'offre ajoutée (qui pointent vers leur produit d'origine).
function orderBump(o) {
  try { const m = JSON.parse(o.meta || '{}'); return /^[a-z0-9-]{1,80}$/.test(m.bump || '') ? m.bump : ''; } catch { return ''; }
}
async function orderItems(env, o, e) {
  const items = ((e && e.files && e.files.items) || []).slice();
  const bs = orderBump(o);
  if (bs) {
    const be = await getEbook(env, bs);
    ((be && be.files && be.files.items) || []).forEach((f, i) => items.push({ ...f, src: f.src || { slug: be.pdf_slug || bs, i } }));
  }
  return items;
}
async function waNumberOf(env) {
  try {
    const row = await env.DB.prepare("SELECT data FROM docs WHERE col='shop_config' AND id='sell_config'").first();
    const n = row && JSON.parse(row.data).value.waNumber;
    if (n) return String(n).replace(/[^0-9]/g, '');
  } catch {}
  return WA_DEFAULT;
}
function fcfa(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' FCFA'; }

// Numéro WhatsApp de l'acheteur, ramené au format international sans « + » (225 0707070707).
// Un numéro ivoirien à 10 chiffres reçoit l'indicatif 225 ; un numéro étranger doit commencer par + ou 00.
function normPhone(v) {
  const raw = String(v || '').trim();
  let d = raw.replace(/[^\d]/g, '');
  if (/^00/.test(d)) d = d.slice(2);
  if (/^0\d{9}$/.test(d) && !/^\+/.test(raw)) d = '225' + d;
  if (/^225\d{10}$/.test(d)) return d;
  if (/^\+|^00/.test(raw) && /^[1-9]\d{7,14}$/.test(d) && !/^225/.test(d)) return d;
  return '';
}

async function checkout(req, env) {
  if (!(await rateOk(env, 'checkout:' + clientIp(req), 20, 3600))) return err(429, 'too_many');
  const b = await readJson(req, 2048);
  const slug = String(b.slug || '');
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return err(400, 'bad_product');
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email) || email.length > 200) return err(400, 'bad_email');
  const phone = normPhone(b.phone);
  if (!phone) return err(400, 'bad_phone');
  const e = await getEbook(env, slug);
  if (!e || e.active === false) return err(404, 'not_found');
  let price = parseInt(e.price, 10);
  if (!(price > 0)) return err(400, 'bad_price');
  if (!env.PAYSTACK_SECRET_KEY) return err(503, 'payment_not_ready');
  // Lien cadeau (kit offert après une vente WhatsApp) : prix réduit tant que le lien est valable.
  const gift = typeof b.gift === 'string' && GIFT_RE.test(b.gift) ? b.gift : '';
  if (gift) {
    const g = await getGift(env, gift);
    if (!g || slug !== GIFT.ebook || !giftOfferOpen(g)) return err(410, 'gift_expired');
    price = Math.min(price, GIFT.price);
  }
  // Offre ajoutée au formulaire (case à cocher) : le prix vient du produit lié, jamais du navigateur.
  let bump = null;
  if (b.bump === true && e.bump && /^[a-z0-9-]{1,80}$/.test(e.bump.slug || '')) {
    const be = await getEbook(env, e.bump.slug);
    const bp = be && be.active !== false ? parseInt(be.price, 10) : 0;
    if (bp > 0) { bump = { slug: e.bump.slug, price: bp, title: be.title }; price += bp; }
  }

  const origin = new URL(req.url).origin;
  const ref = 'LDL-' + Date.now().toString(36).toUpperCase() + '-' + randHex(5).toUpperCase();
  const meta = {
    fbp: typeof b.fbp === 'string' ? b.fbp.slice(0, 200) : '',
    fbc: typeof b.fbc === 'string' ? b.fbc.slice(0, 400) : '',
    ua: (req.headers.get('User-Agent') || '').slice(0, 300),
    ip: clientIp(req),
    url: productUrl(origin, slug, e),
    gift: gift || undefined,
    src: cleanSrc(b.src) || undefined,
    bump: bump ? bump.slug : undefined,
    bp: bump ? bump.price : undefined,
  };
  await env.DB.prepare('INSERT INTO orders(reference,slug,email,amount,created_at,meta,phone) VALUES(?,?,?,?,?,?,?)')
    .bind(ref, slug, email, price, now(), JSON.stringify(meta), phone).run();

  const r = await fetch((env.PAYSTACK_BASE || PAYSTACK_DEFAULT) + '/transaction/initialize', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      amount: String(price * 100), // XOF : Paystack demande le montant multiplié par 100
      currency: 'XOF',
      reference: ref,
      callback_url: origin + '/merci',
      channels: ['mobile_money', 'card'],
      metadata: JSON.stringify({ cancel_action: origin + '/merci?reference=' + encodeURIComponent(ref), slug, produit: e.title + (bump ? ' + ' + bump.title : ''), custom_fields: [{ display_name: 'WhatsApp', variable_name: 'whatsapp', value: '+' + phone }] }),
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.status || !j.data || !j.data.authorization_url) {
    console.error('paystack init', r.status, JSON.stringify(j).slice(0, 300));
    await notePayment(env, ref, 'init_error', j.message);
    return err(502, 'payment_error');
  }
  return json({ url: j.data.authorization_url, reference: ref });
}

// Dernier état connu chez Paystack (failed, abandoned, ongoing…) et sa raison. La commande reste « pending » :
// l'acheteur peut encore réussir son paiement sur la même référence.
async function notePayment(env, ref, state, why) {
  await env.DB.prepare("UPDATE orders SET meta=json_set(meta,'$.ps',?1,'$.why',?2,'$.chk',?3) WHERE reference=?4 AND status='pending'")
    .bind(String(state || '').slice(0, 40), String(why || '').slice(0, 160), now(), ref).run().catch((e) => console.error('etat paiement', e && e.message));
}

// Vérifie le paiement auprès de Paystack, puis livre une seule fois (e-mail + événement Purchase).
async function fulfill(env, ctx, ref, origin) {
  const o = await env.DB.prepare('SELECT * FROM orders WHERE reference=?').bind(ref).first();
  if (!o || o.status !== 'pending' || !env.PAYSTACK_SECRET_KEY) return o;
  const r = await fetch((env.PAYSTACK_BASE || PAYSTACK_DEFAULT) + '/transaction/verify/' + encodeURIComponent(ref), {
    headers: { Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}` },
  });
  const j = await r.json().catch(() => ({}));
  const d = j && j.data;
  if (!r.ok || !j.status || !d || d.status !== 'success') {
    if (d && d.status) {
      await notePayment(env, ref, d.status, d.gateway_response);
      return { ...o, ps: d.status, why: d.gateway_response };
    }
    return o;
  }
  if (d.currency !== 'XOF' || Number(d.amount) !== o.amount * 100 || d.reference !== ref) {
    console.error('paystack mismatch', ref, d.currency, d.amount);
    await env.DB.prepare("UPDATE orders SET status='mismatch' WHERE reference=? AND status='pending'").bind(ref).run();
    return { ...o, status: 'mismatch' };
  }
  const t = now();
  const upd = await env.DB.prepare("UPDATE orders SET status='paid', paid_at=?, channel=? WHERE reference=? AND status='pending'")
    .bind(t, String(d.channel || ''), ref).run();
  const paid = { ...o, status: 'paid', paid_at: t, channel: d.channel };
  if (upd.meta.changes !== 1) return paid; // déjà livré par un autre appel
  try {
    const gm = JSON.parse(o.meta || '{}').gift;
    if (gm && GIFT_RE.test(gm)) {
      await env.DB.prepare("UPDATE docs SET data=json_set(data,'$.bought_at',?1,'$.ref',?2), updated_at=?1 WHERE col='gifts' AND id=?3").bind(t, ref, gm).run();
    }
  } catch (e4) { console.error('cadeau achat', e4 && e4.message); }

  const e = (await getEbook(env, o.slug)) || { title: o.slug, files: { items: [] } };
  const link = await dlLink(env, origin, ref);
  const wa = await waNumberOf(env);
  const items = await orderItems(env, o, e);
  const files = items.map((f) => `- ${f.name}${f.pages ? ` (${f.pages} pages)` : ''}`).join('\n');
  const up = await upsellFor(env, e, o.email);
  // E-mail de la boutique : au vous, signé Dilam B' (la page de téléchargement, elle, tutoie comme tout le site).
  const body =
`Bonjour,

Merci pour votre achat. Voici votre lien de téléchargement personnel\u00a0:
${link}

Il est valable ${DL_HOURS} heures et chaque fichier se télécharge une seule fois\u00a0: enregistrez-les sur votre téléphone dès maintenant.

Ce que vous recevez\u00a0:
${files}

${/workbook|carnet d.action/i.test(files) ? 'Pour écrire directement dans le PDF, ouvrez-le avec Adobe Acrobat Reader (gratuit sur Android et iPhone).\n\n' : ''}Un souci avec vos fichiers\u00a0? Écrivez-nous sur WhatsApp en indiquant cette adresse e-mail\u00a0: https://wa.me/${wa}

Dilam B'
Référence de commande\u00a0: ${ref}${up ? `\n\nP.S. Pour aller plus loin\u00a0: ${up.title}, ${fcfa(up.price)}\u00a0: ${origin}/ebook/${up.slug}?depuis=apres-achat` : ''}`;
  const ok = await sendMail(env, o.email, frTypo(`Vos fichiers : ${e.title}`), body, MAIL_AUTHOR);
  if (ok) await env.DB.prepare('UPDATE orders SET mailed=1 WHERE reference=?').bind(ref).run();
  paid.mailed = ok ? 1 : 0;
  // Notification sur le téléphone du propriétaire : « Nouvelle vente » et le titre de l'ebook, rien d'autre.
  if (!/^test-/.test(o.slug)) ctx.waitUntil(pushAll(env, { t: 'Nouvelle vente', b: e.title, tag: ref }, 'mailto:' + (env.ADMIN_EMAIL || 'contact@dilamboutique.com')).catch((e7) => console.error('notification vente', e7 && e7.message)));
  if (env.ADMIN_EMAIL) {
    const bt = orderBump(o) ? ' + ' + (items[items.length - 1] || {}).name : '';
    ctx.waitUntil(sendMail(env, env.ADMIN_EMAIL, `Nouvelle vente : ${e.title}${bt} (${fcfa(o.amount)})`,
      `${e.title}${bt}\n${fcfa(o.amount)} par ${d.channel || 'paiement en ligne'}\nAcheteur : ${o.email}${o.phone ? ' (WhatsApp +' + o.phone + ')' : ''}\nRéférence : ${ref}\nE-mail de livraison : ${ok ? 'envoyé' : 'ÉCHEC, à renvoyer'}`).catch(() => {}));
  }
  // Envoi de l'achat à Meta. Le résultat (ou la raison de l'échec) est noté sur la commande : un achat non reçu par Meta se voit tout de suite.
  const capiNote = (v) => env.DB.prepare("UPDATE orders SET meta=json_set(meta,'$.capi',?1) WHERE reference=?2").bind(String(v).slice(0, 200), ref).run();
  if (!env.META_CAPI_TOKEN) {
    ctx.waitUntil(capiNote('pas de jeton Meta sur le serveur').catch(() => {}));
  } else {
    try {
      let m = {};
      try { m = JSON.parse(o.meta || '{}'); } catch {}
      const ud = { em: [await sha256hex(o.email)], client_ip_address: m.ip || undefined, client_user_agent: m.ua || undefined };
      if (o.phone) ud.ph = [await sha256hex(o.phone)]; // le numéro aide Meta à reconnaître l'acheteur
      if (m.fbp) ud.fbp = m.fbp;
      if (m.fbc) ud.fbc = m.fbc;
      ctx.waitUntil(sendToMeta(env, [{
        event_name: 'Purchase', event_time: t, event_id: ref, action_source: 'website',
        event_source_url: m.url || origin, user_data: ud,
        custom_data: { value: o.amount, currency: 'XOF', content_ids: orderBump(o) ? [o.slug, orderBump(o)] : [o.slug], content_type: 'product', content_name: e.title },
      }]).then(async (r) => {
        const txt = (await r.text().catch(() => '')).slice(0, 150);
        if (!r.ok) console.error('capi purchase', r.status, txt);
        await capiNote(r.ok ? 'ok' : r.status + ' ' + txt);
      }).catch(async (e5) => {
        console.error('capi purchase', e5 && e5.message);
        await capiNote('échec envoi : ' + (e5 && e5.message)).catch(() => {});
      }));
    } catch (e6) {
      console.error('capi purchase', e6 && e6.message);
      await capiNote('échec avant envoi : ' + (e6 && e6.message)).catch(() => {});
    }
  }
  return paid;
}

async function paystackWebhook(req, env, ctx) {
  if (!env.PAYSTACK_SECRET_KEY) return err(503, 'not_ready');
  const raw = await req.text();
  if (raw.length > 64 * 1024) return err(413, 'too_large');
  const sig = req.headers.get('x-paystack-signature') || '';
  const expected = await hmacHex('SHA-512', env.PAYSTACK_SECRET_KEY, raw);
  if (!safeEqual(sig, expected)) return err(401, 'bad_signature');
  let ev = {};
  try { ev = JSON.parse(raw); } catch { return err(400, 'bad_body'); }
  if (ev.event === 'charge.success' && ev.data && typeof ev.data.reference === 'string') {
    await fulfill(env, ctx, ev.data.reference, new URL(req.url).origin);
  }
  return json({ ok: true });
}

// Page « merci » : l'acheteur revient de Paystack et attend la confirmation.
async function orderStatus(req, env, ctx, url) {
  if (!(await rateOk(env, 'order:' + clientIp(req), 120, 3600))) return err(429, 'too_many');
  const ref = url.searchParams.get('ref') || '';
  if (!/^LDL-[A-Z0-9-]{6,40}$/.test(ref)) return err(400, 'bad_ref');
  const o = await fulfill(env, ctx, ref, url.origin);
  if (!o) return err(404, 'not_found');
  const e = await getEbook(env, o.slug);
  const out = { status: o.status, email: maskEmail(o.email), title: e ? e.title : o.slug, amount: o.amount, slug: o.slug };
  if (o.status === 'pending') {
    let m = {};
    try { m = JSON.parse(o.meta || '{}'); } catch {}
    out.fail = payFail(o.ps || m.ps, o.why || m.why);
    if (e) out.url = productUrl(url.origin, o.slug, e);
  }
  if (o.status === 'paid') {
    out.download = await dlLink(env, url.origin, ref);
    out.mailed = !!o.mailed;
    out.upsell = await upsellFor(env, e, o.email);
  }
  return json(out);
}

// ───────────────────────── téléchargement ─────────────────────────
function dlPage(title, inner) {
  return new Response(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title} | Lamine Diabaté</title><link rel="stylesheet" href="/assets/app.css"><link rel="stylesheet" href="/assets/ebook.css"></head><body class="ebook-page"><header class="eb-top"><div class="eb-top-in"><a class="brand-name" href="/">Dilam B'</a><a class="eb-home" href="/">Retour à la boutique</a></div></header><main class="dl-page">${inner}</main></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
// Nom de fichier sans accents ni espaces, pour les téléphones qui ignorent le nom complet.
function asciiName(n) {
  return String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9.]+/g, '-').replace(/-+/g, '-').replace(/^-|-(?=\.pdf$)/g, '').slice(0, 120) || 'fichier.pdf';
}
function escH(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function download(req, env, ctx, url) {
  const m = url.pathname.match(/^\/telecharger\/(LDL-[A-Z0-9-]{6,40})\/([0-9a-f]{32})(?:\/([0-9]{1,2}))?\/?$/);
  if (!m) return dlPage('Lien invalide', '<h1>Ce lien n’est pas valide.</h1><p>Vérifie que tu as copié le lien en entier depuis ton e-mail.</p>');
  const [, ref, sig, idxStr] = m;
  if (!env.PAYSTACK_SECRET_KEY || !safeEqual(sig, await dlSig(env, ref))) {
    return dlPage('Lien invalide', '<h1>Ce lien n’est pas valide.</h1><p>Vérifie que tu as copié le lien en entier depuis ton e-mail.</p>');
  }
  const o = await env.DB.prepare('SELECT * FROM orders WHERE reference=?').bind(ref).first();
  const wa = await waNumberOf(env);
  const help = `<p>Écris-moi sur WhatsApp avec l’adresse e-mail utilisée pour l’achat, je te renvoie tes fichiers.</p><p><a class="btn btn-primary" href="https://wa.me/${wa}?text=${encodeURIComponent('Bonjour, j’ai besoin d’aide pour télécharger mes fichiers. Référence : ' + ref)}">Écrire sur WhatsApp</a></p>`;
  if (!o || o.status !== 'paid') return dlPage('Paiement non confirmé', '<h1>Ce paiement n’est pas encore confirmé.</h1>' + help);
  const e = (await getEbook(env, o.slug)) || { title: o.slug, files: { items: [] } };
  const items = await orderItems(env, o, e);
  const expires = (o.paid_at || 0) + DL_HOURS * 3600;
  if (now() > expires) return dlPage('Lien expiré', '<h1>Ce lien a expiré.</h1><p>Il était valable ' + DL_HOURS + ' heures après ton achat.</p>' + help);
  let used = {};
  try { used = JSON.parse(o.dl || '{}'); } catch {}

  const pdfSlug = e.pdf_slug || o.slug; // la page de test réutilise les fichiers du vrai produit
  const findTip = '<p>Ton fichier est sur ton téléphone : ouvre l’application <strong>Fichiers</strong> (ou <strong>Mes fichiers</strong> sur Android), puis le dossier <strong>Téléchargements</strong>. Sur iPhone, regarde dans <strong>Fichiers</strong>, puis <strong>Téléchargements</strong> ou <strong>Sur mon iPhone</strong>.</p>';

  if (idxStr !== undefined) {
    const i = parseInt(idxStr, 10);
    if (!items[i]) return err(404, 'not_found');
    const key = '$."' + i + '"';
    const release = () => env.DB.prepare("UPDATE orders SET dl=json_set(dl, ?1, MAX(0, json_extract(dl, ?1) - 1)) WHERE reference=?2").bind(key, ref).run();
    const ticketFor = async (exp) => exp + '.' + (await hmacHex('SHA-256', (env.DL_SECRET || env.PAYSTACK_SECRET_KEY) + ':t', `${ref}|${i}|${exp}`)).slice(0, 24);

    if (req.method === 'POST') {
      // Le clic sur « Télécharger » est compté ici, une seule fois.
      const res = await env.DB.prepare(
        "UPDATE orders SET dl=json_set(dl, ?1, COALESCE(json_extract(dl, ?1), 0) + 1) WHERE reference=?2 AND COALESCE(json_extract(dl, ?1), 0) < ?3"
      ).bind(key, ref, DL_PER_FILE).run();
      if (res.meta.changes !== 1) {
        return dlPage('Fichier déjà téléchargé', '<h1>Ce fichier a déjà été téléchargé.</h1>' + findTip + '<p>Tu ne le trouves pas ?</p>' + help);
      }
      // Puis on renvoie vers une adresse temporaire (10 min) : certains téléphones Android
      // redemandent le fichier eux-mêmes, sans le clic d'origine ; cette adresse le leur permet.
      const t = await ticketFor(now() + 600);
      return Response.redirect(`${url.origin}/telecharger/${ref}/${sig}/${i}?t=${t}`, 303);
    }
    const t = url.searchParams.get('t') || '';
    const tm = t.match(/^(\d{10})\.([0-9a-f]{24})$/);
    if (!tm || +tm[1] < now() || !safeEqual(t, await ticketFor(tm[1]))) {
      return Response.redirect(`${url.origin}/telecharger/${ref}/${sig}`, 303);
    }
    // Un pack ne stocke pas de fichiers : chacun de ses fichiers pointe vers celui du livre seul.
    const src = items[i].src && /^[a-z0-9-]{1,80}$/.test(items[i].src.slug || '') ? items[i].src : null;
    const fSlug = src ? src.slug : pdfSlug, fi = src ? (parseInt(src.i, 10) || 0) : i;
    let file = await env.FILES.getWithMetadata(`pdf/${fSlug}/${fi}.pdf`, { type: 'arrayBuffer' });
    const scelle = await env.DB.prepare("SELECT updated_at FROM docs WHERE col='sealed' AND id=?").bind(`${fSlug}/${fi}`).first();
    if (!file.value || (scelle && scelle.updated_at > ((file.metadata && file.metadata.at) || 0))) {
      const neuf = await unsealPdf(env, fSlug, fi);
      if (neuf.value) file = neuf;
    }
    if (!file.value) {
      await release();
      return dlPage('Fichier indisponible', '<h1>Ce fichier n’est pas disponible pour le moment.</h1>' + help);
    }
    const bytes = new Uint8Array(file.value);
    const name = (file.metadata && file.metadata.name) || `${String(i + 1).padStart(2, '0')} - ${items[i].name}.pdf`;
    // Filigrane « Exemplaire personnel de <e-mail> » : ajouté à la fin du fichier, sans le réécrire.
    let tail = new Uint8Array(0);
    try {
      let idx = await env.FILES.get(`pdfidx/${fSlug}/${fi}.json`, { type: 'json' });
      if (!idx || idx.len !== bytes.length) {
        idx = await indexPdf(bytes);
        await env.FILES.put(`pdfidx/${fSlug}/${fi}.json`, JSON.stringify(idx));
      }
      // Assez grand et assez foncé pour que l'acheteur le voie : c'est ce qui dissuade de partager le fichier.
      tail = stampTail(idx, 'Exemplaire personnel de ' + o.email + '. Merci de ne pas le diffuser.', { skipFirst: true, size: 9, gray: 0.3 });
    } catch (err2) {
      console.error('filigrane', fSlug, fi, err2 && err2.message);
    }
    // Envoi par morceaux, avec la taille annoncée (le téléphone sait quand le fichier est complet).
    const total = bytes.length + tail.length;
    const { readable, writable } = new FixedLengthStream(total);
    ctx.waitUntil((async () => {
      const w = writable.getWriter();
      try {
        const CH = 64 * 1024;
        for (let at = 0; at < bytes.length; at += CH) await w.write(bytes.subarray(at, Math.min(bytes.length, at + CH)));
        if (tail.length) await w.write(tail);
        await w.close();
      } catch (e3) {
        try { await w.abort(); } catch {}
      }
    })());
    return new Response(readable, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${asciiName(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
      },
    });
  }

  const left = Math.max(0, Math.round((expires - now()) / 3600));
  const rows = items.map((f, i) => {
    const n = used[String(i)] || 0;
    const form = (label, cls) => `<form method="post" action="/telecharger/${ref}/${sig}/${i}"><button class="${cls}" type="submit">${label}</button></form>`;
    const head = `${f.cover ? `<img src="${escH(f.cover)}" alt="">` : ''}<div class="dl-txt"><strong>${escH(f.name)}</strong>${f.pages ? `<span>${f.pages}&nbsp;pages</span>` : ''}</div>`;
    if (n === 0) return `<li class="dl-item">${head}${form('Télécharger', 'btn btn-primary')}</li>`;
    return `<li class="dl-item done">${head}<span class="dl-done">Téléchargé</span>` +
      (n < DL_PER_FILE ? `<div class="dl-retry">Le téléchargement a échoué ? ${form('Réessayer', 'linkbtn')}</div>` : '') + '</li>';
  }).join('');
  const anyDone = Object.values(used).some((n) => n > 0);
  return dlPage('Tes fichiers',
    `<h1>Tes fichiers</h1><p class="dl-lead">${escH(e.title)}</p>` +
    `<p class="dl-warn">Chaque fichier se télécharge une seule fois. Enregistre-le sur ton téléphone dès qu’il est téléchargé. Ce lien expire dans environ ${left}&nbsp;h.</p>` +
    `<ul class="dl-list">${rows}</ul>` +
    (anyDone ? `<div class="dl-find">${findTip}</div>` : '') +
    (items.some((f) => /workbook|carnet d.action/i.test(f.name || '')) ? `<p class="dl-tip">Pour écrire directement dans le PDF, ouvre-le avec Adobe Acrobat Reader, gratuit sur Android et iPhone.</p>` : '') +
    `<details class="dl-help"><summary>Un problème ?</summary>${help}</details>`);
}

// ───────────────────────── kit offert après une vente WhatsApp ─────────────────────────
// Dans l'onglet « Ventes », Lamine offre le kit du lecteur stratégique au client qui vient d'acheter un livre :
// lien personnel, valable GIFT.days jours, GIFT.dl téléchargements, avec Lire Autrement à prix réduit.
const GIFT = { ebook: 'lire-autrement', days: 7, dl: 3, price: 2500 };
const GIFT_RE = /^[0-9a-f]{24}$/;

function giftKitIndex(e) {
  const items = (e && e.files && e.files.items) || [];
  const i = items.findIndex((f) => /kit|fiches/i.test(f.name || ''));
  return i >= 0 ? i : -1;
}
async function getGift(env, token) {
  if (!GIFT_RE.test(token)) return null;
  const r = await env.DB.prepare("SELECT data FROM docs WHERE col='gifts' AND id=?").bind(token).first();
  if (!r) return null;
  try { return JSON.parse(r.data); } catch { return null; }
}
function giftOpen(g) { return !!g && now() <= g.expires_at; }
function giftOfferOpen(g) { return giftOpen(g) && !g.bought_at; }
function frDate(t) {
  const d = new Date(t * 1000);
  const day = d.toLocaleDateString('fr-FR', { day: 'numeric', timeZone: 'Africa/Abidjan' });
  const month = d.toLocaleDateString('fr-FR', { month: 'long', timeZone: 'Africa/Abidjan' });
  return (day === '1' ? '1er' : day) + '\u00a0' + month;
}

// Page de vente ouverte depuis un lien cadeau : prix réduit tant que le lien est valable.
async function giftOffer(req, env, url) {
  if (!(await rateOk(env, 'giftoffer:' + clientIp(req), 120, 3600))) return err(429, 'too_many');
  const g = await getGift(env, url.searchParams.get('t') || '');
  if (!giftOfferOpen(g)) return json({ ok: false });
  return json({ ok: true, slug: GIFT.ebook, price: GIFT.price, until: frDate(g.expires_at) });
}
// Relance WhatsApp envoyée depuis l'admin (1, 2 ou 3).
async function giftRelance(req, env) {
  const b = await readJson(req, 512);
  const id = String(b.id || ''), n = parseInt(b.n, 10);
  if (!GIFT_RE.test(id) || !(n >= 1 && n <= 3)) return err(400, 'bad_request');
  const t = now();
  const r = await env.DB.prepare("UPDATE docs SET data=json_set(data,'$.relance',?1,'$.relance_at',?2), updated_at=?2 WHERE col='gifts' AND id=?3").bind(n, t, id).run();
  return r.meta.changes === 1 ? json({ ok: true, relance: n, relance_at: t }) : err(404, 'not_found');
}

async function createGift(req, env, url) {
  const b = await readJson(req, 2048);
  const name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const book = String(b.book || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  if (!name) return err(400, 'bad_name');
  const e = await getEbook(env, GIFT.ebook);
  if (!e || giftKitIndex(e) < 0) return err(409, 'no_kit');
  const token = randHex(12), t = now();
  const g = {
    name, book,
    phone: String(b.phone || '').replace(/[^0-9•]/g, '').slice(-20),
    vente: String(b.vente || '').slice(0, 80),
    created_at: t, expires_at: t + GIFT.days * 86400,
    dl: 0, opened_at: null, bought_at: null, ref: null,
  };
  await env.DB.prepare('INSERT INTO docs(col,id,data,updated_at) VALUES(?,?,?,?)').bind('gifts', token, JSON.stringify(g), t).run();
  return json({ ...g, _id: token, url: `${canonOrigin(url)}/cadeau/${token}`, price: GIFT.price, days: GIFT.days }, 201);
}

// Cadeau : le client laisse son adresse, télécharge aussitôt son kit (une copie du lien part par e-mail), puis reçoit trois messages.
const giftSecret = (env) => (env.DL_SECRET || env.PAYSTACK_SECRET_KEY || 'gift') + ':gm';
const giftKey = async (env, token, email) => (await hmacHex('SHA-256', giftSecret(env), `${token}|${email}`)).slice(0, 32);
const GIFT_SIGN = 'L’équipe DILAM B’ - Les livres à p’tits prix 📚';
// Jours après le premier téléchargement, puis le texte (~ = espace insécable).
const GIFT_MAILS = [
  { day: 2, subject: 'Avant d’ouvrir votre prochain livre', text: 'Vous avez vos fiches. Voici une astuce pour bien démarrer.\n\nAvant d’ouvrir un livre, écrivez une seule question à laquelle il doit répondre. Par exemple~: «~Comment mieux gérer mon argent~?~» En cherchant la réponse, vous repérez vite ce qui compte pour vous.\n\nPrenez ensuite quelques minutes avec le sommaire, l’introduction et la conclusion. Vous saurez où aller avant même la première page.\n\nC’est le début de la lecture stratégique. Lire Autrement, le livre d’où viennent vos fiches, vous donne la méthode entière~: avant, pendant et après la lecture. Il est à 2~500~F pour vous jusqu’au [date]~:\n[lien]\n\nQuel livre lisez-vous en ce moment~?' },
  { day: 4, subject: 'Trois idées, une décision', text: 'Trois semaines après un bon livre, que vous reste-t-il~? Souvent une belle impression, quelques phrases soulignées, et les mêmes habitudes.\n\nEssayez ceci avec votre dernière lecture~: notez 3~idées, puis tirez-en 1~seule décision, avec le jour où vous commencez.\n\nExemple tiré d’un livre de Sénèque sur le temps~: «~Pendant trente jours, les trente premières minutes de ma journée ne vont ni au téléphone ni aux messages. Elles vont à la lecture.~»\n\nUne décision aussi claire, vous savez dès le soir si vous l’avez tenue.\n\nDans Lire Autrement, chaque geste de la méthode est montré sur ce livre de Sénèque, du premier coup d’œil jusqu’à la décision. 2~500~F au lieu de 3~500~F jusqu’au [date]~:\n[lien]' },
  { day: 6, subject: 'Ne laissez pas vos notes dormir', text: 'Dernière astuce~: ne laissez pas vos notes dormir.\n\nRevenez-y le lendemain, puis 7~jours après, puis 30~jours après. Quelques minutes à chaque fois. Au trentième jour, demandez-vous~: qu’est-ce que ce livre a changé~?\n\nVos fiches sont le support. Lire Autrement est la méthode qui va avec~:\n• choisir le bon livre au bon moment\n• retenir l’essentiel\n• ralentir là où ça compte\n• protéger votre attention du téléphone\n• transformer la lecture en décision\n\nVotre prix de 2~500~F prend fin le [date]. Ensuite, le livre revient à 3~500~F~:\n[lien]' },
];

async function giftEmail(req, env, ctx, token, g) {
  const back = (q) => new Response(null, { status: 303, headers: { Location: `/cadeau/${token}${q}` } });
  const form = new URLSearchParams((await req.text()).slice(0, 1000));
  const email = String(form.get('email') || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 160) return back('?erreur=adresse');
  if (!(await rateOk(env, 'giftmail:' + token, 5, 86400)) || !(await rateOk(env, 'giftmailip:' + clientIp(req), 20, 3600))) return back('?erreur=essais');
  await env.DB.prepare("UPDATE docs SET data=json_set(data,'$.email',?1), updated_at=?2 WHERE col='gifts' AND id=?3").bind(email, now(), token).run();
  const link = `${canonOrigin(new URL(req.url))}/cadeau/${token}`;
  const text = `Bonjour ${g.name},\n\nVoici votre cadeau : le Kit du lecteur stratégique, onze fiches à imprimer.\n\nVous le retrouvez ici :\n${link}\n\n${GIFT_SIGN}`;
  ctx.waitUntil(sendMail(env, email, 'Votre cadeau : le Kit du lecteur stratégique', text, MAIL_BOUTIQUE).catch(() => {}));
  return back('');
}

// De 9 h à 20 h (heure d'Abidjan) : le message suivant de chaque client qui a téléchargé son kit.
async function giftFollowUps(env) {
  const t = now(), today = Math.floor(t / 86400);
  const due = await env.DB.prepare(
    "SELECT id, data FROM docs WHERE col='gifts' AND json_extract(data,'$.email') IS NOT NULL AND json_extract(data,'$.dl_first') IS NOT NULL AND json_extract(data,'$.bought_at') IS NULL AND COALESCE(json_extract(data,'$.unsub'),0)=0 AND COALESCE(json_extract(data,'$.relance'),0) < ?1 AND json_extract(data,'$.expires_at') >= ?2 LIMIT 100"
  ).bind(GIFT_MAILS.length, t).all();
  for (const row of due.results || []) {
    let g;
    try { g = JSON.parse(row.data); } catch { continue; }
    const days = today - Math.floor(g.dl_first / 86400);
    let n = 0;
    GIFT_MAILS.forEach((m, i) => { if (days >= m.day) n = i + 1; });
    if (n <= (g.relance || 0) || (g.relance_at && Math.floor(g.relance_at / 86400) === today)) continue;
    const bought = await env.DB.prepare("SELECT 1 FROM orders WHERE email=? AND slug=? AND status='paid' LIMIT 1").bind(g.email, GIFT.ebook).first();
    if (bought) continue;
    const stop = `${SITE}/cadeau/${row.id}/stop?k=${await giftKey(env, row.id, g.email)}`;
    const m = GIFT_MAILS[n - 1];
    const body = m.text.replace(/~/g, '\u00a0').replace('[date]', frDate(g.expires_at)).replace('[lien]', () => `${SITE}/ebook/${GIFT.ebook}?cadeau=${row.id}`);
    const text = `Bonjour ${g.name},\n\n${body}\n\n${GIFT_SIGN}\n\nNe plus recevoir ces messages : ${stop}`;
    if (await sendMail(env, g.email, m.subject, text, MAIL_BOUTIQUE, unsubHeaders({ stop }))) {
      await env.DB.prepare("UPDATE docs SET data=json_set(data,'$.relance',?1,'$.relance_at',?2), updated_at=?2 WHERE col='gifts' AND id=?3").bind(n, t, row.id).run();
    }
  }
}

function giftHtml(title, inner, og) {
  const meta = og ? `<meta property="og:title" content="${escA(og.title)}"><meta property="og:description" content="${escA(og.text)}">${og.image ? `<meta property="og:image" content="${escA(og.image)}">` : ''}<meta property="og:type" content="website">` : '';
  return new Response(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">${meta}<title>${escH(title)} | Lamine Diabaté</title><link rel="stylesheet" href="/assets/app.css"><link rel="stylesheet" href="/assets/ebook.css"></head><body class="ebook-page"><header class="eb-top"><div class="eb-top-in"><a class="brand-name" href="/">Dilam B'</a><a class="eb-home" href="/">Voir la boutique</a></div></header><main class="dl-page gift-page">${inner}</main></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}

async function giftRoute(req, env, ctx, url) {
  const m = url.pathname.match(/^\/cadeau\/([0-9a-f]{24})(?:\/(kit|email|stop))?\/?$/);
  const wa = await waNumberOf(env);
  const help = (txt) => `<p><a class="btn btn-primary" href="https://wa.me/${wa}?text=${encodeURIComponent(txt)}">Écrire sur WhatsApp</a></p>`;
  const bad = () => giftHtml('Lien invalide', '<h1>Ce lien n’est pas valide.</h1><p>Vérifiez que vous avez copié le lien en entier depuis WhatsApp.</p>' + help('Bonjour, le lien de mon cadeau ne fonctionne pas.'));
  if (!m) return bad();
  if (!(await rateOk(env, 'gift:' + clientIp(req), 120, 3600))) return giftHtml('Patientez un peu', '<h1>Trop de tentatives.</h1><p>Réessayez dans une heure.</p>');
  const [, token, part] = m;
  const g = await getGift(env, token);
  if (!g) return bad();
  const e = await getEbook(env, GIFT.ebook);
  const ki = giftKitIndex(e);
  const kit = ki >= 0 ? e.files.items[ki] : null;
  const first = escH(g.name);
  const k = url.searchParams.get('k') || '';
  const proven = !!g.email && safeEqual(k, await giftKey(env, token, g.email));
  if (part === 'stop') {
    if (!proven) return bad();
    if (req.method === 'POST') {
      await env.DB.prepare("UPDATE docs SET data=json_set(data,'$.unsub',1), updated_at=?1 WHERE col='gifts' AND id=?2").bind(now(), token).run();
      return htmlMsg('C’est fait', 'Vous ne recevrez plus ces e-mails. Votre kit reste à vous.');
    }
    return htmlMsg('Ne plus recevoir ces e-mails',
      `<form method="post" action="/cadeau/${token}/stop?k=${k}"><p>Un clic, et vous ne recevrez plus ces messages.</p><button class="btn btn-primary" type="submit">Me désinscrire</button></form>`, true);
  }
  if (!giftOpen(g)) {
    // Lien expiré : le prix normal s'applique, donc lien direct vers la page du livre, sans ?cadeau.
    const bookLine = e && e.active !== false && !e.hidden && !g.bought_at
      ? `<p class="gift-soft">Ces fiches sont tirées de <em>${escH(frTypo(e.title))}</em>, le livre de Lamine Diabaté sur la lecture stratégique. <a href="/ebook/${GIFT.ebook}">Découvrir le livre</a></p>` : '';
    return giftHtml('Lien expiré', `<h1>Ce lien a expiré, ${first}.</h1><p>Il était valable ${GIFT.days}&nbsp;jours après votre achat. Écrivez-nous, nous vous en renvoyons un.</p>` + help('Bonjour, le lien de mon kit du lecteur stratégique a expiré.') + bookLine);
  }
  if (!kit) return giftHtml('Cadeau indisponible', '<h1>Votre cadeau n’est pas disponible pour le moment.</h1>' + help('Bonjour, je n’arrive pas à télécharger mon kit.'));

  if (part === 'email') {
    if (req.method !== 'POST') return Response.redirect(`${url.origin}/cadeau/${token}`, 303);
    return giftEmail(req, env, ctx, token, g);
  }
  // Le kit s'ouvre dès que l'adresse est laissée. Ceux qui l'avaient déjà pris sans adresse gardent leur accès.
  const access = !!g.email || (g.dl || 0) > 0;

  if (part === 'kit') {
    if (req.method === 'POST' && !access) return Response.redirect(`${url.origin}/cadeau/${token}`, 303);
    const ticketFor = async (exp) => exp + '.' + (await hmacHex('SHA-256', (env.DL_SECRET || env.PAYSTACK_SECRET_KEY || 'gift') + ':g', `${token}|${exp}`)).slice(0, 24);
    if (req.method === 'POST') {
      const res = await env.DB.prepare(
        "UPDATE docs SET data=json_set(data,'$.dl',COALESCE(json_extract(data,'$.dl'),0)+1,'$.dl_at',?1,'$.dl_first',COALESCE(json_extract(data,'$.dl_first'),?1),'$.expires_at',CASE WHEN COALESCE(json_extract(data,'$.dl'),0)=0 THEN MAX(json_extract(data,'$.expires_at'),?4) ELSE json_extract(data,'$.expires_at') END), updated_at=?1 WHERE col='gifts' AND id=?2 AND COALESCE(json_extract(data,'$.dl'),0) < ?3"
      ).bind(now(), token, GIFT.dl, now() + GIFT.days * 86400).run();
      if (res.meta.changes !== 1) {
        return giftHtml('Kit déjà téléchargé', `<h1>Vous avez déjà téléchargé votre kit ${GIFT.dl}&nbsp;fois.</h1><p>Il est sur votre téléphone : ouvrez l’application <strong>Fichiers</strong> (ou <strong>Mes fichiers</strong>), puis le dossier <strong>Téléchargements</strong>.</p><p>Vous ne le trouvez pas ?</p>` + help('Bonjour, je ne retrouve pas mon kit du lecteur stratégique.'));
      }
      const t = await ticketFor(now() + 600);
      return Response.redirect(`${url.origin}/cadeau/${token}/kit?t=${t}`, 303);
    }
    const t = url.searchParams.get('t') || '';
    const tm = t.match(/^(\d{10})\.([0-9a-f]{24})$/);
    if (!tm || +tm[1] < now() || !safeEqual(t, await ticketFor(tm[1]))) return Response.redirect(`${url.origin}/cadeau/${token}`, 303);
    const file = await env.FILES.getWithMetadata(`pdf/${GIFT.ebook}/${ki}.pdf`, { type: 'arrayBuffer' });
    if (!file.value) return giftHtml('Cadeau indisponible', '<h1>Votre kit n’est pas disponible pour le moment.</h1>' + help('Bonjour, je n’arrive pas à télécharger mon kit.'));
    const bytes = new Uint8Array(file.value);
    let tail = new Uint8Array(0);
    try {
      let idx = await env.FILES.get(`pdfidx/${GIFT.ebook}/${ki}.json`, { type: 'json' });
      if (!idx || idx.len !== bytes.length) {
        idx = await indexPdf(bytes);
        await env.FILES.put(`pdfidx/${GIFT.ebook}/${ki}.json`, JSON.stringify(idx));
      }
      tail = stampTail(idx, `Offert à ${g.name} par Lamine Diabaté. Merci de ne pas le diffuser.`, { skipFirst: true, size: 9, gray: 0.3 });
    } catch (e2) {
      console.error('filigrane cadeau', e2 && e2.message);
    }
    const name = `${kit.name}.pdf`;
    const out = new Uint8Array(bytes.length + tail.length);
    out.set(bytes, 0);
    out.set(tail, bytes.length);
    return new Response(out, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${asciiName(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
      },
    });
  }

  // Première visite du client (l'aperçu du lien fait par WhatsApp et les visites de Lamine connecté ne comptent pas).
  const ua = req.headers.get('User-Agent') || '';
  if (!g.opened_at && req.method === 'GET' && !/WhatsApp|facebookexternalhit|Facebot|TelegramBot|bot|crawler|spider/i.test(ua) && !(await isAdmin(req, env))) {
    ctx.waitUntil(env.DB.prepare("UPDATE docs SET data=json_set(data,'$.opened_at',?1), updated_at=?1 WHERE col='gifts' AND id=?2 AND json_extract(data,'$.opened_at') IS NULL").bind(now(), token).run().catch(() => {}));
  }

  const errors = { adresse: 'Cette adresse ne semble pas correcte.', essais: 'Trop d’essais. Réessayez demain ou écrivez-nous.' };
  const errMsg = errors[url.searchParams.get('erreur')] || '';
  const emailForm = (label) => (errMsg ? `<p class="dl-warn">${errMsg}</p>` : '') +
    `<form method="post" action="/cadeau/${token}/email"><input type="email" name="email" required autocomplete="email" inputmode="email" placeholder="Votre adresse e-mail" aria-label="Votre adresse e-mail" style="width:100%;box-sizing:border-box;min-height:52px;padding:0 14px;font-size:17px;border:1px solid #b9c4be;border-radius:10px;margin:6px 0 10px"><button class="btn btn-primary" type="submit" style="width:100%">${label}</button></form>`;
  if (!access) {
    return giftHtml('Votre cadeau',
      `<h1>Votre cadeau, ${first}</h1>` +
      `<p class="dl-lead">${g.book ? `Offert avec votre livre «&nbsp;${escH(g.book)}&nbsp;»` : 'Offert avec votre achat'}</p><p class="gift-desc">Le Kit du lecteur stratégique : onze fiches pratiques à imprimer. Indiquez votre adresse pour le télécharger.</p>` +
      emailForm('Accéder à mon kit') +
      '<p class="dl-tip">Votre e-mail sert à vous envoyer une copie du kit et quelques conseils de lecture. Désinscription en un clic.</p>' +
      `<details class="dl-help"><summary>Un problème ?</summary>${help('Bonjour, je n’arrive pas à télécharger mon kit du lecteur stratégique.')}</details>`,
      { title: `Votre cadeau, ${g.name} : le kit du lecteur stratégique`, text: 'Onze fiches à imprimer pour retenir l’essentiel de chaque livre que vous lisez.', image: e.cover ? SITE + e.cover : '' });
  }

  const until = frDate(g.expires_at);
  const fullPrice = parseInt(e.price, 10) || 0;
  const pages = kit.pages ? `${kit.pages}&nbsp;pages à imprimer` : 'à imprimer';
  const done = (g.dl || 0) > 0;
  const kitRow = `<ul class="dl-list"><li class="dl-item${done ? ' done' : ''}">${e.cover ? `<img src="${escH(e.cover)}" alt="">` : ''}<div class="dl-txt"><strong>Le kit du lecteur stratégique</strong><span>Onze fiches, ${pages}</span></div>` +
    (done
      ? '<span class="dl-done">Téléchargé</span>' + ((g.dl || 0) < GIFT.dl ? `<div class="dl-retry">Vous ne le trouvez pas ? <form method="post" action="/cadeau/${token}/kit"><button class="linkbtn" type="submit">Le télécharger à nouveau</button></form></div>` : '')
      : `<form method="post" action="/cadeau/${token}/kit"><button class="btn btn-primary" type="submit">Télécharger</button></form>`) +
    '</li></ul>';
  // Le kit est un cadeau sans condition : le livre n'est évoqué qu'en une ligne discrète, en bas de page.
  let offer = '';
  if (e.active !== false && !e.hidden && !g.bought_at) {
    offer = `<p class="gift-soft">Ces fiches sont tirées de <em>${escH(frTypo(e.title))}</em>, le livre de Lamine Diabaté sur la lecture stratégique. Il est à ${fcfa(GIFT.price)}${fullPrice > GIFT.price ? ` au lieu de ${fcfa(fullPrice)}` : ''} pour vous, jusqu’au ${until}. <a href="/ebook/${GIFT.ebook}?cadeau=${token}">Découvrir le livre</a></p>`;
  }
  return giftHtml('Votre cadeau',
    `<h1>Votre cadeau, ${first}</h1>` +
    `<p class="dl-lead">${g.book ? `Offert avec votre livre «&nbsp;${escH(g.book)}&nbsp;»` : 'Offert avec votre achat'}</p>` +
    `<p class="gift-desc">Onze fiches pratiques à utiliser au fil de vos lectures.<br>Elles vous aident à retenir les idées essentielles de chaque livre et surtout à les transformer en décisions et en actions concrètes.</p>` +
    `<p class="gift-desc">Chaque fiche fonctionne seule, avec n’importe quel livre.</p>` +
    `<p class="gift-sign">L’équipe DILAM B’ - Les livres à p’tits prix 📚</p>` +
    kitRow +
    `<p class="dl-warn">Imprimez les fiches ou recopiez-les dans un carnet : une fiche pour chaque livre que vous lisez. Ce lien reste valable jusqu’au ${until}.</p>` +
    (g.email ? `<details class="dl-help"${errMsg ? ' open' : ''}><summary>Copie envoyée à ${escH(maskEmail(g.email))}. Corriger l’adresse</summary>${emailForm('Enregistrer')}</details>` : '') +
    (done ? '<p class="dl-tip">Votre kit est dans l’application <strong>Fichiers</strong> de votre téléphone, dossier <strong>Téléchargements</strong>.</p>' : '') +
    `<details class="dl-help"><summary>Un problème ?</summary>${help('Bonjour, j’ai besoin d’aide pour mon kit du lecteur stratégique.')}</details>` +
    offer,
    { title: `Votre cadeau, ${g.name} : le kit du lecteur stratégique`, text: 'Onze fiches à imprimer pour retenir l’essentiel de chaque livre que vous lisez.', image: e.cover ? SITE + e.cover : '' });
}


// ───────────────────────── pages de vente déposées en HTML ─────────────────────────
// Le fichier de Lamine est servi tel quel, mais : JavaScript retiré (sécurité de l'admin),
// {{prix}} remplacé par le prix réel, fenêtre de paiement + liens de retour et légaux ajoutés.
const MAX_HTML_BYTES = 3 * 1024 * 1024;
function escA(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

async function ebookHtmlPage(env, url, slug, e) {
  const co = canonOrigin(url);
  let html = await env.FILES.get(`html/${slug}.html`, { type: 'text' });
  if (!html) {
    const r = dlPage('Page en préparation', '<h1>Cette page arrive bientôt.</h1><p><a class="btn btn-primary" href="/">Retour à la boutique</a></p>');
    return new Response(r.body, { status: 404, headers: r.headers });
  }
  const price = parseInt(e.price, 10) || 0;
  html = html.split('{{prix}}').join(fcfa(price)).split('{{titre}}').join(escA(e.title || ''));
  const lower = html.slice(0, 20000).toLowerCase();
  const img = e.cover ? new URL(e.cover, co).href : co + '/public/images/logo.png';
  let head = `<link rel="stylesheet" href="/assets/buy.css"><link rel="canonical" href="${co}/ebook/${slug}">`;
  if (!lower.includes('name="viewport"')) head += '<meta name="viewport" content="width=device-width, initial-scale=1">';
  if (!lower.includes('og:image')) head += `<meta property="og:image" content="${escA(img)}">`;
  if (!lower.includes('og:title')) head += `<meta property="og:title" content="${escA((e.seo && e.seo.title) || e.title || '')}">`;
  if (e.hidden) head += '<meta name="robots" content="noindex, nofollow">';
  const data = JSON.stringify({ ...e, slug }).replace(/</g, '\\u003c');
  const top = `<div class="dlb-top"><a href="/" class="dlb-brand">Dilam B'</a><a href="/" class="dlb-back">Retour à la boutique</a></div>`;
  const foot = `<div class="dlb-foot"><a href="/conditions">Conditions de vente</a><a href="/confidentialite">Confidentialité</a><a href="/">La boutique</a></div>` +
    `<div class="dlb-sheet" id="dlbSheet" hidden><div class="dlb-scrim" data-dlb-close></div><div class="dlb-panel" role="dialog" aria-modal="true" aria-labelledby="dlbTitle"><div class="dlb-head"><strong id="dlbTitle">Recevoir les fichiers</strong><button type="button" class="dlb-x" data-dlb-close aria-label="Fermer">×</button></div><div class="dlb-body" id="dlbBody"></div></div></div>` +
    `<script type="application/json" id="ebdata">${data}</script><script src="/assets/mesure.js?v=20261211" defer></script><script src="/assets/buy.js?v=20261211" defer></script>`;
  const strip = {
    element(el) {
      for (const [name, value] of [...el.attributes]) {
        if (/^on/i.test(name) || (/^(href|src|action|formaction|xlink:href)$/i.test(name) && /^\s*javascript:/i.test(value))) el.removeAttribute(name);
      }
    },
  };
  const res = new HTMLRewriter()
    .on('script', { element(el) { el.remove(); } })
    .on('noscript, base, object, embed, meta[http-equiv]', { element(el) { el.remove(); } })
    .on('*', strip)
    .on('head', { element(el) { el.append(head, { html: true }); } })
    .on('body', { element(el) { el.prepend(top, { html: true }); el.append(foot, { html: true }); } })
    .transform(new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  return new Response(res.body, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function uploadHtml(req, env, url) {
  const slug = url.searchParams.get('slug') || '';
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return err(400, 'bad_slug');
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_HTML_BYTES) return err(413, 'too_large');
  const text = new TextDecoder().decode(buf);
  if (!/<html|<body|<!doctype/i.test(text.slice(0, 5000))) return err(415, 'not_html');
  const row = await env.DB.prepare("SELECT data FROM docs WHERE col='ebooks' AND id=?").bind(slug).first();
  if (!row) return err(404, 'ebook_missing');
  await env.FILES.put(`html/${slug}.html`, text, { metadata: { size: buf.byteLength, at: now() } });
  await env.DB.prepare("UPDATE docs SET data=json_set(data,'$.mode','html'), updated_at=? WHERE col='ebooks' AND id=?").bind(now(), slug).run();
  const warn = [];
  if (!/#acheter/.test(text)) warn.push('no_buy_link');
  if (/<script/i.test(text)) warn.push('scripts_removed');
  return json({ ok: true, size: buf.byteLength, warn }, 201);
}
async function htmlInfo(env, url) {
  const slug = url.searchParams.get('slug') || '';
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return err(400, 'bad_slug');
  const l = await env.FILES.list({ prefix: `html/${slug}.html` });
  const k = l.keys[0];
  return json(k ? { exists: true, ...(k.metadata || {}) } : { exists: false });
}

// ───────────────────────── dépôt des PDF (admin) ─────────────────────────
async function uploadPdf(req, env, url) {
  const slug = url.searchParams.get('slug') || '';
  const i = parseInt(url.searchParams.get('i') || '', 10);
  const name = (url.searchParams.get('name') || '').slice(0, 150);
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || !(i >= 0 && i < 20)) return err(400, 'bad_target');
  const ct = (req.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  if (ct !== 'application/pdf') return err(415, 'bad_type');
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_PDF_BYTES) return err(413, 'too_large');
  const head = new Uint8Array(buf.slice(0, 5));
  if (String.fromCharCode(...head) !== '%PDF-') return err(415, 'not_pdf');
  await env.FILES.put(`pdf/${slug}/${i}.pdf`, buf, { metadata: { name: name || `${i + 1}.pdf`, size: buf.byteLength, at: now() } });
  let wm = true;
  try {
    await env.FILES.put(`pdfidx/${slug}/${i}.json`, JSON.stringify(await indexPdf(new Uint8Array(buf))));
  } catch (e) {
    wm = false;
    await env.FILES.delete(`pdfidx/${slug}/${i}.json`);
    console.error('index pdf', slug, i, e && e.message);
  }
  return json({ ok: true, size: buf.byteLength, watermark: wm }, 201);
}
// Le PDF déposé, relu par l'administration pour en tirer les pages d'extrait (jamais public).
async function pdfFile(env, url) {
  const slug = url.searchParams.get('slug') || '';
  const i = parseInt(url.searchParams.get('i') || '0', 10);
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || !(i >= 0 && i < 20)) return err(400, 'bad_target');
  const f = await env.FILES.get(`pdf/${slug}/${i}.pdf`, { type: 'stream' });
  if (!f) return err(404, 'not_found');
  return new Response(f, { headers: { 'Content-Type': 'application/pdf', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
async function listPdf(env, url) {
  const slug = url.searchParams.get('slug') || '';
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return err(400, 'bad_slug');
  const l = await env.FILES.list({ prefix: `pdf/${slug}/` });
  const idx = await env.FILES.list({ prefix: `pdfidx/${slug}/` });
  const ok = new Set(idx.keys.map((k) => k.name.replace('pdfidx/', 'pdf/').replace(/\.json$/, '.pdf')));
  return json(l.keys.map((k) => ({ key: k.name, watermark: ok.has(k.name), ...(k.metadata || {}) })));
}
// ───────────────────────── statistiques ─────────────────────────
function cleanSrc(s) {
  return typeof s === 'string' ? s.replace(/\+/g, ' ').replace(/[<>"'`\\{}[\]|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
}
const dayOf = (t) => new Date(t * 1000).toISOString().slice(0, 10); // Abidjan est à l'heure UTC

async function hit(req, env) {
  if (/bot|crawl|spider|preview|facebookexternalhit|headless/i.test(req.headers.get('User-Agent') || '')) return json({ ok: true });
  const b = await readJson(req, 512);
  const type = String(b.type || ''), slug = String(b.slug || '');
  if ((type !== 'visite' && type !== 'clic') || !/^[a-z0-9-]{1,80}$/.test(slug)) return err(400, 'bad_hit');
  // Limite large : chez nous, beaucoup de téléphones partagent la même adresse IP.
  if (!(await rateOk(env, 'hit:' + clientIp(req), 1500, 3600))) return json({ ok: false }, 429);
  if (await isAdmin(req, env)) return json({ ok: true, admin: true }); // tes propres visites ne comptent pas
  if (!(await getEbook(env, slug))) return err(404, 'not_found');
  await env.DB.prepare('INSERT INTO hits(day,slug,src,type,n) VALUES(?,?,?,?,1) ON CONFLICT(day,slug,src,type) DO UPDATE SET n=n+1')
    .bind(dayOf(now()), slug, cleanSrc(b.src) || 'Accès direct', type).run();
  return json({ ok: true });
}

// Cause d'un paiement non abouti, en trois cas : solde insuffisant, refus de l'opérateur, paiement interrompu.
function payFail(ps, why) {
  if (ps === 'failed') {
    const w = String(why || '');
    if (/enough money|insufficient|solde|balance/i.test(w)) return 'solde';
    if (/code is incorrect|incorrect code|invalid code|otp|code incorrect/i.test(w)) return 'code';
    return 'refuse';
  }
  if (ps === 'abandoned') return 'interrompu';
  return '';
}
function deviceOf(ua) {
  ua = String(ua || '');
  return /iPhone|iPad|iPod/i.test(ua) ? 'ios' : /Android/i.test(ua) ? 'android' : '';
}
function orderState(o, t) {
  if (o.status !== 'pending') return o.status === 'paid' ? 'paye' : 'verifier';
  if (o.ps === 'failed' || o.ps === 'init_error') return 'echoue';
  if (t - o.created_at > 86400 || (o.ps === 'abandoned' && t - o.created_at > 3600)) return 'abandonne';
  return 'attente';
}

async function adminStats(env, url) {
  const t = now();
  const days = { 1: 1, 7: 7, 30: 30 }[url.searchParams.get('jours')] || 0; // 0 : depuis le début
  const slug = /^[a-z0-9-]{1,80}$/.test(url.searchParams.get('slug') || '') ? url.searchParams.get('slug') : '';
  const from = days ? dayOf(t - (days - 1) * 86400) : '2000-01-01';
  const [h, o, e] = await env.DB.batch([
    env.DB.prepare("SELECT day,src,type,SUM(n) n FROM hits WHERE day>=?1 AND (?2='' OR slug=?2) GROUP BY day,src,type").bind(from, slug),
    env.DB.prepare(`SELECT reference,slug,email,amount,status,created_at,paid_at,channel,
      json_extract(meta,'$.src') src, json_extract(meta,'$.ps') ps, json_extract(meta,'$.why') why
      , json_extract(meta,'$.ua') ua, phone, dl FROM orders WHERE created_at>=?1 AND (?2='' OR slug=?2) AND slug NOT LIKE 'test-%' ORDER BY created_at DESC LIMIT 3000`)
      .bind(Math.floor(Date.parse(from + 'T00:00:00Z') / 1000), slug),
    env.DB.prepare("SELECT id, json_extract(data,'$.title') title FROM docs WHERE col='ebooks' ORDER BY 2"),
  ]);
  // Une personne qui essaie trois fois puis paie compte pour un achat payé, pas pour deux échecs en plus.
  const key = (x) => x.email + '|' + x.slug;
  const paid = new Set(o.results.filter((x) => x.status === 'paid').map(key));
  const seen = new Set();
  const orders = [];
  for (const x of o.results) {
    if (x.status === 'pending') {
      if (paid.has(key(x)) || seen.has(key(x))) continue;
      seen.add(key(x));
    }
    orders.push({ reference: x.reference, slug: x.slug, email: x.email, amount: x.amount, created_at: x.created_at, paid_at: x.paid_at, channel: x.channel, src: x.src || '', why: x.why || '', phone: x.phone || '', etat: orderState(x, t), fail: payFail(x.ps, x.why), dev: deviceOf(x.ua),
      recu: x.dl && x.dl !== '{}', dlfin: x.paid_at ? x.paid_at + DL_HOURS * 3600 : 0 });
  }
  const links = {};
  const courts = {};
  for (const sl of new Set(orders.filter((x) => x.etat !== 'paye').map((x) => x.slug))) {
    const eb = await getEbook(env, sl);
    if (eb) links[sl] = productUrl(SITE, sl, eb);
    if (eb && /^[a-z0-9-]{2,30}$/.test(eb.court || '')) courts[sl] = eb.court;
  }
  return json({ from, hits: h.results, orders, products: e.results, links, courts });
}

// Toutes les heures : on redemande à Paystack l'état des paiements non terminés (échec, abandon, ou réussite non signalée).
async function recheckPending(env, ctx) {
  const t = now();
  const { results } = await env.DB.prepare(
    "SELECT reference FROM orders WHERE status='pending' AND created_at BETWEEN ?1 AND ?2 ORDER BY COALESCE(json_extract(meta,'$.chk'),0), created_at LIMIT 15"
  ).bind(t - 2 * 86400, t - 600).all();
  for (const o of results || []) {
    try { await fulfill(env, ctx, o.reference, SITE); } catch (e) { console.error('verification', o.reference, e && e.message); }
  }
}

async function listOrders(env) {
  const { results } = await env.DB.prepare('SELECT reference,slug,email,amount,status,created_at,paid_at,channel,mailed,dl FROM orders ORDER BY created_at DESC LIMIT 200').all();
  return json(results);
}

function decodeURISafe(u) { try { return decodeURI(u); } catch { return u; } }

// ───────────────────────── test d'alignement ─────────────────────────
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,180}\.[a-z]{2,24}$/i;
function quizLinks(origin, lead, step) {
  return {
    book: `${origin}${BOOK_URL}?depuis=test-${step}`,
    stop: `${origin}/api/quiz/stop?t=${lead.token}`,
  };
}
function unsubHeaders(links) {
  return { 'List-Unsubscribe': `<${links.stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}
function viewForClient(v) {
  const t = (x) => frTypo(x);
  return {
    key: v.key, title: t(v.title), text: v.text.map(t), further: v.further ? t(v.further) : '', note: v.note ? t(v.note) : '',
    recognized: v.recognized.map((r) => ({ name: t(r.name), mech: t(r.mech), always: r.always })),
    plan: v.plan.map((x) => ({ ch: x.ch, title: t(x.title), items: x.items.map(t) })),
    exercise: { title: t(v.exercise.title), chapter: v.exercise.chapter, blocks: v.exercise.blocks.map(([k, x]) => [k, t(x)]) },
  };
}

async function quizSubmit(req, env, ctx, url) {
  const ip = clientIp(req);
  if (!(await rateOk(env, 'quiz:' + ip, 8, 3600))) return err(429, 'too_many');
  const b = await readJson(req, 8 * 1024);
  const prenom = String(b.prenom || '').replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const email = String(b.email || '').trim().toLowerCase();
  const wa = String(b.whatsapp || '').replace(/[^\d+]/g, '').slice(0, 16);
  if (!prenom) return err(400, 'prenom');
  if (!EMAIL_RE.test(email) || email.length > 160) return err(400, 'email');
  if (b.v === 2) return liensSubmit(req, env, ctx, url, b, { prenom, email, wa, ip });
  const answers = b.answers && typeof b.answers === 'object' ? b.answers : {};
  const r = scoreAnswers(answers);
  if (!r) return err(400, 'answers');
  const source = String(b.source || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
  const t = now();
  // Une même adresse ne crée qu'une fiche : refaire le test met à jour le résultat sans relancer la série d'e-mails.
  const old = await env.DB.prepare('SELECT id, token, stage FROM leads WHERE email=?').bind(email).first();
  const token = old ? old.token : randHex(16);
  const ans = JSON.stringify(QUESTIONS.reduce((o, q) => (o[q.id] = answers[q.id], o), {}));
  if (old) {
    await env.DB.prepare('UPDATE leads SET prenom=?, whatsapp=?, answers=?, scores=?, profile=?, updated_at=? WHERE id=?')
      .bind(prenom, wa, ans, JSON.stringify(r.scores), r.profile, t, old.id).run();
  } else {
    await env.DB.prepare('INSERT INTO leads (created_at, updated_at, prenom, email, whatsapp, answers, scores, profile, source, token, stage, unsub) VALUES (?,?,?,?,?,?,?,?,?,?,0,0)')
      .bind(t, t, prenom, email, wa, ans, JSON.stringify(r.scores), r.profile, source, token).run();
  }
  const lead = { prenom, email, token };
  const view = profileView(r.profile, r.top, JSON.parse(ans));
  const links = quizLinks(url.origin, lead, 'j0');
  const mail = mailJ0(lead, view, links);
  ctx.waitUntil(sendMail(env, email, mail.subject, mail.text, MAIL_LAMINE, unsubHeaders(links)).catch(() => {}));
  if (env.ADMIN_EMAIL && !old) {
    ctx.waitUntil(sendMail(env, env.ADMIN_EMAIL, `Nouveau test d'alignement : ${prenom}`,
      `${prenom} (${email}${wa ? ', WhatsApp ' + wa : ''})\nProfil : ${view.title}\nScores : mental ${r.scores.mental}/${r.max}, cœur ${r.scores.coeur}/${r.max}, corps ${r.scores.corps}/${r.max}\nA reconnu : ${view.recognized.map((x) => x.name).join(' ; ') || 'rien de fort'}${source ? '\nVenu de : ' + source : ''}`).catch(() => {}));
  }
  if (env.META_CAPI_TOKEN) {
    const ud = { em: [await sha256hex(email)], client_ip_address: ip, client_user_agent: req.headers.get('User-Agent') || '' };
    if (typeof b.fbp === 'string' && b.fbp.length < 200) ud.fbp = b.fbp;
    if (typeof b.fbc === 'string' && b.fbc.length < 400) ud.fbc = b.fbc;
    ctx.waitUntil(sendToMeta(env, [{
      event_name: 'Lead', event_time: t, event_id: String(b.event_id || 'lead_' + token).slice(0, 100), action_source: 'website',
      event_source_url: `${url.origin}/alignement`, user_data: ud, custom_data: { content_name: 'Indice d\'Alignement', content_category: r.profile },
    }]).catch(() => {}));
  }
  return json({ ok: true, scores: r.scores, max: r.max, view: viewForClient(view) });
}

// ───────── test « trois liens » ─────────
// Étapes comptées par jour et par source : vue, début, fin des questions, inscription.
async function compteTest(env, etape, src) {
  await env.DB.prepare('INSERT INTO hits(day,slug,src,type,n) VALUES(?,?,?,?,1) ON CONFLICT(day,slug,src,type) DO UPDATE SET n=n+1')
    .bind(dayOf(now()), 'test-alignement', src || 'Accès direct', etape).run();
}
async function etapeTest(req, env) {
  if (/bot|crawl|spider|preview|facebookexternalhit|headless/i.test(req.headers.get('User-Agent') || '')) return json({ ok: true });
  const b = await readJson(req, 512);
  if (!['test-vue', 'test-debut', 'test-fin'].includes(b.etape)) return err(400, 'etape');
  if (!(await rateOk(env, 'etape:' + clientIp(req), 1500, 3600))) return json({ ok: false }, 429);
  const src = String(b.src || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
  if (src !== 'essai') await compteTest(env, b.etape, src);
  return json({ ok: true });
}
async function liensSubmit(req, env, ctx, url, b, p) {
  const r = scoreLiens(b.answers);
  if (!r) return err(400, 'answers');
  const source = String(b.source || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 40), essai = source === 'essai';
  const t = now();
  const old = await env.DB.prepare('SELECT id, token, profile FROM leads WHERE email=?').bind(p.email).first();
  const token = old ? old.token : randHex(16);
  const ans = JSON.stringify(r.rep), sc = JSON.stringify(r.scores);
  if (old) {
    // Refaire le test met le résultat à jour. La série repart seulement si la personne venait de l'ancien test, ou pour un essai.
    const relance = essai || !old.profile.includes('-');
    await env.DB.prepare('UPDATE leads SET prenom=?, whatsapp=?, answers=?, scores=?, profile=?, updated_at=?' + (relance ? ', stage=0, created_at=?' : '') + ' WHERE id=?')
      .bind(...[p.prenom, p.wa, ans, sc, r.profile, t], ...(relance ? [t] : []), old.id).run();
  } else {
    await env.DB.prepare('INSERT INTO leads (created_at, updated_at, prenom, email, whatsapp, answers, scores, profile, source, token, stage, unsub) VALUES (?,?,?,?,?,?,?,?,?,?,0,0)')
      .bind(t, t, p.prenom, p.email, p.wa, ans, sc, r.profile, source, token).run();
  }
  const lead = { prenom: p.prenom, email: p.email, token };
  const links = quizLinks(url.origin, lead, 'j0');
  const m = mailResultat(lead, r, links);
  ctx.waitUntil(sendMail(env, p.email, m.subject, m.text, MAIL_LAMINE, unsubHeaders(links)).catch(() => {}));
  if (!essai) {
    ctx.waitUntil(compteTest(env, 'test-inscrit', source).catch(() => {}));
    if (env.ADMIN_EMAIL && !old) {
      ctx.waitUntil(sendMail(env, env.ADMIN_EMAIL, `Nouveau test d'alignement : ${p.prenom}`,
        `${p.prenom} (${p.email}${p.wa ? ', WhatsApp ' + p.wa : ''})\nRésultat : ${r.ok ? 'les trois liens tiennent' : LIENS[r.lien].nom + ', cause : ' + r.cause}${source ? '\nVenu de : ' + source : ''}`).catch(() => {}));
    }
    if (env.META_CAPI_TOKEN) {
      const ud = { em: [await sha256hex(p.email)], client_ip_address: p.ip, client_user_agent: req.headers.get('User-Agent') || '' };
      if (typeof b.fbp === 'string' && b.fbp.length < 200) ud.fbp = b.fbp;
      if (typeof b.fbc === 'string' && b.fbc.length < 400) ud.fbc = b.fbc;
      ctx.waitUntil(sendToMeta(env, [{
        event_name: 'Lead', event_time: t, event_id: String(b.event_id || 'lead_' + token).slice(0, 100), action_source: 'website',
        event_source_url: `${url.origin}/alignement`, user_data: ud, custom_data: { content_name: 'Test d\'alignement' },
      }]).catch(() => {}));
    }
  }
  return json({ ok: true, view: vueLiens(r) });
}
// Chaque jour à 18 h : le message suivant de chaque personne (J+1, J+3, J+5, J+8), jamais deux le même jour. Arrêt après un achat.
async function liensFollowUps(env) {
  const t = now(), jour = (x) => Math.floor(x / 86400);
  const due = await env.DB.prepare("SELECT * FROM leads WHERE unsub=0 AND profile LIKE '%-%' AND stage < 4 ORDER BY created_at LIMIT 200").all();
  for (const l of due.results || []) {
    if (jour(t) - jour(l.created_at) < LIENS_JOURS[l.stage]) continue;
    const avance = (n) => env.DB.prepare('UPDATE leads SET stage=? WHERE id=?').bind(n, l.id).run();
    let a = null;
    try { a = scoreLiens(JSON.parse(l.answers || '{}')); } catch {}
    if (!a || await env.DB.prepare("SELECT 1 FROM orders WHERE email=? AND slug='esprit-aligne' AND status='paid' LIMIT 1").bind(l.email).first()) { await avance(4); continue; }
    const links = quizLinks(SITE, l, 'j' + LIENS_JOURS[l.stage]);
    if (!a.ok) links.book += '&lien=' + a.lien;
    links.test = `${SITE}/alignement?depuis=rappel`;
    links.wa = `https://wa.me/${await waNumberOf(env)}?text=${encodeURIComponent(messageWa(a))}`;
    links.extrait = `${SITE}/public/ebooks/esprit-aligne/extraits/${a.lien}.pdf`;
    if (l.stage === 1 && !a.ok) {
      const x = await env.ASSETS.fetch(new Request(links.extrait, { method: 'HEAD' }));
      if (!x.ok || !(x.headers.get('Content-Type') || '').includes('pdf')) continue; // extrait pas encore déposé : on attend
    }
    const m = mailLiens(l.stage, l, a, links);
    if (!m || await sendMail(env, l.email, m.subject, m.text, MAIL_LAMINE, unsubHeaders(links))) await avance(l.stage + 1);
  }
}

async function quizStop(req, env, url) {
  let t = url.searchParams.get('t') || '';
  if (req.method === 'POST' && !t) {
    const raw = (await req.text()).slice(0, 2000);
    const m = raw.match(/[0-9a-f]{32}/);
    t = m ? m[0] : '';
  }
  if (!/^[0-9a-f]{32}$/.test(t)) return htmlMsg('Lien invalide', 'Ce lien de désinscription n’est pas valide.');
  if (req.method === 'POST') {
    await env.DB.prepare('UPDATE leads SET unsub=1 WHERE token=?').bind(t).run();
    return htmlMsg('C’est fait', 'Tu ne recevras plus mes e-mails. Ton exercice reste à toi, garde-le précieusement.');
  }
  // Un clic dans l'e-mail ouvre cette page : la désinscription se confirme d'un bouton
  // (les robots qui vérifient les liens des e-mails ne désinscrivent donc personne par erreur).
  return htmlMsg('Ne plus recevoir mes e-mails',
    '<form method="post" action="/api/quiz/stop?t=' + t + '"><p>Un clic, et tu ne recevras plus aucun e-mail de ma part.</p>' +
    '<button class="btn btn-primary" type="submit">Me désinscrire</button></form>', true);
}
function htmlMsg(title, body, raw) {
  const html = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">' +
    '<title>' + title + " | Dilam B'</title><link rel=\"stylesheet\" href=\"/assets/app.css\"><style>.m{max-width:520px;margin:0 auto;padding:56px 20px}.m h1{font-size:28px}.m p{margin-top:12px;font-size:17px;line-height:1.6}.m .btn{margin-top:20px;min-height:52px;width:100%}</style></head>" +
    '<body><main class="m"><h1>' + title + '</h1>' + (raw ? body : '<p>' + body + '</p>') + '<p><a href="/">Retour à la boutique</a></p></main></body></html>';
  return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

// Relances : J1 (une image du livre), J3 (le livre). Rien n'est envoyé après une désinscription, ni J3 après un achat.
// Les fonctions et les étiquettes de suivi gardent leurs anciens noms (mailJ2/j2, mailJ5/j5) pour ne pas casser les statistiques.
async function quizFollowUps(env) {
  const t = now();
  const due = await env.DB.prepare(
    `SELECT * FROM leads WHERE unsub=0 AND profile NOT LIKE '%-%' AND ((stage=0 AND created_at<=?) OR (stage=1 AND created_at<=?)) ORDER BY created_at LIMIT 80`
  ).bind(t - 1 * 86400, t - 3 * 86400).all();
  for (const l of due.results || []) {
    let answers = {};
    try { answers = JSON.parse(l.answers || '{}'); } catch {}
    const r = scoreAnswers(answers);
    if (!r) { await env.DB.prepare('UPDATE leads SET stage=2 WHERE id=?').bind(l.id).run(); continue; }
    const view = profileView(r.profile, r.top, answers);
    if (l.stage === 0) {
      const links = quizLinks(SITE, l, 'j2');
      // Réponse sur WhatsApp, message déjà commencé : la personne n'a qu'à compléter.
      links.wa = `https://wa.me/${await waNumberOf(env)}?text=${encodeURIComponent("Bonjour Lamine, j'ai fait le test d'alignement. Mes objectifs, je ")}`;
      const m = mailJ2(l, view, links);
      if (await sendMail(env, l.email, m.subject, m.text, MAIL_LAMINE, unsubHeaders(links))) {
        await env.DB.prepare('UPDATE leads SET stage=1 WHERE id=?').bind(l.id).run();
      }
    } else {
      const bought = await env.DB.prepare("SELECT 1 FROM orders WHERE email=? AND slug='esprit-aligne' AND status='paid' LIMIT 1").bind(l.email).first();
      if (!bought) {
        const links = quizLinks(SITE, l, 'j5');
        const m = mailJ5(l, view, links);
        if (!(await sendMail(env, l.email, m.subject, m.text, MAIL_LAMINE, unsubHeaders(links)))) continue;
      }
      await env.DB.prepare('UPDATE leads SET stage=2 WHERE id=?').bind(l.id).run();
    }
  }
}

async function listLeads(env) {
  const rows = await env.DB.prepare(
    `SELECT l.id, l.created_at, l.prenom, l.email, l.whatsapp, l.profile, l.scores, l.source, l.stage, l.unsub,
       EXISTS (SELECT 1 FROM orders o WHERE o.email=l.email AND o.slug='esprit-aligne' AND o.status='paid') AS bought
     FROM leads l ORDER BY l.created_at DESC LIMIT 500`
  ).all();
  return json(rows.results || []);
}

// ───────────────────────── test « Quel est ton piège à table ? » ─────────────────────────
// Une fiche par adresse e-mail. Cinq e-mails : tout de suite, puis J+1, J+3, J+5, J+7. Arrêt après un achat ou une désinscription.
function piegeLinks(origin, lead, step) {
  return { book: `${origin}${PG_BOOK}?depuis=test-${step}`, stop: `${origin}/api/piege/stop?t=${lead.token}` };
}

async function piegeSubmit(req, env, ctx, url) {
  const ip = clientIp(req);
  if (!(await rateOk(env, 'piege:' + ip, 8, 3600))) return err(429, 'too_many');
  const b = await readJson(req, 8 * 1024);
  const prenom = String(b.prenom || '').replace(/[<>"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  const email = String(b.email || '').trim().toLowerCase();
  const wa = String(b.whatsapp || '').replace(/[^\d+]/g, '').slice(0, 16);
  if (!prenom) return err(400, 'prenom');
  if (!EMAIL_RE.test(email) || email.length > 160) return err(400, 'email');
  const answers = b.answers && typeof b.answers === 'object' ? b.answers : {};
  const r = scorePiege(answers);
  if (!r) return err(400, 'answers');
  const source = String(b.source || '').replace(/[^a-z0-9 _-]/gi, '').slice(0, 60);
  const t = now();
  const ans = JSON.stringify(answers);
  const old = await env.DB.prepare('SELECT id, token FROM leads_piege WHERE email=?').bind(email).first();
  const token = old ? old.token : randHex(16);
  // Refaire le test met à jour le résultat sans relancer la série d'e-mails.
  if (old) {
    await env.DB.prepare('UPDATE leads_piege SET prenom=?, whatsapp=?, answers=?, piege=?, second=?, goal=?, updated_at=? WHERE id=?')
      .bind(prenom, wa, ans, r.piege, r.second, r.goal, t, old.id).run();
  } else {
    await env.DB.prepare('INSERT INTO leads_piege (created_at, updated_at, prenom, email, whatsapp, answers, piege, second, goal, source, token, stage, unsub) VALUES (?,?,?,?,?,?,?,?,?,?,?,0,0)')
      .bind(t, t, prenom, email, wa, ans, r.piege, r.second, r.goal, source, token).run();
  }
  const lead = { prenom, email, token };
  if (!old) {
    const links = piegeLinks(url.origin, lead, 'j0');
    const m = PG_MAILS[0](lead, r, links);
    ctx.waitUntil(sendMail(env, email, m.subject, m.text, MAIL_BOUTIQUE, unsubHeaders(links)).catch(() => {}));
  }
  if (env.META_CAPI_TOKEN) {
    const ud = { em: [await sha256hex(email)], client_ip_address: ip, client_user_agent: req.headers.get('User-Agent') || '' };
    if (wa.replace(/\D/g, '').length >= 8) {
      let ph = wa.replace(/\D/g, '');
      if (ph.length === 10) ph = '225' + ph;
      ud.ph = [await sha256hex(ph)];
    }
    ud.fn = [await sha256hex(prenom.toLowerCase())];
    if (typeof b.fbp === 'string' && b.fbp.length < 200) ud.fbp = b.fbp;
    if (typeof b.fbc === 'string' && b.fbc.length < 400) ud.fbc = b.fbc;
    ctx.waitUntil(sendToMeta(env, [{
      event_name: 'Lead', event_time: t, event_id: String(b.event_id || 'lead_' + token).slice(0, 100), action_source: 'website',
      event_source_url: `${url.origin}/test-minceur`, user_data: ud, custom_data: { content_name: 'Test piège à table', content_category: r.piege },
    }]).then(async (x) => { if (!x.ok) console.error('capi lead', x.status, await x.text()); }).catch(() => {}));
  }
  return json({ ok: true, view: piegeView(r) });
}

async function piegeStop(req, env, url) {
  let t = url.searchParams.get('t') || '';
  if (req.method === 'POST' && !t) {
    const m = (await req.text()).slice(0, 2000).match(/[0-9a-f]{32}/);
    t = m ? m[0] : '';
  }
  if (!/^[0-9a-f]{32}$/.test(t)) return htmlMsg('Lien invalide', 'Ce lien de désinscription n’est pas valide.');
  if (req.method === 'POST') {
    await env.DB.prepare('UPDATE leads_piege SET unsub=1 WHERE token=?').bind(t).run();
    return htmlMsg('C’est fait', 'Vous ne recevrez plus nos e-mails.');
  }
  return htmlMsg('Ne plus recevoir nos e-mails',
    '<form method="post" action="/api/piege/stop?t=' + t + '"><p>Un clic, et vous ne recevrez plus aucun e-mail de Dilam B\'.</p>' +
    '<button class="btn btn-primary" type="submit">Me désinscrire</button></form>', true);
}

// Toutes les heures, de 7 h à 20 h (heure d'Abidjan) : l'e-mail suivant de chaque fiche arrivée à échéance.
async function piegeFollowUps(env) {
  const t = now();
  const due = await env.DB.prepare(
    `SELECT * FROM leads_piege WHERE unsub=0 AND stage < ? ORDER BY created_at LIMIT 200`
  ).bind(PG_MAILS.length - 1).all();
  for (const l of due.results || []) {
    const next = l.stage + 1;
    if (t < l.created_at + PG_DAYS[next] * 86400) continue;
    const bought = await env.DB.prepare('SELECT 1 FROM orders WHERE email=? AND slug=? AND status=\'paid\' LIMIT 1').bind(l.email, PG_SLUG).first();
    if (bought) { await env.DB.prepare('UPDATE leads_piege SET stage=? WHERE id=?').bind(PG_MAILS.length - 1, l.id).run(); continue; }
    let answers = {};
    try { answers = JSON.parse(l.answers || '{}'); } catch {}
    const r = scorePiege(answers) || { piege: l.piege, second: l.second, goal: l.goal };
    const links = piegeLinks(SITE, l, 'j' + PG_DAYS[next]);
    const m = PG_MAILS[next](l, r, links);
    if (await sendMail(env, l.email, m.subject, m.text, MAIL_BOUTIQUE, unsubHeaders(links))) {
      await env.DB.prepare('UPDATE leads_piege SET stage=? WHERE id=?').bind(next, l.id).run();
    }
  }
}

// Chaque soir à 20 h : le bilan du jour pour Lamine.
async function piegeDaily(env) {
  if (!env.ADMIN_EMAIL) return;
  const t = now();
  const day = await env.DB.prepare('SELECT piege, COUNT(*) n FROM leads_piege WHERE created_at > ? GROUP BY piege').bind(t - 86400).all();
  const rows = day.results || [];
  const total = rows.reduce((a, x) => a + x.n, 0);
  const all = await env.DB.prepare(
    `SELECT COUNT(*) n, SUM(EXISTS (SELECT 1 FROM orders o WHERE o.email=l.email AND o.slug=? AND o.status='paid')) b FROM leads_piege l`
  ).bind(PG_SLUG).first();
  if (!total) return; // pas de test aujourd'hui : pas d'e-mail
  const lines = [
    `Tests faits ces dernières 24 heures : ${total}`,
    ...rows.map((x) => `- ${PIEGES[x.piege] ? PIEGES[x.piege].nom : x.piege} : ${x.n}`),
    '',
    `Depuis le début : ${all.n || 0} tests, dont ${all.b || 0} personnes qui ont acheté le guide.`,
  ];
  await sendMail(env, env.ADMIN_EMAIL, `Test minceur : ${total} test${total > 1 ? 's' : ''} aujourd'hui`, lines.join('\n'));
}

// ───────────────────────── paiements abandonnés ─────────────────────────
// Une commande restée « en attente » reçoit deux relances au plus : une heure après (reminded=1),
// puis le lendemain (reminded=2). Rien n'est envoyé si la même personne a acheté ce livre entre-temps.
async function abandonedReminders(env) {
  const t = now();
  const wa = await waNumberOf(env);
  const waves = [
    { from: t - 24 * 3600, to: t - 3600, before: 0, after: 1, mail: mailAbandoned },
    { from: t - 48 * 3600, to: t - 20 * 3600, before: 1, after: 2, mail: mailAbandoned2 },
  ];
  for (const w of waves) {
    const rows = await env.DB.prepare(
      "SELECT reference, slug, email, amount, json_extract(meta,'$.ps') ps, json_extract(meta,'$.why') why, json_extract(meta,'$.ua') ua FROM orders WHERE status='pending' AND reminded=? AND created_at BETWEEN ? AND ? ORDER BY created_at LIMIT 50"
    ).bind(w.before, w.from, w.to).all();
    const done = new Set();
    for (const o of rows.results || []) {
      const key = o.email + '|' + o.slug;
      await env.DB.prepare('UPDATE orders SET reminded=? WHERE reference=?').bind(w.after, o.reference).run();
      if (done.has(key)) continue;
      done.add(key);
      // Une autre tentative du même livre a déjà été relancée à cette étape : pas de doublon.
      const twin = await env.DB.prepare("SELECT 1 FROM orders WHERE email=? AND slug=? AND reminded>=? AND reference<>? AND created_at>? LIMIT 1")
        .bind(o.email, o.slug, w.after, o.reference, t - 3 * 86400).first();
      if (twin) continue;
      const e = await getEbook(env, o.slug);
      if (!e || e.hidden || e.active === false) continue;
      const bought = await env.DB.prepare("SELECT 1 FROM orders WHERE email=? AND slug=? AND status='paid' LIMIT 1").bind(o.email, o.slug).first();
      if (bought) continue;
      // Lien propre, sans paramètre de suivi : un lien court et lisible inspire plus confiance.
      const link = /^[a-z0-9-]{2,30}$/.test(String(e.court || '')) ? `${SITE}/${e.court}` : productUrl(SITE, o.slug, e);
      const m = w.mail(e, link, `https://wa.me/${wa}`, o.amount, { fail: payFail(o.ps, o.why), dev: deviceOf(o.ua), ref: o.reference });
      await sendMail(env, o.email, m.subject, m.text, MAIL_BOUTIQUE);
    }
  }
}
// Relances des paiements non aboutis : au vous, signées par la conseillère de la boutique, envoyées au nom de Dilam B'.
function navOf(dev) { return dev === 'ios' ? 'Safari' : dev === 'android' ? 'Chrome' : 'Chrome (Android) ou Safari (iPhone)'; }
// Ce qui prouve que le message vient bien de nous : référence, montant, plateforme de paiement, jamais de code demandé.
// Adresse courte à taper soi-même (champ « court » du produit, redirection dans site/_redirects) : sans elle, la phrase est retirée.
function mailConfiance(e) {
  const court = /^[a-z0-9-]{2,30}$/.test(String((e && e.court) || '')) ? e.court : '';
  return "Le paiement se fait sur la page sécurisée de Paystack, notre plateforme de paiement. Nous ne vous demanderons jamais votre code secret Mobile Money, ni par message ni par téléphone." +
    (court ? ` Si vous préférez ne pas ouvrir de lien, tapez simplement dilamboutique.com/${court} dans votre navigateur.` : '');
}
const MAIL_SIGNE = "Bien cordialement,\nJessica\nDilam B'";
function mailAbandoned(e, link, wa, amount, info) {
  info = info || {};
  const prix = fcfa(amount || e.price);
  const [cause, action, apres] = info.fail === 'solde' ? [
    "mais votre opérateur n'a pas pu valider le paiement : le solde était insuffisant.",
    'Vous pouvez le finaliser après avoir rechargé votre compte, ou avec un autre moyen : Wave, Orange Money, MTN ou votre carte :',
    '',
  ] : info.fail === 'code' ? [
    "mais le code Orange Money saisi n'a pas été accepté.",
    "Pour payer avec Orange Money, composez d'abord #144*82# pour obtenir un code de paiement temporaire, puis saisissez-le sur la page de paiement : votre code secret habituel ne fonctionne pas à cette étape. Vous pouvez aussi payer avec Wave, MTN ou votre carte :",
    '',
  ] : info.fail === 'refuse' ? [
    "mais votre opérateur n'a pas validé le paiement.",
    'Vous pouvez réessayer avec le même moyen ou un autre : Wave, Orange Money, MTN ou votre carte :',
    `Avec Orange Money ou MTN, vérifiez que votre solde couvre ${prix} avant de valider.`,
  ] : [
    "mais le paiement n'a pas abouti. Cela arrive souvent : un réseau qui coupe, Wave qui ne s'ouvre pas, une fenêtre fermée trop tôt.",
    `Pour le finaliser, ouvrez notre page dans ${navOf(info.dev)}, puis choisissez Wave, Orange Money, MTN ou votre carte :`,
    `Avec Orange Money ou MTN, vérifiez que votre solde couvre ${prix} avant de valider.`,
  ];
  const text = [
    'Bonjour,',
    frTypo("Je suis Jessica, conseillère de la boutique en ligne Dilam B' (dilamboutique.com)."),
    frTypo(`Vous avez commencé l'achat de « ${e.title} » (${prix}), ${cause}`) + (info.ref ? '\n' + frTypo('Référence de votre commande : ') + info.ref : ''),
    frTypo(action) + '\n' + link,
    apres ? frTypo(apres) : '',
    frTypo(mailConfiance(e)),
    frTypo('Pour toute question, écrivez-moi sur WhatsApp :') + ' ' + wa,
    frTypo(MAIL_SIGNE),
  ].filter(Boolean).join('\n\n');
  return { subject: frTypo("Votre paiement n'a pas abouti"), text };
}
function mailAbandoned2(e, link, wa, amount, info) {
  info = info || {};
  const rc = String(e.relance_contenu || '').trim();
  const text = [
    'Bonjour,',
    frTypo(`Je reviens vers vous au sujet de « ${e.title} » (${fcfa(amount || e.price)}), dont le paiement n'a pas abouti.`) + (info.ref ? '\n' + frTypo('Référence de votre commande : ') + info.ref : ''),
    frTypo((rc ? `Pour vous aider à décider : ${rc} ` : '') + `Vous payez une seule fois ${fcfa(e.price)}, sans abonnement, et le fichier arrive par e-mail dès la confirmation du paiement.`),
    frTypo('Le lien reste disponible :') + '\n' + link,
    frTypo(mailConfiance(e)),
    frTypo("Une question avant d'acheter ? Écrivez-moi sur WhatsApp, je vous réponds :") + ' ' + wa,
    frTypo(MAIL_SIGNE),
  ].join('\n\n');
  return { subject: frTypo(`« ${e.title} » vous attend toujours`), text };
}

// ───────────────────────── suivi des acheteurs ─────────────────────────
// Sept jours puis trente jours après l'achat, un message pour savoir où en est la personne.
// Seulement pour les achats faits après la mise en place de ce suivi (pas de message surprise aux anciens clients).
const FOLLOW_FROM = 1796976000; // 11 décembre 2026
async function buyerFollowUps(env) {
  const t = now();
  const wa = await waNumberOf(env);
  const steps = [
    { flag: '$.f7', days: 7, mail: mailBuyer7 },
    { flag: '$.f30', days: 30, mail: mailBuyer30 },
  ];
  for (const st of steps) {
    const rows = await env.DB.prepare(
      `SELECT reference, slug, email FROM orders WHERE status='paid' AND paid_at>=?1 AND paid_at BETWEEN ?2 AND ?3
       AND json_extract(meta,'${st.flag}') IS NULL AND slug NOT LIKE 'test-%' ORDER BY paid_at LIMIT 50`
    ).bind(FOLLOW_FROM, t - (st.days + 3) * 86400, t - st.days * 86400).all();
    const done = new Set();
    for (const o of rows.results || []) {
      await env.DB.prepare(`UPDATE orders SET meta=json_set(meta,'${st.flag}',?1) WHERE reference=?2`).bind(t, o.reference).run();
      const key = o.email + '|' + o.slug;
      if (done.has(key)) continue;
      done.add(key);
      const e = await getEbook(env, o.slug);
      if (!e) continue;
      const m = st.mail(e, wa);
      await sendMail(env, o.email, m.subject, m.text, MAIL_BOUTIQUE);
    }
  }
}
// Vente payée mais pas téléchargée une heure après (e-mail de livraison bloqué ou perdu) : alerte à Lamine,
// avec le message WhatsApp déjà écrit pour envoyer l'accès au client. Une seule alerte par commande.
async function undownloadedAlerts(env) {
  const t = now();
  const rows = await env.DB.prepare(
    `SELECT reference, slug, email, amount, paid_at, phone FROM orders WHERE status='paid' AND dl='{}' AND paid_at BETWEEN ?1 AND ?2
     AND json_extract(meta,'$.alerte') IS NULL AND slug NOT LIKE 'test-%' ORDER BY paid_at LIMIT 20`
  ).bind(t - (DL_HOURS - 1) * 3600, t - 3600).all();
  const hm = (x) => new Date(x * 1000).toISOString().slice(11, 16).replace(':', ' h ');
  for (const o of rows.results || []) {
    await env.DB.prepare("UPDATE orders SET meta=json_set(meta,'$.alerte',?1) WHERE reference=?2").bind(t, o.reference).run();
    const e = await getEbook(env, o.slug);
    const titre = e ? e.title : o.slug;
    const fin = o.paid_at + DL_HOURS * 3600;
    const msg = frTypo(`Bonjour,\n\nJe suis Jessica, de la boutique Dilam B'. Merci pour votre achat de « ${titre} » (référence : ${o.reference}).\n\n`) +
      frTypo('Votre messagerie a sans doute retenu notre e-mail. Voici votre accès direct :') + `\n${SITE}/merci?reference=${o.reference}\n\n` +
      frTypo("Touchez « Télécharger mes fichiers », puis enregistrez le PDF dans votre téléphone. Pensez à le faire dès aujourd'hui.\n\nSi le téléchargement ne fonctionne pas, répondez à ce message et je vous envoie le fichier directement ici.\n\nBien cordialement,\nJessica\nDilam B'");
    const text = [
      `${titre}, ${fcfa(o.amount)}, payé à ${hm(o.paid_at)}.`,
      `Acheteur : ${o.email}${o.phone ? ', WhatsApp +' + o.phone : ''}\nRéférence : ${o.reference}`,
      "Le fichier n'a pas encore été téléchargé : l'e-mail de livraison a peut-être été bloqué ou n'a pas été vu.",
      o.phone ? `Envoie-lui l'accès sur WhatsApp, le message est déjà écrit :\n${waText(o.phone, msg)}` : "Pas de numéro WhatsApp : réponds-lui par e-mail avec le lien d'accès ci-dessous.",
      `Lien d'accès : ${SITE}/merci?reference=${o.reference}\nValable jusqu'à ${dayOf(fin) === dayOf(t) ? "aujourd'hui" : 'demain'}, ${hm(fin)}. Après, envoie-lui le PDF directement.`,
    ].join('\n\n');
    await sendMail(env, env.ADMIN_EMAIL, frTypo(`Vente non téléchargée : ${titre}`), text, MAIL_LAMINE);
  }
}
function waText(wa, txt) { return `https://wa.me/${wa}?text=${encodeURIComponent(txt)}`; }
function mailBuyer7(e, wa) {
  const text = [
    'Bonjour,',
    frTypo(`Il y a une semaine, vous avez reçu « ${e.title} ». Avez-vous pu commencer ?`),
    frTypo("Si quelque chose vous bloque, un passage pas clair, une question, ou simplement le temps, dites-le-nous en un message sur WhatsApp. Nous lisons tout et nous vous répondons :"),
    waText(wa, frTypo(`Bonjour, à propos de « ${e.title} » : `)),
    frTypo("Vous avez égaré vos fichiers ? Écrivez-nous aussi, avec l'adresse e-mail utilisée pour l'achat, et nous vous les renvoyons."),
    "Dilam B'",
  ].join('\n\n');
  return { subject: frTypo('Avez-vous pu commencer ?'), text };
}
function mailBuyer30(e, wa) {
  const text = [
    'Bonjour,',
    frTypo(`Cela fait un mois que vous avez « ${e.title} ». Où en êtes-vous aujourd'hui ?`),
    frTypo("Même un petit progrès compte. Racontez-le-nous en quelques mots sur WhatsApp : votre retour nous aide à améliorer nos livres pour les prochains lecteurs."),
    frTypo("Et si vous avez décroché, dites-le aussi, sans gêne. Nous chercherons ensemble par où reprendre :"),
    waText(wa, frTypo(`Bonjour, un mois après « ${e.title} » : `)),
    "Dilam B'",
  ].join('\n\n');
  return { subject: frTypo('Un mois après, où en êtes-vous ?'), text };
}

// ───────────────────────── routeur ─────────────────────────
async function api(req, env, ctx, url) {
  const p = url.pathname;
  const m = req.method;

  // Toute écriture doit venir du site lui-même (protection CSRF) :
  // en-tête personnalisé obligatoire + origine identique si le navigateur l'annonce.
  // Le webhook vient des serveurs de Paystack : il est authentifié par sa signature, pas par l'origine.
  if (p === '/api/paystack/webhook' && m === 'POST') return paystackWebhook(req, env, ctx);
  // Désinscription : le jeton secret du lien suffit (aussi utilisé par le bouton « Se désabonner » de Gmail).
  if (p === '/api/quiz/stop') return quizStop(req, env, url);
  if (p === '/api/piege/stop') return piegeStop(req, env, url);

  if (m !== 'GET' && m !== 'HEAD') {
    if (req.headers.get('X-Dilam') !== '1') return err(403, 'forbidden');
    const origin = req.headers.get('Origin');
    if (origin && origin !== url.origin) return err(403, 'bad_origin');
  }

  if (p === '/api/auth/request' && m === 'POST') return authRequest(req, env);
  if (p === '/api/auth/verify' && m === 'POST') return authVerify(req, env);
  if (p === '/api/auth/logout' && m === 'POST') return authLogout(req, env);
  if (p === '/api/auth/pin' && m === 'POST') return authPin(req, env);
  if (p === '/api/auth/forget' && m === 'POST') return authForget(req, env);
  if (p === '/api/auth/me' && m === 'GET') return json({ admin: await isAdmin(req, env), pin: !!env.ADMIN_PIN, device: !!env.ADMIN_PIN && !!(await getDevice(req, env)) });

  if (p === '/api/stats/hit' && m === 'POST') return statsHit(req, env);
  if (p === '/api/hit' && m === 'POST') return hit(req, env);
  if (p === '/api/capi' && m === 'POST') return capiPublic(req, env, ctx);
  if (p === '/api/checkout' && m === 'POST') return checkout(req, env);
  if (p === '/api/order' && m === 'GET') return orderStatus(req, env, ctx, url);
  if (p === '/api/gift' && m === 'GET') return giftOffer(req, env, url);
  if (p === '/api/quiz/etape' && m === 'POST') return etapeTest(req, env);
  if (p === '/api/quiz' && m === 'GET' && url.searchParams.get('v') === '2') return json(questionsLiens());
  if (p === '/api/quiz' && m === 'GET') return json({ questions: QUESTIONS.map((q) => ({ id: q.id, t: frTypo(q.t) })), scale: SCALE.map(frTypo) });
  if (p === '/api/quiz' && m === 'POST') return quizSubmit(req, env, ctx, url);
  if (p === '/api/piege' && m === 'GET') return json({ questions: piegeQuestions() });
  if (p === '/api/piege' && m === 'POST') return piegeSubmit(req, env, ctx, url);

  const dbm = p.match(/^\/api\/db\/([a-z_]+)(?:\/([^/]+))?$/);
  if (dbm) {
    let id = null;
    if (dbm[2] !== undefined) {
      try { id = decodeURIComponent(dbm[2]); } catch { return err(400, 'bad_id'); }
    }
    const needAdmin = m !== 'GET' || !PUBLIC_READ.has(dbm[1]);
    const admin = needAdmin ? await isAdmin(req, env) : false;
    return dbRoute(req, env, dbm[1], id, admin);
  }

  if (p.startsWith('/api/admin/')) {
    if (!(await isAdmin(req, env))) return err(401, 'auth');
    if (p === '/api/admin/upload' && m === 'POST') return uploadImage(req, env);
    if (p === '/api/admin/video' && m === 'POST') return uploadVideo(req, env);
    if (p === '/api/admin/video' && m === 'DELETE') return deleteVideo(env, url);
    if (p === '/api/admin/capi' && m === 'POST') return capiAdmin(req, env);
    if (p === '/api/admin/migrate' && m === 'POST') return migrate(req, env);
    if (p === '/api/admin/pdf' && m === 'POST') return uploadPdf(req, env, url);
    if (p === '/api/admin/pdf' && m === 'GET') return listPdf(env, url);
    if (p === '/api/admin/pdf/file' && m === 'GET') return pdfFile(env, url);
    if (p === '/api/admin/orders' && m === 'GET') return listOrders(env);
    if (p === '/api/admin/stats' && m === 'GET') return adminStats(env, url);
    if (p === '/api/admin/leads' && m === 'GET') return listLeads(env);
    if (p === '/api/admin/ebook-html' && m === 'POST') return uploadHtml(req, env, url);
    if (p === '/api/admin/ebook-html' && m === 'GET') return htmlInfo(env, url);
    if (p === '/api/admin/gift' && m === 'POST') return createGift(req, env, url);
    if (p === '/api/admin/gift-relance' && m === 'POST') return giftRelance(req, env);
    if (p === '/api/admin/push/key' && m === 'GET') return json({ key: (await vapidKeys(env)).pub, abonnes: await countSubscriptions(env) });
    if (p === '/api/admin/push/subscribe' && m === 'POST') {
      const b = await readJson(req, 4000);
      return (await saveSubscription(env, b && b.subscription)) ? json({ ok: true, abonnes: await countSubscriptions(env) }) : err(400, 'abonnement_invalide');
    }
    if (p === '/api/admin/push/unsubscribe' && m === 'POST') {
      const b = await readJson(req, 4000);
      if (b && typeof b.endpoint === 'string') await removeSubscription(env, b.endpoint);
      return json({ ok: true, abonnes: await countSubscriptions(env) });
    }
    if (p === '/api/admin/push/test' && m === 'POST') {
      const r = await pushAll(env, { t: 'Nouvelle vente', b: 'Test : les notifications fonctionnent.', tag: 'test-' + Date.now() }, 'mailto:' + (env.ADMIN_EMAIL || 'contact@dilamboutique.com'));
      return json({ ok: r.sent > 0, ...r });
    }
  }
  return err(404, 'not_found');
}

export default {
  // Toutes les heures : relance des paiements abandonnés. À 18 h (heure d'Abidjan) : relances du test d'alignement.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(recheckPending(env, ctx).catch((e) => console.error('verification paiements', e))
      .then(() => abandonedReminders(env)).catch((e) => console.error('relances paiement', e)));
    ctx.waitUntil(undownloadedAlerts(env).catch((e) => console.error('ventes non téléchargées', e)));
    const hr = new Date(event.scheduledTime || Date.now()).getUTCHours();
    if (hr >= 7 && hr <= 20) ctx.waitUntil(piegeFollowUps(env).catch((e) => console.error('relances test minceur', e)));
    if (hr >= 9 && hr <= 20) ctx.waitUntil(giftFollowUps(env).catch((e) => console.error('relances cadeau', e)));
    if (hr === 20) ctx.waitUntil(piegeDaily(env).catch((e) => console.error('bilan test minceur', e)));
    if (new Date(event.scheduledTime || Date.now()).getUTCHours() === 18) {
      ctx.waitUntil(quizFollowUps(env));
      ctx.waitUntil(liensFollowUps(env).catch((e) => console.error('relances trois liens', e)));
      ctx.waitUntil(buyerFollowUps(env).catch((e) => console.error('suivi acheteurs', e)));
    }
  },
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    // Une seule adresse pour Google : l'adresse technique (workers.dev) ou www renvoient vers dilamboutique.com.
    // L'API reste servie partout (webhook Paystack, appels déjà en cours).
    if (url.hostname !== new URL(SITE).hostname && !/^(127\.0\.0\.1|localhost)$/.test(url.hostname) && !url.pathname.startsWith('/api/')) {
      return Response.redirect(SITE + url.pathname + url.search, 301);
    }
    let res;
    try {
      if (url.pathname.startsWith('/api/')) {
        cleanup(env, ctx);
        res = await api(req, env, ctx, url);
      } else if (url.pathname.startsWith('/media/')) {
        res = await serveMedia(req, url.pathname, env);
      } else if (url.pathname.startsWith('/telecharger/')) {
        res = await download(req, env, ctx, url);
      } else if (url.pathname.startsWith('/cadeau/')) {
        res = await giftRoute(req, env, ctx, url);
      } else if (/^\/ebook\/[a-z0-9-]{1,80}\/?$/.test(url.pathname)) {
        res = await ebookPage(req, env, url);
      } else if (url.pathname === '/' && url.searchParams.get('pdf')) {
        res = await pdfPage(req, env, url);
      } else if (url.pathname === '/' && url.searchParams.get('livre')) {
        res = await bookPage(req, env, url);
      } else if (url.pathname === '/') {
        res = await homePage(req, env, url);
      } else if (url.pathname === '/sitemap.xml') {
        res = await sitemap(env, url);
      } else {
        res = await env.ASSETS.fetch(req);
      }
    } catch (e) {
      if (e && e.status) res = err(e.status, e.message);
      else {
        console.error(e && e.stack ? e.stack : e);
        res = err(500, 'server');
      }
    }
    return withSecurityHeaders(res, req);
  },
};
