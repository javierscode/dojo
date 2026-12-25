import { Option } from 'effect'

import { ClaudeCode } from './claude-code.entity'

export const create = (overrides: Partial<ConstructorParameters<typeof ClaudeCode>[0]> = {}) =>
  new ClaudeCode({
    status: 'ready',
    installed: Option.some('2.1.100'),
    required: '2.1.100',
    ...overrides,
  })

export const missing = () => create({ status: 'missing', installed: Option.none() })
