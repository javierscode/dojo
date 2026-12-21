import type * as Api from "@dojo/api-schema";
import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { FilesRepository } from "../../../domain/repositories/files.repository";
import type { Invoke } from "../../ipc-transport";
import { filesRepositoryConformance, type MainState } from "./files.repository.conformance";
import { layer } from "./ipc-files.repository";

filesRepositoryConformance((main: MainState) => layer(stubMain(main)));

describe("IpcFilesRepository", () => {
  describe("given main answers with a mission that breaks the DTO", () => {
    it.effect("should fail to read it", () =>
      Effect.gen(function* () {
        // Given
        const invoke: Invoke = async () => ({ status: 200, body: { kind: "valid", name: "Rust" } });
        const files = yield* FilesRepository.pipe(Effect.provide(layer(invoke)));

        // When
        const error = yield* Effect.flip(
          files.mission(DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f")),
        );

        // Then
        expect(error._tag).toEqual("InfrastructureException");
      }),
    );
  });
});

// Main's side of the channels, answering with the API's DTOs.
function stubMain(main: MainState): Invoke {
  return async (channel, body) => {
    switch (channel) {
      case "files.getMission": {
        const { dojoId } = body as Api.GetMissionRequestDto;
        const mission: Api.MissionDto = main.missions?.get(dojoId) ?? { kind: "missing" };
        return { status: 200, body: mission };
      }
      case "files.getResources": {
        const { dojoId } = body as Api.GetResourcesRequestDto;
        const resources: Api.ResourcesDto = main.resources?.get(dojoId) ?? { kind: "missing" };
        return { status: 200, body: resources };
      }
      default:
        return { status: 500, body: { _tag: "InternalError" } satisfies Api.InternalErrorDto };
    }
  };
}
