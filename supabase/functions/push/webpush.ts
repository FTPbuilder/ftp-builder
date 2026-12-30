// Web Push sans dépendance : signature VAPID (RFC 8292) et chiffrement aes128gcm (RFC 8291 / 8188), avec WebCrypto.
const te = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;
export const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const cat = (...a: Uint8Array[]): Bytes => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const hkdf = async (salt: Bytes, ikm: Bytes, info: Bytes, len: number): Promise<Bytes> =>
  new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), len * 8));

export async function newVapid(): Promise<{ public_key: string; private_jwk: JsonWebKey }> {
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  return { public_key: b64u(await crypto.subtle.exportKey("raw", k.publicKey)), private_jwk: await crypto.subtle.exportKey("jwk", k.privateKey) };
}
export async function vapidHeader(endpoint: string, v: { public_key: string; private_jwk: JsonWebKey }, sub: string, now = Date.now()) {
  const key = await crypto.subtle.importKey("jwk", v.private_jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const part = (o: unknown) => b64u(te.encode(JSON.stringify(o)));
  const jwt = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub });
  return `vapid t=${jwt}.${b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(jwt)))}, k=${v.public_key}`;
}
export async function encrypt(p256dh: string, auth: string, text: string): Promise<Bytes> {
  const ua = unb64u(p256dh), salt = crypto.getRandomValues(new Uint8Array(16));
  const eph = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", eph.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []) }, eph.privateKey, 256));
  const ikm = await hkdf(unb64u(auth), shared, cat(te.encode("WebPush: info\0"), ua, as), 32);
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), iv = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, cat(te.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, as.length]), as, ct); // taille d'enregistrement : 4096
}
// services push des navigateurs uniquement : le serveur n'appelle jamais une autre adresse
export function validEndpoint(u: unknown): u is string {
  try { const x = new URL(String(u)); return x.protocol === "https:" && !x.port && !x.username && String(u).length <= 1000
    && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(x.hostname); } catch { return false; }
}
export const validKeys = (p: unknown, a: unknown) => { try { const x = unb64u(String(p)); return x.length === 65 && x[0] === 4 && unb64u(String(a)).length === 16; } catch { return false; } };
