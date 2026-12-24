import * as Schema from "effect/Schema";
import { DojoFile } from "../../value-objects/dojo-file.vo";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Seq } from "../../value-objects/seq.vo";

/**
 * The tutor wrote one of the Dojo's files, so its view reads it again. `seq` is the Dojo's as the
 * write landed; the event takes none of its own.
 */
export const DojoFileChangedDto = Schema.TaggedStruct("DojoFileChanged", {
  dojoId: DojoId,
  seq: Seq,
  file: DojoFile,
});
export type DojoFileChangedDto = typeof DojoFileChangedDto.Type;
