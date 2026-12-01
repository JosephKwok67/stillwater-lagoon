/**
 * Cross-device Save Code & JSON Backup Codec for Stillwater Lagoon v3.0.0.
 * Pure UTF-8 safe Base64URL with deterministic FNV-1a integrity verification.
 * Works identically in browser and Node.js test environments.
 */

export const SAVE_CODE_PREFIX = 'STILLWATER3:';
export const DEFAULT_ISLAND_NAME = '静水泻湖';
export const MAX_ISLAND_NAME_LEN = 16;

export function sanitizeIslandName(raw) {
  if (typeof raw !== 'string') return DEFAULT_ISLAND_NAME;
  const cleaned = raw
    .replace(/[<>&"'`\r\n\t]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_ISLAND_NAME_LEN);
  return cleaned || DEFAULT_ISLAND_NAME;
}

export function fnv1aHex(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url) {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSaveCode(stateObj) {
  if (!stateObj || typeof stateObj !== 'object') {
    throw new Error('无效的存档对象');
  }
  const json = JSON.stringify(stateObj);
  const checksum = fnv1aHex(json);
  const bytes = new TextEncoder().encode(json);
  return `${SAVE_CODE_PREFIX}${checksum}:${bytesToBase64Url(bytes)}`;
}

export function decodeSaveInput(rawInput) {
  if (typeof rawInput !== 'string') {
    return { ok: false, error: '请先粘贴存档码或 JSON 存档内容' };
  }
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: '存档内容为空，请粘贴完整的存档码或 JSON' };
  }

  let json = '';
  let format = 'json';

  if (trimmed.startsWith(SAVE_CODE_PREFIX)) {
    format = 'code';
    const body = trimmed.slice(SAVE_CODE_PREFIX.length);
    const colonIdx = body.indexOf(':');
    if (colonIdx !== 8) {
      return { ok: false, error: '存档码格式不完整，请确认是否整段复制' };
    }
    const expectedHash = body.slice(0, 8).toLowerCase();
    const payload = body.slice(9).replace(/\s+/g, '');
    if (!payload) {
      return { ok: false, error: '存档码缺少主体数据，请重新复制' };
    }
    try {
      const bytes = base64UrlToBytes(payload);
      json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return { ok: false, error: '存档码解码失败，可能被截断或包含多余字符' };
    }
    const actualHash = fnv1aHex(json);
    if (actualHash !== expectedHash) {
      return { ok: false, error: '存档码校验未通过，请确认完整复制无删改' };
    }
  } else if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    json = trimmed;
    format = 'json';
  } else {
    return { ok: false, error: '无法识别的存档格式（需为 STILLWATER3: 存档码或 JSON 文件）' };
  }

  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: '存档 JSON 解析失败，文件内容可能已损坏' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '存档结构无效' };
  }
  const looksValid =
    Number.isFinite(Number(parsed.day)) ||
    Number.isFinite(Number(parsed.coins)) ||
    Number.isFinite(Number(parsed.version));
  if (!looksValid) {
    return { ok: false, error: '该内容不是《钓鱼大冒险 · 静水群岛》的有效存档' };
  }

  return { ok: true, data: parsed, format };
}
