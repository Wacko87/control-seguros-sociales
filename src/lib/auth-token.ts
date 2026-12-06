// Pure Web Crypto API session token generator and verifier
// Compatible with Next.js Proxy, Node.js, and Browser

export const AUTH_COOKIE_NAME = 'seguros_session';

const globalForSecret = globalThis as typeof globalThis & { __segurosDevSecret?: string };

export function getSecret(): string {
  const raw = typeof process !== 'undefined' && process.env ? process.env.AUTH_SECRET : undefined;
  const secret = raw?.trim();

  const isWeak =
    !secret ||
    secret.length < 32 ||
    secret.includes('local_dev_secret') ||
    secret.includes('cambia_esta_clave_secreta');

  if (!isWeak && secret) {
    return secret;
  }

  if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'production') {
    throw new Error(
      '[SEGURIDAD] AUTH_SECRET es obligatorio en producción y debe tener al menos 32 caracteres aleatorios.'
    );
  }

  if (!globalForSecret.__segurosDevSecret) {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const arr = new Uint8Array(32);
      crypto.getRandomValues(arr);
      globalForSecret.__segurosDevSecret = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    } else {
      globalForSecret.__segurosDevSecret = 'dev_fallback_' + Date.now().toString(36) + '_seguros_local_only';
    }
  }
  return globalForSecret.__segurosDevSecret;
}

function base64UrlEncode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(b64: string): string {
  let base64 = b64.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(b64: string): Uint8Array {
  let base64 = b64.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface SessionPayload {
  u: string;
  v: number;
  exp: number;
  iat: number;
}

export async function createSessionToken(
  username: string,
  durationSeconds: number = 24 * 60 * 60,
  version: number = 1
): Promise<string> {
  const secret = getSecret();
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const payload = JSON.stringify({
    u: username,
    v: version,
    exp: Date.now() + durationSeconds * 1000,
    iat: Date.now(),
  });

  const payloadB64 = base64UrlEncode(payload);
  const signatureBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const signatureB64 = bufferToBase64Url(signatureBuf);

  return `${payloadB64}.${signatureB64}`;
}

export async function verifySessionToken(
  token: string
): Promise<{ valid: boolean; payload?: SessionPayload }> {
  try {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      return { valid: false };
    }
    const [payloadB64, signatureB64] = token.split('.');
    if (!payloadB64 || !signatureB64) {
      return { valid: false };
    }

    const secret = getSecret();
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signatureBytes = base64UrlToUint8Array(signatureB64);
    const isValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBytes as unknown as BufferSource,
      encoder.encode(payloadB64)
    );

    if (!isValid) {
      return { valid: false };
    }

    const payloadJson = base64UrlDecode(payloadB64);
    const payload = JSON.parse(payloadJson) as SessionPayload;

    if (!payload.exp || Date.now() > payload.exp) {
      return { valid: false };
    }

    return { valid: true, payload };
  } catch {
    return { valid: false };
  }
}
