import * as Schema from "effect/Schema";
import { CodeBlockDto } from "./code-block.dto";
import { CustomBlockDto } from "./custom-block.dto";
import { FreeformBlockDto } from "./freeform-block.dto";
import { ProseBlockDto } from "./prose-block.dto";
import { QuizBlockDto } from "./quiz-block.dto";

export const LessonBlockDto = Schema.Union([
  ProseBlockDto,
  CodeBlockDto,
  QuizBlockDto,
  FreeformBlockDto,
  CustomBlockDto,
]);
export type LessonBlockDto = typeof LessonBlockDto.Type;
