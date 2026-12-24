import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "@effect/vitest";
import { Option } from "effect";
import { extractContent, extractFilePath } from "./extract-content";

describe("extractContent", () => {
  describe("given a Write's input cut inside its content", () => {
    it("should give the content so far, its escapes read", () => {
      // Given
      const partial = '{"file_path":"/d/lessons/0001-a.md","content":"# Hi\\nLine';

      // When
      const content = extractContent(partial);

      // Then
      expect(content).toEqual(Option.some("# Hi\nLine"));
    });
  });

  describe("given a Write's input cut inside a \\u escape", () => {
    it("should give the content up to the escape", () => {
      // Given
      const partial = '{"file_path":"/d/x.md","content":"Caf\\u00e';

      // When
      const content = extractContent(partial);

      // Then
      expect(content).toEqual(Option.some("Caf"));
    });
  });

  describe("given a Write's input cut right after a backslash", () => {
    it("should give the content up to the backslash", () => {
      // Given
      const partial = '{"file_path":"/d/x.md","content":"a\\';

      // When
      const content = extractContent(partial);

      // Then
      expect(content).toEqual(Option.some("a"));
    });
  });

  describe("given a Write's input cut between the halves of an escaped surrogate pair", () => {
    it("should give the content up to the pair", () => {
      // Given
      const partial = '{"file_path":"/d/x.md","content":"ok \\ud83d';

      // When
      const content = extractContent(partial);

      // Then
      expect(content).toEqual(Option.some("ok "));
    });
  });

  describe("given a Write's input with every JSON escape in its content", () => {
    it("should read each one", () => {
      // Given
      const partial = String.raw`{"file_path":"/d/x.md","content":"\"q\" \\ \/ \b\f\n\r\t \u00e9 \ud83d\ude00"}`;

      // When
      const content = extractContent(partial);

      // Then
      expect(content).toEqual(Option.some('"q" \\ / \b\f\n\r\t é 😀'));
    });
  });

  describe("given a Write's input that has not reached its content", () => {
    it("should give nothing", () => {
      // Given
      const partial = '{"file_path":"/d/x.md"';

      // When
      const content = extractContent(partial);

      // Then
      expect(content).toEqual(Option.none());
    });
  });

  describe("given a Write's input with spaces around its keys and its content first", () => {
    it("should still find the content", () => {
      // Given
      const partial = '{ "content" : "Hi", "file_path": "/d/x.md" }';

      // When
      const content = extractContent(partial);

      // Then
      expect(content).toEqual(Option.some("Hi"));
    });
  });

  describe("given an empty input so far", () => {
    it("should give nothing", () => {
      // Given
      const partial = "";

      // When
      const content = extractContent(partial);

      // Then
      expect(content).toEqual(Option.none());
    });
  });

  describe("given the recorded Write's input, delta by delta", () => {
    it("should give content that only grows, ending with the whole file", () => {
      // Given
      const { deltas, content } = recordedWrite();

      // When
      const extracted: Array<string> = [];
      let partial = "";
      for (const delta of deltas) {
        partial += delta;
        Option.match(extractContent(partial), {
          onNone: () => {},
          onSome: (so) => extracted.push(so),
        });
      }

      // Then
      expect({
        steps: extracted.length > 10,
        grows: extracted.every((so, at) => at === 0 || so.startsWith(extracted[at - 1] ?? "")),
        last: extracted.at(-1),
      }).toEqual({ steps: true, grows: true, last: content });
    });
  });
});

describe("extractFilePath", () => {
  describe("given a Write's input cut inside its file_path", () => {
    it("should give nothing until the path's string closes", () => {
      // Given
      const partial = '{"file_path": "/private/tm';

      // When
      const path = extractFilePath(partial);

      // Then
      expect(path).toEqual(Option.none());
    });
  });

  describe("given a Write's input whose file_path closed", () => {
    it("should give the path", () => {
      // Given
      const partial = '{"file_path": "/d/lessons/0001-a.md", "conte';

      // When
      const path = extractFilePath(partial);

      // Then
      expect(path).toEqual(Option.some("/d/lessons/0001-a.md"));
    });
  });
});

const fixture = fileURLToPath(new URL("./fixtures/write-file.jsonl", import.meta.url));

// Only the fields these tests read of each recorded SDK message.
interface Recorded {
  readonly type: string;
  readonly event?: { readonly type: string; readonly delta?: { readonly partial_json?: string } };
  readonly message?: {
    readonly content: ReadonlyArray<{
      readonly type: string;
      readonly name?: string;
      readonly input?: { readonly content?: string };
    }>;
  };
}

// The streamed input of the fixture's Write, and the content its finished call carried.
function recordedWrite(): { deltas: ReadonlyArray<string>; content: string } {
  const messages = readFileSync(fixture, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Recorded);
  const deltas = messages.flatMap((message) => {
    const partial = message.event?.delta?.partial_json;
    return message.type === "stream_event" && partial !== undefined ? [partial] : [];
  });
  const write = messages
    .flatMap((message) => (message.type === "assistant" ? (message.message?.content ?? []) : []))
    .find((block) => block.type === "tool_use" && block.name === "Write");
  return { deltas, content: write?.input?.content ?? "" };
}
