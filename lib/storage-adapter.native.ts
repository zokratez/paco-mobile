import * as SecureStore from "expo-secure-store";

import { MAX_CHUNK_BYTES, splitIntoChunks, utf8ByteLength } from "./secure-chunks";

const META_SUFFIX = ".chunks";
const CHUNK_SUFFIX = ".chunk.";

function metaKey(key: string) {
  return `${key}${META_SUFFIX}`;
}

function chunkKey(key: string, index: number) {
  return `${key}${CHUNK_SUFFIX}${index}`;
}

async function removeChunks(key: string) {
  const meta = await SecureStore.getItemAsync(metaKey(key));
  const count = meta ? Number(meta) : 0;
  if (Number.isFinite(count) && count > 0) {
    await Promise.all(
      Array.from({ length: count }, (_, index) =>
        SecureStore.deleteItemAsync(chunkKey(key, index)),
      ),
    );
  }
  await SecureStore.deleteItemAsync(metaKey(key));
}

export async function getItem(key: string) {
  const meta = await SecureStore.getItemAsync(metaKey(key));
  const count = meta ? Number(meta) : 0;
  if (!Number.isFinite(count) || count <= 0) {
    return SecureStore.getItemAsync(key);
  }

  const chunks = await Promise.all(
    Array.from({ length: count }, (_, index) =>
      SecureStore.getItemAsync(chunkKey(key, index)),
    ),
  );
  if (chunks.some((chunk) => chunk === null)) return null;
  return chunks.join("");
}

export async function setItem(key: string, value: string) {
  await removeChunks(key);

  if (utf8ByteLength(value) <= MAX_CHUNK_BYTES) {
    await SecureStore.setItemAsync(key, value);
    return;
  }

  await SecureStore.deleteItemAsync(key);
  const chunks = splitIntoChunks(value);
  await Promise.all(
    chunks.map((chunk, index) =>
      SecureStore.setItemAsync(chunkKey(key, index), chunk),
    ),
  );
  await SecureStore.setItemAsync(metaKey(key), String(chunks.length));
}

export async function removeItem(key: string) {
  await removeChunks(key);
  await SecureStore.deleteItemAsync(key);
}
