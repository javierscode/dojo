import { readFileSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type {
  HookCallback,
  ModelInfo,
  Options,
  SDKAssistantMessageError,
  SDKMessage,
  SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk'
import { ApiKey, ModelId } from '@dojo/api-schema'
import { afterEach, describe, expect, it, vi } from '@effect/vitest'
import { Deferred, Effect, Fiber, Option, Redacted, Ref, Stream } from 'effect'

import { ClaudeCode } from '@/domain/entities/claude-code.entity'
import {
  type ProviderEvent,
  ProviderRepository,
  type SessionSpec,
} from '@/domain/repositories/provider.repository'
import { learningRecordContract } from '@/domain/services/learning-record-contract.service'
import { missionContract } from '@/domain/services/mission-contract.service'
import type { ContractIssue, ContractResult } from '@/domain/value-objects/contract-result.vo'
import { SessionNativeId } from '@/domain/value-objects/session-native-id.vo'

import {
  type ClaudeExecutable,
  claudeFolders,
  findClaudeExecutable,
  requiredClaudeVersion,
} from './claude-executable'
import { layer, type StartQuery } from './claude-provider.repository'
import { providerRepositoryConformance } from './provider.repository.conformance'

// These call Anthropic and run the Claude CLI, so they run on demand only, with DOJO_LIVE_TESTS=1.
const live = process.env['DOJO_LIVE_TESTS'] === '1'

const onThisMac = layer({
  claudeExecutable: findClaudeExecutable({
    folders: claudeFolders(process.env),
    required: requiredClaudeVersion(),
  }),
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe.runIf(live)('ClaudeProviderRepository', () => {
  providerRepositoryConformance(onThisMac)

  describe('given an API key Anthropic never issued', () => {
    it.effect('should fail the check as an invalid key', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const check = yield* provider.checkConnection({
          method: 'api-key',
          apiKey: Redacted.make(ApiKey.make('sk-ant-invalid-0000')),
        })

        // Then
        expect(check).toEqual('invalid-key')
      }).pipe(Effect.provide(onThisMac)),
    )
  })

  // Run on a Mac signed in to Claude Code. A key in the environment would otherwise win over the
  // login, so the test plants one the probe has to drop.
  describe("given this Mac's Claude Code login and an API key in the environment", () => {
    it.effect(
      'should find the login',
      () =>
        Effect.gen(function* () {
          // Given
          vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-invalid-0000')
          vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'invalid-0000')
          const provider = yield* ProviderRepository

          // When
          const check = yield* provider.checkConnection({ method: 'claude-code' })

          // Then
          expect(check).toEqual('passed')
        }).pipe(Effect.provide(onThisMac)),
      30_000,
    )
  })

  describe('given a MISSION.md that breaks its contract, written in a turn', () => {
    it.effect(
      'should have the tutor write it again, fixed, within the turn',
      () =>
        Effect.gen(function* () {
          // Given
          const provider = yield* ProviderRepository
          const folders = yield* temporaryFolders
          const session = yield* provider.open({
            cwd: folders.dojo,
            credentials: { method: 'claude-code' },
            systemPrompt: 'You are a terse assistant who writes files when asked.',
            model: Option.some(ModelId.make('claude-haiku-5-5')),
            effort: Option.none(),
            resume: Option.none(),
            // Nothing listens there: the turn needs none of the app's tools.
            mcp: { url: 'http://127.0.0.1:9/mcp', token: 't'.repeat(64) },
            validateWrite: (path, content) =>
              Effect.succeed(
                path.endsWith('MISSION.md')
                  ? issuesOf(missionContract(content)).map(
                      (issue) => `MISSION.md line ${issue.line}: ${issue.message}`,
                    )
                  : [],
              ),
          })
          const path = join(folders.dojo, 'MISSION.md')

          // When
          yield* session.send([
            {
              text: [
                `Use the Write tool to create ${path} with this content. If a hook reports issues`,
                'with the file, fix them by writing the whole file again with the Write tool.',
                '',
                BROKEN_MISSION,
              ].join('\n'),
            },
          ])
          const events = yield* untilTurnEnds(session.events)

          // Then
          const written = yield* Effect.promise(() => readFile(path, 'utf8'))
          expect({
            writtenAgain:
              events.filter((event) => event._tag === 'FileWritten' && event.path === path)
                .length >= 2,
            meetsContract: missionContract(written)._tag,
            last: events.at(-1),
          }).toEqual({
            writtenAgain: true,
            meetsContract: 'Valid',
            last: { _tag: 'TurnEnded', reason: 'completed' },
          })
        }).pipe(Effect.scoped, Effect.provide(onThisMac)),
      120_000,
    )
  })
})

describe("ClaudeProviderRepository's session", () => {
  describe('given a plain reply', () => {
    it.effect('should stream it as text between the start and the end of the turn', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect({
          first: events[0],
          between: [...new Set(events.slice(1, -1).map((event) => event._tag))],
          text: textOf(events),
          last: events.at(-1),
          nativeId: yield* session.nativeId,
        }).toEqual({
          first: { _tag: 'SessionStarted', nativeId: 'session-0' },
          between: ['TextDelta'],
          text: 'A haiku is a short Japanese poem of three lines, traditionally with five, seven, and five on-related sound units (morae), often evoking a moment in nature or a season.',
          last: { _tag: 'TurnEnded', reason: 'completed' },
          nativeId: 'session-0',
        })
      }).pipe(Effect.scoped, Effect.provide(layerWith(replayOf('text-reply')))),
    )
  })

  describe('given a Write', () => {
    it.effect('should show it running with its input, then done', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        const input = {
          file_path: '/private/tmp/dojo-recording/dojo/essay.md',
          content: recordedWriteContent('write-file'),
        }
        expect(events.filter((event) => event._tag === 'ToolActivity')).toEqual([
          {
            _tag: 'ToolActivity',
            toolUseId: 'toolu_01PKZcTxmYj6AQ7BMzPRcsgi',
            tool: 'Write',
            input,
            status: 'running',
          },
          {
            _tag: 'ToolActivity',
            toolUseId: 'toolu_01PKZcTxmYj6AQ7BMzPRcsgi',
            tool: 'Write',
            input,
            status: 'done',
            result:
              'File created successfully at: /private/tmp/dojo-recording/dojo/essay.md (file state is current in your context — no need to Read it back)',
          },
        ])
      }).pipe(Effect.scoped, Effect.provide(layerWith(replayOf('write-file')))),
    )
  })

  describe('given a Write streamed as it is written', () => {
    it.effect('should give its content as it grows, before the file is written', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        const written = events.findIndex((event) => event._tag === 'FileWritten')
        const progress = events
          .slice(0, written)
          .filter((event) => event._tag === 'FileWriteProgress')
        const contents = progress.map((event) => event.content)
        expect({
          steps: progress.length >= 2,
          grows: contents.every((content, at) => at === 0 || content.startsWith(contents[at - 1]!)),
          first: { toolUseId: progress[0]?.toolUseId, path: progress[0]?.path },
          last: contents.at(-1),
        }).toEqual({
          steps: true,
          grows: true,
          first: {
            toolUseId: 'toolu_01PKZcTxmYj6AQ7BMzPRcsgi',
            path: '/private/tmp/dojo-recording/dojo/essay.md',
          },
          last: recordedWriteContent('write-file'),
        })
      }).pipe(Effect.scoped, Effect.provide(layerWith(replayOf('write-file')))),
    )
  })

  describe("given an app tool's answer", () => {
    it.effect("should carry the answer's text with the tool's end", () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        const activity = {
          _tag: 'ToolActivity',
          toolUseId: 't1',
          tool: 'mcp__dojo__publish_lesson',
          input: { path: 'lessons/0001-ownership.md' },
        }
        expect(events.filter((event) => event._tag === 'ToolActivity')).toEqual([
          { ...activity, status: 'running' },
          {
            ...activity,
            status: 'done',
            result: 'Published lesson 1, Ownership and borrowing.\nIt has 1 warning.',
          },
        ])
      }).pipe(
        Effect.scoped,
        Effect.provide(
          layerWith(
            replayOf([
              init,
              toolUse('t1', 'mcp__dojo__publish_lesson', { path: 'lessons/0001-ownership.md' }),
              toolResultWith('t1', [
                { type: 'text', text: 'Published lesson 1, Ownership and borrowing.' },
                { type: 'text', text: 'It has 1 warning.' },
              ]),
              successResult('Lista.'),
            ]),
          ),
        ),
      ),
    )
  })

  describe('given a tool call a hook denied', () => {
    it.effect('should show it running, then failed', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        const activity = {
          _tag: 'ToolActivity',
          toolUseId: 'toolu_013QEgVAT7YhSbsvyeWRGPtV',
          tool: 'Read',
          input: { file_path: '/tmp/dojo-recording/outside.txt' },
        }
        expect(events.filter((event) => event._tag === 'ToolActivity')).toEqual([
          { ...activity, status: 'running' },
          {
            ...activity,
            status: 'failed',
            result: "PreToolUse:Read hook error: Dojo only reads files inside this Dojo's folder.",
          },
        ])
      }).pipe(Effect.scoped, Effect.provide(layerWith(replayOf('pre-tool-use-deny')))),
    )
  })

  describe('given an interrupted turn', () => {
    it.effect('should end the turn as interrupted', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect(events.at(-1)).toEqual({ _tag: 'TurnEnded', reason: 'interrupted' })
      }).pipe(Effect.scoped, Effect.provide(layerWith(replayOf('interrupt')))),
    )
  })

  describe('given a turn whose credentials were rejected', () => {
    it.effect('should end it as an auth failure', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect(events.at(-1)).toEqual({
          _tag: 'TurnEnded',
          reason: 'failed',
          kind: 'auth',
          message: 'Invalid API key · Please run /login',
          retryAt: Option.none(),
        })
      }).pipe(
        Effect.scoped,
        Effect.provide(
          layerWith(
            replayOf([
              init,
              apiError('authentication_failed', 'Invalid API key · Please run /login'),
              errorResult('Invalid API key · Please run /login'),
            ]),
          ),
        ),
      ),
    )
  })

  describe('given a turn the usage limit rejected until 18:00', () => {
    it.effect('should end it as a usage limit that resets at 18:00', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect(events.at(-1)).toEqual({
          _tag: 'TurnEnded',
          reason: 'failed',
          kind: 'usage-limit',
          message: "You've hit your limit · resets 6pm",
          retryAt: Option.some(SIX_PM),
        })
      }).pipe(
        Effect.scoped,
        Effect.provide(
          layerWith(
            replayOf([
              init,
              rejectedUntil(SIX_PM),
              apiError('rate_limit', "You've hit your limit · resets 6pm"),
              errorResult("You've hit your limit · resets 6pm"),
            ]),
          ),
        ),
      ),
    )
  })

  describe('given a turn the CLI would wait on until the usage limit resets at 18:00', () => {
    it.effect('should end it at once as a usage limit that resets at 18:00', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect(events.at(-1)).toEqual({
          _tag: 'TurnEnded',
          reason: 'failed',
          kind: 'usage-limit',
          message: `The usage limit was reached until ${SIX_PM.toISOString()}.`,
          retryAt: Option.some(SIX_PM),
        })
      }).pipe(
        Effect.scoped,
        Effect.provide(
          layerWith(replayOf([init, rejectedUntil(SIX_PM), waitingForUsageLimit(SIX_PM)])),
        ),
      ),
    )

    it.effect('should not end it again when its result comes', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const ended = yield* session.events.pipe(
          Stream.filter((event) => event._tag === 'TurnEnded'),
          Stream.take(2),
          Stream.runCollect,
        )

        // Then
        expect(
          ended.map((event) => (event.reason === 'failed' ? event.kind : event.reason)),
        ).toEqual(['usage-limit', 'completed'])
      }).pipe(
        Effect.scoped,
        Effect.provide(
          layerWith(
            replayOf([
              init,
              rejectedUntil(SIX_PM),
              waitingForUsageLimit(SIX_PM),
              errorResult("You've hit your limit · resets 6pm"),
              successResult('Hola'),
            ]),
          ),
        ),
      ),
    )
  })

  describe('given a turn whose API retries ran out', () => {
    it.effect('should end it as a lost connection', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect(events.at(-1)).toEqual({
          _tag: 'TurnEnded',
          reason: 'failed',
          kind: 'connection',
          message: 'Connection error.',
          retryAt: Option.none(),
        })
      }).pipe(
        Effect.scoped,
        Effect.provide(
          layerWith(
            replayOf([
              init,
              {
                type: 'system',
                subtype: 'api_retry',
                attempt: 10,
                max_retries: 10,
                retry_delay_ms: 32_000,
                error_status: null,
                error: 'unknown',
                uuid: UUID,
                session_id: 'session-0',
              },
              executionError('Connection error.'),
            ]),
          ),
        ),
      ),
    )
  })

  describe('given a turn that failed with no other sign', () => {
    it.effect('should end it as a crash', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect(events.at(-1)).toEqual({
          _tag: 'TurnEnded',
          reason: 'failed',
          kind: 'crash',
          message: 'The CLI stopped.',
          retryAt: Option.none(),
        })
      }).pipe(
        Effect.scoped,
        Effect.provide(layerWith(replayOf([init, executionError('The CLI stopped.')]))),
      ),
    )
  })

  describe('given a session to resume that Claude no longer has', () => {
    it.effect('should say the resume failed', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(
          spec({ cwd: '/d', resume: Option.some(SessionNativeId.make('n1')) }),
        )
        const events = yield* session.events.pipe(Stream.take(1), Stream.runCollect)

        // Then
        expect(events).toEqual([{ _tag: 'ResumeFailed' }])
      }).pipe(Effect.scoped, Effect.provide(layerWith(replayOf([resumeTargetNotFound('n1')])))),
    )
  })

  describe('given a turn to stop', () => {
    it.effect("should interrupt the CLI's query once", () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        const session = yield* provider.open(spec({ cwd: '/d' }))

        // When
        yield* session.interrupt

        // Then
        expect(replay.calls.interrupts).toEqual(1)
      }).pipe(Effect.scoped),
    )
  })

  describe('given a message to send', () => {
    it.effect('should feed it to the streaming prompt', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        const session = yield* provider.open(spec({ cwd: '/d' }))

        // When
        yield* session.send([{ text: 'hi' }])

        // Then
        const prompt = replay.calls.prompt?.[Symbol.asyncIterator]()
        const first = yield* Effect.promise(async () => prompt?.next())
        expect(first?.value).toEqual({
          type: 'user',
          message: { role: 'user', content: 'hi' },
          parent_tool_use_id: null,
        })
      }).pipe(Effect.scoped),
    )
  })

  describe('given two messages sent together', () => {
    it.effect('should feed them as one user message, each its own block, in order', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        const session = yield* provider.open(spec({ cwd: '/d' }))

        // When
        yield* session.send([{ text: 'a' }, { text: 'b' }])

        // Then
        const prompt = replay.calls.prompt?.[Symbol.asyncIterator]()
        const first = yield* Effect.promise(async () => prompt?.next())
        expect(first?.value).toEqual({
          type: 'user',
          message: {
            role: 'user',
            content: [
              { type: 'text', text: 'a' },
              { type: 'text', text: 'b' },
            ],
          },
          parent_tool_use_id: null,
        })
      }).pipe(Effect.scoped),
    )
  })

  describe('given a session whose scope ends normally', () => {
    it.effect('should close the CLI once', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))

        // When
        yield* Effect.scoped(
          Effect.gen(function* () {
            const session = yield* provider.open(spec({ cwd: '/d' }))
            yield* untilTurnEnds(session.events)
          }),
        )

        // Then
        expect(replay.calls.closes).toEqual(1)
      }),
    )
  })

  describe('given a session interrupted mid-stream', () => {
    it.effect('should close the CLI once', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        const streaming = yield* Deferred.make<void>()
        const fiber = yield* Effect.scoped(
          Effect.gen(function* () {
            const session = yield* provider.open(spec({ cwd: '/d' }))
            yield* session.events.pipe(
              Stream.tap(() => Deferred.succeed(streaming, undefined)),
              Stream.runDrain,
            )
          }),
        ).pipe(Effect.forkChild)
        yield* Deferred.await(streaming)

        // When
        yield* Fiber.interrupt(fiber)

        // Then
        expect(replay.calls.closes).toEqual(1)
      }),
    )
  })

  describe('given a model to change to', () => {
    it.effect('should set it on the CLI', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        const session = yield* provider.open(spec({ cwd: '/d' }))

        // When
        yield* session.setModel(ModelId.make('sonnet'))

        // Then
        expect(replay.calls.controls).toEqual([{ setModel: 'sonnet' }])
      }).pipe(Effect.scoped),
    )
  })

  describe('given an effort to change to', () => {
    it.effect('should apply it as the effort level', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        const session = yield* provider.open(spec({ cwd: '/d' }))

        // When
        yield* session.setEffort(Option.some('high'))

        // Then
        expect(replay.calls.controls).toEqual([{ applyFlagSettings: { effortLevel: 'high' } }])
      }).pipe(Effect.scoped),
    )

    it.effect('should clear the level for Default, so the model uses its own', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        const session = yield* provider.open(spec({ cwd: '/d' }))

        // When
        yield* session.setEffort(Option.none())

        // Then
        expect(replay.calls.controls).toEqual([{ applyFlagSettings: { effortLevel: null } }])
      }).pipe(Effect.scoped),
    )
  })

  describe('given API key credentials', () => {
    it.effect('should start an isolated session with the key', () =>
      Effect.gen(function* () {
        // Given
        vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'token-from-the-shell')
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))

        // When
        yield* provider.open(
          spec({
            cwd: '/d',
            credentials: {
              method: 'api-key',
              apiKey: Redacted.make(ApiKey.make('sk-ant-test-0000')),
            },
          }),
        )

        // Then
        expect(isolationOf(replay.calls.options)).toEqual({
          cwd: '/d',
          settingSources: [],
          strictMcpConfig: true,
          tools: ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'WebSearch', 'WebFetch'],
          permissionMode: 'bypassPermissions',
          allowDangerouslySkipPermissions: true,
          includePartialMessages: true,
          systemPrompt: 'Teach.',
          apiKey: 'sk-ant-test-0000',
          authToken: undefined,
          startupFailureResults: '1',
        })
      }).pipe(Effect.scoped),
    )
  })

  describe("given the app's MCP server and the session's token", () => {
    it.effect('should reach the server with the token and allow its tools', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))

        // When
        yield* provider.open(
          spec({ cwd: '/d', mcp: { url: 'http://127.0.0.1:4100/mcp', token: 'a1b2' } }),
        )

        // Then
        expect({
          mcpServers: replay.calls.options?.mcpServers,
          allowedTools: replay.calls.options?.allowedTools,
        }).toEqual({
          mcpServers: {
            dojo: {
              type: 'http',
              url: 'http://127.0.0.1:4100/mcp',
              headers: { Authorization: 'Bearer a1b2' },
            },
          },
          allowedTools: [
            'mcp__dojo__propose_lesson',
            'mcp__dojo__publish_lesson',
            'mcp__dojo__give_feedback',
          ],
        })
      }).pipe(Effect.scoped),
    )
  })

  describe('given Claude Code credentials and Anthropic credentials in the environment', () => {
    it.effect('should start the session without them', () =>
      Effect.gen(function* () {
        // Given
        vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-from-the-shell')
        vi.stubEnv('ANTHROPIC_AUTH_TOKEN', 'token-from-the-shell')
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))

        // When
        yield* provider.open(spec({ cwd: '/d' }))

        // Then
        const env = replay.calls.options?.env ?? {}
        expect({
          apiKey: 'ANTHROPIC_API_KEY' in env,
          authToken: 'ANTHROPIC_AUTH_TOKEN' in env,
        }).toEqual({ apiKey: false, authToken: false })
      }).pipe(Effect.scoped),
    )
  })

  describe('given a Read outside the Dojo', () => {
    it.effect('should deny it from the PreToolUse hook', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: '/d' }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: '/d',
          tool: 'Read',
          input: { file_path: '/etc/hosts' },
        })

        // Then
        expect(output).toEqual({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: "Dojo's tutor can only read inside its Dojo.",
          },
        })
      }).pipe(Effect.scoped),
    )
  })

  describe('given a Dojo folder reached through a symlink', () => {
    it.effect("should let the agent write to the folder's resolved path", () =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.linkedDojo }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Write',
          input: { file_path: join(folders.dojo, 'lessons', '0001-x.md'), content: '# x' },
        })

        // Then
        expect(output).toEqual({})
      }).pipe(Effect.scoped),
    )
  })

  describe('given a symlink inside the Dojo that points out of it', () => {
    it.effect('should deny a Read through it', () =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.dojo }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Read',
          input: { file_path: join(folders.dojo, 'escape', 'secret.txt') },
        })

        // Then
        expect(output).toEqual({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: "Dojo's tutor can only read inside its Dojo.",
          },
        })
      }).pipe(Effect.scoped),
    )
  })

  describe('given a Glob whose pattern climbs out of the Dojo', () => {
    it.effect('should deny it', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: '/d' }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: '/d',
          tool: 'Glob',
          input: { pattern: '../**/*.md' },
        })

        // Then
        expect(output).toEqual({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: "Dojo's tutor can only read inside its Dojo.",
          },
        })
      }).pipe(Effect.scoped),
    )
  })

  // The CLI trims each path and expands a leading `~` before it runs the tool.
  describe.each([
    { tool: 'Grep', input: { pattern: 'ssh', path: '~' } },
    { tool: 'Glob', input: { pattern: '*', path: '~' } },
    { tool: 'Grep', input: { pattern: 'ssh', path: '~/.ssh' } },
    { tool: 'Glob', input: { pattern: '*', path: '~/.ssh' } },
    { tool: 'Read', input: { file_path: '~/.ssh/id_ed25519' } },
    { tool: 'Grep', input: { pattern: 'ssh', path: ' /etc' } },
    { tool: 'Grep', input: { pattern: 'ssh', path: ' ..' } },
    { tool: 'Glob', input: { pattern: '*', path: '  ..' } },
    { tool: 'Glob', input: { pattern: '~/.ssh/*' } },
    { tool: 'Glob', input: { pattern: '~/**/*' } },
    { tool: 'Glob', input: { pattern: ' /etc/*' } },
    { tool: 'Glob', input: { pattern: ' ../**/*.md' } },
  ])('given a $tool with $input that the CLI reads outside the Dojo', ({ tool, input }) => {
    it.effect('should deny it', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: '/d' }))

        // When
        const output = yield* preToolUse(replay.calls.options, { cwd: '/d', tool, input })

        // Then
        expect(output).toEqual({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: "Dojo's tutor can only read inside its Dojo.",
          },
        })
      }).pipe(Effect.scoped),
    )
  })

  describe('given a Grep whose path inside the Dojo starts with a space', () => {
    it.effect('should allow it', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: '/d' }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: '/d',
          tool: 'Grep',
          input: { pattern: 'x', path: ' lessons' },
        })

        // Then
        expect(output).toEqual({})
      }).pipe(Effect.scoped),
    )
  })

  describe('given a Write under .dojo/', () => {
    it.effect('should deny it', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: '/d' }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: '/d',
          tool: 'Write',
          input: { file_path: '/d/.dojo/dojo.json', content: '{}' },
        })

        // Then
        expect(output).toEqual({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason:
              "Dojo's tutor can only write inside its Dojo, and never under .dojo/.",
          },
        })
      }).pipe(Effect.scoped),
    )
  })
})

