import { defineConfig } from '@playwright/test';
// BROWSER=chrome or BROWSER=msedge runs the same tests in the real Chrome or Edge on your computer.
export default defineConfig({
  testDir: 'tests/flow', fullyParallel: true, timeout: 90_000, expect: { timeout: 20_000 }, reporter: 'list',
  use: { channel: process.env.BROWSER || undefined, viewport: { width: 1366, height: 900 }, acceptDownloads: true },
});
