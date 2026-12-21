import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { BrowserWindow, safeStorage } from "electron";
import { ModelId } from "@dojo/api-schema";
import { Effect, Layer, Ref } from "effect";
import * as SessionSupervisor from "../application/supervisors/session/session.supervisor";
import { ModelInfo } from "../domain/entities/model-info.entity";
import * as ElectronClientEventRepository from "./repositories/client-event/electron-client-event.repository";
import * as FsConnectionRepository from "./repositories/connection/fs-connection.repository";
import * as FsDojoRepository from "./repositories/dojo/fs-dojo.repository";
import * as FsLearningRecordRepository from "./repositories/files/fs-learning-record.repository";
import * as FsMissionRepository from "./repositories/files/fs-mission.repository";
import * as FsReferenceRepository from "./repositories/files/fs-reference.repository";
import * as FsResourcesRepository from "./repositories/files/fs-resources.repository";
import * as ClaudeProviderRepository from "./repositories/provider/claude-provider.repository";
import * as InMemoryProviderRepository from "./repositories/provider/in-memory-provider.repository";
import * as FsTranscriptRepository from "./repositories/transcript/fs-transcript.repository";

export const appLayer = (options: {
  userData: string;
  claudeExecutable: string | undefined;
  fakeProvider: boolean;
}) => {
  const dojos = FsDojoRepository.layer({ root: dojosRoot(options.userData) });
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        FsConnectionRepository.layer({
          path: join(options.userData, "connection.json"),
          encrypt: (plain) => safeStorage.encryptStringAsync(plain),
          decrypt: async (cipher) =>
            (await safeStorage.decryptStringAsync(Buffer.from(cipher))).result,
        }),
        Layer.mergeAll(
          FsTranscriptRepository.layer,
          FsMissionRepository.layer,
          FsResourcesRepository.layer,
          FsLearningRecordRepository.layer,
          FsReferenceRepository.layer,
        ).pipe(Layer.provideMerge(dojos)),
        ElectronClientEventRepository.layer(() =>
          BrowserWindow.getAllWindows().map((window) => window.webContents),
        ),
        options.fakeProvider
          ? fakeProviderLayer
          : ClaudeProviderRepository.layer({ claudeExecutable: options.claudeExecutable }),
      ),
    ),
  );
};

// The CLI reports paths with symlinks resolved (/var/folders is /private/var/folders on macOS), so
// the Dojo folders must be named the same way for the activity labels to recognise them.
function dojosRoot(userData: string): string {
  mkdirSync(join(userData, "dojos"), { recursive: true });
  return join(realpathSync(userData), "dojos");
}

// Only the first session gets the reply; later ones stay silent, which is enough to drive the app.
const fakeProviderLayer = Layer.effectDiscard(
  InMemoryProviderRepository.InMemoryProviderStore.use((store) =>
    Effect.all([
      store.script([
        { _tag: "TextDelta", text: "Hi! What do you want to learn this for?" },
        { _tag: "TurnEnded", reason: "completed" },
      ]),
      Ref.set(store.models, [
        new ModelInfo({
          id: ModelId.make("sonnet"),
          name: "Sonnet 5.5",
          description: "Balanced",
          efforts: ["low", "medium", "high", "xhigh", "max"],
        }),
        new ModelInfo({
          id: ModelId.make("haiku"),
          name: "Haiku 5.5",
          description: "Fastest",
          efforts: [],
        }),
      ]),
    ]),
  ),
).pipe(Layer.provideMerge(InMemoryProviderRepository.layer));
