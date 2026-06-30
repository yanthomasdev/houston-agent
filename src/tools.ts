import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { basename, isAbsolute, relative, resolve } from "node:path";
import type {
  ToolResultBlockParam,
  ToolUnion,
  ToolUseBlock,
} from "@anthropic-ai/sdk/resources/messages";

type ProjectToolResult = {
  content: string;
  isError?: boolean;
};

type RunProjectToolOptions = {
  abortSignal?: AbortSignal | undefined;
  cwd: string;
  input: unknown;
  name: string;
};

const DEFAULT_READ_LIMIT = 200;
const MAX_READ_LIMIT = 400;
const MAX_SEARCH_RESULTS = 100;
const MAX_TEXT_FILE_BYTES = 500_000;
const PROTECTED_FILE_NAMES = new Set([
  ".envrc",
  ".netrc",
  ".npmrc",
  "id_dsa",
  "id_ecdsa",
  "id_ed25519",
  "id_rsa",
]);
const PROTECTED_FILE_EXTENSIONS = [".key", ".p12", ".pem", ".pfx"];
const SKIPPED_DIRECTORIES = new Set([".git", ".next", "coverage", "dist", "node_modules"]);

export const PROJECT_TOOLS: ToolUnion[] = [
  {
    description:
      "Read a UTF-8 text file from the current project. Paths are relative to the project root. Use offset and limit for large files.",
    input_schema: {
      additionalProperties: false,
      properties: {
        limit: {
          description: `Maximum number of lines to return. Defaults to ${DEFAULT_READ_LIMIT}; maximum is ${MAX_READ_LIMIT}.`,
          minimum: 1,
          type: "integer",
        },
        offset: {
          description: "1-based line number to start from. Defaults to 1.",
          minimum: 1,
          type: "integer",
        },
        path: {
          description: "File path relative to the project root.",
          type: "string",
        },
      },
      required: ["path"],
      type: "object",
    },
    name: "read_file",
    type: "custom",
  },
  {
    description:
      "List files and directories in a project directory. Paths are relative to the project root. Directory names end with '/'.",
    input_schema: {
      additionalProperties: false,
      properties: {
        path: {
          description:
            "Directory path relative to the project root. Defaults to the root directory.",
          type: "string",
        },
      },
      type: "object",
    },
    name: "list_directory",
    type: "custom",
  },
  {
    description:
      "Search UTF-8 text files in the current project for a literal text query. Paths are relative to the project root.",
    input_schema: {
      additionalProperties: false,
      properties: {
        include: {
          description:
            "Optional file pattern such as '*.ts' or 'src/*.tsx'. Patterns without a slash match file names.",
          type: "string",
        },
        path: {
          description:
            "Directory path relative to the project root. Defaults to the root directory.",
          type: "string",
        },
        query: {
          description: "Literal text to search for. Matching is case-insensitive.",
          type: "string",
        },
      },
      required: ["query"],
      type: "object",
    },
    name: "search_files",
    type: "custom",
  },
];

export async function executeProjectToolUse({
  abortSignal,
  cwd,
  toolUse,
}: {
  abortSignal?: AbortSignal | undefined;
  cwd: string;
  toolUse: ToolUseBlock;
}): Promise<ToolResultBlockParam> {
  const result = await runProjectTool({
    abortSignal,
    cwd,
    input: toolUse.input,
    name: toolUse.name,
  });
  const toolResult: ToolResultBlockParam = {
    content: result.content,
    tool_use_id: toolUse.id,
    type: "tool_result",
  };

  if (result.isError === true) {
    toolResult.is_error = true;
  }

  return toolResult;
}

export async function runProjectTool({
  abortSignal,
  cwd,
  input,
  name,
}: RunProjectToolOptions): Promise<ProjectToolResult> {
  try {
    abortSignal?.throwIfAborted();

    if (name === "read_file") {
      return await readProjectFile(cwd, input, abortSignal);
    }

    if (name === "list_directory") {
      return await listProjectDirectory(cwd, input, abortSignal);
    }

    if (name === "search_files") {
      return await searchProjectFiles(cwd, input, abortSignal);
    }

    return errorResult(`Unknown tool: ${name}`);
  } catch (error) {
    abortSignal?.throwIfAborted();

    return errorResult(error instanceof Error ? error.message : "Tool execution failed.");
  }
}

