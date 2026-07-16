// ===================================================================
//  JDownloader (MyJDownloader Cloud) — Dominion adapter.js
//  Talks to https://api.jdownloader.org exactly like the MyJDownloader
//  browser extension: SHA-256 secrets, HMAC-signed GETs, AES-128-CBC
//  encrypted device calls. All crypto is implemented in pure JS because
//  the sandbox has no WebCrypto / Buffer / btoa / TextEncoder.
//
//  Sandbox globals used: fetch, JSON, Math, Date, URL, URLSearchParams,
//  console, encode/decodeURIComponent. Nothing else.
//
//  Exports: fetchStats, testConnection, executeAction, checkNotifications.
// ===================================================================

// ------------------------- crypto core -----------------------------
function utf8Bytes(str) {
  const out = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c >= 0xd800 && c <= 0xdbff) {
      const c2 = str.charCodeAt(++i);
      c = 0x10000 + ((c & 0x3ff) << 10) + (c2 & 0x3ff);
      out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return new Uint8Array(out);
}
function utf8Decode(bytes) {
  let out = '', i = 0;
  while (i < bytes.length) {
    let c = bytes[i++];
    if (c < 0x80) out += String.fromCharCode(c);
    else if (c >= 0xc0 && c < 0xe0) out += String.fromCharCode(((c & 0x1f) << 6) | (bytes[i++] & 0x3f));
    else if (c >= 0xe0 && c < 0xf0) out += String.fromCharCode(((c & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
    else {
      let cp = ((c & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}
function bytesToHex(b) { let s = ''; for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0'); return s; }
function hexToBytes(hex) { const o = new Uint8Array(hex.length / 2); for (let i = 0; i < o.length; i++) o[i] = parseInt(hex.substr(i * 2, 2), 16); return o; }
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function bytesToB64(bytes) {
  let out = '', i;
  for (i = 0; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  const rem = bytes.length - i;
  if (rem === 1) { const n = bytes[i] << 16; out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + '=='; }
  else if (rem === 2) { const n = (bytes[i] << 16) | (bytes[i + 1] << 8); out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + '='; }
  return out;
}
function b64ToBytes(b64) {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const len = clean.length, outLen = (len * 6) >> 3, out = new Uint8Array(outLen);
  let o = 0, n = 0, bits = 0;
  for (let i = 0; i < len; i++) {
    n = (n << 6) | B64.indexOf(clean[i]); bits += 6;
    if (bits >= 8) { bits -= 8; if (o < outLen) out[o++] = (n >> bits) & 0xff; }
  }
  return out;
}
const K256 = new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
function sha256(msg) {
  const h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const l = msg.length, withOne = l + 1, k = (56 - (withOne % 64) + 64) % 64, total = withOne + k + 8;
  const buf = new Uint8Array(total); buf.set(msg, 0); buf[l] = 0x80;
  const bitLen = l * 8, hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0;
  buf[total-8]=(hi>>>24)&0xff; buf[total-7]=(hi>>>16)&0xff; buf[total-6]=(hi>>>8)&0xff; buf[total-5]=hi&0xff;
  buf[total-4]=(lo>>>24)&0xff; buf[total-3]=(lo>>>16)&0xff; buf[total-2]=(lo>>>8)&0xff; buf[total-1]=lo&0xff;
  const w = new Uint32Array(64), rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = (buf[off+i*4]<<24)|(buf[off+i*4+1]<<16)|(buf[off+i*4+2]<<8)|(buf[off+i*4+3]);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i-15],7) ^ rotr(w[i-15],18) ^ (w[i-15] >>> 3);
      const s1 = rotr(w[i-2],17) ^ rotr(w[i-2],19) ^ (w[i-2] >>> 10);
      w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
    }
    let a=h[0],b=h[1],c=h[2],d=h[3],e=h[4],f=h[5],g=h[6],hh=h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e,6)^rotr(e,11)^rotr(e,25), ch = (e&f)^(~e&g);
      const t1 = (hh + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a,2)^rotr(a,13)^rotr(a,22), maj = (a&b)^(a&c)^(b&c);
      const t2 = (S0 + maj) >>> 0;
      hh=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
    }
    h[0]=(h[0]+a)>>>0;h[1]=(h[1]+b)>>>0;h[2]=(h[2]+c)>>>0;h[3]=(h[3]+d)>>>0;
    h[4]=(h[4]+e)>>>0;h[5]=(h[5]+f)>>>0;h[6]=(h[6]+g)>>>0;h[7]=(h[7]+hh)>>>0;
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) { out[i*4]=(h[i]>>>24)&0xff; out[i*4+1]=(h[i]>>>16)&0xff; out[i*4+2]=(h[i]>>>8)&0xff; out[i*4+3]=h[i]&0xff; }
  return out;
}
function hmacSha256Hex(keyBytes, messageStr) {
  const block = 64; let key = keyBytes; if (key.length > block) key = sha256(key);
  const kpad = new Uint8Array(block); kpad.set(key, 0);
  const ipad = new Uint8Array(block), opad = new Uint8Array(block);
  for (let i = 0; i < block; i++) { ipad[i] = kpad[i] ^ 0x36; opad[i] = kpad[i] ^ 0x5c; }
  const msg = utf8Bytes(messageStr);
  const inner = new Uint8Array(block + msg.length); inner.set(ipad, 0); inner.set(msg, block);
  const innerHash = sha256(inner);
  const outer = new Uint8Array(block + 32); outer.set(opad, 0); outer.set(innerHash, block);
  return bytesToHex(sha256(outer));
}
const SBOX = (function () {
  const s = new Uint8Array(256), inv = new Uint8Array(256); let p = 1, q = 1;
  do {
    p = p ^ (p << 1) ^ (p & 0x80 ? 0x11b : 0); p &= 0xff;
    q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 0xff; if (q & 0x80) q ^= 0x09; q &= 0xff;
    const x = q ^ (q << 1) ^ (q << 2) ^ (q << 3) ^ (q << 4);
    s[p] = ((x >> 8) ^ (x & 0xff) ^ 0x63) & 0xff;
  } while (p !== 1);
  s[0] = 0x63; for (let i = 0; i < 256; i++) inv[s[i]] = i; return { s, inv };
})();
const RCON = [0x01,0x02,0x04,0x08,0x10,0x20,0x40,0x80,0x1b,0x36];
function xtime(a) { return ((a << 1) ^ ((a & 0x80) ? 0x11b : 0)) & 0xff; }
function mul(a, b) { let r = 0; while (b) { if (b & 1) r ^= a; a = xtime(a); b >>= 1; } return r & 0xff; }
function keyExpansion128(key) {
  const Nk = 4, Nr = 10, w = new Array(4 * (Nr + 1));
  for (let i = 0; i < Nk; i++) w[i] = [key[4*i], key[4*i+1], key[4*i+2], key[4*i+3]];
  for (let i = Nk; i < 4 * (Nr + 1); i++) {
    let temp = w[i-1].slice();
    if (i % Nk === 0) { temp = [temp[1], temp[2], temp[3], temp[0]].map(b => SBOX.s[b]); temp[0] ^= RCON[(i/Nk)-1]; }
    w[i] = w[i-4].map((b, jj) => b ^ temp[jj]);
  }
  return w;
}
function encryptBlock(block, w) {
  const Nr = 10; let s = [[],[],[],[]];
  for (let i = 0; i < 16; i++) s[i % 4][Math.floor(i/4)] = block[i];
  const addKey = (round) => { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) s[r][c] ^= w[round*4 + c][r]; };
  addKey(0);
  for (let round = 1; round < Nr; round++) {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r][c] = SBOX.s[s[r][c]];
    for (let r = 1; r < 4; r++) s[r] = s[r].slice(r).concat(s[r].slice(0, r));
    for (let c = 0; c < 4; c++) {
      const a = [s[0][c], s[1][c], s[2][c], s[3][c]];
      s[0][c] = mul(a[0],2)^mul(a[1],3)^a[2]^a[3];
      s[1][c] = a[0]^mul(a[1],2)^mul(a[2],3)^a[3];
      s[2][c] = a[0]^a[1]^mul(a[2],2)^mul(a[3],3);
      s[3][c] = mul(a[0],3)^a[1]^a[2]^mul(a[3],2);
    }
    addKey(round);
  }
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r][c] = SBOX.s[s[r][c]];
  for (let r = 1; r < 4; r++) s[r] = s[r].slice(r).concat(s[r].slice(0, r));
  addKey(Nr);
  const out = new Uint8Array(16); for (let i = 0; i < 16; i++) out[i] = s[i % 4][Math.floor(i/4)]; return out;
}
function decryptBlock(block, w) {
  const Nr = 10; let s = [[],[],[],[]];
  for (let i = 0; i < 16; i++) s[i % 4][Math.floor(i/4)] = block[i];
  const addKey = (round) => { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) s[r][c] ^= w[round*4 + c][r]; };
  addKey(Nr);
  for (let round = Nr - 1; round >= 1; round--) {
    for (let r = 1; r < 4; r++) s[r] = s[r].slice(4 - r).concat(s[r].slice(0, 4 - r));
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r][c] = SBOX.inv[s[r][c]];
    addKey(round);
    for (let c = 0; c < 4; c++) {
      const a = [s[0][c], s[1][c], s[2][c], s[3][c]];
      s[0][c] = mul(a[0],14)^mul(a[1],11)^mul(a[2],13)^mul(a[3],9);
      s[1][c] = mul(a[0],9)^mul(a[1],14)^mul(a[2],11)^mul(a[3],13);
      s[2][c] = mul(a[0],13)^mul(a[1],9)^mul(a[2],14)^mul(a[3],11);
      s[3][c] = mul(a[0],11)^mul(a[1],13)^mul(a[2],9)^mul(a[3],14);
    }
  }
  for (let r = 1; r < 4; r++) s[r] = s[r].slice(4 - r).concat(s[r].slice(0, 4 - r));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r][c] = SBOX.inv[s[r][c]];
  addKey(0);
  const out = new Uint8Array(16); for (let i = 0; i < 16; i++) out[i] = s[i % 4][Math.floor(i/4)]; return out;
}
function aesCbcEncrypt(keyBytes, ivBytes, dataBytes) {
  const w = keyExpansion128(keyBytes), padLen = 16 - (dataBytes.length % 16);
  const padded = new Uint8Array(dataBytes.length + padLen); padded.set(dataBytes, 0);
  for (let i = dataBytes.length; i < padded.length; i++) padded[i] = padLen;
  const out = new Uint8Array(padded.length); let prev = ivBytes.slice(0, 16);
  for (let off = 0; off < padded.length; off += 16) {
    const blk = new Uint8Array(16); for (let i = 0; i < 16; i++) blk[i] = padded[off + i] ^ prev[i];
    const enc = encryptBlock(blk, w); out.set(enc, off); prev = enc;
  }
  return out;
}
function aesCbcDecrypt(keyBytes, ivBytes, dataBytes) {
  const w = keyExpansion128(keyBytes), out = new Uint8Array(dataBytes.length); let prev = ivBytes.slice(0, 16);
  for (let off = 0; off < dataBytes.length; off += 16) {
    const cblk = dataBytes.slice(off, off + 16), dec = decryptBlock(cblk, w);
    for (let i = 0; i < 16; i++) out[off + i] = dec[i] ^ prev[i]; prev = cblk;
  }
  const padLen = out[out.length - 1];
  if (padLen > 0 && padLen <= 16) return out.slice(0, out.length - padLen);
  return out;
}
function aesEncryptTokenB64(token, plaintextStr) { return bytesToB64(aesCbcEncrypt(token.slice(16, 32), token.slice(0, 16), utf8Bytes(plaintextStr))); }
function aesDecryptTokenFromB64(token, b64) { return utf8Decode(aesCbcDecrypt(token.slice(16, 32), token.slice(0, 16), b64ToBytes(b64))); }
function concatBytes(a, b) { const o = new Uint8Array(a.length + b.length); o.set(a, 0); o.set(b, a.length); return o; }

