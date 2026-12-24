import { Effect, Layer } from 'effect'
import type { WebContents } from 'electron'

import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { ClientEventRepository } from '@/domain/repositories/client-event.repository'

export const layer = (renderers: () => ReadonlyArray<Pick<WebContents, 'send'>>) =>
  Layer.succeed(
    ClientEventRepository,
    ClientEventRepository.of({
      publish: (topic, event) =>
        Effect.try({
          try: () => {
            for (const renderer of renderers()) renderer.send(topic, event)
          },
          catch: (cause) => new InfrastructureException({ cause }),
        }),
    }),
  )
