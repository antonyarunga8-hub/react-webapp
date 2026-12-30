const { defineConfig } = require('playwright/test');
module.exports = defineConfig({
  testDir: '.', testMatch: '*.spec.js', fullyParallel: true, timeout: 45000, workers: process.env.CI ? 2 : 3, retries: 0, reporter: process.env.CI ? [['github'], ['list']] : 'list', outputDir: './results',
  use: { baseURL: 'http://localhost:4100', actionTimeout: 10000, navigationTimeout: 15000, trace: 'retain-on-failure', serviceWorkers: 'block' },
  webServer: { command: 'node serve.js', url: 'http://localhost:4100/healthz', timeout: 90000, reuseExistingServer: !process.env.CI },
});
