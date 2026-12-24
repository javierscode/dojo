import * as Api from "@dojo/api-schema";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { FilesRepository } from "@/domain/repositories/files.repository";
import { decode, type Invoke, send, unexpected } from "@/infrastructure/ipc-transport";

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    FilesRepository,
    FilesRepository.of({
      mission: (dojoId) =>
        send(invoke, "files.getMission", { dojoId } satisfies Api.GetMissionRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Api.MissionDto, response.body)
              : Effect.fail(unexpected(response)),
          ),
        ),
      resources: (dojoId) =>
        send(invoke, "files.getResources", {
          dojoId,
        } satisfies Api.GetResourcesRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Api.ResourcesDto, response.body)
              : Effect.fail(unexpected(response)),
          ),
        ),
      learningRecords: (dojoId) =>
        send(invoke, "files.listLearningRecords", {
          dojoId,
        } satisfies Api.ListLearningRecordsRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Schema.Array(Api.LearningRecordDto), response.body)
              : Effect.fail(unexpected(response)),
          ),
        ),
      references: (dojoId) =>
        send(invoke, "files.listReferences", {
          dojoId,
        } satisfies Api.ListReferencesRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Schema.Array(Api.ReferenceSummaryDto), response.body)
              : Effect.fail(unexpected(response)),
          ),
        ),
      reference: (dojoId, slug) =>
        send(invoke, "files.getReference", {
          dojoId,
          slug,
        } satisfies Api.GetReferenceRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Api.ReferenceDto, response.body)
              : Effect.fail(unexpected(response)),
          ),
        ),
    }),
  );