// ------------------------- MyJDownloader client --------------------
// The MyJDownloader cloud endpoint is FIXED — it is the same for every user.
// config.apiUrl is deliberately NOT used here: the dashboard binds the tile's
// click-through Link-URL to apiUrl, so that field holds the user's own
// JDownloader web interface (e.g. http://192.168.1.50:5800), not this API root.
const CLOUD_API = 'https://api.jdownloader.org';
const APP_KEY = 'dominion-jd-tile';
let RID = Date.now();
function nextRid() { RID = Math.max(RID + 1, Date.now()); return RID; }
function secretCreate(email, password, domain) { return sha256(utf8Bytes(String(email).toLowerCase() + password + domain)); }

// Turns an HTTP status + (possibly decrypted) error body into an ACTIONABLE
// message. These strings are shown verbatim to the user in the config modal.
function apiError(status, bodyText, scope) {
  let type = '';
  try { const j = JSON.parse(bodyText); type = String(j.type || j.src || ''); } catch (e) { /* not JSON */ }
  const t = type.toUpperCase();
  if (status === 401 || status === 403 || /AUTH_FAILED|EMAIL_INVALID|TOKEN_INVALID|BAD_LOGINS|BAD_PARAMETERS/.test(t)) {
    return new Error(status + ' — E-Mail oder Passwort falsch? Es sind dieselben Daten wie auf my.jdownloader.org.');
  }
  if (status === 429 || /OVER_LIMIT|TOO_MANY/.test(t)) {
    return new Error('429 — MyJDownloader drosselt gerade (zu viele Anfragen). Poll-Intervall der Kachel erhöhen.');
  }
  if (/DEVICE_NOT_FOUND|UNKNOWN_DEVICE/.test(t) || (status === 404 && scope === 'device')) {
    return new Error('Gerät nicht erreichbar — läuft JDownloader und ist er dort unter Einstellungen > My.JDownloader verbunden?');
  }
  if (status === 503 || /OFFLINE|MAINTENANCE/.test(t)) {
    return new Error('503 — JDownloader-Gerät ist offline oder MyJDownloader wartet gerade.');
  }
  if (status >= 500) {
    return new Error(status + ' — MyJDownloader-Server antwortet nicht. Später erneut versuchen.');
  }
  return new Error('MyJDownloader-Fehler (' + status + (t ? ', ' + t : '') + ')');
}

