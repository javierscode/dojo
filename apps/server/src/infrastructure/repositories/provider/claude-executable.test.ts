import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from '@effect/vitest'
import { Effect } from 'effect'

import { claudeFolders, findClaudeExecutable, requiredClaudeVersion } from './claude-executable'

const required = '2.1.99'

describe('findClaudeExecutable', () => {
  describe('given an installed CLI Dojo can run on', () => {
    it.effect.each(['2.1.99', '2.1.100', '2.2.0'])('should pick version %s', (version) =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith(`echo "${version} (Claude Code)"`)

        // When
        const executable = yield* findClaudeExecutable({ folders: [folder], required })

        // Then
        expect(executable).toEqual({
          status: 'ready',
          path: join(folder, 'claude'),
          version,
          required,
        })
      }),
    )
  })

  describe('given an installed CLI that updates itself between two starts', () => {
    it.effect('should pick the new version', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith('echo "2.1.100 (Claude Code)"')
        const find = findClaudeExecutable({ folders: [folder], required })
        yield* find
        yield* writeCli(folder, 'echo "2.1.101 (Claude Code)"')

        // When
        const executable = yield* find

        // Then
        expect(executable).toEqual({
          status: 'ready',
          path: join(folder, 'claude'),
          version: '2.1.101',
          required,
        })
      }),
    )
  })

  describe('given CLIs Dojo cannot run on in the folders before one it can', () => {
    it.effect('should skip them', () =>
      Effect.gen(function* () {
        // Given
        const old = yield* folderWith('echo "2.1.98 (Claude Code)"')
        const tooNew = yield* folderWith('echo "3.0.0 (Claude Code)"')
        const current = yield* folderWith('echo "2.1.99 (Claude Code)"')

        // When
        const executable = yield* findClaudeExecutable({
          folders: [old, tooNew, current],
          required,
        })

        // Then
        expect(executable).toEqual({
          status: 'ready',
          path: join(current, 'claude'),
          version: '2.1.99',
          required,
        })
      }),
    )
  })

  describe('given only a CLI older than required', () => {
    it.effect.each(['2.1.98', '2.0.200', '1.9.999'])('should say %s is outdated', (version) =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith(`echo "${version} (Claude Code)"`)

        // When
        const executable = yield* findClaudeExecutable({ folders: [folder], required })

        // Then
        expect(executable).toEqual({ status: 'outdated', version, required })
      }),
    )
  })

  describe('given only a CLI of a later major version', () => {
    it.effect.each(['3.0.0', '10.0.0'])('should say %s is too new', (version) =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith(`echo "${version} (Claude Code)"`)

        // When
        const executable = yield* findClaudeExecutable({ folders: [folder], required })

        // Then
        expect(executable).toEqual({ status: 'too-new', version, required })
      }),
    )
  })

  describe('given an old CLI and one of a later major version', () => {
    it.effect.each([
      ['2.1.98', '3.0.0'],
      ['3.0.0', '2.1.98'],
    ])('should go by the newest of %s and %s, which updating would not fix', (versions) =>
      Effect.gen(function* () {
        // Given
        const folders = yield* Effect.forEach(versions, (version) =>
          folderWith(`echo "${version} (Claude Code)"`),
        )

        // When
        const executable = yield* findClaudeExecutable({ folders, required })

        // Then
        expect(executable).toEqual({ status: 'too-new', version: '3.0.0', required })
      }),
    )
  })

  describe('given no installed CLI', () => {
    it.effect.each([
      { found: 'another program', script: 'echo "claude 9.9.9"' },
      { found: 'a CLI that fails', script: 'echo "2.1.100 (Claude Code)"; exit 1' },
    ])('should say it is missing on $found', ({ script }) =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith(script)

        // When
        const executable = yield* findClaudeExecutable({ folders: [folder], required })

        // Then
        expect(executable).toEqual({ status: 'missing', required })
      }),
    )

    it.effect('should say it is missing on a file that is no program', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith('')
        yield* Effect.promise(() => writeFile(join(folder, 'claude'), 'echo "not installed"\n'))

        // When
        const executable = yield* findClaudeExecutable({ folders: [folder], required })

        // Then
        expect(executable).toEqual({ status: 'missing', required })
      }),
    )

    it.effect('should say it is missing when a folder of the PATH is a file', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* folderWith('echo "2.1.100 (Claude Code)"')

        // When
        const executable = yield* findClaudeExecutable({
          folders: [join(folder, 'claude')],
          required,
        })

        // Then
        expect(executable).toEqual({ status: 'missing', required })
      }),
    )

    it.effect('should say it is missing when no folder has one', () =>
      Effect.gen(function* () {
        // Given
        const folders = [join(tmpdir(), 'dojo-no-such-folder')]

        // When
        const executable = yield* findClaudeExecutable({ folders, required })

        // Then
        expect(executable).toEqual({ status: 'missing', required })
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

describe('requiredClaudeVersion', () => {
  describe('given the SDK Dojo is built with', () => {
    it('should read the version it was built for', () => {
      // Given
      // the installed SDK

      // When
      const version = requiredClaudeVersion()

      // Then
      expect(version).toMatch(/^\d+\.\d+\.\d+$/)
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
