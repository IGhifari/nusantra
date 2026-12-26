export function readLocal(key: string) {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage.getItem(key);
  } catch {
    return undefined;
  }
}

export function writeLocal(key: string, value: string | null) {
  if (typeof window === 'undefined') return false;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function readJson(key: string, limit: number): unknown {
  const raw = readLocal(key);
  if (!raw || raw.length > limit) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