function buildQuery(path, params) {
  const parts = params.map(([k, v]) => k + '=' + encodeURIComponent(v));
  parts.push('rid=' + nextRid());
  return path + '?' + parts.join('&');
}

async function signedGet(path, params, signingKey) {
  const query = buildQuery(path, params);
  const sig = hmacSha256Hex(signingKey, query);
  const res = await fetch(CLOUD_API + query + '&signature=' + sig);
  const text = await res.text();
  if (!res.ok) throw apiError(res.status, text, 'cloud');
  return text;
}

async function login(config) {
  const email = (config.email || config.username || '').trim();
  const password = config.password || '';
  if (!email || !password) throw new Error('Nicht konfiguriert — bitte MyJDownloader-E-Mail und -Passwort eintragen.');
  const loginSecret = secretCreate(email, password, 'server');
  const deviceSecret = secretCreate(email, password, 'device');
  const responseText = await signedGet('/my/connect', [['email', email], ['appkey', APP_KEY]], loginSecret);
  let resp;
  try { resp = JSON.parse(aesDecryptTokenFromB64(loginSecret, responseText)); }
  catch (e) { throw new Error('Login-Antwort nicht entschlüsselbar — E-Mail/Passwort falsch?'); }
  const sessionToken = resp.sessiontoken;
  if (!sessionToken) throw new Error('Login fehlgeschlagen — kein Session-Token erhalten. E-Mail/Passwort prüfen.');
  const serverEncToken = sha256(concatBytes(loginSecret, hexToBytes(sessionToken)));
  const deviceEncToken = sha256(concatBytes(deviceSecret, hexToBytes(sessionToken)));
  return { sessionToken, serverEncToken, deviceEncToken };
}

