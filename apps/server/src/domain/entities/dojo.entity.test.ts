import { DojoId, DojoTopic, SessionId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Option } from "effect";
import { Dojo, LiveSession } from "./dojo.entity";

describe("Dojo", () => {
  describe("given a topic the learner typed", () => {
    it("should create a Dojo with no live session yet", () => {
      // Given
      const input = {
        id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
        topic: DojoTopic.make("Rust para firmware"),
        createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
        model: Option.none(),
        effort: Option.none(),
      };

      // When
      const dojo = Dojo.create(input);

      // Then
      expect(dojo).toEqual(
        new Dojo({
          id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
          topic: DojoTopic.make("Rust para firmware"),
          liveSession: Option.none(),
          createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
          model: Option.none(),
          effort: Option.none(),
          missionSaved: false,
          proposal: Option.none(),
          archived: false,
        }),
      );
    });
  });

  describe("given a session opened for it", () => {
    it("should make it the live session, keeping the rest", () => {
      // Given
      const dojo = new Dojo({
        id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
        topic: DojoTopic.make("Rust para firmware"),
        liveSession: Option.none(),
        createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
        model: Option.none(),
        effort: Option.none(),
        missionSaved: false,
        proposal: Option.none(),
        archived: false,
      });
      const session = new LiveSession({
        id: SessionId.make("5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e"),
        nativeId: Option.none(),
      });

      // When
      const next = dojo.withLiveSession(session);

      // Then
      expect(next).toEqual(
        new Dojo({
          id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
          topic: DojoTopic.make("Rust para firmware"),
          liveSession: Option.some(
            new LiveSession({
              id: SessionId.make("5d1b8e2a-9c4f-4a7b-8e3d-2f6a1c0b9d8e"),
              nativeId: Option.none(),
            }),
          ),
          createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
          model: Option.none(),
          effort: Option.none(),
          missionSaved: false,
          proposal: Option.none(),
          archived: false,
        }),
      );
    });
  });

  describe("given the tutor's first mission that meets its contract", () => {
    it("should mark the mission saved, keeping the rest", () => {
      // Given
      const dojo = new Dojo({
        id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
        topic: DojoTopic.make("Rust para firmware"),
        liveSession: Option.none(),
        createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
        model: Option.none(),
        effort: Option.none(),
        missionSaved: false,
        proposal: Option.none(),
        archived: false,
      });

      // When
      const next = dojo.saveMission();

      // Then
      expect(next).toEqual(
        new Dojo({
          id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
          topic: DojoTopic.make("Rust para firmware"),
          liveSession: Option.none(),
          createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
          model: Option.none(),
          effort: Option.none(),
          missionSaved: true,
          proposal: Option.none(),
          archived: false,
        }),
      );
    });
  });

  describe("given an active Dojo the learner archives", () => {
    it("should archive it, keeping the rest", () => {
      // Given
      const dojo = new Dojo({
        id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
        topic: DojoTopic.make("Rust para firmware"),
        liveSession: Option.none(),
        createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
        model: Option.none(),
        effort: Option.none(),
        missionSaved: true,
        proposal: Option.none(),
        archived: false,
      });

      // When
      const next = dojo.archive();

      // Then
      expect(next).toEqual(
        new Dojo({
          id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
          topic: DojoTopic.make("Rust para firmware"),
          liveSession: Option.none(),
          createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
          model: Option.none(),
          effort: Option.none(),
          missionSaved: true,
          proposal: Option.none(),
          archived: true,
        }),
      );
    });
  });

  describe("given an archived Dojo the learner restores", () => {
    it("should restore it, keeping the rest", () => {
      // Given
      const dojo = new Dojo({
        id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
        topic: DojoTopic.make("Rust para firmware"),
        liveSession: Option.none(),
        createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
        model: Option.none(),
        effort: Option.none(),
        missionSaved: true,
        proposal: Option.none(),
        archived: true,
      });

      // When
      const next = dojo.restore();

      // Then
      expect(next).toEqual(
        new Dojo({
          id: DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f"),
          topic: DojoTopic.make("Rust para firmware"),
          liveSession: Option.none(),
          createdAt: DateTime.makeUnsafe("2026-12-20T12:00:00Z"),
          model: Option.none(),
          effort: Option.none(),
          missionSaved: true,
          proposal: Option.none(),
          archived: false,
        }),
      );
    });
  });
});
