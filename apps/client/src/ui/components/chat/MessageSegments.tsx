import type { Message } from "../../../domain/value-objects/message.vo";
import { PassageToken } from "./PassageToken";

export type MessageSegmentsProps = { segments: Message };

/** A learner's message as written, each passage as its token where it stands. */
export function MessageSegments({ segments }: MessageSegmentsProps) {
  // A sent message never changes, so a segment's place is its identity.
  return segments.map((segment, index) =>
    segment._tag === "Text" ? segment.text : <PassageToken key={index} passage={segment} />,
  );
}
