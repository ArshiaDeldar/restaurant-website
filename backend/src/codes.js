import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeCode(prefix) {
  const bytes = crypto.randomBytes(5);
  let body = '';
  for (const byte of bytes) body += ALPHABET[byte % ALPHABET.length];
  return `${prefix}${body}`;
}

export function normalizeCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

const hits = new Map();

export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const entry = hits.get(key) || [];
  const fresh = entry.filter((stamp) => now - stamp < windowMs);
  if (fresh.length >= limit) return false;
  fresh.push(now);
  hits.set(key, fresh);
  return true;
}
