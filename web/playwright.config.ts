import { defineConfig, devices } from '@playwright/test'

// Drawing the 3D map in software, as CI must, takes many times longer than on a Mac's GPU.
const inSoftware = !!process.env['CI'] || process.platform !== 'darwin'
const angle = inSoftware ? 'swiftshader' : 'metal'
const launchOptions = { args: ['--use-gl=angle', `--use-angle=${angle}`, '--enable-unsafe-swiftshader'] }

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  timeout: inSoftware ? 120_000 : 30_000,
  expect: { timeout: inSoftware ? 20_000 : 5_000 },
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build:e2e && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], launchOptions },
    },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], launchOptions },
    },
  ],
})