async function readProjectFile(
  cwd: string,
  input: unknown,
  abortSignal: AbortSignal | undefined,
): Promise<ProjectToolResult> {
  if (!isObject(input) || typeof input.path !== "string" || input.path.trim().length === 0) {
    return errorResult('read_file requires input { "path": string }.');
  }

  const target = await resolveInsideProject(cwd, input.path);
  abortSignal?.throwIfAborted();

  if (isProtectedProjectPath(target.relativePath)) {
    return errorResult(`Refusing to read protected path: ${target.relativePath}`);
  }

  const targetStat = await stat(target.absolutePath);
  abortSignal?.throwIfAborted();

  if (!targetStat.isFile()) {
    return errorResult(`Not a file: ${target.relativePath}`);
  }

  if (targetStat.size > MAX_TEXT_FILE_BYTES) {
    return errorResult(`Refusing to read large file: ${target.relativePath}`);
  }

  const buffer = await readFileBuffer(target.absolutePath, abortSignal);

  if (isProbablyBinary(buffer)) {
    return errorResult(`Refusing to read binary file: ${target.relativePath}`);
  }

  const offset = getPositiveInteger(input.offset, 1);
  const limit = Math.min(getPositiveInteger(input.limit, DEFAULT_READ_LIMIT), MAX_READ_LIMIT);
  const lines = buffer.toString("utf8").split(/\r?\n/);
  const selectedLines = lines.slice(offset - 1, offset - 1 + limit);

  return {
    content: [
      `File: ${target.relativePath}`,
      `Lines ${offset}-${offset + selectedLines.length - 1} of ${lines.length}:`,
      ...selectedLines.map((line, index) => `${offset + index}: ${truncateLine(line)}`),
    ].join("\n"),
  };
}

async function listProjectDirectory(
  cwd: string,
  input: unknown,
  abortSignal: AbortSignal | undefined,
): Promise<ProjectToolResult> {
  const path = isObject(input) && typeof input.path === "string" ? input.path : ".";
  const target = await resolveInsideProject(cwd, path);
  abortSignal?.throwIfAborted();

  if (isProtectedProjectPath(target.relativePath)) {
    return errorResult(`Refusing to list protected path: ${target.relativePath}`);
  }

  const targetStat = await stat(target.absolutePath);
  abortSignal?.throwIfAborted();

  if (!targetStat.isDirectory()) {
    return errorResult(`Not a directory: ${target.relativePath}`);
  }

  const entries = (await readdir(target.absolutePath, { withFileTypes: true })).sort(
    (left, right) => left.name.localeCompare(right.name),
  );
  abortSignal?.throwIfAborted();

  const safeEntries = entries.filter((entry) => {
    const relativePath =
      target.relativePath === "." ? entry.name : `${target.relativePath}/${entry.name}`;

    return !isProtectedProjectPath(relativePath);
  });
  // Keep directory listings bounded so one tool result cannot dominate context.
  const visibleEntries = safeEntries.slice(0, 200);
  const omittedProtectedCount = entries.length - safeEntries.length;
  const hiddenCount = safeEntries.length - visibleEntries.length;

  return {
    content: [
      `Directory: ${target.relativePath}`,
      ...visibleEntries.map((entry) => `- ${entry.name}${entry.isDirectory() ? "/" : ""}`),
      omittedProtectedCount > 0 ? "... protected entries omitted." : "",
      hiddenCount > 0 ? `... ${hiddenCount} more entries omitted.` : "",
    ]
      .filter((line) => line.length > 0)
      .join("\n"),
  };
}

async function searchProjectFiles(
  cwd: string,
  input: unknown,
  abortSignal: AbortSignal | undefined,
): Promise<ProjectToolResult> {
  if (!isObject(input) || typeof input.query !== "string" || input.query.length === 0) {
    return errorResult('search_files requires input { "query": string }.');
  }

  const path = typeof input.path === "string" ? input.path : ".";
  const include =
    typeof input.include === "string" && input.include.length > 0 ? input.include : null;
  const target = await resolveInsideProject(cwd, path);
  abortSignal?.throwIfAborted();

  if (isProtectedProjectPath(target.relativePath)) {
    return errorResult(`Refusing to search protected path: ${target.relativePath}`);
  }

  const targetStat = await stat(target.absolutePath);
  abortSignal?.throwIfAborted();

  if (!targetStat.isDirectory()) {
    return errorResult(`Not a directory: ${target.relativePath}`);
  }

  const matches: string[] = [];
  const query = input.query.toLowerCase();
  const root = await realpath(cwd);
  abortSignal?.throwIfAborted();

  await searchDirectory({
    abortSignal,
    cwd: root,
    directory: target.absolutePath,
    include,
    matches,
    query,
  });

  if (matches.length === 0) {
    return {
      content: `No matches for "${input.query}" under ${target.relativePath}.`,
    };
  }

  return {
    content: [
      `Found ${matches.length} match${matches.length === 1 ? "" : "es"} for "${input.query}" under ${target.relativePath}:`,
      ...matches,
      matches.length >= MAX_SEARCH_RESULTS ? "... result limit reached." : "",
    ]
      .filter((line) => line.length > 0)
      .join("\n"),
  };
}

