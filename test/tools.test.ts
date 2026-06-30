import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { runProjectTool } from "../src/tools.ts";

describe("Project tools", () => {
  test("reads line-limited file snippets", async () => {
    const cwd = await createTempDirectory();

    try {
      await mkdir(join(cwd, "src"));
      await writeFile(join(cwd, "src", "example.ts"), "alpha\nbeta\ngamma\n");

      const result = await runProjectTool({
        cwd,
        input: { limit: 2, offset: 2, path: "src/example.ts" },
        name: "read_file",
      });

      assert.equal(result.isError, undefined);
      assert.match(result.content, /File: src\/example\.ts/);
      assert.doesNotMatch(result.content, /1: alpha/);
      assert.match(result.content, /2: beta/);
      assert.match(result.content, /3: gamma/);
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("rejects protected files", async () => {
    const cwd = await createTempDirectory();

    try {
      await writeFile(join(cwd, ".env"), "ANTHROPIC_API_KEY=secret\n");
      await writeFile(join(cwd, ".envrc"), "export ANTHROPIC_API_KEY=direnv-secret\n");

      const envResult = await runProjectTool({
        cwd,
        input: { path: ".env" },
        name: "read_file",
      });
      const envrcResult = await runProjectTool({
        cwd,
        input: { path: ".envrc" },
        name: "read_file",
      });

      assert.equal(envResult.isError, true);
      assert.match(envResult.content, /protected path/);
      assert.doesNotMatch(envResult.content, /secret/);
      assert.equal(envrcResult.isError, true);
      assert.match(envrcResult.content, /protected path/);
      assert.doesNotMatch(envrcResult.content, /direnv-secret/);
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("allows env example files", async () => {
    const cwd = await createTempDirectory();

    try {
      await writeFile(join(cwd, ".env.example"), "ANTHROPIC_API_KEY=example\n");

      const readResult = await runProjectTool({
        cwd,
        input: { path: ".env.example" },
        name: "read_file",
      });
      const searchResult = await runProjectTool({
        cwd,
        input: { query: "ANTHROPIC_API_KEY" },
        name: "search_files",
      });

      assert.equal(readResult.isError, undefined);
      assert.match(readResult.content, /ANTHROPIC_API_KEY=example/);
      assert.equal(searchResult.isError, undefined);
      assert.match(searchResult.content, /\.env\.example:1:/);
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("rejects large files before reading", async () => {
    const cwd = await createTempDirectory();

    try {
      await writeFile(join(cwd, "large.txt"), Buffer.alloc(500_001, "a"));

      const result = await runProjectTool({
        cwd,
        input: { path: "large.txt" },
        name: "read_file",
      });

      assert.equal(result.isError, true);
      assert.match(result.content, /large file/);
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("rejects aborted tool execution", async () => {
    const cwd = await createTempDirectory();

    try {
      const abortController = new AbortController();
      abortController.abort();

      await assert.rejects(
        runProjectTool({
          abortSignal: abortController.signal,
          cwd,
          input: { query: "needle" },
          name: "search_files",
        }),
        { name: "AbortError" },
      );
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("lists project directories", async () => {
    const cwd = await createTempDirectory();

    try {
      await mkdir(join(cwd, "src"));
      await writeFile(join(cwd, "package.json"), "{}");

      const result = await runProjectTool({ cwd, input: { path: "." }, name: "list_directory" });

      assert.equal(result.isError, undefined);
      assert.match(result.content, /Directory: \./);
      assert.match(result.content, /- package\.json/);
      assert.match(result.content, /- src\//);
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("omits protected entries from directory listings", async () => {
    const cwd = await createTempDirectory();

    try {
      await writeFile(join(cwd, ".env"), "SECRET=hidden\n");
      await writeFile(join(cwd, ".envrc"), "SECRET=direnv-hidden\n");
      await writeFile(join(cwd, ".env.example"), "SECRET=example\n");
      await writeFile(join(cwd, "readme.md"), "hello\n");

      const result = await runProjectTool({
        cwd,
        input: { path: "." },
        name: "list_directory",
      });

      assert.equal(result.isError, undefined);
      assert.doesNotMatch(result.content, /- \.env\n/);
      assert.doesNotMatch(result.content, /- \.envrc/);
      assert.match(result.content, /- \.env\.example/);
      assert.match(result.content, /- readme\.md/);
      assert.match(result.content, /protected entries omitted/);
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("searches text files with include filters", async () => {
    const cwd = await createTempDirectory();

    try {
      await mkdir(join(cwd, "src"));
      await writeFile(join(cwd, "src", "example.ts"), "const value = 'needle';\n");
      await writeFile(join(cwd, "src", "notes.md"), "needle in docs\n");

      const result = await runProjectTool({
        cwd,
        input: { include: "*.ts", path: "src", query: "needle" },
        name: "search_files",
      });

      assert.equal(result.isError, undefined);
      assert.match(result.content, /src\/example\.ts:1:/);
      assert.doesNotMatch(result.content, /notes\.md/);
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("omits protected files from search results", async () => {
    const cwd = await createTempDirectory();

    try {
      await writeFile(join(cwd, ".env"), "NEEDLE=secret\n");
      await writeFile(join(cwd, ".envrc"), "NEEDLE=direnv-secret\n");
      await writeFile(join(cwd, "notes.txt"), "needle is public\n");

      const result = await runProjectTool({
        cwd,
        input: { query: "needle" },
        name: "search_files",
      });

      assert.equal(result.isError, undefined);
      assert.match(result.content, /notes\.txt:1:/);
      assert.doesNotMatch(result.content, /\.env/);
      assert.doesNotMatch(result.content, /secret/);
      assert.doesNotMatch(result.content, /direnv-secret/);
    } finally {
      await rm(cwd, { force: true, recursive: true });
    }
  });

  test("rejects paths outside the project", async () => {
    const parent = await createTempDirectory();
    const cwd = join(parent, "project");

    try {
      await mkdir(cwd);
      await writeFile(join(parent, "outside.txt"), "secret");

      const result = await runProjectTool({
        cwd,
        input: { path: "../outside.txt" },
        name: "read_file",
      });

      assert.equal(result.isError, true);
      assert.match(result.content, /outside the project/);
    } finally {
      await rm(parent, { force: true, recursive: true });
    }
  });
});

async function createTempDirectory(): Promise<string> {
  return await mkdtemp(join(tmpdir(), `houston-tools-${process.pid}-`));
}
