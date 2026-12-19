# The disk is the source of truth

Every Dojo is a self-contained folder under a fixed root in the app's data directory (Electron's `userData`, `dojos/<id>/`), and the app keeps its own state (answers, UI state, the live session and every transcript) inside it, in `.dojo/`, which only the app writes and the agent may read. The app lists Dojos by reading the root, with no central database or registry of paths, so a Dojo's state can never fall out of sync with its files. The root is fixed and hidden because files and folders are an implementation detail the learner never sees: the app shows the mission, resources and learning records as its own views.

## Considered options

- **Folders chosen per Dojo, with a registry of paths**: rejected because the registry goes stale when folders move, and nothing calls for Dojos inside existing projects.
- **A visible, fixed root such as `~/Dojo/`**: rejected because it exposes the files the learner should never notice.
- **A central store in `userData` (SQLite or JSON) beside the Dojo folders**: rejected because the MVP has no cross-Dojo queries, and splitting a Dojo's state from its folder brings back the sync problem.

## Consequences

- The agent can read past answers in `.dojo/` when it prepares a lesson's warm-up.
- The app keeps its own normalized transcript of every session in `.dojo/sessions/`, built from the provider interface's events, and shows chat history only from it. The provider's own store (for Claude, outside the Dojo) is used only to resume the live session by its native id. When that transcript is gone, the app opens a fresh session and injects the stored history, as T3 Code does.
