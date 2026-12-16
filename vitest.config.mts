import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'packages/contract',
      'apps/server',
      'apps/web',
      { plugins: [react()], test: { name: 'integration', include: ['tests/integration/**/*.test.{ts,tsx}'] } },
    ],
  },
});
