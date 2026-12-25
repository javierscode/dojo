import { access, readdir, readFile, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'

import {
  type HookCallback,
  type ModelInfo as SdkModelInfo,
  type Options,
  type Query,
  query,
  type SDKAssistantMessageError,
  type SDKMessage,
  type SDKResultMessage,
  type SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk'
import Anthropic, { AuthenticationError } from '@anthropic-ai/sdk'
import { type ApiKey, type ConnectionMethod, ModelId } from '@dojo/api-schema'
import {
  type Array,
  type Cause,
  Deferred,
  Effect,
  Layer,
  Option,
  Queue,
  Redacted,
  Ref,
  Schema,
  type Scope,
  Stream,
} from 'effect'

import { ClaudeCode } from '@/domain/entities/claude-code.entity'
import { ModelInfo } from '@/domain/entities/model-info.entity'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import {
  FileWriteProgress,
  FileWritten,
  type ProviderEvent,
  ProviderRepository,
  type ProviderSession,
  ResumeFailed,
  type SessionSpec,
  SessionStarted,
  TextDelta,
  ToolActivity,
  type TutorMessage,
  type TurnEnded,
} from '@/domain/repositories/provider.repository'
import { decide, type PathDecision, readTools } from '@/domain/services/path-policy.service'
import type { ConnectionCheck } from '@/domain/value-objects/connection-check.vo'
import type { Credentials } from '@/domain/value-objects/credentials.vo'
import { SessionNativeId } from '@/domain/value-objects/session-native-id.vo'

import type { ClaudeExecutable } from './claude-executable'
import { extractContent, extractFilePath } from './extract-content'

/** Starts the CLI: the SDK's `query`, or a replay of recorded messages in tests. */
export type StartQuery = (params: {
  prompt: AsyncIterable<SDKUserMessage>
  options: Options
}) => AsyncIterable<SDKMessage> &
  Pick<Query, 'close' | 'interrupt' | 'setModel' | 'applyFlagSettings' | 'supportedModels'>

/**
 * Claude through Anthropic's API and the Claude Agent SDK.
 *
 * The SDK's terms ask third-party products not to offer the claude.ai login without Anthropic's
 * approval. Dojo offers it by its author's decision, and signs nobody in itself: it runs the Claude
 * Code each learner installed and signed in to, and never reads its tokens.
 *
 * `claudeExecutable` finds that CLI and runs at each start, since it updates itself while Dojo is
 * open. `query` defaults to the SDK's.
 */
export const layer = (options: {
  claudeExecutable: Effect.Effect<ClaudeExecutable>
  query?: StartQuery
}) =>
  Layer.effect(
    ProviderRepository,
    Effect.gen(function* () {
      const start = options.query ?? query
      // Each list costs a CLI start, and the models only change with the CLI's version.
      const listed = yield* Ref.make<
        ReadonlyMap<`${ConnectionMethod} ${string}`, ReadonlyArray<ModelInfo>>
      >(new Map())
      const readyExecutable = options.claudeExecutable.pipe(
        Effect.filterOrFail(
          (found) => found.status === 'ready',
          ({ status }) =>
            new InfrastructureException({
              cause: new Error(`Dojo can't run on this Mac's Claude Code: it is ${status}.`),
            }),
        ),
      )
      return ProviderRepository.of({
        claudeCode: Effect.map(options.claudeExecutable, toClaudeCode),
        listModels: (credentials) =>
          Effect.gen(function* () {
            const { path, version } = yield* readyExecutable
            const key = `${credentials.method} ${version}` as const
            const cached = (yield* Ref.get(listed)).get(key)
            if (cached !== undefined) return cached
            const models = yield* probeModels(start, path, credentials)
            yield* Ref.update(listed, (current) => new Map(current).set(key, models))
            return models
          }),
        checkConnection: (credentials) =>
          credentials.method === 'api-key'
            ? checkApiKey(credentials.apiKey)
            : Effect.flatMap(readyExecutable, ({ path }) => checkClaudeCodeLogin(path)),
        open: (spec) =>
          Effect.gen(function* () {
            const { path, version } = yield* readyExecutable
            return {
              ...(yield* openSession(start, path, spec)),
              // With none to open the next session on, this one goes on.
              outdated: Effect.map(
                options.claudeExecutable,
                (now) => now.status === 'ready' && now.version !== version,
              ),
            }
          }),
      })
    }),
  )

function toClaudeCode(found: ClaudeExecutable): ClaudeCode {
  return new ClaudeCode({
    status: found.status,
    installed: found.status === 'missing' ? Option.none() : Option.some(found.version),
    required: found.required,
  })
}

const tools = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'WebSearch', 'WebFetch']

/** The tools of the app's MCP server, named `dojo` in the session's options. */
const appTools = [
  'mcp__dojo__propose_lesson',
  'mcp__dojo__publish_lesson',
  'mcp__dojo__give_feedback',
]

/** The tools that write a whole file at `file_path`. */
const fileWriters: ReadonlySet<string> = new Set(['Write', 'Edit'])

// A background fiber drains the CLI into a queue, so the session's id resolves and the CLI keeps
// running whether or not anyone is reading the events yet.
const openSession = (
  start: StartQuery,
  claudeExecutable: string,
  spec: SessionSpec,
): Effect.Effect<Omit<ProviderSession, 'outdated'>, InfrastructureException, Scope.Scope> =>
  Effect.gen(function* () {
    const prompts = yield* Queue.unbounded<SDKUserMessage, Cause.Done>()
    const events = yield* Queue.unbounded<ProviderEvent, InfrastructureException | Cause.Done>()
    const nativeId = yield* Deferred.make<SessionNativeId, InfrastructureException>()
    const run = Effect.runPromiseWith(yield* Effect.context<never>())
    const cli = yield* Effect.acquireRelease(
      Effect.try({
        try: () =>
          start({
            prompt: Stream.toAsyncIterable(Stream.fromQueue(prompts)),
            options: sessionOptions(spec, claudeExecutable, (path, content) =>
              run(spec.validateWrite(path, content)),
            ),
          }),
        catch: (cause) => new InfrastructureException({ cause }),
      }),
      (cli) => Effect.sync(() => cli.close()),
    )
    const normalize = normalizer()
    yield* Stream.fromAsyncIterable(cli, (cause) => new InfrastructureException({ cause })).pipe(
      Stream.runForEach((message) =>
        Effect.forEach(
          normalize(message),
          (event) =>
            event._tag === 'SessionStarted'
              ? Deferred.succeed(nativeId, event.nativeId).pipe(
                  Effect.andThen(Queue.offer(events, event)),
                )
              : Queue.offer(events, event),
          { discard: true },
        ),
      ),
      Effect.matchEffect({
        onFailure: (error) =>
          Deferred.fail(nativeId, error).pipe(Effect.andThen(Queue.fail(events, error))),
        onSuccess: () =>
          Deferred.fail(
            nativeId,
            new InfrastructureException({
              cause: new Error('The Claude session ended before it started.'),
            }),
          ).pipe(Effect.andThen(Queue.end(events))),
      }),
      Effect.forkScoped,
    )
    return {
      nativeId: Deferred.await(nativeId),
      events: Stream.fromQueue(events),
      send: (messages) => Queue.offer(prompts, userMessage(messages)).pipe(Effect.asVoid),
      setModel: (model) => control(() => cli.setModel(model)),
      // Null clears the flag-tier level, which puts the model back on its own default.
      setEffort: (effort) =>
        control(() => cli.applyFlagSettings({ effortLevel: Option.getOrNull(effort) })),
      interrupt: control(async () => {
        await cli.interrupt()
      }),
    }
  })

function control(request: () => Promise<void>): Effect.Effect<void, InfrastructureException> {
  return Effect.tryPromise({
    try: request,
    catch: (cause) => new InfrastructureException({ cause }),
  })
}

function sessionOptions(
  spec: SessionSpec,
  claudeExecutable: string,
  validateWrite: (path: string, content: string) => Promise<ReadonlyArray<string>>,
): Options {
  return {
    pathToClaudeCodeExecutable: claudeExecutable,
    cwd: spec.cwd,
    settingSources: [],
    // Without it, the Claude Code login brings the learner's claude.ai connectors in as tools,
    // which the path policy knows nothing about.
    strictMcpConfig: true,
    tools,
    mcpServers: {
      dojo: {
        type: 'http',
        url: spec.mcp.url,
        headers: { Authorization: `Bearer ${spec.mcp.token}` },
      },
    },
    allowedTools: appTools,
    permissionMode: 'bypassPermissions',
    allowDangerouslySkipPermissions: true,
    includePartialMessages: true,
    // The CLI names a lost resume in its result only when the host asks; otherwise it may exit with
    // stderr alone, and the Dojo cannot tell it should start over.
    env: { ...credentialsEnv(spec.credentials), CLAUDE_CODE_STARTUP_FAILURE_RESULTS: '1' },
    systemPrompt: spec.systemPrompt,
    hooks: {
      PreToolUse: [{ hooks: [keepInside(spec.cwd, validateWrite)], onFailure: 'block' }],
      PostToolUse: [{ hooks: [checkContract(spec.cwd, validateWrite)] }],
    },
    ...Option.match(spec.model, { onNone: () => ({}), onSome: (model) => ({ model }) }),
    ...Option.match(spec.effort, { onNone: () => ({}), onSome: (effort) => ({ effort }) }),
    ...Option.match(spec.resume, { onNone: () => ({}), onSome: (resume) => ({ resume }) }),
  }
}

// A Finder-launched app has no shell environment, so the credentials are passed explicitly. An
// auth token would win over either credential, so it never passes through.
function credentialsEnv(credentials: Credentials): Record<string, string | undefined> {
  const env = withoutAnthropicCredentials(process.env)
  return credentials.method === 'api-key'
    ? { ...env, ANTHROPIC_API_KEY: Redacted.value(credentials.apiKey) }
    : env
}

// The CLI runs each SDKUserMessage as a turn of its own, so the messages of one turn share one.
function userMessage(messages: Array.NonEmptyReadonlyArray<TutorMessage>): SDKUserMessage {
  const content =
    messages.length === 1
      ? messages[0].text
      : messages.map((message) => ({ type: 'text' as const, text: message.text }))
  return { type: 'user', message: { role: 'user', content }, parent_tool_use_id: null }
}

const ToolInput = Schema.Record(Schema.String, Schema.Unknown)

// Maps the main agent's SDK messages to provider events, remembering each tool call until its
// result arrives, and the signs of why a turn may fail until the turn ends. Subagents' messages
// carry a parent_tool_use_id and are left out.
function normalizer(): (message: SDKMessage) => ReadonlyArray<ProviderEvent> {
  let sessionId: string | undefined
  const calls = new Map<string, { tool: string; input: Record<string, unknown> }>()
  // The Write calls whose input is streaming, by their block's index in the message.
  const writes = new Map<number, StreamingWrite>()
  let signs = noSigns()
  // Set once a turn ended before its result, whose messages are dropped until that result.
  let abandoned = false
  return (message) => {
    if (abandoned) {
      if (message.type === 'result') {
        abandoned = false
        signs = noSigns()
      }
      return []
    }
    switch (message.type) {
      case 'system': {
        if (message.subtype === 'api_retry') {
          // The CLI would wait up to six hours for the limit to reset; the learner hears now.
          if (message.usage_limit !== undefined) {
            abandoned = true
            return [usageLimitReached(message.usage_limit.resets_at, signs)]
          }
          if (message.attempt >= message.max_retries) signs = { ...signs, retriesRanOut: true }
          return []
        }
        if (message.subtype !== 'init' || message.session_id === sessionId) return []
        sessionId = message.session_id
        return [SessionStarted.make({ nativeId: SessionNativeId.make(message.session_id) })]
      }
      case 'rate_limit_event': {
        const { status, resetsAt } = message.rate_limit_info
        signs = {
          ...signs,
          usageLimit:
            status === 'rejected'
              ? Option.some(Option.map(Option.fromUndefinedOr(resetsAt), fromUnixSeconds))
              : Option.none(),
        }
        return []
      }
      case 'stream_event': {
        const event = message.event
        if (message.parent_tool_use_id !== null) return []
        switch (event.type) {
          case 'message_start':
            writes.clear()
            return []
          case 'content_block_start':
            if (event.content_block.type === 'tool_use' && event.content_block.name === 'Write')
              writes.set(event.index, { toolUseId: event.content_block.id, json: '', sent: '' })
            return []
          case 'content_block_stop':
            writes.delete(event.index)
            return []
          case 'content_block_delta': {
            if (event.delta.type === 'text_delta')
              return event.delta.text.length === 0
                ? []
                : [TextDelta.make({ text: event.delta.text })]
            const write = writes.get(event.index)
            if (event.delta.type !== 'input_json_delta' || write === undefined) return []
            write.json += event.delta.partial_json
            return Option.toArray(writeProgress(write))
          }
          default:
            return []
        }
      }
      case 'assistant': {
        if (message.parent_tool_use_id !== null) return []
        if (message.error !== undefined && authErrors.has(message.error))
          signs = { ...signs, auth: true }
        return message.message.content.flatMap((block) => {
          if (block.type !== 'tool_use') return []
          const call = {
            tool: block.name,
            input: Option.getOrElse(Schema.decodeUnknownOption(ToolInput)(block.input), () => ({})),
          }
          calls.set(block.id, call)
          return [ToolActivity.make({ toolUseId: block.id, ...call, status: 'running' })]
        })
      }
      case 'user': {
        const content = message.message.content
        if (message.parent_tool_use_id !== null || typeof content === 'string') return []
        return content.flatMap((block) => {
          const call = block.type === 'tool_result' ? calls.get(block.tool_use_id) : undefined
          if (block.type !== 'tool_result' || call === undefined) return []
          calls.delete(block.tool_use_id)
          const status = block.is_error === true ? 'failed' : 'done'
          const activity = ToolActivity.make({
            toolUseId: block.tool_use_id,
            ...call,
            status,
            result: textOf(block.content),
          })
          const path = call.input['file_path']
          return status === 'done' && fileWriters.has(call.tool) && typeof path === 'string'
            ? [activity, FileWritten.make({ path })]
            : [activity]
        })
      }
      case 'result': {
        if (
          message.subtype !== 'success' &&
          message.startup_failure_reason === 'resume_target_not_found'
        )
          return [ResumeFailed.make({})]
        const ended = turnEnded(message, signs)
        signs = noSigns()
        return [ended]
      }
      default:
        return []
    }
  }
}

interface StreamingWrite {
  readonly toolUseId: string
  json: string
  // The content last given, so a delta that adds none gives no progress.
  sent: string
}

// The path is read only once its string has closed, so the content is never given for a path cut
// short, which might look like another file.
function writeProgress(write: StreamingWrite): Option.Option<FileWriteProgress> {
  return Option.flatMap(extractFilePath(write.json), (path) =>
    Option.flatMap(extractContent(write.json), (content) => {
      if (content === write.sent) return Option.none()
      write.sent = content
      return Option.some(FileWriteProgress.make({ toolUseId: write.toolUseId, path, content }))
    }),
  )
}

// A tool answers with a string or with blocks, of which only the text says anything to a label.
function textOf(content: unknown): string {
  if (typeof content === 'string') return content
  if (!globalThis.Array.isArray(content)) return ''
  return content
    .flatMap((block: unknown) =>
      typeof block === 'object' &&
      block !== null &&
      'type' in block &&
      block.type === 'text' &&
      'text' in block &&
      typeof block.text === 'string'
        ? [block.text]
        : [],
    )
    .join('\n')
}

const authErrors: ReadonlySet<SDKAssistantMessageError> = new Set([
  'authentication_failed',
  'oauth_org_not_allowed',
])

/** What a turn showed before its result, to name why it failed. */
interface FailureSigns {
  readonly auth: boolean
  // Some once the usage limit rejected the turn, with when it resets if the CLI said.
  readonly usageLimit: Option.Option<Option.Option<Date>>
  readonly retriesRanOut: boolean
}

function noSigns(): FailureSigns {
  return { auth: false, usageLimit: Option.none(), retriesRanOut: false }
}

function turnEnded(result: SDKResultMessage, signs: FailureSigns): TurnEnded {
  if (result.subtype === 'success' && !result.is_error)
    return { _tag: 'TurnEnded', reason: 'completed' }
  const reason = result.terminal_reason
  if (reason === 'aborted_streaming' || reason === 'aborted_tools')
    return { _tag: 'TurnEnded', reason: 'interrupted' }
  const failed = {
    _tag: 'TurnEnded',
    reason: 'failed',
    message: result.subtype === 'success' ? result.result : result.errors.join('\n'),
    retryAt: Option.none<Date>(),
  } as const
  if (signs.auth) return { ...failed, kind: 'auth' }
  if (Option.isSome(signs.usageLimit))
    return { ...failed, kind: 'usage-limit', retryAt: signs.usageLimit.value }
  if (signs.retriesRanOut) return { ...failed, kind: 'connection' }
  return { ...failed, kind: 'crash' }
}

function usageLimitReached(resetsAt: number | undefined, signs: FailureSigns): TurnEnded {
  const retryAt = Option.orElse(Option.map(Option.fromUndefinedOr(resetsAt), fromUnixSeconds), () =>
    Option.flatten(signs.usageLimit),
  )
  return {
    _tag: 'TurnEnded',
    reason: 'failed',
    kind: 'usage-limit',
    message: Option.match(retryAt, {
      onNone: () => 'The usage limit was reached.',
      onSome: (at) => `The usage limit was reached until ${at.toISOString()}.`,
    }),
    retryAt,
  }
}

function fromUnixSeconds(seconds: number): Date {
  return new Date(seconds * 1000)
}

const PathFields = Schema.Struct({
  file_path: Schema.optional(Schema.String),
  notebook_path: Schema.optional(Schema.String),
  path: Schema.optional(Schema.String),
  pattern: Schema.optional(Schema.String),
})

// The CLI reports and writes paths with symlinks resolved (/private/tmp for /tmp), so both the
// folder and each target are resolved before the policy compares them. Anything the hook cannot
// work out is denied, because a hook that throws lets the tool run.
function keepInside(
  cwd: string,
  validateWrite: (path: string, content: string) => Promise<ReadonlyArray<string>>,
): HookCallback {
  return async (input) => {
    if (input.hook_event_name !== 'PreToolUse') return {}
    const tool = input.tool_name
    const decision = await targetsOf(tool, input.tool_input)
      .then(async (targets): Promise<PathDecision> => {
        const root = await realPathOf(resolve(cwd))
        for (const target of targets) {
          const path = await realPathOf(resolve(root, target))
          const facts = readTools.has(tool)
            ? { writtenValid: false, siblings: [] }
            : await writeTargetFacts(path, validateWrite)
          const decision = decide({ root, tool, path, ...facts })
          if (decision !== 'allow') return decision
        }
        return 'allow'
      })
      .catch((): PathDecision => 'deny')
    if (decision === 'allow') return {}
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: denialReason(tool, decision),
      },
    }
  }
}

