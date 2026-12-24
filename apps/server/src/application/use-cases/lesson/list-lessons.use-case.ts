import { type DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { LessonFrontmatter } from "../../../domain/entities/lesson-frontmatter.entity";
import type { LessonProposal } from "../../../domain/entities/lesson-proposal.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { parseDraft } from "../../../domain/services/lesson-parser.service";
import { lessonFileName } from "../../../domain/services/lesson-path.service";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";

export type ListLessonsRequest = { readonly dojoId: DojoId };

/**
 * A lesson as the Dojo's list shows it: one being agreed, or one published, with what its
 * frontmatter says when it still reads.
 */
export type LessonListing =
  | { readonly _tag: "Agreeing"; readonly number: LessonNumber }
  | { readonly _tag: "Proposed"; readonly proposal: LessonProposal }
  | {
      readonly _tag: "Published";
      readonly number: LessonNumber;
      readonly frontmatter: Option.Option<LessonFrontmatter>;
    };

/**
 * The Dojo's published lessons and the one being agreed, by number. A later session agrees the
 * lesson after the last published from its start, before its tutor proposes anything; the first
 * interviews the learner first.
 */
export const listLessons = Effect.fn("listLessons")(function* (request: ListLessonsRequest) {
  const dojos = yield* DojoRepository;
  const files = yield* LessonFileRepository;
  const progress = yield* LessonProgressRepository;
  const dojo = yield* dojos.get(request.dojoId);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  const lessons = yield* files.list(request.dojoId);
  const allProgress = yield* progress.list(request.dojoId);
  const published = allProgress
    .filter((saved) => saved.published)
    .map((saved): LessonListing => ({
      _tag: "Published",
      number: saved.number,
      frontmatter: Option.flatMap(
        Option.fromUndefinedOr(
          lessons.find((lesson) => lesson.fileName === lessonFileName(saved.number, saved.slug)),
        ),
        (lesson) => parseDraft(lesson.text).frontmatter,
      ),
    }));
  const proposed = Option.toArray(
    Option.map(dojo.value.proposal, (proposal): LessonListing => ({ _tag: "Proposed", proposal })),
  ).filter((listing) => !published.some((lesson) => numberOf(lesson) === numberOf(listing)));
  const agreeing: ReadonlyArray<LessonListing> =
    published.length > 0 &&
    Option.isNone(dojo.value.proposal) &&
    Option.exists(
      dojo.value.liveSession,
      (session) => !allProgress.some((lesson) => lesson.sessionId === session.id),
    )
      ? [{ _tag: "Agreeing", number: LessonNumber.make(Math.max(...published.map(numberOf)) + 1) }]
      : [];
  return [...published, ...proposed, ...agreeing].sort((a, b) => numberOf(a) - numberOf(b));
});

function numberOf(listing: LessonListing): LessonNumber {
  return listing._tag === "Proposed" ? listing.proposal.number : listing.number;
}