async function listDevices(s) {
  const responseText = await signedGet('/my/listdevices', [['sessiontoken', s.sessionToken]], s.serverEncToken);
  const resp = JSON.parse(aesDecryptTokenFromB64(s.serverEncToken, responseText));
  return resp.list || [];
}

async function disconnect(s) {
  try { await signedGet('/my/disconnect', [['sessiontoken', s.sessionToken]], s.serverEncToken); } catch (e) { /* best effort */ }
}

async function deviceAction(s, deviceId, path, params) {
  const body = JSON.stringify({ apiVer: 1, url: path, params: params, rid: nextRid() });
  const encBody = aesEncryptTokenB64(s.deviceEncToken, body);
  const res = await fetch(CLOUD_API + '/t_' + s.sessionToken + '_' + deviceId + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/aesjson; charset=UTF-8' },
    body: encBody,
  });
  const text = await res.text();
  if (!res.ok) {
    let decoded = text;
    try { decoded = aesDecryptTokenFromB64(s.deviceEncToken, text); } catch (e) { /* keep raw */ }
    throw apiError(res.status, decoded, 'device');
  }
  return JSON.parse(aesDecryptTokenFromB64(s.deviceEncToken, text));
}

// ------------------------- helpers ---------------------------------
function formatSpeed(bps) {
  bps = Number(bps) || 0;
  if (bps >= 1048576) return (bps / 1048576).toFixed(1) + ' MB/s';
  if (bps >= 1024) return (bps / 1024).toFixed(0) + ' KB/s';
  return bps + ' B/s';
}
// Device selection: the typed name, else the first device in the account.
// NOTE: no crawlEntities/entity picker here on purpose — the dashboard renders
// the entity picker INSTEAD of the stat checkboxes, which would take away the
// "Anzeige Optionen" (Linkgrabber / Speed / Aktiv / ...).
function pickDevice(devices, config) {
  if (!devices.length) return null;
  const wanted = String((config && config.deviceName) || '').trim().toLowerCase();
  if (wanted) {
    const hit = devices.find(d => (d.name || '').toLowerCase() === wanted) ||
                devices.find(d => (d.name || '').toLowerCase().includes(wanted));
    if (hit) return hit;
  }
  return devices[0];
}
function isConfigured(config) {
  return !!(config && (config.email || config.username) && config.password);
}
// login + resolve the target device in one step (used by every export)
async function connect(config) {
  const s = await login(config);
  const devices = await listDevices(s);
  const dev = pickDevice(devices, config);
  if (!dev) {
    await disconnect(s);
    throw new Error('Kein JDownloader-Gerät im Konto gefunden — läuft JDownloader und ist er mit My.JDownloader verbunden?');
  }
  return { s, dev, devices };
}

