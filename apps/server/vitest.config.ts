import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    // Asking the shell of the person for its path takes a second, and a test must not depend on it.
    env: { HATSTAND_PATH: process.env.PATH ?? '' },
  },
});