function denialReason(tool: string, decision: Exclude<PathDecision, 'allow'>): string {
  switch (decision) {
    case 'deny-written-record':
      return 'This learning record meets its format, so it is never edited again: write a new one that supersedes it. A record can be written again only while the app still reports issues with it.'
    case 'deny-record-name':
      return "A learning record's file is named NNNN-<slug>.md, as in 0007-asignar-un-string.md: four digits, a dash, then lowercase letters, digits and dashes."
    case 'deny-record-number':
      return 'Another learning record already has that number. Number a new record from the highest existing one.'
    case 'deny-reference-name':
      return "A reference's file is named <dash-case-name>.md, as in borrow-checker.md: lowercase letters, digits and dashes only."
    case 'deny':
      return readTools.has(tool)
        ? "Dojo's tutor can only read inside its Dojo."
        : "Dojo's tutor can only write inside its Dojo, and never under .dojo/."
  }
}

// A file already on disk is checked as it stands, so a learning record the app reports issues
// with can be written again until it meets its contract; only then is it locked.
async function writeTargetFacts(
  path: string,
  validateWrite: (path: string, content: string) => Promise<ReadonlyArray<string>>,
): Promise<{ readonly writtenValid: boolean; readonly siblings: ReadonlyArray<string> }> {
  const siblings = await namesIn(dirname(path))
  if (!(await isOnDisk(path))) return { writtenValid: false, siblings }
  const issues = await validateWrite(path, await readFile(path, 'utf8'))
  return { writtenValid: issues.length === 0, siblings }
}

