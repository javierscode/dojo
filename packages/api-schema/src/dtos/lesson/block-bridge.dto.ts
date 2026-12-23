import * as Schema from "effect/Schema";
import { WebUrl } from "../../value-objects/web-url.vo";

/**
 * What the lesson sends a `custom` block's frame: `init` once it loads, with what the block
 * restores and the theme it renders in.
 */
export const HostBridgeMessage = Schema.Union([
  Schema.Struct({
    dojo: Schema.Literal("init"),
    answer: Schema.Json,
    state: Schema.Json,
    readOnly: Schema.Boolean,
    theme: Schema.Literals(["light", "dark"]),
  }),
]);
export type HostBridgeMessage = typeof HostBridgeMessage.Type;

/** What a `custom` block's frame sends the lesson, over `postMessage`. */
export const BlockBridgeMessage = Schema.Union([
  Schema.Struct({ dojo: Schema.Literal("height"), value: Schema.Finite }),
  Schema.Struct({ dojo: Schema.Literal("answer"), value: Schema.Json }),
  Schema.Struct({ dojo: Schema.Literal("state"), value: Schema.Json }),
  Schema.Struct({ dojo: Schema.Literal("ask"), text: Schema.String }),
  Schema.Struct({ dojo: Schema.Literal("error"), message: Schema.String }),
  Schema.Struct({ dojo: Schema.Literal("open"), url: WebUrl }),
  // One of the app's ⌘ shortcuts, pressed while the focus is in the block; ⌘ is implied.
  Schema.Struct({
    dojo: Schema.Literal("shortcut"),
    key: Schema.String,
    code: Schema.String,
    altKey: Schema.Boolean,
    shiftKey: Schema.Boolean,
    repeat: Schema.Boolean,
  }),
]);
export type BlockBridgeMessage = typeof BlockBridgeMessage.Type;
