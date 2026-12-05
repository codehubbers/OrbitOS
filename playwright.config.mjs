import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';
import { testMongoUri } from './e2e/database.mjs';

const baseURL = 'http://127.0.0.1:3100';

export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL,
    locale: 'en-US',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run build && npm start -- --hostname 127.0.0.1 --port 3100',
    url: `${baseURL}/auth`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      MONGODB_URI: testMongoUri,
      JWT_SECRET: randomBytes(32).toString('hex'),
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
});
