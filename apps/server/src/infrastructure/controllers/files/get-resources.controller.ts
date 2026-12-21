import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import {
  getResources,
  type ResourcesReading,
} from "../../../application/use-cases/files/get-resources.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { ResourcesRepository } from "../../../domain/repositories/resources.repository";

export const getResourcesController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | ResourcesRepository> =>
  decodeRequest(input).pipe(
    Effect.flatMap(getResources),
    Effect.map((reading) => ({ status: 200, body: toResourcesDto(reading) })),
    Effect.catchTags({
      SchemaError: () =>
        Effect.succeed({
          status: 400,
          body: { _tag: "InvalidRequest" } satisfies Api.InvalidRequestErrorDto,
        }),
      DojoNotFoundException: () =>
        Effect.succeed({
          status: 404,
          body: { _tag: "DojoNotFound" } satisfies Api.DojoNotFoundErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError("files.getResources failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.GetResourcesRequestDto);

function toResourcesDto(reading: ResourcesReading): Api.ResourcesDto {
  switch (reading._tag) {
    case "Valid":
      return {
        kind: "valid",
        toLearnFrom: reading.content.toLearnFrom,
        peopleToAsk: reading.content.peopleToAsk,
        peopleToAskNote: reading.content.peopleToAskNote,
        stillMissing: reading.content.stillMissing,
      };
    case "Raw":
      return { kind: "raw", markdown: reading.text };
    case "Missing":
      return { kind: "missing" };
  }
}
