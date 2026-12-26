/**
 * js/utils/syncCodec.js — Zero-server 1-tap sync code (MHWZ1: gzip / MHWJ1: fallback)
 */

function toBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function gzipBytes(bytes) {
  const cs = new CompressionStream('gzip');
  const writer = cs.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const buf = await new Response(cs.readable).arrayBuffer();
  return new Uint8Array(buf);
}

async function gunzipBytes(bytes) {
  const ds = new DecompressionStream('gzip');
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

export async function encodeSyncCode(dataObj) {
  const json = JSON.stringify(dataObj);
  const bytes = new TextEncoder().encode(json);
  let code;
  if (typeof CompressionStream === 'function') {
    const gz = await gzipBytes(bytes);
    code = 'MHWZ1:' + toBase64Url(gz);
  } else {
    code = 'MHWJ1:' + toBase64Url(bytes);
  }
  return { code, length: code.length, tooLong: code.length > 4000 };
}

export async function decodeSyncCode(raw) {
  const trimmed = String(raw || '').trim();
  if (trimmed.startsWith('MHWZ1:')) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('このブラウザは圧縮同期コードの展開に未対応です。JSONファイル経由で移行してください。');
    }
    const gz = fromBase64Url(trimmed.slice(6));
    const plain = await gunzipBytes(gz);
    return JSON.parse(new TextDecoder().decode(plain));
  }
  if (trimmed.startsWith('MHWJ1:')) {
    const plain = fromBase64Url(trimmed.slice(6));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  // Also allow raw JSON paste as convenience
  if (trimmed.startsWith('{')) {
    return JSON.parse(trimmed);
  }
  throw new Error('同期コードの形式が正しくありません（MHWZ1: または MHWJ1: で始まる文字列を貼り付けてください）。');
}