async function namesIn(folder: string): Promise<ReadonlyArray<string>> {
  try {
    return await readdir(folder)
  } catch (error) {
    if (isMissing(error)) return []
    throw error
  }
}

async function isOnDisk(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch (error) {
    if (isMissing(error)) return false
    throw error
  }
}

const WrittenFile = Schema.Struct({
  file_path: Schema.optional(Schema.String),
  content: Schema.optional(Schema.String),
})

// Runs after a Write or an Edit succeeded. The issues go back as a block, which Claude Code feeds
// to the tutor within its turn. An Edit's input holds only the change, so the file is read back.
function checkContract(
  cwd: string,
  validateWrite: (path: string, content: string) => Promise<ReadonlyArray<string>>,
): HookCallback {
  return async (input) => {
    if (input.hook_event_name !== 'PostToolUse' || !fileWriters.has(input.tool_name)) return {}
    const fields = Schema.decodeUnknownSync(WrittenFile)(input.tool_input)
    const filePath = asTheCliReads(fields.file_path)
    if (filePath === undefined) return {}
    const root = await realPathOf(resolve(cwd))
    const path = await realPathOf(resolve(root, filePath))
    const content =
      input.tool_name === 'Write' && fields.content !== undefined
        ? fields.content
        : await readFile(path, 'utf8')
    const issues = await validateWrite(path, content)
    return issues.length === 0 ? {} : { decision: 'block', reason: issues.join('\n') }
  }
}

