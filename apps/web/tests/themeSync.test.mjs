import assert from 'node:assert/strict';
import test from 'node:test';
import { createThemeStore } from '../src/hooks/useTheme.ts';

function setupBrowserEnv({ initialStorage = {}, prefersDark = false, throwStorage = false } = {}) {
  const storageMap = new Map(Object.entries(initialStorage));
  const windowListeners = new Map();
  const mqListeners = new Set();
  const classes = new Set();
  const dataset = {};
  let darkMatches = prefersDark;

  const mockWindow = {
    get localStorage() {
      if (throwStorage) {
        throw new DOMException('Storage blocked', 'SecurityError');
      }
      return {
        getItem: (key) => (storageMap.has(key) ? storageMap.get(key) : null),
        setItem: (key, value) => {
          storageMap.set(key, String(value));
        },
        removeItem: (key) => {
          storageMap.delete(key);
        },
        clear: () => {
          storageMap.clear();
        },
      };
    },
    matchMedia: () => ({
      get matches() {
        return darkMatches;
      },
      addEventListener: (type, fn) => {
        if (type === 'change') mqListeners.add(fn);
      },
      removeEventListener: (type, fn) => {
        if (type === 'change') mqListeners.delete(fn);
      },
    }),
    addEventListener: (type, fn) => {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add(fn);
    },
    removeEventListener: (type, fn) => {
      windowListeners.get(type)?.delete(fn);
    },
  };

  const mockDocument = {
    documentElement: {
      classList: {
        toggle: (name, force) => {
          if (force) classes.add(name);
          else classes.delete(name);
          return classes.has(name);
        },
        contains: (name) => classes.has(name),
      },
      dataset,
    },
  };

  globalThis.window = mockWindow;
  globalThis.document = mockDocument;

  return {
    storageMap,
    classes,
    dataset,
    getStorageListenerCount: () => windowListeners.get('storage')?.size ?? 0,
    getMediaListenerCount: () => mqListeners.size,
    dispatchStorage: (key, newValue) => {
      if (key === null) {
        storageMap.clear();
      } else if (newValue === null) {
        storageMap.delete(key);
      } else {
        storageMap.set(key, newValue);
      }
      for (const fn of Array.from(windowListeners.get('storage') ?? [])) {
        fn({ key, newValue });
      }
    },
    setPrefersDark: (next) => {
      darkMatches = next;
      for (const fn of Array.from(mqListeners)) {
        fn({ matches: next });
      }
    },
    cleanup: () => {
      delete globalThis.window;
      delete globalThis.document;
    },
  };
}

test('THEME-01/02/03: shared store notifies all same-document subscribers and cycles from latest state', (t) => {
  const env = setupBrowserEnv({ prefersDark: false });
  t.after(env.cleanup);

  const store = createThemeStore();
  let headerNotifications = 0;
  let settingsNotifications = 0;

  const unsubHeader = store.subscribe(() => {
    headerNotifications += 1;
  });
  const unsubSettings = store.subscribe(() => {
    settingsNotifications += 1;
  });
  t.after(() => {
    unsubHeader();
    unsubSettings();
  });

  assert.deepEqual(store.getSnapshot(), { mode: 'system', resolvedTheme: 'light' });

  // Segmented control selects dark -> both header & settings notified immediately
  store.setThemeMode('dark');
  assert.deepEqual(store.getSnapshot(), { mode: 'dark', resolvedTheme: 'dark' });
  assert.equal(headerNotifications, 1);
  assert.equal(settingsNotifications, 1);
  assert.equal(env.classes.has('dark'), true);
  assert.equal(env.dataset.themeMode, 'dark');
  assert.equal(env.storageMap.get('tc_theme'), 'dark');

  // Cycling from header uses latest shared state (dark -> system -> light -> dark)
  store.cycleTheme();
  assert.deepEqual(store.getSnapshot(), { mode: 'system', resolvedTheme: 'light' });
  store.cycleTheme();
  assert.deepEqual(store.getSnapshot(), { mode: 'light', resolvedTheme: 'light' });
  store.cycleTheme();
  assert.deepEqual(store.getSnapshot(), { mode: 'dark', resolvedTheme: 'dark' });
  assert.equal(headerNotifications, 4);
  assert.equal(settingsNotifications, 4);
});

test('THEME-04: cross-tab storage events synchronize all subscribers and ignore unrelated keys', (t) => {
  const env = setupBrowserEnv({ prefersDark: false });
  t.after(env.cleanup);

  const store = createThemeStore();
  let updates = 0;
  const unsub = store.subscribe(() => {
    updates += 1;
  });
  t.after(unsub);

  env.dispatchStorage('unrelated_key', 'dark');
  assert.equal(updates, 0);
  assert.equal(store.getSnapshot().mode, 'system');

  env.dispatchStorage('tc_theme', 'dark');
  assert.equal(updates, 1);
  assert.deepEqual(store.getSnapshot(), { mode: 'dark', resolvedTheme: 'dark' });
  assert.equal(env.classes.has('dark'), true);

  // Invalid cross-tab value falls back safely to system
  env.dispatchStorage('tc_theme', 'neon');
  assert.equal(updates, 2);
  assert.deepEqual(store.getSnapshot(), { mode: 'system', resolvedTheme: 'light' });

  // Clearing storage (key === null) resets to system
  store.setThemeMode('dark');
  env.dispatchStorage(null, null);
  assert.deepEqual(store.getSnapshot(), { mode: 'system', resolvedTheme: 'light' });
});