describe("ClaudeProviderRepository's written files", () => {
  describe('given a Write', () => {
    it.effect('should say the file was written once its tool is done', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect(
          events.flatMap((event): ReadonlyArray<unknown> =>
            event._tag === 'ToolActivity'
              ? [`${event.tool} ${event.status}`]
              : event._tag === 'FileWritten'
                ? [event]
                : [],
          ),
        ).toEqual([
          'Write running',
          'Write done',
          { _tag: 'FileWritten', path: '/private/tmp/dojo-recording/dojo/essay.md' },
        ])
      }).pipe(Effect.scoped, Effect.provide(layerWith(replayOf('write-file')))),
    )
  })

  describe('given a Write the hook sent back, written again', () => {
    it.effect('should say the file was written each time', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect(events.filter((event) => event._tag === 'FileWritten')).toEqual([
          { _tag: 'FileWritten', path: '/private/tmp/dojo-recording/dojo/notes.md' },
          { _tag: 'FileWritten', path: '/private/tmp/dojo-recording/dojo/notes.md' },
        ])
      }).pipe(Effect.scoped, Effect.provide(layerWith(replayOf('post-tool-use-issues.block')))),
    )
  })

  describe('given an Edit that failed, and a Read', () => {
    it.effect('should say no file was written', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const session = yield* provider.open(spec({ cwd: '/d' }))
        const events = yield* untilTurnEnds(session.events)

        // Then
        expect(events.filter((event) => event._tag === 'FileWritten')).toEqual([])
      }).pipe(
        Effect.scoped,
        Effect.provide(
          layerWith(
            replayOf([
              init,
              toolUse('t1', 'Edit', {
                file_path: '/d/MISSION.md',
                old_string: 'a',
                new_string: 'b',
              }),
              toolResult('t1', true),
              toolUse('t2', 'Read', { file_path: '/d/MISSION.md' }),
              toolResult('t2', false),
              successResult('Hecho'),
            ]),
          ),
        ),
      ),
    )
  })

  describe('given a Write or an Edit to a learning record already written', () => {
    it.effect.each(['Write', 'Edit'])('should deny the %s from the PreToolUse hook', (tool) =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        const record = join(folders.dojo, 'learning-records', '0005-x.md')
        yield* writeText(record, '---\nkind: prior\n---\n# X\nY\n')
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.dojo }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool,
          input: { file_path: record, content: '# Z', old_string: 'Y', new_string: 'Z' },
        })

        // Then
        expect(output).toEqual({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason:
              'This learning record meets its format, so it is never edited again: write a new one that supersedes it. A record can be written again only while the app still reports issues with it.',
          },
        })
      }).pipe(Effect.scoped),
    )

    it.effect('should allow a Write to a record the app still reports issues with', () =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        const record = join(folders.dojo, 'learning-records', '0005-x.md')
        yield* writeText(record, '# X\nY\n')
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.dojo, validateWrite: recordValidator }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Write',
          input: { file_path: record, content: '---\nkind: prior\n---\n# X\nY\n' },
        })

        // Then
        expect(output).toEqual({})
      }).pipe(Effect.scoped),
    )

    it.effect('should allow a Write of a new record', () =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        yield* writeText(join(folders.dojo, 'learning-records', '0005-x.md'), '# X\n')
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.dojo }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Write',
          input: { file_path: join(folders.dojo, 'learning-records', '0008-y.md'), content: '# Y' },
        })

        // Then
        expect(output).toEqual({})
      }).pipe(Effect.scoped),
    )
  })

  describe('given a Write of a new file the app could not show by its name', () => {
    it.effect.each([
      [
        'learning-records/notes.md',
        "A learning record's file is named NNNN-<slug>.md, as in 0007-asignar-un-string.md: four digits, a dash, then lowercase letters, digits and dashes.",
      ],
      [
        'learning-records/0005-y.md',
        'Another learning record already has that number. Number a new record from the highest existing one.',
      ],
      [
        'reference/Cheat Sheet.md',
        "A reference's file is named <dash-case-name>.md, as in borrow-checker.md: lowercase letters, digits and dashes only.",
      ],
    ] as const)('should deny %s, saying how to name it', ([file, reason]) =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        yield* writeText(join(folders.dojo, 'learning-records', '0005-x.md'), '# X\n')
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.dojo }))

        // When
        const output = yield* preToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Write',
          input: { file_path: join(folders.dojo, file), content: '# Y' },
        })

        // Then
        expect(output).toEqual({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: reason,
          },
        })
      }).pipe(Effect.scoped),
    )
  })

  describe('given a Write of a MISSION.md that breaks its contract', () => {
    it.effect('should send its issues back from the PostToolUse hook', () =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        const validator = yield* missionValidator
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.dojo, validateWrite: validator.validateWrite }))
        const path = join(folders.dojo, 'MISSION.md')

        // When
        const output = yield* postToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Write',
          input: { file_path: path, content: BROKEN_MISSION },
        })

        // Then
        expect({ output, checked: yield* Ref.get(validator.calls) }).toEqual({
          output: { decision: 'block', reason: CONSTRAINTS_ISSUE },
          checked: [{ path, content: BROKEN_MISSION }],
        })
      }).pipe(Effect.scoped),
    )

    it.effect('should send each issue on its own line', () =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(
          spec({
            cwd: folders.dojo,
            validateWrite: () => Effect.succeed(['MISSION.md line 1: a.', 'MISSION.md line 2: b.']),
          }),
        )

        // When
        const output = yield* postToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Write',
          input: { file_path: join(folders.dojo, 'MISSION.md'), content: 'x' },
        })

        // Then
        expect(output).toEqual({
          decision: 'block',
          reason: 'MISSION.md line 1: a.\nMISSION.md line 2: b.',
        })
      }).pipe(Effect.scoped),
    )
  })

  describe('given an Edit that leaves MISSION.md breaking its contract', () => {
    it.effect('should check the file as it is on disk', () =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        const path = join(folders.dojo, 'MISSION.md')
        yield* writeText(path, BROKEN_MISSION)
        const validator = yield* missionValidator
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.dojo, validateWrite: validator.validateWrite }))

        // When
        const output = yield* postToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Edit',
          input: { file_path: path, old_string: 'Bluetooth', new_string: 'Wi-Fi' },
        })

        // Then
        expect({ output, checked: yield* Ref.get(validator.calls) }).toEqual({
          output: { decision: 'block', reason: CONSTRAINTS_ISSUE },
          checked: [{ path, content: BROKEN_MISSION }],
        })
      }).pipe(Effect.scoped),
    )
  })

  describe('given a Write of a MISSION.md that meets its contract', () => {
    it.effect('should send nothing back', () =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        const validator = yield* missionValidator
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.dojo, validateWrite: validator.validateWrite }))

        // When
        const output = yield* postToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Write',
          input: { file_path: join(folders.dojo, 'MISSION.md'), content: VALID_MISSION },
        })

        // Then
        expect(output).toEqual({})
      }).pipe(Effect.scoped),
    )
  })

  describe('given a tool that writes nothing', () => {
    it.effect('should check nothing', () =>
      Effect.gen(function* () {
        // Given
        const folders = yield* temporaryFolders
        const validator = yield* missionValidator
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.open(spec({ cwd: folders.dojo, validateWrite: validator.validateWrite }))

        // When
        const output = yield* postToolUse(replay.calls.options, {
          cwd: folders.dojo,
          tool: 'Read',
          input: { file_path: join(folders.dojo, 'MISSION.md') },
        })

        // Then
        expect({ output, checked: yield* Ref.get(validator.calls) }).toEqual({
          output: {},
          checked: [],
        })
      }).pipe(Effect.scoped),
    )
  })
})

