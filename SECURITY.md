# Security

## Report a vulnerability

Report it in private through [GitHub's form](https://github.com/javierscode/dojo/security/advisories/new), never in an issue or a pull request, which anyone can read.

Say which version of Dojo you use, how to reproduce the problem and what someone could do with it. Leave out real API keys and private content.

## What your tutor can do

Your tutor is Claude, running on the Claude Code installed on your Mac. It doesn't ask you before each step. Dojo limits what it can reach instead:

- **Files.** It reads and writes only inside its own Dojo's folder. The app's own state there, in `.dojo/`, it can read but not change.
- **Commands.** It has no shell, so it can't run commands or open other programs.
- **Web.** It can search the web and read web pages.
- **Your Claude Code setup.** It doesn't load your settings, hooks or MCP servers, nor the connectors of your claude.ai account.

The limit on files is a check that Dojo makes before each tool runs, not a macOS sandbox. It lives in [`path-policy.service.ts`](apps/server/src/domain/services/path-policy.service.ts), and the options the tutor starts with, in [`claude-provider.repository.ts`](apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts).

Lessons can also hold interactive exercises, which are web pages with scripts that the tutor writes. Each one runs in a sandboxed frame, away from your files and the rest of the app. It can tell the lesson your answer, and it can use the web over HTTPS.

## Where your data is kept

| What                                                                          | Where                                                                    |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Your Dojos: the tutor's Markdown files, your answers and the chat transcripts | `~/Library/Application Support/Dojo/dojos/`                              |
| Your API key, if you use one                                                  | `~/Library/Application Support/Dojo/connection.json`, encrypted          |
| What decrypts the API key                                                     | Your Mac's keychain, as "Dojo Safe Storage"                              |
| Claude Code's own history of each session                                     | `~/.claude/projects/`, where Claude Code keeps the rest of your sessions |

Your messages and answers are sent to Anthropic, and so is whatever your tutor reads. Dojo hands your API key only to Anthropic, to check it, and to the Claude Code that runs your tutor. If you use your Claude Code login instead, Dojo only asks Claude Code whether there is one, and never reads its tokens.
