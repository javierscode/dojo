import { readdir, readFile } from "node:fs/promises";
import { join, sep } from "node:path";
import type { DojoId } from "@dojo/api-schema";
import { Effect, Layer, Option } from "effect";
import { Reference } from "../../../domain/entities/reference.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { ReferenceRepository } from "../../../domain/repositories/reference.repository";

/** The Markdown files directly in the Dojo's `reference/`. */
export const layer = Layer.effect(
  ReferenceRepository,
  Effect.gen(function* () {
    const dojos = yield* DojoRepository;
    const folderOf = (dojoId: DojoId) => join(dojos.folder(dojoId), "reference");
    return ReferenceRepository.of({
      list: (dojoId) =>
        Effect.tryPromise({
          try: () => readReferences(folderOf(dojoId)),
          catch: (cause) => new InfrastructureException({ cause }),
        }),
      get: (dojoId, slug) =>
        Effect.tryPromise({
          try: () => readReference(folderOf(dojoId), slug),
          catch: (cause) => new InfrastructureException({ cause }),
        }),
    });
  }),
);

async function readReferences(folder: string): Promise<ReadonlyArray<Reference>> {
  const entries = await readdir(folder, { withFileTypes: true }).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  const references = await Promise.all(
    entries.flatMap((entry) =>
      entry.isFile() && entry.name.endsWith(".md")
        ? [
            readFile(join(folder, entry.name), "utf8").then(
              (text) => new Reference({ slug: entry.name.slice(0, -".md".length), text }),
            ),
          ]
        : [],
    ),
  );
  return references.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

// A slug that names a path, rather than a file in the folder, could read outside it.
async function readReference(folder: string, slug: string): Promise<Option.Option<Reference>> {
  if (slug === "" || slug.includes("/") || slug.includes(sep) || slug.startsWith("."))
    return Option.none();
  try {
    return Option.some(
      new Reference({ slug, text: await readFile(join(folder, `${slug}.md`), "utf8") }),
    );
  } catch (error) {
    if (isMissing(error)) return Option.none();
    throw error;
  }
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "ENOTDIR" || code === "EISDIR";
}
