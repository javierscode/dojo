const { version } = require('./apps/server/package.json')

/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: 'io.github.javierscode.dojo',
  productName: 'Dojo',
  // Changesets can't version the root package, which is where electron-builder looks by default.
  extraMetadata: { version },
  directories: { output: 'dist' },
  // With a GitHub token around, electron-builder would upload what it builds by itself.
  publish: null,
  afterPack: './scripts/third-party-notices/after-pack.mjs',
  files: [
    'out/**',
    '!out/*/licenses.json',
    'package.json',
    // The SDK's own copy of the Claude CLI: Dojo runs on the one the learner installed.
    '!node_modules/@anthropic-ai/claude-agent-sdk-*/**',
  ],
  mac: {
    target: 'dir',
    // Holds no 16 or 32 px image: macOS 26 frames those in a grey plate, and scales the 64 px one well.
    icon: 'assets/icon.icns',
    identity: '-',
    hardenedRuntime: false,
  },
}
