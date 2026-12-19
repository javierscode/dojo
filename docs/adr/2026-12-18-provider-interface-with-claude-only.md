# Agents sit behind a provider interface, with Claude as the only provider

The MVP ships only Claude, through the Claude Agent SDK, but the app reaches it through a thin provider interface (start or resume a session, send a message, stream events), and the app's tools (`propose_lesson`, `publish_lesson`, `give_feedback`) are defined once, independent of any SDK. We pay for an interface with a single implementation now because adding Codex or another provider is planned, and retrofitting the seam later would mean untangling a chat UI already built on the Claude SDK's message types. The approach follows how T3 Code integrates several providers.

## Considered options

- **Claude only, with no abstraction** (tools as an in-process `createSdkMcpServer`): the most direct, rejected because another provider is planned.
- **Claude and Codex in the MVP**: rejected because it doubles the integration work before the lesson cycle is validated.

## Consequences

- The UI has a provider and model selector, as in T3 Code. In the MVP it lists only Claude and Claude's models; Codex joins later without UI changes.