// Glob's pattern can carry its own folder (`../**/*.md`), so its fixed part counts as a target.
async function targetsOf(tool: string, toolInput: unknown): Promise<ReadonlyArray<string>> {
  const fields = Schema.decodeUnknownSync(PathFields)(toolInput)
  const path = asTheCliReads(fields.path)
  const pattern = tool === 'Glob' ? asTheCliReads(fields.pattern) : undefined
  return [
    asTheCliReads(fields.file_path),
    asTheCliReads(fields.notebook_path),
    path,
    pattern === undefined ? undefined : underBase(path ?? '.', fixedPrefix(pattern)),
  ].filter((target) => target !== undefined)
}

// The CLI trims each path and expands a leading `~` before the tool runs, so read literally
// `~` and ` ..` would look like folders inside the Dojo. A pattern gets the same treatment,
// which can only make the hook stricter.
function asTheCliReads(field: string | undefined): string | undefined {
  const trimmed = field?.trim()
  if (trimmed === '~') return homedir()
  if (trimmed?.startsWith('~/')) return join(homedir(), trimmed.slice(2))
  return trimmed
}

function underBase(base: string, prefix: string): string {
  return isAbsolute(prefix) ? prefix : join(base, prefix)
}

function fixedPrefix(pattern: string): string {
  const segments = pattern.split('/')
  const firstWild = segments.findIndex((segment) => /[*?[\]{}]/.test(segment))
  const fixed = firstWild === -1 ? segments.slice(0, -1) : segments.slice(0, firstWild)
  return fixed.join('/') || (pattern.startsWith('/') ? '/' : '.')
}

