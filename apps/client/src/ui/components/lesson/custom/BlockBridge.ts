import * as Api from "@dojo/api-schema";
import * as Schema from "effect/Schema";

export type BlockMessageKind = Api.BlockBridgeMessage["dojo"];

export type BlockMessage<K extends BlockMessageKind> = Extract<
  Api.BlockBridgeMessage,
  { readonly dojo: K }
>;

/** The lesson's end of the bridge to one `custom` block's frame. */
export type BlockBridge = {
  send(message: Api.HostBridgeMessage): void;
  /** Hears `kind` from this frame only; returns what stops it. */
  onMessage<K extends BlockMessageKind>(
    kind: K,
    handler: (message: BlockMessage<K>) => void,
  ): () => void;
  dispose(): void;
};

export function createBlockBridge(iframe: HTMLIFrameElement): BlockBridge {
  const handlers = new Map<BlockMessageKind, Set<(message: Api.BlockBridgeMessage) => void>>();
  const listener = (event: MessageEvent) => {
    // Any window can post here, so only the frame's own window tells its messages apart.
    if (event.source === null || event.source !== iframe.contentWindow) return;
    if (!isBlockMessage(event.data)) return;
    const message = event.data;
    for (const handler of handlers.get(message.dojo) ?? []) handler(message);
  };
  window.addEventListener("message", listener);
  return {
    // The frame's origin is opaque, so only "*" reaches it.
    send: (message) => iframe.contentWindow?.postMessage(message, "*"),
    onMessage: (kind, handler) => {
      const forKind = handlers.get(kind) ?? new Set();
      const untyped = handler as (message: Api.BlockBridgeMessage) => void;
      forKind.add(untyped);
      handlers.set(kind, forKind);
      return () => forKind.delete(untyped);
    },
    dispose: () => {
      window.removeEventListener("message", listener);
      handlers.clear();
    },
  };
}

const isBlockMessage = Schema.is(Api.BlockBridgeMessage);
