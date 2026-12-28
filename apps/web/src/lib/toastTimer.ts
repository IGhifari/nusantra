import type { Toast } from '../types/transit';

export function createToastTimer() {
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
  }

  function schedule(tone: Toast['tone'], delay: number, dismiss: () => void) {
    cancel();
    if (tone !== 'error' && delay > 0) timer = setTimeout(dismiss, delay);
  }

  return { cancel, schedule };
}