describe("ClaudeProviderRepository's CLI", () => {
  describe('given a CLI that updates itself after a session opens', () => {
    it.effect('should run the session on the one it found, outdated from the update on', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const installed = yield* Ref.make(ready('/old/claude', '2.1.100'))
        const provider = yield* ProviderRepository.pipe(
          Effect.provide(layerWith(replay, Ref.get(installed))),
        )
        const session = yield* provider.open(spec({ cwd: '/tmp/dojo' }))
        const before = yield* session.outdated

        // When
        yield* Ref.set(installed, ready('/new/claude', '2.1.101'))

        // Then
        expect({
          executable: replay.calls.options?.pathToClaudeCodeExecutable,
          before,
          after: yield* session.outdated,
        }).toEqual({ executable: '/old/claude', before: false, after: true })
      }),
    )
  })

  describe('given a CLI removed after a session opens', () => {
    it.effect('should keep the session, as no other could open', () =>
      Effect.gen(function* () {
        // Given
        const installed = yield* Ref.make(ready('/old/claude', '2.1.100'))
        const provider = yield* ProviderRepository.pipe(
          Effect.provide(layerWith(replayOf('text-reply'), Ref.get(installed))),
        )
        const session = yield* provider.open(spec({ cwd: '/tmp/dojo' }))

        // When
        yield* Ref.set(installed, { status: 'missing', required: '2.1.100' })

        // Then
        expect(yield* session.outdated).toEqual(false)
      }),
    )
  })

  describe('given a CLI Dojo can run on', () => {
    it.effect('should say Claude Code is ready', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* ProviderRepository

        // When
        const claudeCode = yield* provider.claudeCode

        // Then
        expect(claudeCode).toEqual(
          new ClaudeCode({
            status: 'ready',
            installed: Option.some('2.1.100'),
            required: '2.1.100',
          }),
        )
      }).pipe(Effect.provide(layerWith(replayOf('text-reply')))),
    )
  })

  describe.each<{ found: ClaudeExecutable; installed: Option.Option<string> }>([
    { found: { status: 'missing', required: '2.1.100' }, installed: Option.none() },
    {
      found: { status: 'outdated', version: '2.1.99', required: '2.1.100' },
      installed: Option.some('2.1.99'),
    },
    {
      found: { status: 'too-new', version: '3.0.0', required: '2.1.100' },
      installed: Option.some('3.0.0'),
    },
  ])('given a CLI that is $found.status', ({ found, installed }) => {
    it.effect('should say so, and fail what needs it without starting any', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply')
        const provider = yield* ProviderRepository.pipe(
          Effect.provide(layerWith(replay, Effect.succeed(found))),
        )

        // When
        const claudeCode = yield* provider.claudeCode
        const errors = yield* Effect.all([
          Effect.flip(provider.listModels({ method: 'claude-code' })),
          Effect.flip(provider.checkConnection({ method: 'claude-code' })),
          Effect.flip(Effect.scoped(provider.open(spec({ cwd: '/tmp/dojo' })))),
        ])

        // Then
        expect({
          claudeCode,
          errors: errors.map((error) => error._tag),
          starts: replay.calls.starts,
        }).toEqual({
          claudeCode: new ClaudeCode({ status: found.status, installed, required: '2.1.100' }),
          errors: ['InfrastructureException', 'InfrastructureException', 'InfrastructureException'],
          starts: 0,
        })
      }),
    )
  })
})

