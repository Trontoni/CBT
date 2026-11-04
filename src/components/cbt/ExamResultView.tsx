import { CheckCircle2, Clock, Eye, ShieldAlert, Trophy, XCircle } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { MathRenderer } from "@/components/cbt/MathRenderer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { evaluatePassing } from "@/lib/question";
import type { AnswerMap, CategoryScores, Question } from "@/lib/types";
import {
  formatDateTime,
  formatDuration,
  formatScore,
  stripHtml,
  stripImages,
} from "@/lib/utils";

export interface ResultSession {
  id: string;
  status: string;
  total_score: number;
  score_per_category: CategoryScores;
  violation_count: number;
  started_at: string;
  submitted_at: string | null;
  answers: AnswerMap;
  exam_assignments: {
    title: string;
    question_packages: {
      title: string;
      passing_grade_rules: Record<string, number> | null;
    } | null;
  } | null;
}

function isOptionCorrect(question: Question, optionId: string) {
  return Boolean(question.options.find((option) => option.id === optionId)?.is_correct);
}

function scoreQuestionAnswer(question: Question, selected: string[]) {
  const correct = question.options.filter((option) => option.is_correct).map((o) => o.id);

  if (question.type === "weighted_scale") {
    const chosen = question.options.find((option) => option.id === selected[0]);
    return Number(chosen?.weight ?? 0);
  }

  if (question.type === "complex_multiple_choice") {
    if (correct.length === 0) return 0;
    const hits = selected.filter((id) => correct.includes(id)).length;
    const misses = selected.filter((id) => !correct.includes(id)).length;
    const raw = (hits - misses) / correct.length;
    return Math.min(1, Math.max(0, raw));
  }

  const chosen = selected[0];
  if (!chosen || !correct.includes(chosen)) return 0;
  const option = question.options.find((item) => item.id === chosen);
  return Number(option?.weight ?? 1) || 1;
}

