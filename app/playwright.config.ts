import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  use: { ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:43918' },
  webServer: {
    command: 'node scripts/serve.mjs',
    url: 'http://127.0.0.1:43918',
    env: { GAME_PORT: '43918' },
  },
});