describe("ClaudeProviderRepository's models", () => {
  describe('given the models the SDK lists', () => {
    it.effect('should map each, with no levels for a model without effort', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply', [
          {
            value: 'sonnet',
            displayName: 'Sonnet 5.5',
            description: 'Balanced',
            supportsEffort: true,
            supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'],
          },
          {
            value: 'haiku',
            displayName: 'Haiku 5.5',
            description: 'Fastest',
            supportsEffort: false,
            supportedEffortLevels: ['low'],
          },
        ])
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))

        // When
        const models = yield* provider.listModels({ method: 'claude-code' })

        // Then
        expect({
          models: models.map(({ id, name, description, efforts }) => ({
            id,
            name,
            description,
            efforts,
          })),
          closes: replay.calls.closes,
        }).toEqual({
          models: [
            {
              id: 'sonnet',
              name: 'Sonnet 5.5',
              description: 'Balanced',
              efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
            },
            { id: 'haiku', name: 'Haiku 5.5', description: 'Fastest', efforts: [] },
          ],
          closes: 1,
        })
      }),
    )

    it.effect('should ask the CLI once per connection method', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply', [
          { value: 'haiku', displayName: 'Haiku 5.5', description: 'Fastest' },
        ])
        const provider = yield* ProviderRepository.pipe(Effect.provide(layerWith(replay)))
        yield* provider.listModels({ method: 'claude-code' })

        // When
        yield* provider.listModels({ method: 'claude-code' })
        yield* provider.listModels({
          method: 'api-key',
          apiKey: Redacted.make(ApiKey.make('sk-ant-test-0000')),
        })

        // Then
        expect({
          starts: replay.calls.starts,
          apiKey: replay.calls.options?.env?.['ANTHROPIC_API_KEY'],
        }).toEqual({
          starts: 2,
          apiKey: 'sk-ant-test-0000',
        })
      }),
    )
  })

  describe('given a CLI that updates itself after a list', () => {
    it.effect('should ask the new version', () =>
      Effect.gen(function* () {
        // Given
        const replay = replayOf('text-reply', [
          { value: 'haiku', displayName: 'Haiku 5.5', description: 'Fastest' },
        ])
        const installed = yield* Ref.make(ready('/old/claude', '2.1.100'))
        const provider = yield* ProviderRepository.pipe(
          Effect.provide(layerWith(replay, Ref.get(installed))),
        )
        yield* provider.listModels({ method: 'claude-code' })
        yield* Ref.set(installed, ready('/new/claude', '2.1.101'))

        // When
        yield* provider.listModels({ method: 'claude-code' })

        // Then
        expect({
          starts: replay.calls.starts,
          executable: replay.calls.options?.pathToClaudeCodeExecutable,
        }).toEqual({ starts: 2, executable: '/new/claude' })
      }),
    )
  })
})

