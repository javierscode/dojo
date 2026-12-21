/**
 * Which session the chat column shows on `page`: the one the centre's page belongs to, or the
 * live one once the learner summoned it there, such as by asking about a finished lesson. Each
 * summon also focuses the composer, so `summons` counts them.
 */
export type ChatColumnState =
  | { readonly status: "following"; readonly page: string; readonly summons: number }
  | { readonly status: "live"; readonly page: string; readonly summons: number };

export const initialChatColumn: ChatColumnState = { status: "following", page: "", summons: 0 };

export const summoned = (state: ChatColumnState): ChatColumnState => ({
  status: "live",
  page: state.page,
  summons: state.summons + 1,
});

// The live session stays on the page it was summoned on, and the next page follows its centre.
export const navigated =
  (page: string) =>
  (state: ChatColumnState): ChatColumnState =>
    state.page === page ? state : { status: "following", page, summons: state.summons };

/** Whether the column shows the live session on `page` whatever the centre holds. */
export const showsLiveOn = (state: ChatColumnState, page: string): boolean =>
  state.status === "live" && state.page === page;
