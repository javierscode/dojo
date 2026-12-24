import * as Api from "@dojo/api-schema";
import type { DojoId } from "@dojo/api-schema";
import { useQueryClient } from "@tanstack/react-query";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { useLayoutEffect } from "react";
import { Dojo } from "../../../domain/entities/dojo.entity";
import type { LessonDraft } from "../../../domain/entities/lesson-draft.entity";
import type { Transcript, TranscriptEvent } from "../../../domain/entities/transcript.entity";
import { ServerEventRepository } from "../../../domain/repositories/server-event.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

/** Applies the Dojo's pushed events to its queries; mount it above them, so it subscribes first. */
export function useDojoEvents(dojoId: DojoId | null) {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  // A layout effect runs before any query below starts fetching in its own effects.
  useLayoutEffect(() => {
    if (dojoId === null) return;
    const key = ["transcript", dojoId, "live"];
    let pending: Array<TranscriptEvent> = [];
    let frame: number | null = null;

    // The transcript is the source of the turn while subscribed, so the list copies it after every
    // reload of either. Writing only on a difference keeps the list's own update from looping.
    const syncTurn = () => {
      const turn = queryClient.getQueryData<Transcript>(key)?.turn;
      const dojos = queryClient.getQueryData<ReadonlyArray<Dojo>>(["dojos"]);
      if (turn === undefined || !dojos?.some((dojo) => dojo.id === dojoId && dojo.turn !== turn))
        return;
      queryClient.setQueryData(
        ["dojos"],
        dojos.map((dojo) => (dojo.id === dojoId ? new Dojo({ ...dojo, turn }) : dojo)),
      );
    };

    const flush = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      const current = queryClient.getQueryData<Transcript>(key);
      if (current === undefined) {
        // The fetch in flight reads them anyway; with none in flight a later fetch will.
        if (queryClient.getQueryState(key)?.fetchStatus !== "fetching") pending = [];
        return;
      }
      const next = pending.reduce((transcript, event) => transcript.apply(event), current);
      pending = [];
      if (next !== current) queryClient.setQueryData(key, next);
    };

    const unsubscribeEvents = runtime.runSync(
      ServerEventRepository.useSync((events) =>
        events.subscribe("dojo", (payload) => {
          const event = decodeDojoEvent(payload);
          if (Option.isNone(event) || event.value.dojoId !== dojoId) return;
          // A file is no part of the conversation: its views read it again.
          if (event.value._tag === "DojoFileChanged") {
            for (const queryKey of keysOf(dojoId, event.value.file))
              void queryClient.invalidateQueries({ queryKey });
            return;
          }
          if (event.value._tag === "LessonProposed") {
            void queryClient.invalidateQueries({ queryKey: ["lessons", dojoId] });
            return;
          }
          // Publishing and feedback move the phase, which the Dojo list carries.
          if (event.value._tag === "LessonPublished" || event.value._tag === "FeedbackGiven") {
            for (const queryKey of [["lessons", dojoId], ["lesson", dojoId], ["dojos"]])
              void queryClient.invalidateQueries({ queryKey });
            return;
          }
          // A draft is no part of the conversation either: the tutor's Write streams it.
          if (event.value._tag === "DraftUpdated" || event.value._tag === "DraftDropped") {
            const { number } = event.value;
            queryClient.setQueryData<LessonDraft | null>(
              ["draft", dojoId, number],
              event.value._tag === "DraftUpdated"
                ? { number, title: event.value.title, blocks: event.value.blocks }
                : null,
            );
            return;
          }
          pending.push(event.value);
          // Deltas come many per second, so they wait for the next frame.
          if (event.value._tag !== "TutorTextDelta") flush();
          else if (frame === null) frame = requestAnimationFrame(flush);
        }),
      ),
    );

    const unsubscribeCache = queryClient.getQueryCache().subscribe((cacheEvent) => {
      if (cacheEvent.type !== "updated") return;
      const hash = cacheEvent.query.queryHash;
      // Events that came while the snapshot was in flight apply once it lands.
      if (hash === hashOf(key) && pending.length > 0) flush();
      if (hash === hashOf(key) || hash === hashOf(["dojos"])) syncTurn();
    });

    return () => {
      unsubscribeEvents();
      unsubscribeCache();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [dojoId, runtime, queryClient]);
}

const decodeDojoEvent = Schema.decodeUnknownOption(Api.DojoEventDto);

// The mission names the Dojo, so the list reads it again too.
function keysOf(dojoId: DojoId, file: Api.DojoFile): ReadonlyArray<ReadonlyArray<string>> {
  switch (file) {
    case "mission":
      return [["mission", dojoId], ["dojos"]];
    case "resources":
      return [["resources", dojoId]];
    // A finished lesson counts the records that name it.
    case "learning-records":
      return [
        ["learning-records", dojoId],
        ["lesson", dojoId],
      ];
    case "references":
      return [["references", dojoId]];
  }
}

function hashOf(key: ReadonlyArray<string>): string {
  return JSON.stringify(key);
}
