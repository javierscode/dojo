import type * as Api from "@dojo/api-schema";

declare global {
  interface Window {
    readonly dojo: {
      invoke(channel: Api.Channel, body: unknown): Promise<{ status: number; body: unknown }>;
      subscribe(topic: Api.Topic, handler: (event: unknown) => void): () => void;
    };
  }
}