// ------------------------- exports ---------------------------------
exports.fetchStats = async (config) => {
  // Polls can race an instance that is not configured yet — never throw.
  if (!isConfigured(config)) {
    return { status: 'error', error: 'Nicht eingerichtet — bitte MyJDownloader-Zugangsdaten eintragen.', items: [] };
  }
  let s;
  try {
    const c = await connect(config);
    s = c.s;
    const dev = c.dev;

    // Linkgrabber counts
    let lgTotal = 0, lgOnline = 0;
    try {
      const lg = await deviceAction(s, dev.id, '/linkgrabberv2/queryPackages',
        [JSON.stringify({ availableOnlineCount: true, childCount: true, maxResults: -1, startAt: 0 })]);
      for (const p of (lg.data || [])) { lgTotal += p.childCount || 0; lgOnline += p.onlineCount || 0; }
    } catch (e) { console.warn('linkgrabber query failed: ' + e.message); }

    // Aggregate download speed
    let speedBps = 0;
    try {
      const sp = await deviceAction(s, dev.id, '/downloadcontroller/getSpeedInBps', []);
      speedBps = Number(sp.data) || 0;
    } catch (e) { console.warn('speed query failed: ' + e.message); }

    // Download controller state -> drives the button showIf bindings
    let state = '';
    try {
      const st = await deviceAction(s, dev.id, '/downloadcontroller/getCurrentState', []);
      state = String(st.data == null ? '' : st.data).toUpperCase();
    } catch (e) { console.warn('state query failed: ' + e.message); }
    const isRunning = state.indexOf('RUNNING') !== -1;
    const isPaused = state.indexOf('PAUSE') !== -1;
    const isStopped = !isRunning && !isPaused;

    // Download packages
    let dpkgs = [];
    try {
      const dl = await deviceAction(s, dev.id, '/downloadsV2/queryPackages',
        [JSON.stringify({ bytesLoaded: true, bytesTotal: true, speed: true, eta: true, enabled: true, running: true, status: true, finished: true, maxResults: -1, startAt: 0 })]);
      dpkgs = dl.data || [];
    } catch (e) { console.warn('downloads query failed: ' + e.message); }

    let running = 0, finishedCount = 0, loaded = 0, totalBytes = 0;
    for (const p of dpkgs) {
      if (p.running) running++;
      if (p.finished) finishedCount++;
      loaded += p.bytesLoaded || 0;
      totalBytes += p.bytesTotal || 0;
    }
    const queued = dpkgs.length;
    const overallProgress = totalBytes > 0 ? Math.min(100, Math.round((loaded / totalBytes) * 100)) : 0;
    const speedText = formatSpeed(speedBps);

    const downloads = dpkgs
      .slice()
      .sort((a, b) => (b.running ? 1 : 0) - (a.running ? 1 : 0))
      .slice(0, 6)
      .map(p => ({
        name: p.name || 'Paket',
        progress: p.bytesTotal > 0 ? Math.min(100, Math.round((p.bytesLoaded || 0) / p.bytesTotal * 100)) : 0,
        speedText: p.running ? formatSpeed(p.speed) : (p.finished ? 'fertig' : 'pausiert'),
      }));

    const statusText = isPaused ? 'Pausiert'
      : (running > 0 ? (running + ' aktiv · ' + speedText)
      : (lgTotal > 0 ? (lgTotal + ' Link(s) im Linkgrabber')
      : (queued > 0 ? (queued + ' Paket(e) in Warteschlange') : 'Leerlauf')));

    await disconnect(s);

    // items order MUST match statOptions order in plugin.json
    return {
      status: 'ok',
      items: [
        { label: 'Linkgrabber', value: lgTotal, icon: 'link', color: '#a855f7' },
        { label: 'Download', value: speedText, icon: 'arrow-down', color: '#22c55e' },
        { label: 'Aktiv', value: running, icon: 'activity', color: '#f97316' },
        { label: 'Warteschlange', value: queued, icon: 'layers' },
        { label: 'Online', value: lgOnline, icon: 'wifi', color: '#3b82f6' },
      ],
      widgetData: {
        linkgrabber: lgTotal,
        online: lgOnline,
        running: running,
        finishedCount: finishedCount,
        queued: queued,
        speedText: speedText,
        overallProgress: overallProgress,
        statusText: statusText,
        deviceName: dev.name || '',
        downloads: downloads,
        // button bindings
        isRunning: isRunning,
        isPaused: isPaused,
        isStopped: isStopped,
        canStop: isRunning || isPaused,
        hasLinkgrabber: lgTotal > 0,
      },
    };
  } catch (e) {
    if (s) await disconnect(s);
    return { status: 'error', error: e.message || String(e), items: [] };
  }
};

