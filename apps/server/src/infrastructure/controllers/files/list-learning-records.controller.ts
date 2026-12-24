import * as Api from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
import {
  type LearningRecordReading,
  listLearningRecords,
} from "../../../application/use-cases/files/list-learning-records.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LearningRecordRepository } from "../../../domain/repositories/learning-record.repository";

export const listLearningRecordsController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  DojoRepository | LearningRecordRepository
> =>
  decodeRequest(input).pipe(
    Effect.flatMap(listLearningRecords),
    Effect.map((readings) => ({ status: 200, body: readings.map(toLearningRecordDto) })),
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
        Effect.logError("files.listLearningRecords failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.ListLearningRecordsRequestDto);

function toLearningRecordDto(reading: LearningRecordReading): Api.LearningRecordDto {
  switch (reading._tag) {
    case "Valid":
      return {
        number: reading.content.number,
        kind: reading.content.kind,
        lesson: Option.getOrNull(reading.content.lesson),
        title: reading.content.title,
        body: reading.content.body,
        supersededBy: Option.getOrNull(reading.supersededBy),
      };
    case "Raw":
      return { number: reading.number, kind: null, raw: reading.text };
  }
}
