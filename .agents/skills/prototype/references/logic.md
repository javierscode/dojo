# Logic prototype

A logic prototype is one HTML file where the user presses buttons and watches the state change. Put all the CSS and JavaScript inline. The file then opens with a double-click, needs no server, and can be sent to someone who does not code. Save it as `prototypes/<slug>.html` in the worktree.

## The model

Read the code the question touches first, and copy every rule that affects the question into the model. The model is a rewrite in JavaScript, so when you miss a rule the prototype behaves differently from the project.

Write the model as pure functions, separate from the page. Each one takes a state and an action, and returns either the next state or a refusal with its reason. The verdict records the states and transitions the user validated.

## The page

Write every label in the domain's language. Take the terms from `docs/GLOSSARY.md` when the project has one. The page holds, from top to bottom:

1. **The question.**
2. **The current state**, as labelled fields. Mark what the last action changed.
3. **One button per action**, always enabled. When the model refuses an action, show the reason. Whether an action should be refused is often what the user is deciding.
4. **Scenarios.** Each one has a line on what to watch for, and its steps as buttons to press in order. Starting a scenario resets the state, so it runs the same way every time.
5. **The rules in the model.** Give each copied rule the file it comes from, and mark each rule you assumed. The user corrects them here.

Write scenarios for the happy path, for the edge cases that are hard to work out without running them, and for an action that should be refused.
