# Visual evidence

Capture with Playwright CLI, `npx playwright cli`. Its `--help` lists the commands.

Save every screenshot and video under `${TMPDIR:-/tmp}/pr-evidence/<branch>` and give the CLI each file's absolute path there. Open the browser with `PLAYWRIGHT_MCP_OUTPUT_DIR` set to that directory, so the page snapshot the CLI writes after each command lands there too.

## Screenshots

Capture each width on both sides: desktop at 1440 × 900 and mobile at 390 × 844. Add a variant (dark mode, a language, tablet) only when the change affects it. When the change exists at one width only, capture that one and say why in one line under the table.

Each pair shares the viewport, the crop, the state and the data, so the change is the only difference between its two sides. Frame the changed element with the label that names it and a little of what surrounds it, and crop away the rest.

## Video

Record a video when the change is a flow: several steps, or an interaction whose result appears only after acting.

- Show the cursor and mark each click, with `video-start --cursor` and `video-show-actions`.
- Type at a readable pace and pause about a second after each action, so its result shows before the next one starts.
- Keep the place of the action and its result in the frame, even when the result appears far from the click.
- Keep each video under 60 seconds and 10 MB. Split a longer flow into several videos.
- Record both sides with the same steps.
- Record mobile too when the flow changes there.
- Attach the WebM file the CLI records, as it comes.

## In the body

Put the main change first, then its variants.

Lay each pair out as a table, a row per width and a column per side, with the labels in the body's language:

```markdown
|             | Before                                                                                   | After                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| **Desktop** | ![Price card before, desktop](/var/folders/ab/T/pr-evidence/fix/price-card/desktop-before.png) | ![Price card after, desktop](/var/folders/ab/T/pr-evidence/fix/price-card/desktop-after.png) |
| **Mobile**  | ![Price card before, mobile](/var/folders/ab/T/pr-evidence/fix/price-card/mobile-before.png)   | ![Price card after, mobile](/var/folders/ab/T/pr-evidence/fix/price-card/mobile-after.png)   |
```

New UI with no before shows the after side alone. Each video sits on its own line as `![](<absolute path>)`, under one sentence that names the steps it shows and its duration.
