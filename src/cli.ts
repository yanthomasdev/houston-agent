#!/usr/bin/env node
import { render } from "ink";
import { createElement } from "react";
import { App } from "./app.tsx";

if (process.stdin.isTTY !== true || process.stdout.isTTY !== true) {
  process.stderr.write("houston requires an interactive terminal.\n");
  process.exitCode = 1;
} else {
  render(createElement(App), {
    alternateScreen: true,
  });
}
