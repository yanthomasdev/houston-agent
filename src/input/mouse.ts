import { useStdin, useStdout } from "ink";
import { useEffect, useRef } from "react";

type MouseWheelOptions = {
  enabled: boolean;
  onScroll: (delta: number) => void;
};

// Terminal escape prefix used for mouse reporting control sequences.
const ESCAPE = "\u001B";

// Enable mouse reporting and SGR coordinates so wheel events reach stdin.
const ENABLE_MOUSE_REPORTING = `${ESCAPE}[?1000h${ESCAPE}[?1006h`;

// Disable the modes enabled above when the mouse hook unmounts.
const DISABLE_MOUSE_REPORTING = `${ESCAPE}[?1000l${ESCAPE}[?1006l`;

// Matches SGR mouse events like ESC[<64;x;yM and captures the button code.
const sgrMousePattern = new RegExp(`${ESCAPE}\\[<(\\d+);\\d+;\\d+M`, "g");

export function useMouseWheel({ enabled, onScroll }: MouseWheelOptions): void {
  const { stdin } = useStdin();
  const { stdout } = useStdout();
  const onScrollRef = useRef(onScroll);

  useEffect(() => {
    onScrollRef.current = onScroll;
  }, [onScroll]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    stdout.write(ENABLE_MOUSE_REPORTING);

    const handleData = (data: Buffer | string): void => {
      const delta = getMouseWheelDelta(data.toString());

      if (delta !== 0) {
        onScrollRef.current(delta);
      }
    };

    stdin.on("data", handleData);

    return () => {
      stdin.off("data", handleData);
      stdout.write(DISABLE_MOUSE_REPORTING);
    };
  }, [enabled, stdin, stdout]);
}

export function getMouseWheelDelta(input: string): number {
  let delta = 0;

  for (const match of input.matchAll(sgrMousePattern)) {
    const buttonCode = Number(match[1]);

    if ((buttonCode & 64) === 0) {
      continue;
    }

    const wheelDirection = buttonCode & 3;

    if (wheelDirection === 0) {
      delta -= 1;
    }

    if (wheelDirection === 1) {
      delta += 1;
    }
  }

  return delta;
}

export function isMouseInput(input: string): boolean {
  return (
    input.startsWith(`${ESCAPE}[<`) ||
    input.startsWith("[<") ||
    input.startsWith(`${ESCAPE}[M`) ||
    input.startsWith("[M")
  );
}
