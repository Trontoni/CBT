import { Bookmark, BookmarkCheck } from "lucide-react";

import { MathRenderer } from "@/components/cbt/MathRenderer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { QUESTION_TYPE_LABEL, type SafeQuestion } from "@/lib/types";
import { cn, stripImages } from "@/lib/utils";

export function QuestionCard({
  question,
  number,
  total,
  answer,
  flagged,
  onAnswer,
  onToggleFlag,
  readOnly = false,
}: {
  question: SafeQuestion;
  number: number;
  total: number;
  answer: string[];
  flagged: boolean;
  onAnswer: (ids: string[]) => void;
  onToggleFlag: () => void;
  readOnly?: boolean;
}) {
  const isMulti = question.type === "complex_multiple_choice";

  function selectOption(optionId: string) {
    if (readOnly) return;

    if (isMulti) {
      const next = answer.includes(optionId)
        ? answer.filter((id) => id !== optionId)
        : [...answer, optionId];
      onAnswer(next);
      return;
    }

    onAnswer([optionId]);
  }

  return (
    <article className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            Soal {number} dari {total}
          </Badge>
          <Badge variant="outline">{question.category}</Badge>
          <span className="text-xs text-muted-foreground">
            {QUESTION_TYPE_LABEL[question.type]}
          </span>
        </div>

        {!readOnly && (
          <Button
            type="button"
            size="sm"
            variant={flagged ? "warning" : "outline"}
            className={cn(flagged && "border-transparent font-medium")}
            onClick={onToggleFlag}
          >
            {flagged ? (
              <BookmarkCheck className="h-4 w-4" />
            ) : (
              <Bookmark className="h-4 w-4" />
            )}
            {flagged ? "Ragu-ragu" : "Tandai ragu"}
          </Button>
        )}
      </div>

      {/* Bila gambar soal tersedia di kolom image_url, <img> di dalam teks
          dibuang agar gambar tidak tampil dua kali. */}
      <MathRenderer
        html={
          question.image_url
            ? stripImages(question.question_text)
            : question.question_text
        }
        className="text-base"
      />

      {/* Gambar soal hanya dirender sekali, tanpa nama file. */}
      {question.image_url && (
        <img
          src={question.image_url}
          alt="Ilustrasi soal"
          className="mx-auto max-h-80 w-auto rounded-md border bg-white object-contain"
          loading="lazy"
        />
      )}

      {isMulti && (
        <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          Pilih lebih dari satu jawaban yang benar. Nilai dihitung proporsional:
          jawaban benar menambah, jawaban salah mengurangi.
        </p>
      )}
      {question.type === "weighted_scale" && (
        <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
          Pilih satu jawaban yang paling mendekati sikap Anda. Setiap pilihan
          memiliki skor berbeda.
        </p>
      )}

      <div className="space-y-2" role={isMulti ? "group" : "radiogroup"}>
        {question.options.map((option, index) => {
          const selected = answer.includes(option.id);
          return (
            <button
              key={option.id}
              type="button"
              role={isMulti ? "checkbox" : "radio"}
              aria-checked={selected}
              disabled={readOnly}
              onClick={() => selectOption(option.id)}
              className={cn(
                "flex w-full items-start gap-3 rounded-md border p-3 text-left transition-colors",
                selected
                  ? "border-primary bg-primary/5 ring-1 ring-primary"
                  : "hover:border-primary/40 hover:bg-accent/40",
                readOnly && "cursor-default",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border text-sm font-semibold",
                  isMulti ? "rounded-md" : "rounded-full",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-background text-muted-foreground",
                )}
              >
                {option.id || String.fromCharCode(65 + index)}
              </span>
              <div className="min-w-0 flex-1 space-y-2">
                {option.text && (
                  <MathRenderer html={option.text} className="pt-0.5" />
                )}
                {option.image_url && (
                  <img
                    src={option.image_url}
                    alt={`Ilustrasi opsi ${option.id}`}
                    className="max-h-56 w-auto rounded border bg-white object-contain"
                    loading="lazy"
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </article>
  );
}