exports.testConnection = async (config) => {
  if (!isConfigured(config)) {
    return { ok: false, message: 'Bitte MyJDownloader-E-Mail und -Passwort eintragen (dieselben wie auf my.jdownloader.org).' };
  }
  let s;
  try {
    s = await login(config);
    const devices = await listDevices(s);
    if (!devices.length) {
      return { ok: false, message: 'Login ok — aber kein JDownloader-Gerät im Konto. Läuft JDownloader und ist er dort unter Einstellungen > My.JDownloader verbunden?' };
    }
    const names = devices.map(d => d.name).filter(Boolean);
    const wanted = String(config.deviceName || '').trim();
    const dev = pickDevice(devices, config);
    if (wanted && (dev.name || '').toLowerCase().indexOf(wanted.toLowerCase()) === -1) {
      return { ok: false, message: 'Gerät "' + wanted + '" nicht gefunden. Verfügbar: ' + names.join(', ') };
    }
    // Prove the device itself answers, not just the cloud.
    await deviceAction(s, dev.id, '/downloadcontroller/getCurrentState', []);
    const others = names.filter(n => n !== dev.name);
    return {
      ok: true,
      message: 'Verbunden mit "' + (dev.name || dev.id) + '".' + (others.length ? ' Weitere Geräte: ' + others.join(', ') : ''),
    };
  } catch (e) {
    return { ok: false, message: e.message || String(e) };
  } finally {
    if (s) await disconnect(s);
  }
};

