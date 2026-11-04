import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  GraduationCap,
  LayoutGrid,
  Loader2,
  ShieldAlert,
  TimerIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { NavigationGrid } from "@/components/cbt/NavigationGrid";
import { QuestionCard } from "@/components/cbt/QuestionCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAntiCheat } from "@/hooks/useAntiCheat";
import { saveAnswers, saveViolationCount, submitExamSession } from "@/lib/exam";
import { isAnswered } from "@/lib/question";
import { useSettings } from "@/lib/settings";
import { MAX_VIOLATIONS, type AnswerMap, type SafeQuestion } from "@/lib/types";
import { formatDuration } from "@/lib/utils";

type SaveState = "idle" | "saving" | "saved";

export function ExamRunner({
  sessionId,
  participantName,
  assignmentTitle,
  packageTitle,
  questions,
  initialAnswers,
  initialViolations,
  deadline,
}: {
  sessionId: string;
  participantName: string;
  assignmentTitle: string;
  packageTitle: string;
  questions: SafeQuestion[];
  initialAnswers: AnswerMap;
  initialViolations: number;
  deadline: string;
}) {
  const navigate = useNavigate();
  const { settings } = useSettings();

  const [answers, setAnswers] = useState<AnswerMap>(initialAnswers ?? {});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [timeLeft, setTimeLeft] = useState(() =>
    Math.max(0, Math.floor((new Date(deadline).getTime() - Date.now()) / 1000)),
  );
  const [submitting, setSubmitting] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [violations, setViolations] = useState(initialViolations);
  const [warningOpen, setWarningOpen] = useState(false);
  const [terminated, setTerminated] = useState(false);

  const answersRef = useRef(answers);
  const violationsRef = useRef(initialViolations);
  const submittingRef = useRef(false);
  const flagsKey = `cbt:flags:${sessionId}`;

  answersRef.current = answers;

  const categories = useMemo(() => {
    const order: string[] = [];
    const counts = new Map<string, number>();
    for (const question of questions) {
      if (!counts.has(question.category)) {
        order.push(question.category);
        counts.set(question.category, 0);
      }
      counts.set(question.category, (counts.get(question.category) ?? 0) + 1);
    }
    return order.map((category) => ({
      category,
      count: counts.get(category) ?? 0,
      firstIndex: questions.findIndex((question) => question.category === category),
    }));
  }, [questions]);

  const currentQuestion = questions[currentIndex] ?? questions[0];
  const answeredCount = useMemo(
    () => questions.filter((question) => isAnswered(answers, question.id)).length,
    [questions, answers],
  );

  /* ----------------------------- flags storage ---------------------------- */
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(flagsKey);
      if (raw) setFlagged(new Set(JSON.parse(raw) as string[]));
    } catch {
      // localStorage tidak tersedia.
    }
  }, [flagsKey]);

  const toggleFlag = useCallback(
    (questionId: string) => {
      setFlagged((previous) => {
        const next = new Set(previous);
        if (next.has(questionId)) next.delete(questionId);
        else next.add(questionId);
        try {
          window.localStorage.setItem(flagsKey, JSON.stringify([...next]));
        } catch {
          // abaikan
        }
        return next;
      });
    },
    [flagsKey],
  );

  /* -------------------------------- autosave ------------------------------ */
  const initialLoaded = useRef(false);
  useEffect(() => {
    if (!initialLoaded.current) {
      initialLoaded.current = true;
      return;
    }
    if (submittingRef.current) return;

    setSaveState("saving");
    const timeout = window.setTimeout(async () => {
      try {
        await saveAnswers(sessionId, answers);
        setSaveState("saved");
      } catch {
        setSaveState("idle");
      }
    }, 1200);

    return () => window.clearTimeout(timeout);
  }, [answers, sessionId]);

  /* --------------------------------- submit ------------------------------- */
  const submitExam = useCallback(
    async (reason: "manual" | "timeout" | "violation") => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setSubmitting(true);

      try {
        await submitExamSession(sessionId, answersRef.current, violationsRef.current);
        try {
          window.localStorage.removeItem(flagsKey);
        } catch {
          // abaikan
        }
        toast.success(
          reason === "timeout"
            ? "Waktu habis. Jawaban dikumpulkan otomatis."
            : reason === "violation"
              ? "Ujian dihentikan karena pelanggaran."
              : "Jawaban berhasil dikumpulkan.",
        );
        navigate(`/exam/${sessionId}/result`, { replace: true });
      } catch (error) {
        submittingRef.current = false;
        setSubmitting(false);
        toast.error(
          error instanceof Error ? error.message : "Gagal mengumpulkan jawaban.",
        );
      }
    },
    [flagsKey, navigate, sessionId],
  );

  /* -------------------------------- countdown ----------------------------- */
  useEffect(() => {
    if (submittingRef.current) return;
    const interval = window.setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((new Date(deadline).getTime() - Date.now()) / 1000),
      );
      setTimeLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(interval);
        void submitExam("timeout");
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [deadline, submitExam]);

  /* ------------------------------- anti-cheat ----------------------------- */
  const handleViolation = useCallback(
    (count: number) => {
      violationsRef.current = count;
      setViolations(count);
      void saveViolationCount(sessionId, count).catch(() => undefined);

      if (count >= MAX_VIOLATIONS) {
        setWarningOpen(false);
        setTerminated(true);
        window.setTimeout(() => void submitExam("violation"), 1200);
        return;
      }
      setWarningOpen(true);
    },
    [sessionId, submitExam],
  );

  useAntiCheat({ enabled: !submitting && !terminated, onViolation: handleViolation });

  /* --------------------------- warning before exit ------------------------ */
  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      if (submittingRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  function handleAnswer(questionId: string, optionIds: string[]) {
    setAnswers((previous) => ({ ...previous, [questionId]: optionIds }));
  }

  function goTo(index: number) {
    setCurrentIndex(Math.min(Math.max(index, 0), questions.length - 1));
    setNavOpen(false);
  }

  const activeCategory = currentQuestion?.category ?? "";
  const lowTime = timeLeft <= 300;

  return (
    <div className="min-h-screen bg-muted/30 pb-16">
      <header className="sticky top-0 z-30 border-b bg-background">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2">
            {settings.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings.app_name}
                className="h-8 w-8 rounded border bg-white object-contain"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded bg-primary text-primary-foreground">
                <GraduationCap className="h-4 w-4" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight">
                {assignmentTitle}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {participantName} · {packageTitle}
              </p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${
                lowTime
                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                  : "bg-muted"
              }`}
              aria-live="polite"
            >
              <TimerIcon className="h-4 w-4" />
              {formatDuration(timeLeft)}
            </div>
            <Button
              size="sm"
              variant="outline"
              className="lg:hidden"
              onClick={() => setNavOpen(true)}
            >
              <LayoutGrid /> Soal
            </Button>
            <Button size="sm" onClick={() => setFinishOpen(true)} disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
              Selesai
            </Button>
          </div>
        </div>

        <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 pb-2">
          {categories.map((item) => (
            <button
              key={item.category}
              type="button"
              onClick={() => goTo(item.firstIndex)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                activeCategory === item.category
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background hover:bg-accent"
              }`}
            >
              {item.category} ({item.count})
            </button>
          ))}
          <span className="ml-auto hidden shrink-0 items-center gap-1 text-[11px] text-muted-foreground sm:flex">
            <CloudUpload className="h-3.5 w-3.5" />
            {saveState === "saving"
              ? "Menyimpan…"
              : saveState === "saved"
                ? "Tersimpan otomatis"
                : "Jawaban tersimpan otomatis"}
          </span>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-4 px-4 py-4 lg:grid-cols-[1fr_280px]">
        <section className="rounded-lg border bg-background p-4 sm:p-6">
          {currentQuestion && (
            <QuestionCard
              question={currentQuestion}
              number={currentIndex + 1}
              total={questions.length}
              answer={answers[currentQuestion.id] ?? []}
              flagged={flagged.has(currentQuestion.id)}
              onAnswer={(ids) => handleAnswer(currentQuestion.id, ids)}
              onToggleFlag={() => toggleFlag(currentQuestion.id)}
            />
          )}

          <div className="mt-6 flex items-center justify-between gap-2 border-t pt-4">
            <Button
              variant="outline"
              size="sm"
              disabled={currentIndex === 0}
              onClick={() => goTo(currentIndex - 1)}
            >
              <ChevronLeft /> Sebelumnya
            </Button>
            <span className="text-xs text-muted-foreground">
              {answeredCount}/{questions.length} terjawab
            </span>
            {currentIndex === questions.length - 1 ? (
              <Button size="sm" onClick={() => setFinishOpen(true)}>
                Selesai <CheckCircle2 />
              </Button>
            ) : (
              <Button size="sm" onClick={() => goTo(currentIndex + 1)}>
                Berikutnya <ChevronRight />
              </Button>
            )}
          </div>
        </section>

        <aside className="hidden lg:block">
          <div className="sticky top-28 space-y-3 rounded-lg border bg-background p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Navigasi soal</p>
              <Badge variant="outline">{answeredCount} terjawab</Badge>
            </div>
            <NavigationGrid
              questions={questions}
              answers={answers}
              flagged={flagged}
              currentIndex={currentIndex}
              onSelect={goTo}
            />
            <div className="rounded-md bg-muted/60 p-2 text-[11px] text-muted-foreground">
              Pelanggaran: <strong>{violations}</strong>/{MAX_VIOLATIONS}. Ujian
              dikumpulkan otomatis pada pelanggaran ke-{MAX_VIOLATIONS}.
            </div>
          </div>
        </aside>
      </div>

      {/* Dialog navigasi mobile */}
      <Dialog open={navOpen} onOpenChange={setNavOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Navigasi soal</DialogTitle>
            <DialogDescription>
              {answeredCount} dari {questions.length} soal terjawab.
            </DialogDescription>
          </DialogHeader>
          <NavigationGrid
            questions={questions}
            answers={answers}
            flagged={flagged}
            currentIndex={currentIndex}
            onSelect={goTo}
          />
        </DialogContent>
      </Dialog>

      {/* Dialog selesai */}
      <Dialog open={finishOpen} onOpenChange={setFinishOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Kumpulkan jawaban?</DialogTitle>
            <DialogDescription>
              Jawaban yang sudah dikumpulkan tidak dapat diubah.
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-1 text-sm">
            <li>
              Terjawab: <strong>{answeredCount}</strong> soal
            </li>
            <li>
              Belum dijawab: <strong>{questions.length - answeredCount}</strong> soal
            </li>
            <li>
              Ditandai ragu-ragu: <strong>{flagged.size}</strong> soal
            </li>
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFinishOpen(false)}>
              Periksa lagi
            </Button>
            <Button onClick={() => void submitExam("manual")} disabled={submitting}>
              {submitting && <Loader2 className="animate-spin" />} Kumpulkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Peringatan pelanggaran */}
      <Dialog open={warningOpen} onOpenChange={setWarningOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" /> Pelanggaran terdeteksi
            </DialogTitle>
            <DialogDescription>
              Anda berpindah tab/jendela atau mencoba menyalin konten ujian.
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm">
            Pelanggaran ke-<strong>{violations}</strong> dari maksimal{" "}
            <strong>{MAX_VIOLATIONS}</strong>. Pada pelanggaran ke-{MAX_VIOLATIONS},
            ujian akan dikumpulkan otomatis.
          </p>
          <DialogFooter>
            <Button onClick={() => setWarningOpen(false)}>Saya mengerti</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {terminated && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 p-4">
          <div className="max-w-md space-y-3 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
            <h2 className="text-lg font-semibold">Ujian dihentikan</h2>
            <p className="text-sm text-muted-foreground">
              Pelanggaran melebihi batas. Jawaban Anda sedang dikumpulkan otomatis.
            </p>
            <Loader2 className="mx-auto h-5 w-5 animate-spin" />
          </div>
        </div>
      )}
    </div>
  );
}
