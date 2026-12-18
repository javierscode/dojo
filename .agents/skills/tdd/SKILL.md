---
name: tdd
description: TDD adapted to agents. The agent writes the tests first as a contract, sees them go red, and keeps what they assert fixed while it writes the code. Use when asked to work test-first or red/green. A change with no behaviour to assert, such as config or docs, is not this skill.
---

# TDD

The tests come first and form the **contract**, the definition of done for one unit of behaviour. The loop is **red, then green**. The contract goes red before any code exists, and the code turns it green. Between the two, what the contract asserts is fixed.

## 1. Define the unit

The unit is one behaviour, or a few along one path: a task's acceptance criteria, a bug's broken behaviour, or the change you were asked for. When no criteria are written down, derive them from the request. For a bug, the criterion is the broken behaviour itself, and the contract reproduces it. A unit with more than three behaviours splits, and each part runs these steps on its own.

Sort the criteria. Each one a fast test can check enters the contract. The rest stays out:

- a criterion marked reviewer judgement;
- one only an end-to-end or browser test can check;
- a change with no behaviour to assert: config, docs, styles, types, generated code.

You end when every criterion is either in the contract or out of it for one of those reasons. When none entered, say that there is no contract to write, and stop.

## 2. Write the contract

Every test in it follows these rules:

- **Through the public interface.** Exercise the behaviour the way a caller does, and assert what the caller observes. When the task names the interfaces to test through, use only those.
- **Expected values from outside the code.** Take them from the criteria and their examples, written as literals. A value computed by the code under test matches whatever that code returns.
- **Name the change that turns it red.** Before you write a test, name the production change that would make it fail. A test with no such change asserts nothing.
- **Mocks at the system's boundaries only:** network, clock, disk, third-party services. Your own modules run for real.

You end when every criterion in the contract has at least one test.

## 3. See it red

Run the contract. Every test must fail on its **assertion**. A test that fails before reaching it gets a stub, which is the signature the test calls with an empty body. A missing import, a missing symbol and a compile error all fail before the assertion. Then run again.

A test that passes before you implement anything is either pinning behaviour that already exists or asserting nothing. Keep it only when it pins behaviour this change is about to touch. Otherwise rewrite it until it goes red.

You end when every test fails on its assertion, or passes because it pins behaviour this change touches.

## 4. Turn it green

Implement until the contract passes. From here on, the contract is fixed in **what** it asserts. Every test, every assertion, every expected value stays as it was when it went red. You may change **how** a test reaches the behaviour: its setup, its imports, the name of the signature it calls.

When the contract can only go green by changing what it asserts, stop, because the **contract cannot be met**. Say which test, which assertion, and why the code cannot satisfy it.

You end when every test in the contract is green.

## 5. Run what the change affects

Run the contract plus the tests your change affects. When the project has its own selection of affected tests, use it. Examples are Jest `--changedSince`, Vitest `--changed`, `nx affected` and `pytest --testmon`. Otherwise run the tests of the modules you touched.

Run the whole suite instead when the change touches something every test shares: config, test setup, the lockfile, test utilities, fixtures.

You end when the contract is green and you have named every other failure, with whether it already failed before your change.
