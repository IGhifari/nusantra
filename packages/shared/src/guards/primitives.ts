/** Dynamic dictionary access remains optional until the caller applies its fallback. */
export function lookup<T>(values: Readonly<Record<string, T>>, key: string | number | null | undefined): T | undefined {
  const name = String(key);
  return Object.hasOwn(values, name) ? values[name] : undefined;
}

export function isOneOf<const T>(value: unknown, choices: readonly T[]): value is T {
  const values: readonly unknown[] = choices;
  return values.includes(value);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isInteger(value: unknown): value is number {
  return Number.isInteger(value);
}