function ready(path: string, version: string): ClaudeExecutable {
  return { status: 'ready', path, version, required: '2.1.100' }
}

// Failures can't be recorded on demand, so these build the SDK's messages from its declared shapes,
// leaving out the usage and timing fields the adapter never reads.
const UUID = '00000000-0000-4000-8000-000000000000'

const SIX_PM = new Date(2026, 11, 20, 18, 0)

const init = {
  type: 'system',
  subtype: 'init',
  session_id: 'session-0',
  uuid: UUID,
} as unknown as SDKMessage

function apiError(error: SDKAssistantMessageError, text: string): SDKMessage {
  return {
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'text', text }] },
    parent_tool_use_id: null,
    error,
    uuid: UUID,
    session_id: 'session-0',
  } as unknown as SDKMessage
}

function rejectedUntil(resetsAt: Date): SDKMessage {
  return {
    type: 'rate_limit_event',
    rate_limit_info: {
      status: 'rejected',
      resetsAt: resetsAt.getTime() / 1000,
      rateLimitType: 'five_hour',
    },
    uuid: UUID,
    session_id: 'session-0',
  } as unknown as SDKMessage
}

// What the CLI sends when it waits for the usage limit to reset instead of ending the turn.
function waitingForUsageLimit(resetsAt: Date): SDKMessage {
  return {
    type: 'system',
    subtype: 'api_retry',
    attempt: 1,
    max_retries: 10,
    retry_delay_ms: 3_600_000,
    error_status: 429,
    error: 'rate_limit',
    usage_limit: { rate_limit_type: 'five_hour', resets_at: resetsAt.getTime() / 1000 },
    uuid: UUID,
    session_id: 'session-0',
  } as unknown as SDKMessage
}

