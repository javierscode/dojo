import * as Api from "@dojo/api-schema";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { LessonRepository } from "../../../domain/repositories/lesson.repository";
import { decode, type Invoke, send, unexpected } from "../../ipc-transport";

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    LessonRepository,
    LessonRepository.of({
      list: (dojoId) =>
        send(invoke, "lesson.list", { dojoId } satisfies Api.ListLessonsRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Schema.Array(Api.LessonSummaryDto), response.body)
              : Effect.fail(unexpected(response)),
          ),
        ),
    }),
  );
