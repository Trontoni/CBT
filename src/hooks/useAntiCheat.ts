import { useEffect, useRef } from "react";

const BLOCKED_COMBINATIONS = [
  { key: "i", shift: true },
  { key: "j", shift: true },
  { key: "c", shift: true },
  { key: "u", shift: false },
  { key: "s", shift: false },
  { key: "p", shift: false },
  { key: "a", shift: false },
];

/**
 * Mencatat pelanggaran saat peserta berpindah tab/aplikasi dan memblokir
 * pintasan copy, klik kanan, serta devtools.
 */
export function useAntiCheat({
  enabled,
  onViolation,
}: {
  enabled: boolean;
  onViolation: (count: number) => void;
}) {
  const countRef = useRef(0);
  const lastViolationRef = useRef(0);
  const enabledRef = useRef(enabled);

  enabledRef.current = enabled;

  useEffect(() => {
    if (!enabled) return;

    function recordViolation() {
      if (!enabledRef.current) return;
      const now = Date.now();
      // blur + visibilitychange sering datang bersamaan.
      if (now - lastViolationRef.current < 1500) return;
      lastViolationRef.current = now;
      countRef.current += 1;
      onViolation(countRef.current);
    }

    function handleVisibilityChange() {
      if (document.hidden) recordViolation();
    }

    function handleWindowBlur() {
      recordViolation();
    }

    function handleContextMenu(event: MouseEvent) {
      event.preventDefault();
    }

    function handleCopy(event: ClipboardEvent) {
      event.preventDefault();
    }

    function handleKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();

      if (event.key === "F12") {
        event.preventDefault();
        return;
      }

      if (event.ctrlKey || event.metaKey) {
        const blocked = BLOCKED_COMBINATIONS.some(
          (item) => item.key === key && Boolean(item.shift) === event.shiftKey,
        );
        if (blocked) event.preventDefault();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("contextmenu", handleContextMenu);
    document.addEventListener("copy", handleCopy);
    document.addEventListener("cut", handleCopy);
    document.addEventListener("paste", handleCopy);
    document.addEventListener("keydown", handleKeyDown);

    const previousUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = "none";

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("contextmenu", handleContextMenu);
      document.removeEventListener("copy", handleCopy);
      document.removeEventListener("cut", handleCopy);
      document.removeEventListener("paste", handleCopy);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.userSelect = previousUserSelect;
    };
  }, [enabled, onViolation]);

  return {
    getCount: () => countRef.current,
    seed: (value: number) => {
      countRef.current = value;
    },
  };
}
