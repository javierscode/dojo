import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

describe(".oxlintrc.json", () => {
  describe.each(["apps/client/src/domain/a.ts", "apps/server/src/domain/a.ts"])(
    "given an app file, %s",
    (path) => {
      it("should fail to lint an import from a parent folder", () => {
        // Given
        const file = {
          path,
          source: [
            'import { b } from "../b";',
            'import { c } from "./c";',
            'import { d } from "@/domain/d";',
            "",
          ].join("\n"),
        };

        // When
        const parents = parentImports(file);

        // Then
        expect(parents).toEqual(["../b"]);
      });
    },
  );

  describe("given an API schema file", () => {
    it("should lint an import from a parent folder", () => {
      // Given
      const file = {
        path: "packages/api-schema/src/dtos/a.dto.ts",
        source: 'import { B } from "../value-objects/b.vo";\n',
      };

      // When
      const parents = parentImports(file);

      // Then
      expect(parents).toEqual([]);
    });
  });

  describe("given a client file", () => {
    it("should fail to lint an import from a Node.js subpath", () => {
      // Given
      const file = {
        path: "apps/client/src/main.tsx",
        source: 'import { readFile } from "node:fs/promises";\n',
      };

      // When
      const restricted = restrictedImports(file);

      // Then
      expect(restricted).toEqual(["node:fs/promises"]);
    });
  });

  describe("given a client ui file", () => {
    it("should fail to lint an import from infrastructure", () => {
      // Given
      const file = {
        path: "apps/client/src/ui/components/dojo/DojoCard.tsx",
        source: 'import { layer } from "@/infrastructure/app.layer";\n',
      };

      // When
      const restricted = restrictedImports(file);

      // Then
      expect(restricted).toEqual(["@/infrastructure/app.layer"]);
    });

    it("should lint an import from application", () => {
      // Given
      const file = {
        path: "apps/client/src/ui/components/dojo/DojoCard.tsx",
        source: 'import { useDojos } from "@/application/queries/dojo/dojos.query";\n',
      };

      // When
      const restricted = restrictedImports(file);

      // Then
      expect(restricted).toEqual([]);
    });
  });

  describe("given a server domain file", () => {
    it("should fail to lint imports from Electron and Node.js I/O", () => {
      // Given
      const file = {
        path: "apps/server/src/domain/entities/dojo.entity.ts",
        source: [
          'import { app } from "electron";',
          'import { ipcMain } from "electron/main";',
          'import { readFile } from "node:fs/promises";',
          'import { spawn } from "node:child_process";',
          "",
        ].join("\n"),
      };

      // When
      const restricted = restrictedImports(file);

      // Then
      expect(restricted).toEqual([
        "electron",
        "electron/main",
        "node:fs/promises",
        "node:child_process",
      ]);
    });

    it("should lint an import from node:path", () => {
      // Given
      const file = {
        path: "apps/server/src/domain/entities/dojo.entity.ts",
        source: 'import { join } from "node:path";\n',
      };

      // When
      const restricted = restrictedImports(file);

      // Then
      expect(restricted).toEqual([]);
    });
  });
});

const OXLINT = join(import.meta.dirname, "node_modules/.bin/oxlint");

type Diagnostic = {
  code: string;
  message: string;
  labels: Array<{ span: { offset: number; length: number } }>;
};

type SourceFile = { path: string; source: string };

const restrictedImports = (file: SourceFile): ReadonlyArray<string> =>
  lint(file)
    .filter((diagnostic) => diagnostic.code === "eslint(no-restricted-imports)")
    .map((diagnostic) => diagnostic.message.match(/^'(.+)' import is restricted/)?.[1] ?? "");

const parentImports = (file: SourceFile): ReadonlyArray<string> =>
  lint(file)
    .filter((diagnostic) => diagnostic.code === "import(no-relative-parent-imports)")
    .flatMap((diagnostic) => diagnostic.labels)
    .map(({ span }) => file.source.slice(span.offset + 1, span.offset + span.length - 1));

// Overrides match paths relative to the config, so the file is laid out under a copy of it.
const lint = (file: SourceFile): ReadonlyArray<Diagnostic> => {
  const root = mkdtempSync(join(tmpdir(), "dojo-oxlint-"));
  try {
    copyFileSync(join(import.meta.dirname, ".oxlintrc.json"), join(root, ".oxlintrc.json"));
    mkdirSync(dirname(join(root, file.path)), { recursive: true });
    writeFileSync(join(root, file.path), file.source);
    const result = spawnSync(OXLINT, ["-c", ".oxlintrc.json", "-f", "json", file.path], {
      cwd: root,
      encoding: "utf8",
    });
    const { diagnostics } = JSON.parse(result.stdout) as { diagnostics: Array<Diagnostic> };
    return diagnostics;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};
