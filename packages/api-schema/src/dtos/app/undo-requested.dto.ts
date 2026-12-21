import * as Schema from "effect/Schema";

/** Edit › Undo was chosen, by click or ⌘Z, so the renderer can undo what the app did last. */
export const UndoRequestedDto = Schema.TaggedStruct("UndoRequested", {});
export type UndoRequestedDto = typeof UndoRequestedDto.Type;
