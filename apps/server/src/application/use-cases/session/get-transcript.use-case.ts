import type { DojoId, LessonNumber, SessionId, Turn } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { TranscriptEntry } from "../../../domain/entities/transcript-entry.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import { conversationOf } from "../../../domain/services/conversation.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { SessionNotFoundException } from "../../exceptions/session/session-not-found.exception";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

/** Without `sessionId`, the live session. */
export type GetTranscriptRequest = {
  readonly dojoId: DojoId;
  readonly sessionId?: SessionId | undefined;
};

/** The session of the lesson before the live one; `messages` counts the learner's and the tutor's. */
export type PreviousSession = {
  readonly sessionId: SessionId;
  readonly lesson: LessonNumber;
  readonly messages: number;
};

/**
 * A session's transcript, with the turn the supervisor holds now; a closed session is always on
 * the learner's turn. Only the live session names the one before it.
 */
export type TranscriptSnapshot = {
  readonly entries: ReadonlyArray<TranscriptEntry>;
  readonly turn: Turn;
  readonly closed: boolean;
  readonly previous: Option.Option<PreviousSession>;
};

export const getTranscript = Effect.fn("getTranscript")(function* (request: GetTranscriptRequest) {
  const dojo = yield* requireDojo(request.dojoId);
  const transcripts = yield* TranscriptRepository;
  const supervisor = yield* SessionSupervisor;
  const live = Option.map(dojo.liveSession, (session) => session.id);
  const asked = Option.fromUndefinedOr(request.sessionId);
  if (Option.isNone(asked) || (Option.isSome(live) && live.value === asked.value)) {
    const entries = yield* Option.match(live, {
      onNone: () => Effect.succeed<ReadonlyArray<TranscriptEntry>>([]),
      onSome: (id) => transcripts.read(dojo.id, id),
    });
    return {
      entries,
      turn: yield* supervisor.turn(dojo.id),
      closed: false,
      previous: Option.isSome(live) ? yield* previousOf(dojo.id, live.value) : Option.none(),
    } satisfies TranscriptSnapshot;
  }
  // A session that is no longer live is one that published a lesson.
  const lessons = yield* (yield* LessonProgressRepository).list(dojo.id);
  if (!lessons.some((lesson) => lesson.sessionId === asked.value))
    return yield* new SessionNotFoundException();
  return {
    entries: yield* transcripts.read(dojo.id, asked.value),
    turn: "learner",
    closed: true,
    previous: Option.none(),
  } satisfies TranscriptSnapshot;
});

const previousOf = Effect.fn(function* (dojoId: DojoId, live: SessionId) {
  const lessons = yield* (yield* LessonProgressRepository).list(dojoId);
  const own = lessons.filter((lesson) => lesson.sessionId === live).map((lesson) => lesson.number);
  // A session that has published nothing yet is agreeing the lesson after the last published.
  const liveLesson =
    own.length > 0
      ? Math.max(...own)
      : Math.max(
          0,
          ...lessons.filter((lesson) => lesson.published).map((lesson) => lesson.number),
        ) + 1;
  const previous = lessons.find(
    (lesson) => lesson.number === liveLesson - 1 && lesson.sessionId !== live,
  );
  if (previous === undefined) return Option.none<PreviousSession>();
  const entries = yield* (yield* TranscriptRepository).read(dojoId, previous.sessionId);
  return Option.some<PreviousSession>({
    sessionId: previous.sessionId,
    lesson: previous.number,
    messages: conversationOf(entries).items.filter((item) => item.kind === "message").length,
  });
});

const requireDojo = Effect.fn(function* (id: DojoId) {
  const dojos = yield* DojoRepository;
  const dojo = yield* dojos.get(id);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return dojo.value;
});
