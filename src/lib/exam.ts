import { supabase } from "@/lib/supabase";
import type {
  AnswerMap,
  ExamStartPayload,
  Question,
  SubmitPayload,
} from "@/lib/types";

function rpcErrorMessage(error: { message?: string } | null, fallback: string) {
  const message = error?.message?.trim();
  if (!message) return fallback;
  // Pesan dari RAISE EXCEPTION di Postgres sudah berbahasa Indonesia.
  return message.replace(/^ERROR:\s*/i, "");
}

/** Mulai (atau lanjutkan) sesi ujian lewat RPC; kunci jawaban tetap di server. */
export async function startExamSession(
  assignmentId: string,
): Promise<ExamStartPayload> {
  const { data, error } = await supabase.rpc("start_exam_session", {
    p_assignment_id: assignmentId,
  });

  if (error) throw new Error(rpcErrorMessage(error, "Gagal memulai ujian."));
  return data as ExamStartPayload;
}

/** Simpan jawaban sementara (autosave). RLS membatasi ke sesi sendiri & ongoing. */
export async function saveAnswers(sessionId: string, answers: AnswerMap) {
  const { error } = await supabase
    .from("exam_sessions")
    .update({ answers })
    .eq("id", sessionId);

  if (error) throw new Error(rpcErrorMessage(error, "Gagal menyimpan jawaban."));
}

export async function saveViolationCount(sessionId: string, count: number) {
  const { error } = await supabase
    .from("exam_sessions")
    .update({ violation_count: count })
    .eq("id", sessionId);

  if (error) throw new Error("Gagal mencatat pelanggaran.");
}

/** Penilaian dijalankan di database (SECURITY DEFINER), bukan di browser. */
export async function submitExamSession(
  sessionId: string,
  answers: AnswerMap,
  violationCount: number,
): Promise<SubmitPayload> {
  const { data, error } = await supabase.rpc("submit_exam_session", {
    p_session_id: sessionId,
    p_answers: answers,
    p_violation_count: violationCount,
  });

  if (error) throw new Error(rpcErrorMessage(error, "Gagal mengumpulkan jawaban."));
  return data as SubmitPayload;
}

/** Pembahasan lengkap (termasuk kunci & bobot) hanya tersedia setelah submit. */
export async function getSessionReview(
  sessionId: string,
): Promise<{ questions: Question[]; answers: AnswerMap }> {
  const { data, error } = await supabase.rpc("get_session_review", {
    p_session_id: sessionId,
  });

  if (error) throw new Error(rpcErrorMessage(error, "Gagal memuat pembahasan."));
  return data as { questions: Question[]; answers: AnswerMap };
}
