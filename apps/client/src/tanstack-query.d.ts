import "@tanstack/react-query";
import type { InfrastructureException } from "./domain/exceptions/infrastructure.exception";
import type { InvalidApiKeyException } from "./domain/exceptions/invalid-api-key.exception";
import type { LessonNotFoundException } from "./domain/exceptions/lesson-not-found.exception";
import type { MessageAlreadySentException } from "./domain/exceptions/message-already-sent.exception";
import type { NoApiKeyException } from "./domain/exceptions/no-api-key.exception";
import type { NothingToRetryException } from "./domain/exceptions/nothing-to-retry.exception";
import type { TutorNotWorkingException } from "./domain/exceptions/tutor-not-working.exception";

declare module "@tanstack/react-query" {
  interface Register {
    defaultError:
      | InfrastructureException
      | InvalidApiKeyException
      | LessonNotFoundException
      | MessageAlreadySentException
      | NoApiKeyException
      | NothingToRetryException
      | TutorNotWorkingException;
  }
}
