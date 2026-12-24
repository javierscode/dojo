import type { DojoId, LessonNumber, SessionId, Turn } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import type { TranscriptEntry } from "../../../domain/entities/transcript-entry.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import { isClosed } from "../../../domain/services/session-lesson.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { SessionNotFoundException } from "../../exceptions/session/session-not-found.exception";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

/** Without `sessionId`, the live session. */
export type GetTranscriptRequest = {
  readonly dojoId: DojoId;
  readonly sessionId?: SessionId | undefined;
};

/** The session of the latest closed lesson, which the live one follows. */
export type PreviousSession = {
  readonly sessionId: SessionId;
  readonly lesson: LessonNumber;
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
      previous: Option.isSome(live) ? yield* previousOf(dojo) : Option.none(),
    } satisfies TranscriptSnapshot;
  }
  const lessons = yield* (yield* LessonProgressRepository).list(dojo.id);
  if (!lessons.some((lesson) => lesson.sessionId === asked.value && isClosed(lesson, dojo)))
    return yield* new SessionNotFoundException();
  return {
    entries: yield* transcripts.read(dojo.id, asked.value),
    turn: "learner",
    closed: true,
    previous: Option.none(),
  } satisfies TranscriptSnapshot;
});

const previousOf = Effect.fn(function* (dojo: Dojo) {
  const lessons = yield* (yield* LessonProgressRepository).list(dojo.id);
  const latest = lessons
    .filter((lesson) => isClosed(lesson, dojo))
    .reduce<LessonProgress | undefined>(
      (found, lesson) => (found === undefined || lesson.number > found.number ? lesson : found),
      undefined,
    );
  return Option.map(Option.fromUndefinedOr(latest), (lesson): PreviousSession => ({
    sessionId: lesson.sessionId,
    lesson: lesson.number,
  }));
});

const requireDojo = Effect.fn(function* (id: DojoId) {
  const dojos = yield* DojoRepository;
  const dojo = yield* dojos.get(id);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return dojo.value;
});