function successResult(text: string): SDKMessage {
  return {
    type: 'result',
    subtype: 'success',
    is_error: false,
    result: text,
    uuid: UUID,
    session_id: 'session-0',
  } as unknown as SDKMessage
}

// The CLI ends a turn an API error stopped as a success flagged as an error, with the error's text.
function errorResult(text: string): SDKMessage {
  return {
    type: 'result',
    subtype: 'success',
    is_error: true,
    result: text,
    terminal_reason: 'api_error',
    uuid: UUID,
    session_id: 'session-0',
  } as unknown as SDKMessage
}

// What the CLI writes, and nothing before it, when --resume names a conversation it cannot find.
function resumeTargetNotFound(sessionId: string): SDKMessage {
  return {
    type: 'result',
    subtype: 'error_during_execution',
    is_error: true,
    errors: [`No conversation found with session ID: ${sessionId}`],
    startup_failure_reason: 'resume_target_not_found',
    uuid: UUID,
    session_id: sessionId,
  } as unknown as SDKMessage
}

function executionError(error: string): SDKMessage {
  return {
    type: 'result',
    subtype: 'error_during_execution',
    is_error: true,
    errors: [error],
    uuid: UUID,
    session_id: 'session-0',
  } as unknown as SDKMessage
}

function toolUse(id: string, name: string, input: Record<string, unknown>): SDKMessage {
  return {
    type: 'assistant',
    message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] },
    parent_tool_use_id: null,
    uuid: UUID,
    session_id: 'session-0',
  } as unknown as SDKMessage
}

