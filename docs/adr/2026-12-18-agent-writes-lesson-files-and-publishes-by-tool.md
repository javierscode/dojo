# The agent writes lesson files and publishes them through a tool

The agent writes each lesson as a file under `lessons/` and calls the app's `publish_lesson({ path })` tool. The app validates the file against the lesson contract and returns errors in the tool result, so the agent can fix the file and publish again in the same turn. We chose this over passing the whole lesson as the tool's argument because lessons carry long code and `custom` HTML that would have to be escaped inside JSON, and because the agent can fix or tweak a published lesson with a small edit instead of resending all of it. It also keeps to the principle that the agent manages the text files and the app only validates and renders them.

## Considered options

- **Lesson as the tool argument** (`publish_lesson({ ...blocks })`, with the app writing the file): rejected because of the JSON escaping and because every fix means resending the whole lesson.
- **File only, with the app watching `lessons/`**: rejected because validation errors never reach the agent.

## Consequences

- A lesson file on disk can be an invalid draft. The learner can answer only a lesson that passed `publish_lesson`.
- While the agent writes the lesson file, the app shows it as a read-only draft. The draft is built live from the `Write` call's input as the SDK streams it (`includePartialMessages`), and each block appears once its fence closes. Watching the file instead would show nothing until the `Write` lands, and then the whole lesson at once. If the file later fails validation, the draft stays read-only until the agent fixes it and publishes. (Added 2026-12-19.)
- The file format has to be easy for an agent to write: Markdown with YAML frontmatter for the lesson metadata, plain Markdown and fenced code as `prose` and `code` blocks, and fenced blocks tagged by type (` ```quiz id=… `, ` ```freeform id=… `, ` ```custom id=… `) for the rest. Blocks that hold answers carry a stable `id`.
