import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: {
    baseURL: process.env.GAME_URL || 'http://localhost:8787',
    screenshot: 'only-on-failure',
    actionTimeout: 9500,
  },
  timeout: process.env.READ_WPM ? 960000 : 420000,
  fullyParallel: true,
  workers: 3,
  reporter: 'list',
  outputDir: 'test-results',
})
