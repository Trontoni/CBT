import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

/**
 * Merender HTML dari editor/spreadsheet dan menambahkan rumus KaTeX
 * (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`).
 */
export function MathRenderer({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    let cancelled = false;

    // KaTeX (~280 kB) dimuat hanya saat ada konten matematika.
    import("katex/contrib/auto-render")
      .then(({ default: renderMathInElement }) => {
        if (cancelled || !element) return;
        try {
          renderMathInElement(element, {
            delimiters: [
              { left: "$$", right: "$$", display: true },
              { left: "\\[", right: "\\]", display: true },
              { left: "$", right: "$", display: false },
              { left: "\\(", right: "\\)", display: false },
            ],
            throwOnError: false,
          });
        } catch {
          // Rumus tidak valid: biarkan teks asli tampil.
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [html]);

  return (
    <div
      ref={containerRef}
      className={cn("rich-text", className)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