async function searchDirectory({
  abortSignal,
  cwd,
  directory,
  include,
  matches,
  query,
}: {
  abortSignal: AbortSignal | undefined;
  cwd: string;
  directory: string;
  include: string | null;
  matches: string[];
  query: string;
}): Promise<void> {
  abortSignal?.throwIfAborted();

  if (matches.length >= MAX_SEARCH_RESULTS) {
    return;
  }

  const entries = await readdir(directory, { withFileTypes: true });
  abortSignal?.throwIfAborted();

  for (const entry of entries) {
    abortSignal?.throwIfAborted();

    if (matches.length >= MAX_SEARCH_RESULTS) {
      return;
    }

    const absolutePath = resolve(directory, entry.name);
    const relativePath = toProjectRelativePath(cwd, absolutePath);

    if (isProtectedProjectPath(relativePath)) {
      continue;
    }

    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) {
        await searchDirectory({
          abortSignal,
          cwd,
          directory: absolutePath,
          include,
          matches,
          query,
        });
      }

      continue;
    }

    if (!entry.isFile() || !matchesIncludePattern(relativePath, include)) {
      continue;
    }

    const fileStat = await stat(absolutePath);
    abortSignal?.throwIfAborted();

    if (fileStat.size > MAX_TEXT_FILE_BYTES) {
      continue;
    }

    const buffer = await readFileBuffer(absolutePath, abortSignal);

    if (isProbablyBinary(buffer)) {
      continue;
    }

    const lines = buffer.toString("utf8").split(/\r?\n/);

    for (const [index, line] of lines.entries()) {
      abortSignal?.throwIfAborted();

      if (matches.length >= MAX_SEARCH_RESULTS) {
        return;
      }

      if (line.toLowerCase().includes(query)) {
        matches.push(`${relativePath}:${index + 1}: ${truncateLine(line.trim())}`);
      }
    }
  }
}

async function resolveInsideProject(
  cwd: string,
  requestedPath: string,
): Promise<{ absolutePath: string; relativePath: string }> {
  const root = await realpath(cwd);
  const absolutePath = await realpath(resolve(root, requestedPath));
  const relativePath = toProjectRelativePath(root, absolutePath);

  if (relativePath === ".." || relativePath.startsWith("../") || isAbsolute(relativePath)) {
    throw new Error(`Path is outside the project: ${requestedPath}`);
  }

  return {
    absolutePath,
    relativePath: relativePath.length === 0 ? "." : relativePath,
  };
}

function toProjectRelativePath(cwd: string, absolutePath: string): string {
  return relative(cwd, absolutePath).replaceAll("\\", "/");
}

function matchesIncludePattern(relativePath: string, include: string | null): boolean {
  if (include === null) {
    return true;
  }

  const normalizedPattern = include.replaceAll("\\", "/");
  const target = normalizedPattern.includes("/") ? relativePath : basename(relativePath);
  const pattern = new RegExp(
    `^${normalizedPattern
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replaceAll("*", ".*")
      .replaceAll("?", ".")}$`,
  );

  return pattern.test(target);
}

function isProtectedProjectPath(relativePath: string): boolean {
  const parts = relativePath.replaceAll("\\", "/").toLowerCase().split("/").filter(Boolean);

  if (parts.includes(".git")) {
    return true;
  }

  const fileName = parts.at(-1) ?? "";

  if (fileName === ".env.example") {
    return false;
  }

  if (fileName === ".env" || fileName.startsWith(".env.")) {
    return true;
  }

  return (
    PROTECTED_FILE_NAMES.has(fileName) ||
    PROTECTED_FILE_EXTENSIONS.some((extension) => fileName.endsWith(extension))
  );
}

async function readFileBuffer(
  filePath: string,
  abortSignal: AbortSignal | undefined,
): Promise<Buffer> {
  return abortSignal === undefined
    ? readFile(filePath)
    : readFile(filePath, { signal: abortSignal });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function getPositiveInteger(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : fallback;
}

function isProbablyBinary(buffer: Buffer): boolean {
  return buffer.subarray(0, 8000).includes(0);
}

function truncateLine(line: string): string {
  // Keep individual lines short so one match cannot dominate the transcript.
  return line.length > 500 ? `${line.slice(0, 500)}...` : line;
}

function errorResult(content: string): ProjectToolResult {
  return { content, isError: true };
}
