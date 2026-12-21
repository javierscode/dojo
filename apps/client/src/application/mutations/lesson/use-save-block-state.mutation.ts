import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import {
  LessonRepository,
  type SaveBlockStateInput,
} from "../../../domain/repositories/lesson.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

/** Saves a custom block's UI state and writes it into the lesson, so a reload restores it. */
export function useSaveBlockState() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveBlockStateInput) =>
      runtime.runPromise(LessonRepository.use((lessons) => lessons.saveBlockState(input))),
    // One at a time, so an older state never lands over a newer one.
    scope: { id: "block-states" },
    onSuccess: (_result, { dojoId, number, blockId, value }) =>
      queryClient.setQueryData<Lesson>(["lesson", dojoId, number], (lesson) =>
        lesson === undefined
          ? lesson
          : {
              ...lesson,
              blocks: lesson.blocks.map((block) =>
                block._tag === "Custom" && block.id === blockId
                  ? { ...block, state: value }
                  : block,
              ),
            },
      ),
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}
