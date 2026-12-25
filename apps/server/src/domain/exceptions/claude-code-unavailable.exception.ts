import { Schema } from 'effect'

export class ClaudeCodeUnavailableException extends Schema.TaggedError<
  ClaudeCodeUnavailableException,
  { readonly brand: unique symbol }
>()('ClaudeCodeUnavailableException', {}) {}