// A file the agent is about to create does not exist yet, so the nearest folder that does is
// resolved and the rest is kept as written.
async function realPathOf(path: string): Promise<string> {
  try {
    return await realpath(path)
  } catch (error) {
    const parent = dirname(path)
    if (parent === path || !isMissing(error)) throw error
    return join(await realPathOf(parent), basename(path))
  }
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code
  return code === 'ENOENT' || code === 'ENOTDIR'
}

// models.list() is free and answers 401 to a key Anthropic does not accept. The SDK does not
// retry, so the check answers within the renderer's 10 s timeout.
const checkApiKey = (apiKey: Redacted.Redacted<ApiKey>) =>
  Effect.tryPromise({
    try: async (signal): Promise<ConnectionCheck> => {
      const client = new Anthropic({
        apiKey: Redacted.value(apiKey),
        maxRetries: 0,
        timeout: 8_000,
      })
      try {
        await client.models.list({ limit: 1 }, { signal })
        return 'passed'
      } catch (error) {
        if (error instanceof AuthenticationError) return 'invalid-key'
        throw error
      }
    },
    catch: (cause) => new InfrastructureException({ cause }),
  })

// Like the login check, the probe's prompt never yields, so no turn starts and nothing is billed.
const probeModels = (start: StartQuery, claudeExecutable: string, credentials: Credentials) =>
  Effect.acquireUseRelease(
    Effect.try({
      try: () =>
        start({
          prompt: silentPrompt(),
          options: {
            pathToClaudeCodeExecutable: claudeExecutable,
            settingSources: [],
            env: credentialsEnv(credentials),
            persistSession: false,
          },
        }),
      catch: (cause) => new InfrastructureException({ cause }),
    }),
    (probe) =>
      Effect.tryPromise({
        try: () => probe.supportedModels(),
        catch: (cause) => new InfrastructureException({ cause }),
      }),
    (probe) => Effect.sync(() => probe.close()),
  ).pipe(
    Effect.map((models) => models.map(toModelInfo)),
    Effect.timeoutOrElse({
      duration: '20 seconds',
      orElse: () =>
        Effect.fail(
          new InfrastructureException({
            cause: new Error('The Claude models probe did not answer within 20 s.'),
          }),
        ),
    }),
  )

