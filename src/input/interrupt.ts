import { useInput } from "ink";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

type InterruptControlsOptions = {
  isResponding: boolean;
  onCancel: () => void;
};

type InterruptControlState = {
  isInterruptConfirmationVisible: boolean;
};

type InterruptKey = {
  escape?: boolean;
};

type InterruptInputEvent = {
  isResponding: boolean;
  key: InterruptKey;
  lastEscapeAt?: number | null;
  now?: number;
};

type InterruptAction =
  | "cancel-response"
  | "clear-interrupt-confirmation"
  | "show-interrupt-confirmation";

// A second Esc within this confirmation window stops the active response.
const INTERRUPT_CONFIRMATION_TIMEOUT_MS = 1500;

export function useInterruptControls({
  isResponding,
  onCancel,
}: InterruptControlsOptions): InterruptControlState {
  const [isInterruptConfirmationVisible, setIsInterruptConfirmationVisible] = useState(false);
  const lastEscapeAtRef = useRef<number | null>(null);
  const interruptTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearInterruptConfirmation = useCallback((): void => {
    lastEscapeAtRef.current = null;
    setIsInterruptConfirmationVisible(false);
    clearInterruptConfirmationTimer(interruptTimeoutRef);
  }, []);

  const showInterruptConfirmation = useCallback(
    (now: number): void => {
      lastEscapeAtRef.current = now;
      setIsInterruptConfirmationVisible(true);
      clearInterruptConfirmationTimer(interruptTimeoutRef);
      interruptTimeoutRef.current = setTimeout(() => {
        clearInterruptConfirmation();
      }, INTERRUPT_CONFIRMATION_TIMEOUT_MS);
    },
    [clearInterruptConfirmation],
  );

  useEffect(() => {
    if (!isResponding) {
      clearInterruptConfirmation();
    }
  }, [clearInterruptConfirmation, isResponding]);

  useEffect(() => {
    return () => {
      clearInterruptConfirmationTimer(interruptTimeoutRef);
    };
  }, []);

  useInput((_input, key) => {
    const now = Date.now();
    const action = getInterruptControlAction({
      isResponding,
      key,
      lastEscapeAt: lastEscapeAtRef.current,
      now,
    });

    if (action === "cancel-response") {
      clearInterruptConfirmation();
      onCancel();
      return;
    }

    if (action === "show-interrupt-confirmation") {
      showInterruptConfirmation(now);
      return;
    }

    clearInterruptConfirmation();
  });

  return { isInterruptConfirmationVisible };
}

export function getInterruptControlAction({
  isResponding,
  key,
  lastEscapeAt = null,
  now = Date.now(),
}: InterruptInputEvent): InterruptAction {
  if (!isResponding || !key.escape) {
    return "clear-interrupt-confirmation";
  }

  return lastEscapeAt !== null && now - lastEscapeAt <= INTERRUPT_CONFIRMATION_TIMEOUT_MS
    ? "cancel-response"
    : "show-interrupt-confirmation";
}

function clearInterruptConfirmationTimer(
  interruptTimeoutRef: RefObject<ReturnType<typeof setTimeout> | null>,
): void {
  if (interruptTimeoutRef.current === null) {
    return;
  }

  clearTimeout(interruptTimeoutRef.current);
  interruptTimeoutRef.current = null;
}
