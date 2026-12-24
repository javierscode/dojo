import { sep } from "node:path";
import { LessonNumber } from "@dojo/api-schema";
import { Option, Schema } from "effect";
import { insideDojo } from "./path-policy.service";

/** A lesson file's place in the Dojo: `lessons/<fileName>`, named `NNNN-<slug>.md`. */
export interface LessonPath {
  readonly number: LessonNumber;
  readonly slug: string;
  readonly fileName: string;
}

/** The lesson file `path` is, if it is one: directly in the Dojo's `lessons/`, named as a lesson. */
export const lessonPathAt = (root: string, path: string): Option.Option<LessonPath> =>
  Option.flatMap(insideDojo(root, path), (inside) => {
    const [folder, fileName = "", ...deeper] = inside.split(sep);
    const [, digits, slug] = LESSON_FILE.exec(fileName) ?? [];
    const number = Number(digits);
    return folder === "lessons" &&
      deeper.length === 0 &&
      slug !== undefined &&
      isLessonNumber(number)
      ? Option.some({ number, slug, fileName })
      : Option.none();
  });

/** The name of lesson `number`'s file under `slug`, such as `0001-ownership.md`. */
export const lessonFileName = (number: LessonNumber, slug: string): string =>
  `${String(number).padStart(4, "0")}-${slug}.md`;

const LESSON_FILE = /^(\d+)-(.+)\.md$/;

const isLessonNumber = Schema.is(LessonNumber);
