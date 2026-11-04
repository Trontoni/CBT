import {
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  PlayCircle,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState, Spinner } from "@/components/ui/field";
import { useAuth } from "@/lib/auth";
import { startExamSession } from "@/lib/exam";
import { supabase } from "@/lib/supabase";
import {
  formatDateTime,
  formatDurationMinutes,
  formatScore,
  isWithinWindow,
} from "@/lib/utils";

interface AssignmentRow {
  id: string;
  title: string;
  start_time: string | null;
  end_time: string | null;
  is_active: boolean;
  package_id: string;
  question_packages:
    | { title: string; description: string | null; duration_minutes: number }
    | null;
  classes: { name: string } | null;
}

interface SessionRow {
  id: string;
  assignment_id: string;
  status: "ongoing" | "submitted" | "reset";
  total_score: number;
  submitted_at: string | null;
}

export default function DashboardPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigate();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);

    const [assignmentResult, sessionResult] = await Promise.all([
      supabase
        .from("exam_assignments")
        .select(
          "id, title, start_time, end_time, is_active, package_id, question_packages(title, description, duration_minutes), classes(name)",
        )
        .eq("is_active", true)
        .order("created_at", { ascending: false }),
      supabase
        .from("exam_sessions")
        .select("id, assignment_id, status, total_score, submitted_at")
        .eq("user_id", user.id),
    ]);

    if (assignmentResult.error) {
      toast.error("Gagal memuat daftar ujian.");
    }
    if (sessionResult.error) {
      toast.error("Gagal memuat riwayat sesi.");
    }

    setAssignments((assignmentResult.data ?? []) as unknown as AssignmentRow[]);
    setSessions((sessionResult.data ?? []) as SessionRow[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleStart(assignment: AssignmentRow) {
    setStartingId(assignment.id);
    try {
      const payload = await startExamSession(assignment.id);
      if (payload.status === "submitted") {
        toast.info("Ujian ini sudah dikumpulkan. Membuka hasil…");
        navigate(`/exam/${payload.session_id}/result`);
        return;
      }
      navigate(`/exam/${payload.session_id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memulai ujian.");
    } finally {
      setStartingId(null);
    }
  }

  const submitted = sessions.filter((item) => item.status === "submitted");
  const average =
    submitted.length > 0
      ? submitted.reduce((sum, item) => sum + Number(item.total_score), 0) /
        submitted.length
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Halo, ${profile?.full_name?.split(" ")[0] ?? "Peserta"}`}
        description="Berikut daftar tryout yang ditugaskan ke kelas Anda."
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw /> Muat ulang
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FileText className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-semibold">{assignments.length}</p>
              <p className="text-xs text-muted-foreground">Tryout tersedia</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-semibold">{submitted.length}</p>
              <p className="text-xs text-muted-foreground">Ujian selesai</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Clock className="h-5 w-5" />
            </span>
            <div>
              <p className="text-2xl font-semibold">{formatScore(average)}</p>
              <p className="text-xs text-muted-foreground">Rata-rata nilai</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Spinner /> Memuat ujian…
        </div>
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Belum ada ujian untuk Anda"
          description="Klaim kode kelas dari admin agar tryout muncul di sini. Peserta baru otomatis masuk kelas Free Tier."
          action={
            <Button variant="outline" onClick={() => navigate("/claim-code")}>
              Klaim kode kelas
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {assignments.map((assignment) => {
            const session = sessions.find(
              (item) => item.assignment_id === assignment.id && item.status !== "reset",
            );
            const pkg = assignment.question_packages;
            const withinWindow = isWithinWindow(
              assignment.start_time,
              assignment.end_time,
            );
            const isSubmitted = session?.status === "submitted";
            const isOngoing = session?.status === "ongoing";

            return (
              <Card key={assignment.id} className="flex flex-col">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{assignment.classes?.name ?? "Kelas"}</Badge>
                    {isSubmitted && <Badge variant="success">Selesai</Badge>}
                    {isOngoing && <Badge variant="warning">Sedang dikerjakan</Badge>}
                    {!isSubmitted && !isOngoing && !withinWindow && (
                      <Badge variant="outline">Di luar jadwal</Badge>
                    )}
                  </div>
                  <CardTitle>{assignment.title}</CardTitle>
                  <CardDescription>
                    {pkg?.title ?? "Paket soal"}
                    {pkg?.description ? ` · ${pkg.description}` : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent className="mt-auto space-y-3">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDurationMinutes(pkg?.duration_minutes ?? 0)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {assignment.start_time
                        ? formatDateTime(assignment.start_time)
                        : "Tanpa batas mulai"}
                      {assignment.end_time
                        ? ` — ${formatDateTime(assignment.end_time)}`
                        : ""}
                    </span>
                  </div>

                  {isSubmitted ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-sm">
                        Nilai: <strong>{formatScore(Number(session?.total_score ?? 0))}</strong>
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/exam/${session?.id}/result`)}
                      >
                        Lihat hasil
                      </Button>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      className="w-full sm:w-auto"
                      disabled={
                        startingId === assignment.id || (!withinWindow && !isOngoing)
                      }
                      onClick={() => void handleStart(assignment)}
                    >
                      {startingId === assignment.id ? <Spinner /> : <PlayCircle />}
                      {isOngoing
                        ? "Lanjutkan ujian"
                        : withinWindow
                          ? "Kerjakan sekarang"
                          : "Belum dapat dikerjakan"}
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
