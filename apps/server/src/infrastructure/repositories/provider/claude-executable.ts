import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join } from 'node:path'

import { Effect, Schema } from 'effect'

/** What looking for the learner's Claude CLI found. Dojo can only run on a `ready` one. */
export type ClaudeExecutable =
  | {
      readonly status: 'ready'
      readonly path: string
      readonly version: string
      readonly required: string
    }
  | UnusableClaude
  | { readonly status: 'missing'; readonly required: string }

interface UnusableClaude {
  readonly status: 'outdated' | 'too-new'
  readonly version: string
  readonly required: string
}

/**
 * The learner's own Claude CLI: Dojo ships none. Look it up at each start, as it can update itself
 * meanwhile.
 *
 * It must be at least as new as `required`, which the SDK was built for, and share its major
 * version. The first in `folders` that qualifies wins; when none does, the newest one says why.
 */
export const findClaudeExecutable = (input: {
  folders: ReadonlyArray<string>
  required: string
}): Effect.Effect<ClaudeExecutable> =>
  Effect.gen(function* () {
    const { required } = input
    let newest: UnusableClaude | undefined
    for (const folder of input.folders) {
      const path = join(folder, 'claude')
      const version = yield* readVersion(path)
      if (version === undefined) continue
      const status = statusOf(version, required)
      if (status === 'ready') return { status, path, version, required }
      if (newest === undefined || compareVersions(version, newest.version) > 0)
        newest = { status, version, required }
    }
    return newest ?? { status: 'missing', required }
  })

/**
 * Where installers put `claude`. A Finder-launched app gets a bare PATH, so the native installer's
 * folder and Homebrew's are always searched.
 */
export const claudeFolders = (env: NodeJS.ProcessEnv): ReadonlyArray<string> => [
  ...new Set([
    ...(env['PATH'] ?? '').split(delimiter).filter(isAbsolute),
    join(homedir(), '.local/bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
  ]),
]

const SdkManifest = Schema.Struct({ claudeCodeVersion: Schema.String })

/** The Claude CLI version the SDK was built for, the oldest Dojo runs on. */
export function requiredClaudeVersion(): string {
  // The SDK's `exports` leave its package.json out, so it is read from beside the entry file.
  const entry = createRequire(import.meta.url).resolve('@anthropic-ai/claude-agent-sdk')
  const manifest: unknown = JSON.parse(readFileSync(join(dirname(entry), 'package.json'), 'utf8'))
  return Schema.decodeUnknownSync(SdkManifest)(manifest).claudeCodeVersion
}

// A missing, broken or hanging `claude`, or another program of that name, has no version.
const readVersion = (path: string) =>
  Effect.callback<string | undefined>((resume, signal) => {
    // The first run after an update is the slowest, while macOS checks the new binary.
    const options = { timeout: 10_000, killSignal: 'SIGKILL', signal } as const
    // A file macOS can't run, such as npm's stub before its install script, throws at once instead
    // of reaching the callback.
    try {
      execFile(path, ['--version'], options, (error, stdout) => {
        const version = /^(\d+\.\d+\.\d+) \(Claude Code\)/.exec(stdout)?.[1]
        resume(Effect.succeed(error === null ? version : undefined))
      })
    } catch {
      resume(Effect.undefined)
    }
  })

function statusOf(version: string, required: string): 'ready' | 'outdated' | 'too-new' {
  if (majorOf(version) > majorOf(required)) return 'too-new'
  return compareVersions(version, required) >= 0 ? 'ready' : 'outdated'
}

function majorOf(version: string): number {
  return Number.parseInt(version, 10)
}

function compareVersions(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true })
}
