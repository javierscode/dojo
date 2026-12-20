import { join } from "node:path";
import { BrowserWindow, safeStorage } from "electron";
import { Layer } from "effect";
import * as SessionSupervisor from "../application/supervisors/session/session.supervisor";
import * as ElectronClientEventRepository from "./repositories/client-event/electron-client-event.repository";
import * as FsConnectionRepository from "./repositories/connection/fs-connection.repository";
import * as FsDojoRepository from "./repositories/dojo/fs-dojo.repository";
import * as ClaudeProviderRepository from "./repositories/provider/claude-provider.repository";
import * as InMemoryProviderRepository from "./repositories/provider/in-memory-provider.repository";
import * as FsTranscriptRepository from "./repositories/transcript/fs-transcript.repository";

export const appLayer = (options: {
  userData: string;
  claudeExecutable: string | undefined;
  fakeProvider: boolean;
}) =>
  SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        FsConnectionRepository.layer({
          path: join(options.userData, "connection.json"),
          encrypt: (plain) => safeStorage.encryptStringAsync(plain),
          decrypt: async (cipher) =>
            (await safeStorage.decryptStringAsync(Buffer.from(cipher))).result,
        }),
        FsDojoRepository.layer({ root: join(options.userData, "dojos") }),
        FsTranscriptRepository.layer({ root: join(options.userData, "dojos") }),
        ElectronClientEventRepository.layer(() =>
          BrowserWindow.getAllWindows().map((window) => window.webContents),
        ),
        options.fakeProvider
          ? fakeProviderLayer
          : ClaudeProviderRepository.layer({ claudeExecutable: options.claudeExecutable }),
      ),
    ),
  );

// Only the first session gets the reply; later ones stay silent, which is enough to drive the app.
const fakeProviderLayer = Layer.effectDiscard(
  InMemoryProviderRepository.InMemoryProviderStore.use((store) =>
    store.script([
      { _tag: "TextDelta", text: "Hi! What do you want to learn this for?" },
      { _tag: "TurnEnded", reason: "completed" },
    ]),
  ),
).pipe(Layer.provideMerge(InMemoryProviderRepository.layer));
