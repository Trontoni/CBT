import {
  BookOpenCheck,
  GraduationCap,
  LayoutDashboard,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/field";
import { supabase } from "@/lib/supabase";
import { formatDateTime, formatScore } from "@/lib/utils";

interface RecentSession {
  id: string;
  total_score: number;
  submitted_at: string | null;
  profiles: { full_name: string } | null;
  exam_assignments: { title: string } | null;
}

export default function AdminOverviewPage() {
  const [stats, setStats] = useState({
    users: 0,
    classes: 0,
    packages: 0,
    questions: 0,
    submitted: 0,
    average: 0,
  });
  const [recent, setRecent] = useState<RecentSession[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);

    const [users, classes, packages, questions, sessions, recentSessions] =
      await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("classes").select("id", { count: "exact", head: true }),
        supabase.from("question_packages").select("id", { count: "exact", head: true }),
        supabase.from("questions").select("id", { count: "exact", head: true }),
        supabase
          .from("exam_sessions")
          .select("total_score", { count: "exact" })
          .eq("status", "submitted"),
        supabase
          .from("exam_sessions")
          .select(
            "id, total_score, submitted_at, profiles(full_name), exam_assignments(title)",
          )
          .eq("status", "submitted")
          .order("submitted_at", { ascending: false })
          .limit(6),
      ]);

    if (sessions.error) toast.error("Gagal memuat statistik ujian.");

    const scores = (sessions.data ?? []) as { total_score: number }[];
    const average =
      scores.length > 0
        ? scores.reduce((sum, item) => sum + Number(item.total_score), 0) / scores.length
        : 0;

    setStats({
      users: users.count ?? 0,
      classes: classes.count ?? 0,
      packages: packages.count ?? 0,
      questions: questions.count ?? 0,
      submitted: sessions.count ?? 0,
      average,
    });
    setRecent((recentSessions.data ?? []) as unknown as RecentSession[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const cards = [
    { label: "Pengguna", value: stats.users, icon: Users, to: "/admin/classes" },
    { label: "Kelas", value: stats.classes, icon: GraduationCap, to: "/admin/classes" },
    { label: "Paket soal", value: stats.packages, icon: BookOpenCheck, to: "/admin/packages" },
    { label: "Soal", value: stats.questions, icon: LayoutDashboard, to: "/admin/packages" },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ringkasan admin"
        description="Statistik singkat platform tryout Anda."
      />

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Memuat statistik…
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((card) => (
              <Card key={card.label}>
                <CardContent className="flex items-center gap-3 p-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <card.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-2xl font-semibold">{card.value}</p>
                    <p className="text-xs text-muted-foreground">{card.label}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
            <Card>
              <CardHeader>
                <CardTitle>Ujian dikumpulkan</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-3xl font-semibold">{stats.submitted}</p>
                <p className="text-sm text-muted-foreground">
                  Rata-rata nilai: <strong>{formatScore(stats.average)}</strong>
                </p>
                <Button asChild size="sm" variant="outline">
                  <Link to="/admin/results">Lihat semua hasil</Link>
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Hasil terbaru</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {recent.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Belum ada hasil ujian.</p>
                ) : (
                  recent.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-md border p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {item.profiles?.full_name ?? "Peserta"}
                        </p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {item.exam_assignments?.title ?? "Ujian"} ·{" "}
                          {formatDateTime(item.submitted_at)}
                        </p>
                      </div>
                      <Badge variant="secondary">
                        {formatScore(Number(item.total_score))}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
