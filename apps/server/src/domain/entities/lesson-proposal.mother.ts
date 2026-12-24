import { LessonNumber } from "@dojo/api-schema";
import { Option } from "effect";
import { LessonProposal } from "./lesson-proposal.entity";

export function create(
  overrides: Partial<ConstructorParameters<typeof LessonProposal>[0]> = {},
): LessonProposal {
  return new LessonProposal({
    number: LessonNumber.make(1),
    title: "Ownership",
    objective: "Predict moves",
    duration: 15,
    warmup: Option.none(),
    ...overrides,
  });
}
