/**
 * Pure helpers for splitting a string into SecureStore-sized chunks.
 *
 * expo-secure-store warns that values over 2048 bytes may be rejected on
 * some platforms, so the limit is UTF-8 bytes, not string length. Chunks
 * end on code point boundaries (surrogate pairs stay whole), and every
 * character is kept, including newlines.
 */
export const MAX_CHUNK_BYTES = 2048;

function utf8Bytes(codePoint: number): number {
  if (codePoint <= 0x7f) return 1;
  if (codePoint <= 0x7ff) return 2;
  if (codePoint <= 0xffff) return 3;
  return 4;
}

export function utf8ByteLength(value: string): number {
  let total = 0;
  for (const ch of value) total += utf8Bytes(ch.codePointAt(0)!);
  return total;
}

/** Splits `value` so that chunks.join("") === value and each chunk is <= maxBytes. */
export function splitIntoChunks(value: string, maxBytes: number = MAX_CHUNK_BYTES): string[] {
  if (maxBytes < 4) throw new Error("maxBytes must be at least 4");
  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;
  for (const ch of value) {
    const size = utf8Bytes(ch.codePointAt(0)!);
    if (currentBytes + size > maxBytes) {
      chunks.push(current);
      current = "";
      currentBytes = 0;
    }
    current += ch;
    currentBytes += size;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}
