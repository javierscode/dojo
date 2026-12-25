import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

// electron-builder imports its hooks in its own process, where Node 22.12 can't read TypeScript.
/** Electron-builder's `afterPack` hook: adds the third-party notices to the app before it is signed. */
export default function afterPack({ appOutDir, packager }) {
  execFileSync(
    process.execPath,
    [
      '--experimental-strip-types',
      '--disable-warning=ExperimentalWarning',
      '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
      join(import.meta.dirname, 'write-notices.ts'),
      packager.getResourcesDir(appOutDir),
    ],
    { stdio: 'inherit' },
  )
}
