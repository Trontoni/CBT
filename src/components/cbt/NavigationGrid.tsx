import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import type { AnswerMap, SafeQuestion } from "@/lib/types";
import { isAnswered } from "@/lib/question";
import { cn } from "@/lib/utils";

type Filter = "all" | "answered" | "flagged" | "unanswered";

const FILTER_LABEL: Record<Filter, string> = {
  all: "Semua",
  answered: "Sudah",
  flagged: "Ragu",
  unanswered: "Belum",
};

export function NavigationGrid({
  questions,
  answers,
  flagged,
  currentIndex,
  onSelect,
}: {
  questions: SafeQuestion[];
  answers: AnswerMap;
  flagged: Set<string>;
  currentIndex: number;
  onSelect: (index: number) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");

  const visible = useMemo(
    () =>
      questions
        .map((question, index) => ({ question, index }))
        .filter(({ question }) => {
          const answered = isAnswered(answers, question.id);
          const isFlagged = flagged.has(question.id);
          switch (filter) {
            case "answered":
              return answered;
            case "unanswered":
              return !answered;
            case "flagged":
              return isFlagged;
            default:
              return true;
          }
        }),
    [questions, answers, flagged, filter],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1">
        {(Object.keys(FILTER_LABEL) as Filter[]).map((key) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={filter === key ? "default" : "outline"}
            className="h-7 px-2.5 text-[11px]"
            onClick={() => setFilter(key)}
          >
            {FILTER_LABEL[key]}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-7 lg:grid-cols-6">
        {visible.map(({ question, index }) => {
          const answered = isAnswered(answers, question.id);
          const isFlagged = flagged.has(question.id);
          const active = index === currentIndex;

          return (
            <button
              key={question.id}
              type="button"
              onClick={() => onSelect(index)}
              aria-current={active}
              title={`Soal ${index + 1}${isFlagged ? " · ragu-ragu" : ""}`}
              className={cn(
                "flex h-9 items-center justify-center rounded-md border text-xs font-semibold transition-colors",
                !answered && !isFlagged && "bg-muted text-muted-foreground",
                isFlagged && !answered && "bg-amber-100 text-amber-800 border-amber-300",
                isFlagged && answered && "bg-amber-400 text-amber-950 border-amber-500",
                answered && !isFlagged && "bg-emerald-500 text-white border-emerald-600",
                active && "ring-2 ring-primary ring-offset-1",
              )}
            >
              {index + 1}
            </button>
          );
        })}
        {visible.length === 0 && (
          <p className="col-span-full py-4 text-center text-xs text-muted-foreground">
            Tidak ada soal pada filter ini.
          </p>
        )}
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Dijawab
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Ragu-ragu
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm border bg-muted" /> Belum
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm ring-2 ring-primary" /> Aktif
        </span>
      </div>
    </div>
  );
}
