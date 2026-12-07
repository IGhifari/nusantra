import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // All DB integration files share DATABASE_URL_TEST and mutate the same data.
    // Run files serially so cleanup, migrations, and count assertions cannot race.
    fileParallelism: false,
  },
});
