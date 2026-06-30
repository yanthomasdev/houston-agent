#!/usr/bin/env node
import { render } from "ink";
import { createElement } from "react";
import { createClaudeAgent } from "./agent/claude.ts";
import { App } from "./app.tsx";
import { discoverProjectSkills } from "./skills.ts";

try {
  process.loadEnvFile();
} catch (error) {
  // This guard avoids throwing if no .env file is found, since
  // ANTHROPIC_API_KEY may come from the shell environment instead.
  if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) {
    throw error;
  }
}

const apiKey = process.env.ANTHROPIC_API_KEY?.trim();

if (process.stdin.isTTY !== true || process.stdout.isTTY !== true) {
  process.stderr.write("houston requires an interactive terminal.\n");
  process.exitCode = 1;
} else if (!apiKey) {
  process.stderr.write(
    "ANTHROPIC_API_KEY is required. Add it to your .env file or shell environment.\n",
  );
  process.exitCode = 1;
} else {
  const skills = await discoverProjectSkills({ cwd: process.cwd() });

  render(createElement(App, { agent: createClaudeAgent({ apiKey }), skills }), {
    alternateScreen: true,
  });
}
