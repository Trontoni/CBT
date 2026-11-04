import { AlertTriangle, ArrowLeft, History } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";

import {
  ExamResultView,
  type ResultSession,
} from "@/components/cbt/ExamResultView";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/field";
import { getSessionReview } from "@/lib/exam";
import { supabase } from "@/lib/supabase";
import type { AnswerMap, Question } from "@/lib/types";

export default function ExamResultPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const [session, setSession] = useState<ResultSession | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    setError(null);

    const { data, error: sessionError } = await supabase
      .from("exam_sessions")
      .select(
        "id, status, total_score, score_per_category, violation_count, started_at, submitted_at, answers, exam_assignments(title, question_packages(title, passing_grade_rules))",
      )
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionError || !data) {
      setError("Hasil ujian tidak ditemukan.");
      setLoading(false);
      return;
    }

    const detail = data as unknown as ResultSession;
    setSession(detail);

    if (detail.status !== "submitted") {
      setLoading(false);
      return;
    }

    try {
      const review = await getSessionReview(sessionId);
      setQuestions(review.questions ?? []);
      setAnswers(review.answers ?? detail.answers ?? {});
    } catch (reviewError) {
      setError(
        reviewError instanceof Error
          ? reviewError.message
          : "Gagal memuat pembahasan.",
      );
    }
    setLoading(false);
  }, [sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Memuat hasil…
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <AlertTriangle className="h-10 w-10 text-destructive" />
        <p className="text-sm text-muted-foreground">{error ?? "Hasil tidak ditemukan."}</p>
        <Button asChild>
          <Link to="/history">Kembali ke riwayat</Link>
        </Button>
      </div>
    );
  }

  if (session.status === "ongoing") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <History className="h-10 w-10 text-muted-foreground" />
        <div>
          <h1 className="text-lg font-semibold">Ujian belum dikumpulkan</h1>
          <p className="text-sm text-muted-foreground">
            Selesaikan ujian terlebih dahulu untuk melihat hasil dan pembahasan.
          </p>
        </div>
        <Button onClick={() => navigate(`/exam/${session.id}`)}>
          Lanjutkan ujian
        </Button>
      </div>
    );
  }

  if (session.status === "reset") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <AlertTriangle className="h-10 w-10 text-muted-foreground" />
        <div>
          <h1 className="text-lg font-semibold">Sesi ujian direset</h1>
          <p className="text-sm text-muted-foreground">
            Admin mereset sesi ini. Silakan kerjakan ulang dari dashboard.
          </p>
        </div>
        <Button asChild>
          <Link to="/dashboard">Ke dashboard</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/history">
              <ArrowLeft /> Riwayat
            </Link>
          </Button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              Hasil {session.exam_assignments?.title ?? "ujian"}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {questions.length} soal · {session.exam_assignments?.question_packages?.title}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-5">
        <ExamResultView
          session={session}
          questions={questions}
          reviewAnswers={answers}
        />
      </div>
    </div>
  );
}