function toolResultWith(id: string, content: ReadonlyArray<unknown>): SDKMessage {
  return {
    type: 'user',
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] },
    parent_tool_use_id: null,
    uuid: UUID,
    session_id: 'session-0',
  } as unknown as SDKMessage
}

function toolResult(id: string, isError: boolean): SDKMessage {
  return {
    type: 'user',
    message: {
      role: 'user',
      content: [{ type: 'tool_result', tool_use_id: id, content: 'ok', is_error: isError }],
    },
    parent_tool_use_id: null,
    uuid: UUID,
    session_id: 'session-0',
  } as unknown as SDKMessage
}

const VALID_MISSION =
  '# Rust\nPorque sí.\n## Success looks like\n- a\n## Constraints\n- b\n## Out of scope\n- Bluetooth\n'
const BROKEN_MISSION =
  '# Rust\nPorque sí.\n## Success looks like\n- a\n- b\n- c\n## Out of scope\n- Bluetooth\n'
const CONSTRAINTS_ISSUE =
  'MISSION.md line 7: MISSION.md needs a "## Constraints" section after "## Success looks like".'

// Stands in for the supervisor's contracts: only a MISSION.md without Constraints has an issue.
const missionValidator = Effect.gen(function* () {
  const calls = yield* Ref.make<ReadonlyArray<{ path: string; content: string }>>([])
  const validateWrite: SessionSpec['validateWrite'] = (path, content) =>
    Ref.update(calls, (all) => [...all, { path, content }]).pipe(
      Effect.as(
        path.endsWith('MISSION.md') && !content.includes('## Constraints')
          ? [CONSTRAINTS_ISSUE]
          : [],
      ),
    )
  return { calls, validateWrite }
})

// Stands in for the supervisor's contracts on learning records, which it checks for real.
const recordValidator: SessionSpec['validateWrite'] = (path, content) =>
  Effect.succeed(
    issuesOf(learningRecordContract({ text: content, fileName: basename(path), existing: [] })).map(
      (issue) => issue.message,
    ),
  )

function issuesOf<A>(result: ContractResult<A>): ReadonlyArray<ContractIssue> {
  return result._tag === 'Issues' ? result.issues : []
}

function writeText(path: string, text: string) {
  return Effect.promise(async () => {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, text)
  })
}

const fixturesFolder = fileURLToPath(new URL('./fixtures/', import.meta.url))

const layerWith = (
  replay: Replay,
  claudeExecutable: Effect.Effect<ClaudeExecutable> = Effect.succeed(
    ready('/installed/claude', '2.1.100'),
  ),
) => layer({ claudeExecutable, query: replay.start })

const spec = (overrides: Partial<SessionSpec> & Pick<SessionSpec, 'cwd'>): SessionSpec => ({
  credentials: { method: 'claude-code' },
  systemPrompt: 'Teach.',
  model: Option.none(),
  effort: Option.none(),
  resume: Option.none(),
  mcp: { url: 'http://127.0.0.1:4100/mcp', token: 't'.repeat(64) },
  validateWrite: () => Effect.succeed([]),
  ...overrides,
})

