import type { IpcRendererEvent } from "electron";
import { describe, expect, it } from "vitest";
import { type BridgeIpcRenderer, createDojoBridge } from "./dojo-bridge";

describe("createDojoBridge", () => {
  describe("given a channel the app declares", () => {
    it("should send one message on it", async () => {
      // Given
      const ipcRenderer = recordingIpcRenderer();
      const bridge = createDojoBridge(ipcRenderer);

      // When
      const response = await bridge.invoke("connection.get", {});

      // Then
      expect({ response, messages: ipcRenderer.messages }).toEqual({
        response: { status: 200, body: "answer to connection.get" },
        messages: [{ channel: "connection.get", body: {} }],
      });
    });
  });

  describe("given a channel the app doesn't declare", () => {
    it("should fail to invoke it, sending nothing", async () => {
      // Given
      const ipcRenderer = recordingIpcRenderer();
      const bridge = createDojoBridge(ipcRenderer);

      // When
      const outcome = await bridge.invoke("nope.x", {}).then(
        () => "resolved",
        () => "rejected",
      );

      // Then
      expect({ outcome, messages: ipcRenderer.messages }).toEqual({
        outcome: "rejected",
        messages: [],
      });
    });
  });

  describe("given a topic the app declares", () => {
    it("should hand over each event until unsubscribed", () => {
      // Given
      const ipcRenderer = recordingIpcRenderer();
      const bridge = createDojoBridge(ipcRenderer);
      const received: Array<unknown> = [];
      const unsubscribe = bridge.subscribe("app", (event) => received.push(event));

      // When
      ipcRenderer.emit("app", { _tag: "First" });
      unsubscribe();
      ipcRenderer.emit("app", { _tag: "Second" });

      // Then
      expect(received).toEqual([{ _tag: "First" }]);
    });
  });

  describe("given the app menu", () => {
    it("should report that the renderer runs under it", () => {
      // Given
      const ipcRenderer = recordingIpcRenderer();

      // When
      const bridge = createDojoBridge(ipcRenderer);

      // Then
      expect(bridge.nativeMenu).toEqual(true);
    });
  });

  describe("given a topic the app doesn't declare", () => {
    it("should fail to subscribe, listening to nothing", () => {
      // Given
      const ipcRenderer = recordingIpcRenderer();
      const bridge = createDojoBridge(ipcRenderer);

      // When
      const outcome = attempt(() => bridge.subscribe("nope", () => {}));

      // Then
      expect({ outcome, listened: ipcRenderer.listenedTopics() }).toEqual({
        outcome: "threw",
        listened: [],
      });
    });
  });
});

type Listener = (event: IpcRendererEvent, payload: unknown) => void;

function recordingIpcRenderer() {
  const messages: Array<{ channel: string; body: unknown }> = [];
  const listeners = new Map<string, Set<Listener>>();
  const fake = {
    messages,
    invoke: (channel: string, body: unknown) => {
      messages.push({ channel, body });
      return Promise.resolve({ status: 200, body: `answer to ${channel}` });
    },
    on: (channel: string, listener: Listener) => {
      listeners.set(channel, (listeners.get(channel) ?? new Set()).add(listener));
    },
    removeListener: (channel: string, listener: Listener) => {
      listeners.get(channel)?.delete(listener);
    },
    emit: (channel: string, payload: unknown) => {
      for (const listener of listeners.get(channel) ?? []) {
        listener({} as IpcRendererEvent, payload);
      }
    },
    listenedTopics: () => [...listeners].filter(([, set]) => set.size > 0).map(([topic]) => topic),
  };
  return fake satisfies BridgeIpcRenderer;
}

function attempt(run: () => unknown): "returned" | "threw" {
  try {
    run();
    return "returned";
  } catch {
    return "threw";
  }
}
