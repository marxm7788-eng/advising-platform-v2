/**
 * الأمن: تجزئة كلمات المرور (PBKDF2 مع SHA-256) عبر SubtleCrypto،
 * وتشفير النسخ الاحتياطية (PBKDF2 ثم AES-GCM 256). لا تُحفظ كلمات المرور نفسها أبداً.
 */
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return window.btoa(binary);
}

function fromBase64(text) {
  return Uint8Array.from(window.atob(text), ch => ch.charCodeAt(0));
}

function iterations() {
  const configured = window.FOS && FOS.config && FOS.config.pbkdf2Iterations;
  return configured || 180000;
}

function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function deriveBits(secret, salt, iter) {
  const key = await window.crypto.subtle.importKey('raw', encoder.encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await window.crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, key, 256
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iter = iterations();
  const hash = await deriveBits(password, salt, iter);
  return { alg: 'PBKDF2-SHA256', iter, salt: toBase64(salt), hash: toBase64(hash) };
}

export async function verifyPassword(password, record) {
  if (!record || record.alg !== 'PBKDF2-SHA256' || !record.salt || !record.hash) return false;
  const got = await deriveBits(password, fromBase64(record.salt), record.iter);
  return constantTimeEqual(got, fromBase64(record.hash));
}

export async function sha256Hex(buffer) {
  const digest = await window.crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export async function encryptBackup(plainText, password) {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const iter = iterations();
  const raw = await deriveBits(password, salt, iter);
  const key = await window.crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const cipher = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(plainText));
  return {
    kdf: { name: 'PBKDF2-SHA256', iter, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
    data: toBase64(cipher)
  };
}

export async function decryptBackup(envelope, password) {
  const raw = await deriveBits(password, fromBase64(envelope.kdf.salt), envelope.kdf.iter);
  const key = await window.crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const plain = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(envelope.cipher.iv) }, key, fromBase64(envelope.data)
  );
  return decoder.decode(plain);
}
