import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import {
  getMission,
  type MissionReading,
} from "../../../application/use-cases/files/get-mission.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { MissionRepository } from "../../../domain/repositories/mission.repository";

export const getMissionController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | MissionRepository> =>
  decodeRequest(input).pipe(
    Effect.flatMap(getMission),
    Effect.map((reading) => ({ status: 200, body: toMissionDto(reading) })),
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
        Effect.logError("files.getMission failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.GetMissionRequestDto);

function toMissionDto(reading: MissionReading): Api.MissionDto {
  switch (reading._tag) {
    case "Valid":
      return { kind: "valid", ...reading.content };
    case "Raw":
      return { kind: "raw", markdown: reading.text };
    case "Missing":
      return { kind: "missing" };
  }
}
