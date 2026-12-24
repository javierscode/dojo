import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect, Layer, Option } from "effect";
import { Mission } from "../../../domain/entities/mission.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { MissionRepository } from "../../../domain/repositories/mission.repository";

/** `MISSION.md` in the Dojo's folder. */
export const layer = Layer.effect(
  MissionRepository,
  Effect.gen(function* () {
    const dojos = yield* DojoRepository;
    return MissionRepository.of({
      get: (dojoId) =>
        Effect.tryPromise({
          try: () => readIfPresent(join(dojos.folder(dojoId), "MISSION.md")),
          catch: (cause) => new InfrastructureException({ cause }),
        }).pipe(Effect.map(Option.map((text) => new Mission({ text })))),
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
