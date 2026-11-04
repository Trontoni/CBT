import { AlertTriangle } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { ExamRunner } from "@/components/cbt/ExamRunner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/field";
import { useAuth } from "@/lib/auth";
import { startExamSession } from "@/lib/exam";
import { supabase } from "@/lib/supabase";
import type { ExamStartPayload } from "@/lib/types";

export default function ExamPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [payload, setPayload] = useState<ExamStartPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!sessionId) return;
    setError(null);

    const { data: session, error: sessionError } = await supabase
      .from("exam_sessions")
      .select("id, assignment_id, status, user_id")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionError || !session) {
      setError("Sesi ujian tidak ditemukan atau bukan milik Anda.");
      return;
    }

    if (session.status === "submitted") {
      navigate(`/exam/${sessionId}/result`, { replace: true });
      return;
    }

    try {
      const result = await startExamSession(session.assignment_id);
      if (result.status === "submitted") {
        navigate(`/exam/${result.session_id}/result`, { replace: true });
        return;
      }
      setPayload(result);
    } catch (startError) {
      setError(
        startError instanceof Error ? startError.message : "Gagal memuat soal ujian.",
      );
    }
  }, [navigate, sessionId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <AlertTriangle className="h-10 w-10 text-destructive" />
        <div>
          <h1 className="text-lg font-semibold">Tidak dapat membuka ujian</h1>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">{error}</p>
        </div>
        <Button onClick={() => navigate("/dashboard")}>Kembali ke dashboard</Button>
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Menyiapkan soal…
      </div>
    );
  }

  return (
    <ExamRunner
      sessionId={payload.session_id}
      participantName={profile?.full_name ?? "Peserta"}
      assignmentTitle={payload.assignment_title}
      packageTitle={payload.package_title}
      questions={payload.questions}
      initialAnswers={payload.answers ?? {}}
      initialViolations={payload.violation_count ?? 0}
      deadline={payload.deadline}
    />
  );
}
