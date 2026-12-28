# Dojo

## Running the app

Launch the app hidden, as in `DOJO_HIDDEN=1 npm run dev`: a visible window covers the user's work and takes their focus. Screenshots, animations and recordings of the page come out the same as in a visible one. The smoke tests already run hidden.

Show the window, with `DOJO_HIDDEN=0`, when the user wants to watch, or to check what macOS draws or controls: the window buttons, the menu bar, native dialogs, real focus.

## Changesets

Every pull request adds a changeset: a note in `.changeset/` that sets Dojo's next version and becomes its release notes. Write it for whoever uses the app. Dojo's only version is the one in `@dojo/server`, so name that package whatever part of the repository you changed:

```sh
npx changeset --minor @dojo/server -m "…" # something new
npx changeset --patch @dojo/server -m "…" # a fix or an improvement
npx changeset --empty                     # nothing a user would notice, as in CI, tests, docs or a refactor
```

Leave `major` to the maintainer: it takes Dojo to 1.0.0.
