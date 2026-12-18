# Visual summary

Pick the smallest view that makes the change's shape clear. Place each view next to the short text it supports, and keep only the calls, files, props, states and boundaries the point needs. Use one view, and add a second only when one cannot show the shape.

- **Logic or an algorithm**: pseudocode.

  ```text
  on(save)
    if content is unchanged
      return cached result
    write new content
    return fresh result
  ```

- **Runtime control flow**: a call tree.

  ```text
  submitForm
    createSession
      persistPrompt
      launchAgent
    navigateToSession
  ```

- **UI structure**: a component tree, with the state and module boundaries that matter.

  ```text
  <SessionPage> (apps/example/src/routes/session.tsx)
    useSessionEvents()
    <SessionToolbar>
      <RunSkillButton> (packages/ui)
  ```

- **File responsibility, or a broad refactor**: a shallow file tree.

  ```text
  src/
  ├── commands/       # parses user actions
  ├── sessions/       # owns session state
  └── transport/      # sends API requests
  ```

- **Messages or data passed between components**: a Mermaid `sequenceDiagram`.

  ```mermaid
  sequenceDiagram
      participant User
      participant UI
      participant Daemon
      User->>UI: choose command
      UI->>Daemon: send expanded prompt
      Daemon-->>UI: stream result
  ```

- **Dependencies between modules**: a Mermaid `flowchart LR`.

  In either Mermaid view, quote a label that holds parentheses, slashes or colons, such as `A{"Cached? (GET /sessions/:id)"}`.

- **What changes, when the surrounding shape already exists**: a `diff` of the view that already shows it, such as a file layout or pseudocode:

  ```diff
   src/
   ├── commands/
  +│   └── show-me.ts       # expands the slash command
   ├── sessions/
  -└── transport.ts
  +└── transport/
  +    ├── client.ts
  +    └── stream.ts
  ```

  ```diff
   on(save)
  -  write content
  +  if content is unchanged
  +    return cached result
  +  write new content
  +  invalidate cache
  ```

  For a Mermaid view, draw it twice instead, Before above After, with the same node IDs and labels.

- **Code the diff splits across hunks or files**: the whole code block, when omitted context would hide ownership or order, or when the reviewer needs the target shape whole.

  ```ts
  function expandSkill(command: string): string {
    const skillName = command.slice(1);
    return `use the ${skillName} skill`;
  }
  ```
