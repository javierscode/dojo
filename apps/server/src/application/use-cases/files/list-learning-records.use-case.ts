import type { DojoId } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LearningRecordRepository } from "../../../domain/repositories/learning-record.repository";
import {
  type LearningRecordContent,
  learningRecordContract,
} from "../../../domain/services/learning-record-contract.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";

export type ListLearningRecordsRequest = { readonly dojoId: DojoId };

/** A learning record as its card shows it: its parts and what superseded it, or its text. */
export type LearningRecordReading =
  | {
      readonly _tag: "Valid";
      readonly content: LearningRecordContent;
      readonly supersededBy: Option.Option<number>;
    }
  | { readonly _tag: "Raw"; readonly number: number; readonly text: string };

/** The Dojo's learning records, newest first. */
export const listLearningRecords = Effect.fn("listLearningRecords")(function* (
  request: ListLearningRecordsRequest,
) {
  const dojos = yield* DojoRepository;
  if (Option.isNone(yield* dojos.get(request.dojoId))) return yield* new DojoNotFoundException();
  const repository = yield* LearningRecordRepository;
  const records = yield* repository.list(request.dojoId);
  const existing = records.map((record) => record.number);
  const results = records.map((record) => ({
    record,
    result: learningRecordContract({ text: record.text, fileName: record.fileName, existing }),
  }));
  // Records come lowest first, so the last to name one is the highest-numbered.
  const supersededBy = new Map<number, number>();
  for (const { result } of results)
    if (result._tag === "Valid" && Option.isSome(result.value.supersedes))
      supersededBy.set(result.value.supersedes.value, result.value.number);
  return results
    .map(({ record, result }): LearningRecordReading =>
      result._tag === "Valid"
        ? {
            _tag: "Valid",
            content: result.value,
            supersededBy: Option.fromUndefinedOr(supersededBy.get(result.value.number)),
          }
        : { _tag: "Raw", number: record.number, text: record.text },
    )
    .reverse();
});