export function ExamResultView({
  session,
  questions,
  reviewAnswers,
}: {
  session: ResultSession;
  questions: Question[];
  reviewAnswers: AnswerMap;
}) {
  const [reviewQuestion, setReviewQuestion] = useState<Question | null>(null);
  const rules = session.exam_assignments?.question_packages?.passing_grade_rules ?? {};
  const categories = session.score_per_category ?? {};
  const passing = evaluatePassing(categories, rules);

  const answers = reviewAnswers ?? session.answers ?? {};

  const chartData = useMemo(
    () =>
      Object.entries(categories).map(([category, value]) => ({
        category,
        nilai: Number(value.score ?? 0),
        maksimal: Number(value.max ?? 0),
        ambang: Number(value.passing ?? rules[category] ?? 0),
        lulus:
          value.passing === null || value.passing === undefined
            ? true
            : Number(value.score ?? 0) >= Number(value.passing ?? 0),
      })),
    [categories, rules],
  );

  const correctCount = questions.filter((question) => {
    const selected = answers[question.id] ?? [];
    if (question.type === "weighted_scale") return false;
    return scoreQuestionAnswer(question, selected) > 0;
  }).length;

  const durationSeconds = session.submitted_at
    ? (new Date(session.submitted_at).getTime() - new Date(session.started_at).getTime()) / 1000
    : 0;

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="grid gap-4 p-5 sm:grid-cols-4">
          <div>
            <p className="text-xs text-muted-foreground">Total nilai</p>
            <p className="flex items-center gap-1.5 text-2xl font-semibold">
              <Trophy className="h-5 w-5 text-amber-500" />
              {formatScore(Number(session.total_score))}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Status</p>
            <Badge
              variant={passing.passed ? "success" : "destructive"}
              className="mt-1 text-sm"
            >
              {passing.passed ? "Memenuhi ambang batas" : "Belum memenuhi ambang batas"}
            </Badge>
            {!passing.passed && passing.failed.length > 0 && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                Kategori belum lolos: {passing.failed.join(", ")}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Jawaban benar</p>
            <p className="text-2xl font-semibold">
              {correctCount}
              <span className="text-sm font-normal text-muted-foreground">
                /{questions.length}
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Durasi pengerjaan</p>
            <p className="flex items-center gap-1.5 text-lg font-semibold">
              <Clock className="h-4 w-4 text-muted-foreground" />
              {formatDuration(durationSeconds)}
            </p>
            {session.violation_count > 0 && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-destructive">
                <ShieldAlert className="h-3 w-3" /> {session.violation_count} pelanggaran
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Nilai per kategori</CardTitle>
          </CardHeader>
          <CardContent className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="nilai" name="Nilai" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell key={entry.category} fill={entry.lulus ? "#10b981" : "#ef4444"} />
                  ))}
                </Bar>
                <Bar dataKey="ambang" name="Ambang batas" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Profil kemampuan</CardTitle>
          </CardHeader>
          <CardContent className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={chartData} outerRadius="72%">
                <PolarGrid />
                <PolarAngleAxis dataKey="category" tick={{ fontSize: 11 }} />
                <PolarRadiusAxis tick={{ fontSize: 10 }} />
                <Radar
                  name="Nilai"
                  dataKey="nilai"
                  stroke="hsl(var(--primary))"
                  fill="hsl(var(--primary))"
                  fillOpacity={0.35}
                />
                <Radar
                  name="Ambang batas"
                  dataKey="ambang"
                  stroke="#94a3b8"
                  fill="#94a3b8"
                  fillOpacity={0.1}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </RadarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pembahasan soal</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {questions.map((question, index) => {
            const selected = answers[question.id] ?? [];
            const score = scoreQuestionAnswer(question, selected);
            const max =
              question.type === "weighted_scale"
                ? Math.max(...question.options.map((option) => Number(option.weight ?? 0)), 0)
                : 1;
            const correct =
              question.type === "weighted_scale" ? score >= max && max > 0 : score > 0;

            return (
              <div
                key={question.id}
                className="flex items-start gap-3 rounded-md border p-3"
              >
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm">
                    {stripHtml(question.question_text)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <Badge variant="outline">{question.category}</Badge>
                    <span>
                      Jawaban Anda: {selected.length > 0 ? selected.join(", ") : "—"}
                    </span>
                    <span>
                      Nilai: {formatScore(score)}
                      {question.type === "weighted_scale" ? `/${formatScore(max)}` : ""}
                    </span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  {correct ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                      <CheckCircle2 className="h-4 w-4" /> Benar
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
                      <XCircle className="h-4 w-4" /> Salah
                    </span>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() => setReviewQuestion(question)}
                  >
                    <Eye className="h-3.5 w-3.5" /> Lihat
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(reviewQuestion)}
        onOpenChange={(open) => !open && setReviewQuestion(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pembahasan soal</DialogTitle>
          </DialogHeader>
          {reviewQuestion && (
            <div className="space-y-4">
              <MathRenderer
                html={
                  reviewQuestion.image_url
                    ? stripImages(reviewQuestion.question_text)
                    : reviewQuestion.question_text
                }
              />
              {reviewQuestion.image_url && (
                <img
                  src={reviewQuestion.image_url}
                  alt="Ilustrasi soal"
                  className="mx-auto max-h-72 w-auto rounded border bg-white object-contain"
                />
              )}
              <div className="space-y-2">
                {reviewQuestion.options.map((option) => {
                  const chosen = (answers[reviewQuestion.id] ?? []).includes(option.id);
                  return (
                    <div
                      key={option.id}
                      className={`flex items-start gap-2 rounded-md border p-2.5 text-sm ${
                        option.is_correct
                          ? "border-emerald-300 bg-emerald-50"
                          : chosen
                            ? "border-destructive/40 bg-destructive/5"
                            : ""
                      }`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border bg-background text-xs font-semibold">
                        {option.id}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        {option.text && <MathRenderer html={option.text} />}
                        {option.image_url && (
                          <img
                            src={option.image_url}
                            alt={`Ilustrasi opsi ${option.id}`}
                            className="max-h-48 w-auto rounded border bg-white object-contain"
                          />
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1 text-[11px]">
                        {option.is_correct &&
                          reviewQuestion.type !== "weighted_scale" && (
                            <Badge variant="success">Kunci</Badge>
                          )}
                        {chosen && <Badge variant="outline">Pilihan Anda</Badge>}
                        {reviewQuestion.type === "weighted_scale" && (
                          <span className="text-muted-foreground">
                            bobot {option.weight ?? 0}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {reviewQuestion.explanation && (
                <div className="rounded-md bg-muted p-3">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Pembahasan
                  </p>
                  <MathRenderer html={reviewQuestion.explanation} />
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <p className="text-center text-xs text-muted-foreground">
        {session.exam_assignments?.title ?? "Ujian"} ·{" "}
        {session.exam_assignments?.question_packages?.title ?? "Paket soal"} · dikumpulkan{" "}
        {formatDateTime(session.submitted_at)}
      </p>
    </div>
  );
}
