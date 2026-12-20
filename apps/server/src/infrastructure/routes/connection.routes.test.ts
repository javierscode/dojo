import { ManagedRuntime } from "effect";
import { describe, expect, it } from "vitest";
import { createInMemoryIpcRegistry } from "../electron/in-memory-ipc-registry";
import * as InMemoryConnectionRepository from "../repositories/connection/in-memory-connection.repository";
import { registerConnectionRoutes } from "./connection.routes";

describe("connectionRoutes", () => {
  describe("given a valid request", () => {
    it("should reach getConnectionController on connection.get", async () => {
      // Given
      const registry = createInMemoryIpcRegistry();
      const runtime = ManagedRuntime.make(InMemoryConnectionRepository.layer);
      registerConnectionRoutes(registry, runtime);

      // When
      const response = await registry.invoke("connection.get", {}).finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: { inUse: null, hasApiKey: false } });
    });
  });
});
