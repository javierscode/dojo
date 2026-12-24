import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect, Layer, Option } from "effect";
import { Resources } from "../../../domain/entities/resources.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { ResourcesRepository } from "../../../domain/repositories/resources.repository";

/** `RESOURCES.md` in the Dojo's folder. */
export const layer = Layer.effect(
  ResourcesRepository,
  Effect.gen(function* () {
    const dojos = yield* DojoRepository;
    return ResourcesRepository.of({
      get: (dojoId) =>
        Effect.tryPromise({
          try: () => readIfPresent(join(dojos.folder(dojoId), "RESOURCES.md")),
          catch: (cause) => new InfrastructureException({ cause }),
        }).pipe(Effect.map(Option.map((text) => new Resources({ text })))),
    });
  }),
);

async function readIfPresent(path: string): Promise<Option.Option<string>> {
  try {
    return Option.some(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return Option.none();
    throw error;
  }
}
