# Plan for `custom` blocks

## Scope

The tutor's interactive HTML runs in the lesson. Each `custom` block loads in a sandboxed iframe served by its own `dojo-block://` scheme, under a CSP that lets it reach CDNs and keeps it away from the app. A bridge over `postMessage` gives the block the `dojo` API and the theme, and sizes the iframe to its content.
- **A figure** (a `custom` block without `answer`) shows under the caption "Interactive figure" and stays live after the lesson is finished.
- **An answer block** (marked `answer`) is a numbered panel headed "Interactive". It records an answer that goes to the tutor when the learner finishes, and reloads read-only afterwards with the tutor's feedback as its footer.

A block that throws or never reports its height shows what went wrong, with "Reload" and "Tell your tutor". `dojo.ask(text)` drops a passage from the block into the composer.

This is the last of eleven stacked plans. Its branch starts from plan 10's (`ask-selection`), because "Tell your tutor" and `dojo.ask` insert passages.

## Out of scope

- Network limits for blocks: they have unrestricted `https:` access by design (`docs/SPEC.md:222`).
- Letting a block read another block, the lesson or the Dojo's files.

## Constraints

- Main registers `dojo-block` with `protocol.registerSchemesAsPrivileged` before `app` is ready, as `{ standard: true, secure: true }`, and serves it with `protocol.handle`. A block's URL is `dojo-block://<dojoId>/<lesson>/<blockId>`.
- The handler serves only blocks of existing lessons, and a draft's closed blocks from the supervisor. Anything else, `..` included, gets 404.
- Every block response is `200`, `Content-Type: text/html; charset=utf-8`, and carries exactly this CSP header:

  ```
  default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https:; style-src 'unsafe-inline' https:; img-src https: data: blob:; font-src https: data:; connect-src https:
  ```

- The response is the theme CSS, the bridge script and the block's HTML, in that order. The theme CSS defines `--background`, `--foreground`, `--card`, `--primary`, `--primary-foreground`, `--muted`, `--muted-foreground`, `--border`, `--accent`, `--font-sans`, `--font-serif` and `--font-mono` with the Iris values for `:root` and `.dark`, and `color-scheme`.
- The iframe is `sandbox="allow-scripts"`, without `allow-same-origin`.
- Bridge messages are `{ dojo: <kind>, … }`:
  - the client sends `{ dojo: "init", answer, state, readOnly, theme: "light" | "dark" }`;
  - the block sends `{ dojo: "height", value }`, `{ dojo: "answer", value }`, `{ dojo: "state", value }`, `{ dojo: "ask", text }` and `{ dojo: "error", message }`.
  Each is decoded with a Schema. The client accepts a message only when its `source` is its own iframe's `contentWindow`, and drops anything else.
- A block has failed when it sends `error`, throws an uncaught error, or reports no height within 5 seconds of loading.
- Strings come from `docs/prototypes/custom-block.html`.

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Render custom blocks](task-1.md) | — | M | |
| 2 | [Record answers from custom blocks](task-2.md) | 1 | M | extends the bridge task 1 builds |
| 3 | [Recover from a block that fails](task-3.md) | 1 | S | watches the bridge task 1 builds |
