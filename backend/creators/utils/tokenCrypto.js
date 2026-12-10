'use strict';

// ⏸ PAUSED: Instagram connect is switched off (its routes are commented out in
// creators/routes/creatorRoutes.js). Kept intact so it can be restored later.

// Encrypts third-party access tokens before they're stored (AES-256-GCM).
// Key: SOCIAL_TOKEN_ENCRYPTION_KEY, 32 random bytes as base64 or hex.
//   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
// Stored format: enc:v1:<iv>:<auth tag>:<ciphertext>, each base64url.

const crypto = require('crypto');

const PREFIX = 'enc:v1:';

function loadKey() {
  const raw = String(process.env.SOCIAL_TOKEN_ENCRYPTION_KEY || '').trim();
  if (!raw) return null;
  const key = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  return key.length === 32 ? key : null;
}

function isTokenEncryptionConfigured() {
  return loadKey() !== null;
}

function encryptToken(plain) {
  const key = loadKey();
  if (!key) throw new Error('SOCIAL_TOKEN_ENCRYPTION_KEY is missing or not 32 bytes');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + [iv, tag, encrypted].map((part) => part.toString('base64url')).join(':');
}

/** Returns the plain token, or null when it can't be decrypted (wrong key, tampered, not encrypted). */
function decryptToken(stored) {
  if (typeof stored !== 'string' || !stored.startsWith(PREFIX)) return null;
  const key = loadKey();
  if (!key) return null;
  try {
    const [iv, tag, encrypted] = stored.slice(PREFIX.length).split(':').map((part) => Buffer.from(part, 'base64url'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

module.exports = { encryptToken, decryptToken, isTokenEncryptionConfigured };
