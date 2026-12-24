# Glossary

**Dojo**: A learning space for one topic with one mission, stored as one folder that holds its `MISSION.md`.
_Not_: temario, workspace, course

**Dojo view**: A read-only page in the app that shows one of the Dojo's files the agent keeps: Overview, Mission, Resources, Learning records or References. The learner changes them only through the chat.
_Not_: file, document, page

**Launcher**: The "What do you want to learn?" box that starts a Dojo. It is the empty state and what "New Dojo" opens.
_Not_: onboarding, wizard, new Dojo form

**Archive**: The learner's action that takes a Dojo out of the Dojo list while keeping all its files. Restoring brings it back as it was. The MVP has no way to delete a Dojo.
_Not_: delete, hide, close

**Lesson**: One unit of study in a Dojo, written by the agent as a file under `lessons/` and made of blocks. It has a title, an objective, a duration, a primary source and at least one retrieval block.
_Not_: class, session

**Block**: One typed piece of a lesson that the app renders: `prose`, `code`, `quiz`, `freeform` or `custom`.
_Not_: component, widget, section

**Publish**: The agent's request, through the app's `publish_lesson` tool, to validate a lesson file and make it answerable. Until it passes validation, a lesson file is only a draft.
_Not_: render, open

**Draft**: A lesson while the agent writes it, shown read-only and built up live, block by block. Publishing turns it into a lesson the learner can answer.
_Not_: preview, pending lesson

**Proposal**: The agent's outline of the session's next lesson (title, objective, duration and what the warm-up covers), sent through `propose_lesson` and shown as the lesson "Being agreed" until the learner agrees and the lesson is published.
_Not_: plan, outline, syllabus

**Session**: One agent conversation covering one lesson's whole cycle: agreeing what to study, publishing, studying, finishing, feedback and updating the learning records. A Dojo's first session also holds the mission interview and the resource search. The UI calls a past session "Lesson 3 conversation", after the lesson it made.
_Not_: chat, thread, conversation

**Provider**: The agent runtime behind a session, such as Claude through the Claude Agent SDK. The app reaches it only through its provider interface.
_Not_: backend, model, engine

**Feedback**: The agent's verdict and comment on one answered block, anchored to that block by its `id` and given after the learner finishes the lesson.
_Not_: correction, review, grade

**Finish**: The learner's "I'm done" action on a lesson. It freezes the answers, sends them to the session with quizzes already corrected, and marks the lesson finished.
_Not_: submit, complete, close

**Answer**: What the learner gives in one block: the options chosen in a `quiz`, the text of a `freeform`, or the value a `custom` marked `answer` records. It is saved as the learner works and frozen when the lesson is finished.
_Not_: response, reply, submission

**Passage**: A piece of a lesson or a Dojo view that the learner selected and put in a question, carried with its lesson and block. It sits in the message where the learner placed it.
_Not_: quote, snippet, excerpt, attachment

**Retrieval block**: A block that makes the learner recall rather than read: a `quiz` or a `freeform`. Every lesson has at least one.
_Not_: exercise, practice block

**Warm-up**: The retrieval blocks that open a lesson to practise earlier lessons, each marked `warmup` in its fence. Required whenever the Dojo has earlier lessons.
_Not_: review, recap

**Mission**: Why the learner wants to learn the Dojo's topic, what success looks like, its constraints and what is out of scope. Every lesson ties back to it.
_Not_: goal, objective (a lesson's objective is narrower)

**Resource**: A high-trust external source the agent found and annotated for the Dojo, such as a book, a doc site or a community.
_Not_: link, material

**Learning record**: A short note of something the learner showed they understand, already knew, or had wrong and corrected, or of a change to the mission. The agent writes it, never edits it, and replaces it with a later record that supersedes it. It steers what to teach next.
_Not_: progress, log, note

**Phase**: Where a Dojo stands in its current session's cycle: `planning`, `studying`, `reviewing` or `ready`. It is derived from the lessons and `.dojo/`, never stored.
_Not_: status, state, stage

**Effort**: How much the agent thinks before it answers, a level the learner sets next to the model, or "Default" to leave it to the model. It is kept per Dojo.
_Not_: thinking budget, reasoning level

**Turn**: Whether the agent is working or waiting for the learner. It is independent of the phase.
_Not_: activity, busy state

**Reference**: A compact document the agent keeps for the Dojo, such as a cheat sheet, a syntax summary or the topic's own glossary, written in Markdown under `reference/` and shown read-only in the app. Lessons link to it and stay consistent with it.
_Not_: cheat sheet, docs, notes
