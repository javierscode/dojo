import type * as Api from "@dojo/api-schema";
import * as Layer from "effect/Layer";
import { ServerEventRepository } from "../../../domain/repositories/server-event.repository";

export type Subscribe = (topic: Api.Topic, onEvent: (event: unknown) => void) => () => void;

export const layer = (subscribe: Subscribe) =>
  Layer.succeed(ServerEventRepository, ServerEventRepository.of({ subscribe }));
