import * as Schema from 'effect/Schema'

export class ClaudeCodeUnavailableException extends Schema.TaggedError<
  ClaudeCodeUnavailableException,
  { readonly brand: unique symbol }
>()('ClaudeCodeUnavailableException', {}) {}
