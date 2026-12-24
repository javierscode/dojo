import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from '@effect/vitest'
import { Effect } from 'effect'

import { claudeFolders, findClaudeExecutable, shippedClaudeExecutable } from './claude-executable'

const shipped = { path: '/shipped/claude', version: '2.1.99' }

describe('findClaudeExecutable', () => {
  describe('given an installed CLI newer than the shipped one', () => {
    it.effect('should pick it', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith('echo "2.1.100 (Claude Code)"')

        // When
        const executable = yield* findClaudeExecutable({ folders: [folder], shipped })

        // Then
        expect(executable).toEqual({ path: join(folder, 'claude'), version: '2.1.100' })
      }),
    )
  })

  describe('given an installed CLI that updates itself between two starts', () => {
    it.effect('should pick the new version', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith('echo "2.1.100 (Claude Code)"')
        const find = findClaudeExecutable({ folders: [folder], shipped })
        yield* find
        yield* writeCli(folder, 'echo "2.1.101 (Claude Code)"')

        // When
        const executable = yield* find

        // Then
        expect(executable).toEqual({ path: join(folder, 'claude'), version: '2.1.101' })
      }),
    )
  })

  describe('given an old CLI in a folder before a new one', () => {
    it.effect('should skip the old one', () =>
      Effect.gen(function* () {
        // Given
        const old = yield* folderWith('echo "2.1.98 (Claude Code)"')
        const current = yield* folderWith('echo "2.1.99 (Claude Code)"')

        // When
        const executable = yield* findClaudeExecutable({ folders: [old, current], shipped })

        // Then
        expect(executable).toEqual({ path: join(current, 'claude'), version: '2.1.99' })
      }),
    )
  })

  describe('given no installed CLI that qualifies', () => {
    it.effect.each([
      { installed: 'an older version', script: 'echo "2.0.200 (Claude Code)"' },
      { installed: 'another major version', script: 'echo "3.0.0 (Claude Code)"' },
      { installed: 'another program', script: 'echo "claude 9.9.9"' },
      { installed: 'a CLI that fails', script: 'echo "2.1.100 (Claude Code)"; exit 1' },
    ])('should fall back to the shipped one on $installed', ({ script }) =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith(script)

        // When
        const executable = yield* findClaudeExecutable({ folders: [folder], shipped })

        // Then
        expect(executable).toEqual(shipped)
      }),
    )

    it.effect('should fall back to the shipped one on a file that is no program', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith('')
        yield* Effect.promise(() => writeFile(join(folder, 'claude'), 'echo "not installed"\n'))

        // When
        const executable = yield* findClaudeExecutable({ folders: [folder], shipped })

        // Then
        expect(executable).toEqual(shipped)
      }),
    )

    it.effect('should fall back to the shipped one when a folder of the PATH is a file', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith('echo "2.1.100 (Claude Code)"')

        // When
        const executable = yield* findClaudeExecutable({
          folders: [join(folder, 'claude')],
          shipped,
        })

        // Then
        expect(executable).toEqual(shipped)
      }),
    )

    it.effect('should fall back to the shipped one when there is none', () =>
      Effect.gen(function* () {
        // Given
        const folders = [join(tmpdir(), 'dojo-no-such-folder')]

        // When
        const executable = yield* findClaudeExecutable({ folders, shipped })

        // Then
        expect(executable).toEqual(shipped)
      }),
    )
  })
})

describe('claudeFolders', () => {
  describe("given a Finder-launched app's PATH", () => {
    it("should add the installers' folders after it", () => {
      // Given
      const env = { PATH: '/usr/bin:/bin' }

      // When
      const folders = claudeFolders(env)

      // Then
      expect(folders).toEqual([
        '/usr/bin',
        '/bin',
        join(homedir(), '.local/bin'),
        '/opt/homebrew/bin',
        '/usr/local/bin',
      ])
    })
  })

  describe('given a PATH with relative, empty and known folders', () => {
    it('should keep each absolute folder once, in the order of the PATH', () => {
      // Given
      const env = { PATH: '/usr/local/bin::./bin:/usr/bin' }

      // When
      const folders = claudeFolders(env)

      // Then
      expect(folders).toEqual([
        '/usr/local/bin',
        '/usr/bin',
        join(homedir(), '.local/bin'),
        '/opt/homebrew/bin',
      ])
    })
  })
})

describe('shippedClaudeExecutable', () => {
  describe('given a packaged app', () => {
    it("should pick the CLI unpacked from the asar, for the app's architecture", () => {
      // Given
      const input = {
        isPackaged: true,
        resourcesPath: '/Applications/Dojo.app/Contents/Resources',
        arch: 'arm64',
      }

      // When
      const executable = shippedClaudeExecutable(input)

      // Then
      expect(executable).toEqual({
        path: '/Applications/Dojo.app/Contents/Resources/app.asar.unpacked/node_modules/@anthropic-ai/claude-agent-sdk-darwin-arm64/claude',
        version: expect.stringMatching(/^\d+\.\d+\.\d+$/),
      })
    })
  })

  describe('given an unpackaged app', () => {
    it('should leave the path to the SDK', () => {
      // Given
      const input = { isPackaged: false, resourcesPath: '/electron/Resources', arch: 'x64' }

      // When
      const executable = shippedClaudeExecutable(input)

      // Then
      expect(executable).toEqual({
        path: undefined,
        version: expect.stringMatching(/^\d+\.\d+\.\d+$/),
      })
    })
  })
})

const folderWith = (script: string) =>
  Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), 'dojo-claude-'))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true })),
  ).pipe(Effect.tap((folder) => writeCli(folder, script)))

const writeCli = (folder: string, script: string) =>
  Effect.promise(() => writeFile(join(folder, 'claude'), `#!/bin/sh\n${script}\n`, { mode: 0o755 }))