// Server-side execution of the tile buttons declared in manifest.actions.
exports.executeAction = async (actionKey, params, config) => {
  if (!isConfigured(config)) {
    return { ok: false, message: 'Nicht eingerichtet — bitte zuerst die Zugangsdaten eintragen.' };
  }
  let s;
  try {
    const c = await connect(config);
    s = c.s;
    const dev = c.dev;

    switch (actionKey) {
      case 'start-downloads':
        await deviceAction(s, dev.id, '/downloadcontroller/start', []);
        return { ok: true, message: 'Downloads gestartet.' };

      case 'pause-downloads':
        await deviceAction(s, dev.id, '/downloadcontroller/pause', [true]);
        return { ok: true, message: 'Downloads pausiert.' };

      case 'resume-downloads':
        await deviceAction(s, dev.id, '/downloadcontroller/pause', [false]);
        return { ok: true, message: 'Downloads fortgesetzt.' };

      case 'stop-downloads':
        await deviceAction(s, dev.id, '/downloadcontroller/stop', []);
        return { ok: true, message: 'Downloads gestoppt.' };

      case 'grab-all': {
        const lg = await deviceAction(s, dev.id, '/linkgrabberv2/queryPackages',
          [JSON.stringify({ maxResults: -1, startAt: 0 })]);
        const ids = (lg.data || []).map(p => p.uuid).filter(v => v !== undefined && v !== null);
        if (!ids.length) return { ok: true, message: 'Linkgrabber ist leer — nichts zu starten.' };
        await deviceAction(s, dev.id, '/linkgrabberv2/moveToDownloadlist', [[], ids]);
        await deviceAction(s, dev.id, '/downloadcontroller/start', []);
        return { ok: true, message: ids.length + ' Paket(e) in die Downloadliste verschoben und gestartet.' };
      }

      case 'clear-linkgrabber':
        await deviceAction(s, dev.id, '/linkgrabberv2/clearList', []);
        return { ok: true, message: 'Linkgrabber geleert.' };

      default:
        return { ok: false, message: 'Unbekannte Aktion: ' + actionKey };
    }
  } catch (e) {
    return { ok: false, message: e.message || String(e) };
  } finally {
    if (s) await disconnect(s);
  }
};

// Runs right after fetchStats when the tile has a linked notification source.
// `current`/`previous` are the widgetData objects; we diff them to detect events.
// Each emitted `tag` MUST match a notificationRules[].id in plugin.json.
exports.checkNotifications = async (config, current, previous) => {
  const out = [];
  if (!previous) return out; // need a baseline poll first
  const cur = current || {};
  const prev = previous || {};

  const lgDelta = (cur.linkgrabber || 0) - (prev.linkgrabber || 0);
  if (lgDelta > 0) {
    out.push({
      dedupKey: 'newlinks:' + cur.linkgrabber,
      title: 'Neue Links im Linkgrabber',
      message: lgDelta + ' neue Link(s) — jetzt ' + cur.linkgrabber + ' im Linkgrabber.',
      category: 'info', tag: 'new-links', priority: 1,
      url: 'https://my.jdownloader.org', dedupMinutes: 5,
    });
  }

  const finDelta = (cur.finishedCount || 0) - (prev.finishedCount || 0);
  if (finDelta > 0) {
    out.push({
      dedupKey: 'finished:' + cur.finishedCount,
      title: 'Download abgeschlossen',
      message: finDelta + ' Paket(e) fertig heruntergeladen.',
      category: 'info', tag: 'download-finished', priority: 2,
      url: 'https://my.jdownloader.org', dedupMinutes: 5,
    });
  }

  if ((prev.running || 0) > 0 && (cur.running || 0) === 0) {
    out.push({
      dedupKey: 'idle:' + (cur.queued || 0) + ':' + (cur.finishedCount || 0),
      title: 'Downloads beendet',
      message: 'Keine aktiven Downloads mehr.',
      category: 'info', tag: 'downloads-idle', priority: 1,
      url: 'https://my.jdownloader.org', dedupMinutes: 10,
    });
  }

  return out;
};
