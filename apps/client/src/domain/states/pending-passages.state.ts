import type { PassageSegment } from "@/domain/value-objects/message.vo";

/**
 * A passage the learner asked about, by the id its tint in the lesson carries: asked until the
 * composer inserts its token, then inserted until the message goes or the token is removed.
 */
export type PendingPassage =
  | { readonly status: "asked"; readonly id: string; readonly passage: PassageSegment }
  | { readonly status: "inserted"; readonly id: string; readonly passage: PassageSegment };

/** In the order asked, which is the order the composer inserts them. */
export type PendingPassages = ReadonlyArray<PendingPassage>;

export const noPendingPassages: PendingPassages = [];

export const ask =
  (id: string, passage: PassageSegment) =>
  (state: PendingPassages): PendingPassages => [...state, { status: "asked", id, passage }];

export const inserted =
  (id: string) =>
  (state: PendingPassages): PendingPassages =>
    state.some((pending) => pending.status === "asked" && pending.id === id)
      ? state.map((pending) =>
          pending.id === id ? { status: "inserted", id, passage: pending.passage } : pending,
        )
      : state;

export const removed =
  (ids: ReadonlyArray<string>) =>
  (state: PendingPassages): PendingPassages =>
    state.some((pending) => ids.includes(pending.id))
      ? state.filter((pending) => !ids.includes(pending.id))
      : state;

// A passage asked about but not inserted yet was not in the message, so it still waits.
export const sent = (state: PendingPassages): PendingPassages =>
  state.some((pending) => pending.status === "inserted")
    ? state.filter((pending) => pending.status === "asked")
    : state;
