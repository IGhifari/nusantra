export function getOrCreateDeviceId() {
  if (typeof window === 'undefined') return '';
  let id = window.localStorage.getItem('tc_device_id');
  if (!id) {
    id = crypto.randomUUID();
    window.localStorage.setItem('tc_device_id', id);
  }
  return id;
}
