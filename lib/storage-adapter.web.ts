export async function getItem(key: string) {
  return globalThis.localStorage?.getItem(key) ?? null;
}

export async function setItem(key: string, value: string) {
  globalThis.localStorage?.setItem(key, value);
}

export async function removeItem(key: string) {
  globalThis.localStorage?.removeItem(key);
}