const untilTurnEnds = <E>(events: Stream.Stream<ProviderEvent, E>) =>
  events.pipe(
    Stream.takeUntil((event) => event._tag === 'TurnEnded'),
    Stream.runCollect,
  )

const textOf = (events: ReadonlyArray<ProviderEvent>) =>
  events.flatMap((event) => (event._tag === 'TextDelta' ? [event.text] : [])).join('')

interface Replay {
  readonly start: StartQuery
  readonly calls: {
    prompt: AsyncIterable<SDKUserMessage> | undefined
    options: Options | undefined
    starts: number
    closes: number
    interrupts: number
    /** The control requests the session received, in order. */
    controls: Array<{ setModel: string | undefined } | { applyFlagSettings: unknown }>
  }
}

// Plays a recorded session, or the given messages, then waits, as the CLI does, until it is closed. supportedModels
// answers `models`.
function replayOf(
  scenario: string | ReadonlyArray<SDKMessage>,
  models: ReadonlyArray<ModelInfo> = [],
): Replay {
  const messages = typeof scenario === 'string' ? readFixture(scenario) : scenario
  const calls: Replay['calls'] = {
    prompt: undefined,
    options: undefined,
    starts: 0,
    closes: 0,
    interrupts: 0,
    controls: [],
  }
  const start: StartQuery = ({ prompt, options }) => {
    calls.prompt = prompt
    calls.options = options
    calls.starts += 1
    let closed = false
    const waiting: Array<() => void> = []
    return {
      setModel: async (model) => {
        calls.controls.push({ setModel: model })
      },
      applyFlagSettings: async (settings) => {
        calls.controls.push({ applyFlagSettings: settings })
      },
      supportedModels: async () => [...models],
      close: () => {
        calls.closes += 1
        closed = true
        for (const wake of waiting.splice(0)) wake()
      },
      interrupt: async () => {
        calls.interrupts += 1
      },
      [Symbol.asyncIterator]: () => {
        let next = 0
        return {
          next: () => {
            const message = messages[next]
            if (!closed && message !== undefined) {
              next += 1
              return Promise.resolve({ done: false, value: message })
            }
            return new Promise<IteratorResult<SDKMessage>>((resolve) => {
              const end = () => resolve({ done: true, value: undefined })
              if (closed) end()
              else waiting.push(end)
            })
          },
          return: () => Promise.resolve({ done: true, value: undefined }),
        }
      },
    }
  }
  return { start, calls }
}

function readFixture(scenario: string): ReadonlyArray<SDKMessage> {
  return readFileSync(`${fixturesFolder}${scenario}.jsonl`, 'utf8')
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as SDKMessage)
}

function recordedWriteContent(scenario: string): string {
  for (const message of readFixture(scenario)) {
    if (message.type !== 'assistant') continue
    for (const block of message.message.content) {
      if (block.type === 'tool_use' && block.name === 'Write') {
        return (block.input as { content: string }).content
      }
    }
  }
  return ''
}

function isolationOf(options: Options | undefined) {
  return {
    cwd: options?.cwd,
    settingSources: options?.settingSources,
    strictMcpConfig: options?.strictMcpConfig,
    tools: options?.tools,
    permissionMode: options?.permissionMode,
    allowDangerouslySkipPermissions: options?.allowDangerouslySkipPermissions,
    includePartialMessages: options?.includePartialMessages,
    systemPrompt: options?.systemPrompt,
    apiKey: options?.env?.['ANTHROPIC_API_KEY'],
    authToken: options?.env?.['ANTHROPIC_AUTH_TOKEN'],
    startupFailureResults: options?.env?.['CLAUDE_CODE_STARTUP_FAILURE_RESULTS'],
  }
}

function preToolUse(
  options: Options | undefined,
  call: { cwd: string; tool: string; input: Record<string, unknown> },
) {
  const hooks: ReadonlyArray<HookCallback> = (options?.hooks?.PreToolUse ?? []).flatMap(
    (matcher) => matcher.hooks,
  )
  return Effect.promise(async () => {
    const outputs = []
    for (const hook of hooks) {
      outputs.push(
        await hook(
          {
            hook_event_name: 'PreToolUse',
            session_id: 'session-0',
            transcript_path: '',
            cwd: call.cwd,
            tool_name: call.tool,
            tool_input: call.input,
            tool_use_id: 'toolu_test',
          },
          'toolu_test',
          { signal: new AbortController().signal },
        ),
      )
    }
    return outputs.length === 1 ? outputs[0] : outputs
  })
}

function postToolUse(
  options: Options | undefined,
  call: { cwd: string; tool: string; input: Record<string, unknown> },
) {
  const hooks: ReadonlyArray<HookCallback> = (options?.hooks?.PostToolUse ?? []).flatMap(
    (matcher) => matcher.hooks,
  )
  return Effect.promise(async () => {
    const outputs = []
    for (const hook of hooks) {
      outputs.push(
        await hook(
          {
            hook_event_name: 'PostToolUse',
            session_id: 'session-0',
            transcript_path: '',
            cwd: call.cwd,
            tool_name: call.tool,
            tool_input: call.input,
            tool_response: {},
            tool_use_id: 'toolu_test',
          },
          'toolu_test',
          { signal: new AbortController().signal },
        ),
      )
    }
    return outputs.length === 1 ? outputs[0] : outputs
  })
}

// A Dojo folder in the temporary directory, which on macOS is itself behind a symlink, with a
// second link to it and a link inside it that points out.
const temporaryFolders = Effect.acquireRelease(
  Effect.promise(async () => {
    const base = await mkdtemp(join(tmpdir(), 'dojo-policy-'))
    const dojo = join(base, 'dojo')
    const outside = join(base, 'outside')
    await mkdir(dojo)
    await mkdir(outside)
    await symlink(dojo, join(base, 'linked-dojo'))
    await symlink(outside, join(dojo, 'escape'))
    return { base, dojo: await realpath(dojo), linkedDojo: join(base, 'linked-dojo') }
  }),
  (folders) => Effect.promise(() => rm(folders.base, { recursive: true, force: true })),
)
