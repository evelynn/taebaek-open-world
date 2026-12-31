// Decode packed model data without making a second full-size binary string.
export function decodeBytes(text, Type = Uint8Array) {
  if (Uint8Array.fromBase64) return new Type(Uint8Array.fromBase64(text).buffer);
  const padding = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array(text.length / 4 * 3 - padding);
  let offset = 0;
  for (let i = 0; i < text.length; i += 65536) {
    const part = atob(text.slice(i, i + 65536));
    for (let j = 0; j < part.length; j++) bytes[offset++] = part.charCodeAt(j);
  }
  return new Type(bytes.buffer);
}