test('THEME-05: prefers-color-scheme changes affect resolvedTheme only when mode is system', (t) => {
  const env = setupBrowserEnv({ prefersDark: false });
  t.after(env.cleanup);

  const store = createThemeStore();
  let updates = 0;
  const unsub = store.subscribe(() => {
    updates += 1;
  });
  t.after(unsub);

  assert.deepEqual(store.getSnapshot(), { mode: 'system', resolvedTheme: 'light' });
  env.setPrefersDark(true);
  assert.deepEqual(store.getSnapshot(), { mode: 'system', resolvedTheme: 'dark' });
  assert.equal(env.classes.has('dark'), true);
  assert.equal(updates, 1);

  // Explicit light mode ignores system preference changes
  store.setThemeMode('light');
  assert.equal(updates, 2);
  env.setPrefersDark(false);
  env.setPrefersDark(true);
  assert.deepEqual(store.getSnapshot(), { mode: 'light', resolvedTheme: 'light' });
  assert.equal(env.classes.has('dark'), false);
  assert.equal(updates, 2);

  // Explicit dark mode ignores system preference changes
  store.setThemeMode('dark');
  assert.equal(updates, 3);
  env.setPrefersDark(false);
  assert.deepEqual(store.getSnapshot(), { mode: 'dark', resolvedTheme: 'dark' });
  assert.equal(env.classes.has('dark'), true);
  assert.equal(updates, 3);
});

test('THEME-06: unavailable localStorage does not prevent same-document theme synchronization', (t) => {
  const env = setupBrowserEnv({ throwStorage: true, prefersDark: false });
  t.after(env.cleanup);

  const store = createThemeStore();
  let aCount = 0;
  let bCount = 0;
  const unsubA = store.subscribe(() => {
    aCount += 1;
  });
  const unsubB = store.subscribe(() => {
    bCount += 1;
  });
  t.after(() => {
    unsubA();
    unsubB();
  });

  store.setThemeMode('dark');
  assert.deepEqual(store.getSnapshot(), { mode: 'dark', resolvedTheme: 'dark' });
  assert.equal(aCount, 1);
  assert.equal(bCount, 1);
  assert.equal(env.classes.has('dark'), true);

  // Late-mounting subscriber sees the in-memory theme rather than resetting to system
  let cCount = 0;
  const unsubC = store.subscribe(() => {
    cCount += 1;
  });
  t.after(unsubC);
  assert.deepEqual(store.getSnapshot(), { mode: 'dark', resolvedTheme: 'dark' });
  store.cycleTheme();
  assert.deepEqual(store.getSnapshot(), { mode: 'system', resolvedTheme: 'light' });
  assert.equal(cCount, 1);
});

test('THEME-07: fresh store restores persisted tc_theme preference on reload', (t) => {
  const env = setupBrowserEnv({ initialStorage: { tc_theme: 'dark' }, prefersDark: false });
  t.after(env.cleanup);

  const store = createThemeStore();
  assert.deepEqual(store.getServerSnapshot(), { mode: 'system', resolvedTheme: 'light' });
  assert.deepEqual(store.getSnapshot(), { mode: 'dark', resolvedTheme: 'dark' });
});

test('THEME-08: mount, unmount, and StrictMode double-mount keep single env listeners without leaks', (t) => {
  const env = setupBrowserEnv({ prefersDark: false });
  t.after(env.cleanup);

  const store = createThemeStore();
  assert.equal(env.getStorageListenerCount(), 0);
  assert.equal(env.getMediaListenerCount(), 0);

  // Simulate React StrictMode mount -> unmount -> remount + multiple consumers
  const unsub1 = store.subscribe(() => {});
  assert.equal(env.getStorageListenerCount(), 1);
  assert.equal(env.getMediaListenerCount(), 1);
  unsub1();
  assert.equal(env.getStorageListenerCount(), 0);
  assert.equal(env.getMediaListenerCount(), 0);

  const unsub2 = store.subscribe(() => {});
  const unsub3 = store.subscribe(() => {});
  assert.equal(env.getStorageListenerCount(), 1);
  assert.equal(env.getMediaListenerCount(), 1);

  unsub2();
  assert.equal(env.getStorageListenerCount(), 1);
  assert.equal(env.getMediaListenerCount(), 1);

  unsub3();
  assert.equal(env.getStorageListenerCount(), 0);
  assert.equal(env.getMediaListenerCount(), 0);
});