function toModelInfo(model: SdkModelInfo): ModelInfo {
  return new ModelInfo({
    id: ModelId.make(model.value),
    name: model.displayName,
    description: model.description,
    efforts: model.supportsEffort === true ? (model.supportedEffortLevels ?? []) : [],
  })
}

// The probe session only reads the account the CLI starts with: its prompt never yields, so no
// turn starts and nothing is billed. It ignores the learner's settings and any key in the
// environment, which would otherwise win over the login.
const checkClaudeCodeLogin = (claudeExecutable: string) =>
  Effect.acquireUseRelease(
    Effect.try({
      try: () =>
        query({
          prompt: silentPrompt(),
          options: {
            pathToClaudeCodeExecutable: claudeExecutable,
            settingSources: [],
            env: withoutAnthropicCredentials(process.env),
            persistSession: false,
          },
        }),
      catch: (cause) => new InfrastructureException({ cause }),
    }),
    (probe) =>
      Effect.tryPromise({
        try: () => probe.initializationResult(),
        catch: (cause) => new InfrastructureException({ cause }),
      }),
    (probe) => Effect.sync(() => probe.close()),
  ).pipe(
    Effect.map(({ account }): ConnectionCheck =>
      account.tokenSource === 'none' ? 'no-login' : 'passed',
    ),
    Effect.timeoutOrElse({
      duration: '20 seconds',
      orElse: () =>
        Effect.fail(
          new InfrastructureException({
            cause: new Error('The Claude Code probe did not start within 20 s.'),
          }),
        ),
    }),
  )

function silentPrompt(): AsyncIterable<SDKUserMessage> {
  return {
    [Symbol.asyncIterator]: () => ({
      next: () => new Promise<IteratorResult<SDKUserMessage>>(() => {}),
      return: async () => ({ done: true, value: undefined }),
    }),
  }
}

function withoutAnthropicCredentials(env: NodeJS.ProcessEnv): Record<string, string | undefined> {
  const { ANTHROPIC_API_KEY: _key, ANTHROPIC_AUTH_TOKEN: _token, ...rest } = env
  return rest
}
