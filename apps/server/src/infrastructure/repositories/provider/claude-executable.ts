import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join } from 'node:path'

import { Effect, Schema } from 'effect'

/** A Claude CLI. Without a `path`, the SDK finds the one it ships. */
export interface ClaudeExecutable {
  readonly path: string | undefined
  readonly version: string
}

/**
 * The learner's own Claude CLI, or the one the SDK ships. The learner's updates itself, so it knows
 * the newest models without a Dojo release. Look it up at each start, as it can update meanwhile.
 *
 * It must be at least as new as the shipped one, which the SDK was built for, and share its major
 * version. The first in `folders` that qualifies wins.
 */
export const findClaudeExecutable = (input: {
  folders: ReadonlyArray<string>
  shipped: ClaudeExecutable
}): Effect.Effect<ClaudeExecutable> =>
  Effect.gen(function* () {
    for (const folder of input.folders) {
      const path = join(folder, 'claude')
      const version = yield* readVersion(path)
      if (version !== undefined && canReplace(version, input.shipped.version)) {
        return { path, version }
      }
    }
    return input.shipped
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

/**
 * The Claude CLI the SDK ships. Packaged, it is unpacked from the asar, where the SDK's own lookup
 * cannot reach it; unpackaged, the SDK finds its optional dependency itself.
 */
export const shippedClaudeExecutable = (input: {
  isPackaged: boolean
  resourcesPath: string
  arch: string
}): ClaudeExecutable => ({
  path: input.isPackaged
    ? join(
        input.resourcesPath,
        'app.asar.unpacked/node_modules/@anthropic-ai',
        `claude-agent-sdk-darwin-${input.arch}`,
        'claude',
      )
    : undefined,
  version: shippedVersion(),
})

const SdkManifest = Schema.Struct({ claudeCodeVersion: Schema.String })

// The SDK's `exports` leave its package.json out, so it is read from beside the entry file.
function shippedVersion(): string {
  const entry = createRequire(import.meta.url).resolve('@anthropic-ai/claude-agent-sdk')
  const manifest: unknown = JSON.parse(readFileSync(join(dirname(entry), 'package.json'), 'utf8'))
  return Schema.decodeUnknownSync(SdkManifest)(manifest).claudeCodeVersion
}

// A missing, broken or hanging `claude`, or another program of that name, has no version.
const readVersion = (path: string) =>
  Effect.callback<string | undefined>((resume, signal) => {
    const options = { timeout: 5_000, killSignal: 'SIGKILL', signal } as const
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

function canReplace(candidate: string, shipped: string): boolean {
  const major = (version: string) => version.split('.')[0]
  return (
    major(candidate) === major(shipped) &&
    candidate.localeCompare(shipped, 'en', { numeric: true }) >= 0
  )
}
