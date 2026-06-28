import type { DOMElement } from "ink";
import { useBoxMetrics, useInput } from "ink";
import { useEffect, useRef, useState } from "react";
import { useMouseWheel } from "./mouse.js";

const MOUSE_WHEEL_SCROLL_LINES = 3;

export function useTranscriptScroll() {
  const viewportRef = useRef<DOMElement | null>(null);
  const contentRef = useRef<DOMElement | null>(null);
  const viewportMetrics = useBoxMetrics(viewportRef);
  const contentMetrics = useBoxMetrics(contentRef);
  const [scrollOffset, setScrollOffset] = useState(0);

  const maxScrollOffset = Math.max(0, contentMetrics.height - viewportMetrics.height);

  useEffect(() => {
    setScrollOffset(maxScrollOffset);
  }, [maxScrollOffset]);

  const scrollBy = (delta: number): void => {
    // Clamps the scroll offset so input cannot move
    // past transcript bounds.
    setScrollOffset((currentOffset) =>
      Math.min(Math.max(currentOffset + delta, 0), maxScrollOffset),
    );
  };

  useMouseWheel({
    enabled: maxScrollOffset > 0,
    onScroll: (wheelDelta) => {
      scrollBy(wheelDelta * MOUSE_WHEEL_SCROLL_LINES);
    },
  });

  useInput(
    (_input, key) => {
      const pageSize = Math.max(1, viewportMetrics.height - 1);

      if (key.pageUp) {
        scrollBy(-pageSize);
        return;
      }

      if (key.pageDown) {
        scrollBy(pageSize);
        return;
      }

      if (key.home) {
        setScrollOffset(0);
        return;
      }

      if (key.end) {
        setScrollOffset(maxScrollOffset);
      }
    },
    { isActive: maxScrollOffset > 0 },
  );

  return {
    viewportRef,
    contentRef,
    scrollOffset,
  };
}
