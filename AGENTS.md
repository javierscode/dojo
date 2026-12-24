# Dojo

## Running the app

Launch the app hidden, as in `DOJO_HIDDEN=1 npm run dev`: a visible window covers the user's work and takes their focus. Screenshots, animations and recordings of the page come out the same as in a visible one. The smoke tests already run hidden.

Show the window, with `DOJO_HIDDEN=0`, when the user wants to watch, or to check what macOS draws or controls: the window buttons, the menu bar, native dialogs, real focus.
