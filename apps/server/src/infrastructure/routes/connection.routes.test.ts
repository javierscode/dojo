import { Layer, ManagedRuntime } from "effect";
import { describe, expect, it } from "vitest";
import { createInMemoryIpcRegistry } from "../electron/in-memory-ipc-registry";
import * as InMemoryConnectionRepository from "../repositories/connection/in-memory-connection.repository";
import * as InMemoryProviderRepository from "../repositories/provider/in-memory-provider.repository";
import { registerConnectionRoutes } from "./connection.routes";

describe("connectionRoutes", () => {
  describe("given a valid request", () => {
    it("should reach getConnectionController on connection.get", async () => {
      // Given
      const { registry, runtime } = registered();

      // When
      const response = await registry.invoke("connection.get", {}).finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: { inUse: null, hasApiKey: false } });
    });

    it("should reach checkClaudeCodeLoginController on connection.checkClaudeCodeLogin", async () => {
      // Given
      const { registry, runtime } = registered();

      // When
      const response = await registry
        .invoke("connection.checkClaudeCodeLogin", {})
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: { found: true } });
    });

    it("should reach saveApiKeyController on connection.saveApiKey", async () => {
      // Given
      const { registry, runtime } = registered();

      // When
      const response = await registry
        .invoke("connection.saveApiKey", { key: "sk-ant-good" })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: { inUse: "api-key", hasApiKey: true } });
    });

    it("should reach useConnectionController on connection.use", async () => {
      // Given
      const { registry, runtime } = registered();

      // When
      const response = await registry
        .invoke("connection.use", { method: "claude-code" })
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: { inUse: "claude-code", hasApiKey: false } });
    });

    it("should reach listModelsController on connection.listModels", async () => {
      // Given
      const { registry, runtime } = registered();
      await registry.invoke("connection.use", { method: "claude-code" });

      // When
      const response = await registry
        .invoke("connection.listModels", {})
        .finally(() => runtime.dispose());

      // Then
      expect(response).toEqual({ status: 200, body: [] });
    });
  });
});

function registered() {
  const registry = createInMemoryIpcRegistry();
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(InMemoryConnectionRepository.layer, InMemoryProviderRepository.layer),
  );
  registerConnectionRoutes(registry, runtime);
  return { registry, runtime };
}
