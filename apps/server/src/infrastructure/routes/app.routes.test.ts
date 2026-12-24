import { ManagedRuntime } from "effect";
import { describe, expect, it } from "vitest";
import { createInMemoryIpcRegistry } from "@/infrastructure/electron/in-memory-ipc-registry";
import * as InMemoryExternalLinkRepository from "@/infrastructure/repositories/external-link/in-memory-external-link.repository";
import { registerAppRoutes } from "./app.routes";

describe("appRoutes", () => {
  describe("given a valid request", () => {
    it("should reach openExternalController on app.openExternal", async () => {
      // Given
      const registry = createInMemoryIpcRegistry();
      const runtime = ManagedRuntime.make(InMemoryExternalLinkRepository.layer);
      registerAppRoutes(registry, runtime);

      // When
      const response = await registry
        .invoke("app.openExternal", { url: "https://doc.rust-lang.org/book/" })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: {} });
    });
  });
});
