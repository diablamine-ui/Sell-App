// Notifications sur le téléphone du propriétaire (Web Push : VAPID + chiffrement RFC 8291).
// Aucune dépendance : tout passe par WebCrypto, disponible dans un Worker.
// Les abonnements et la clé VAPID sont dans la table docs, collections « push_subs » et « push_keys »,
// absentes de la liste COLLECTIONS : l'API publique ne peut donc ni les lire ni les écrire.

const enc = new TextEncoder();

export function b64u(buf) {
  const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}
function cat(...parts) {
  const n = parts.reduce((t, p) => t + p.length, 0);
  const o = new Uint8Array(n);
  let i = 0;
  for (const p of parts) { o.set(p, i); i += p.length; }
  return o;
}
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

// Corps chiffré « aes128gcm » (RFC 8188 / 8291) pour un abonnement {keys:{p256dh, auth}}.
// Les paramètres `fixed` ne servent qu'aux tests (clé éphémère et sel connus).
export async function encryptPayload(sub, text, fixed) {
  const uaPub = unb64u(sub.keys.p256dh);
  const auth = unb64u(sub.keys.auth);
  const eph = fixed ? fixed.eph : await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, secret, cat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = fixed ? fixed.salt : crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const plain = cat(enc.encode(text), new Uint8Array([2])); // 0x02 : dernier (et seul) enregistrement
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, plain));
  const head = new Uint8Array(21);
  head.set(salt, 0);
  new DataView(head.buffer).setUint32(16, 4096, false);
  head[20] = asPub.length;
  return cat(head, asPub, ct);
}

// Clé VAPID : créée une seule fois, gardée dans la base.
export async function vapidKeys(env) {
  const row = await env.DB.prepare("SELECT data FROM docs WHERE col='push_keys' AND id='vapid'").first();
  if (row) {
    try {
      const j = JSON.parse(row.data);
      if (j && j.jwk && j.pub) return j;
    } catch {}
  }
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  const pub = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)));
  const j = { jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }, pub };
  // Deux appels en même temps : le premier enregistré gagne, l'autre relit sa clé.
  await env.DB.prepare("INSERT OR IGNORE INTO docs(col,id,data,updated_at) VALUES('push_keys','vapid',?1,?2)")
    .bind(JSON.stringify(j), Math.floor(Date.now() / 1000)).run();
  const again = await env.DB.prepare("SELECT data FROM docs WHERE col='push_keys' AND id='vapid'").first();
  return again ? JSON.parse(again.data) : j;
}

export async function vapidHeader(keys, endpoint, subject) {
  const aud = new URL(endpoint).origin;
  const h = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const c = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const k = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(h + '.' + c)));
  return `vapid t=${h}.${c}.${b64u(sig)}, k=${keys.pub}`;
}

async function subId(endpoint) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(endpoint)));
  return Array.from(d.slice(0, 16)).map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function saveSubscription(env, sub) {
  if (!sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint) || sub.endpoint.length > 600) return false;
  if (!sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string') return false;
  if (unb64u(sub.keys.p256dh).length !== 65 || unb64u(sub.keys.auth).length < 16) return false;
  const data = JSON.stringify({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
  await env.DB.prepare("INSERT INTO docs(col,id,data,updated_at) VALUES('push_subs',?1,?2,?3) ON CONFLICT(col,id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at")
    .bind(await subId(sub.endpoint), data, Math.floor(Date.now() / 1000)).run();
  return true;
}
export async function removeSubscription(env, endpoint) {
  await env.DB.prepare("DELETE FROM docs WHERE col='push_subs' AND id=?1").bind(await subId(String(endpoint))).run();
}
export async function countSubscriptions(env) {
  const r = await env.DB.prepare("SELECT COUNT(*) n FROM docs WHERE col='push_subs'").first();
  return r ? r.n : 0;
}

// Envoie un message à tous les téléphones abonnés. Retourne {sent, failed, gone}.
export async function pushAll(env, message, subject) {
  const { results } = await env.DB.prepare("SELECT id,data FROM docs WHERE col='push_subs'").all();
  const keys = await vapidKeys(env);
  const out = { sent: 0, failed: 0, gone: 0 };
  const text = JSON.stringify(message);
  await Promise.all(results.map(async (r) => {
    let sub;
    try { sub = JSON.parse(r.data); } catch { return; }
    try {
      const body = await encryptPayload(sub, text);
      const res = await fetch(sub.endpoint, {
        method: 'POST',
        headers: {
          Authorization: await vapidHeader(keys, sub.endpoint, subject),
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: '86400',
          Urgency: 'high',
        },
        body,
      });
      if (res.status === 404 || res.status === 410) {
        out.gone++;
        await env.DB.prepare("DELETE FROM docs WHERE col='push_subs' AND id=?1").bind(r.id).run();
      } else if (res.ok) out.sent++;
      else {
        out.failed++;
        console.error('push refusé', res.status, (await res.text().catch(() => '')).slice(0, 120));
      }
    } catch (e) {
      out.failed++;
      console.error('push échec', e && e.message);
    }
  }));
  return out;
}
