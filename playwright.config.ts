import { defineConfig } from '@playwright/test'

import type { SmokeOptions } from './smoke/launch-app'

const packagedApp = `dist/${process.arch === 'arm64' ? 'mac-arm64' : 'mac'}/Dojo.app/Contents/MacOS/Dojo`

export default defineConfig<SmokeOptions>({
  testDir: './smoke',
  testMatch: '*.smoke.ts',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  reporter: 'list',
  use: { screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [{ name: 'unpackaged' }, { name: 'packaged', use: { executablePath: packagedApp } }],
})
