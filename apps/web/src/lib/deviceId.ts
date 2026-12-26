import { readLocal, writeLocal } from './storage';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createDeviceIdReader() {
  let runtimeId = '';

  return function getOrCreateDeviceId() {
    if (typeof window === 'undefined') return '';
    const stored = readLocal('tc_device_id')?.trim();
    if (stored && uuid.test(stored)) runtimeId = stored;
    if (!runtimeId) {
      runtimeId = crypto.randomUUID();
      writeLocal('tc_device_id', runtimeId);
    }
    return runtimeId;
  };
}

export const getOrCreateDeviceId = createDeviceIdReader();
