import { useQuery } from '@tanstack/react-query'

import { useRuntime } from '@/application/contexts/app/runtime.context'
import type { Dojo } from '@/domain/entities/dojo.entity'
import { DojoRepository } from '@/domain/repositories/dojo.repository'

/** Newest first, or what `select` takes from them; a stable `select` keeps renders down. */
export function useDojos<T = ReadonlyArray<Dojo>>(
  select: (dojos: ReadonlyArray<Dojo>) => T = all as (dojos: ReadonlyArray<Dojo>) => T,
) {
  const runtime = useRuntime()
  return useQuery({
    queryKey: ['dojos'],
    queryFn: ({ signal }) =>
      runtime.runPromise(
        DojoRepository.use((dojos) => dojos.list),
        { signal },
      ),
    select,
    retry: false,
  })
}

function all(dojos: ReadonlyArray<Dojo>): ReadonlyArray<Dojo> {
  return dojos
}
