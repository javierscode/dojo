import * as Api from "@dojo/api-schema";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { FilesRepository } from "../../../domain/repositories/files.repository";
import { decode, type Invoke, send, unexpected } from "../../ipc-transport";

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
    }),
  );
