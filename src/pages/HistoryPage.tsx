import { History, Trophy } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Spinner } from "@/components/ui/field";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import type { CategoryScores } from "@/lib/types";
import { formatDateTime, formatScore } from "@/lib/utils";

interface HistoryRow {
  id: string;
  status: "ongoing" | "submitted" | "reset";
  total_score: number;
  started_at: string;
  submitted_at: string | null;
  violation_count: number;
  score_per_category: CategoryScores;
  exam_assignments: {
    title: string;
    question_packages: { title: string } | null;
  } | null;
}

export default function HistoryPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("exam_sessions")
      .select(
        "id, status, total_score, started_at, submitted_at, violation_count, score_per_category, exam_assignments(title, question_packages(title))",
      )
      .eq("user_id", user.id)
      .order("started_at", { ascending: false });

    if (error) toast.error("Gagal memuat riwayat.");
    setRows((data ?? []) as unknown as HistoryRow[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Riwayat nilai"
        description="Semua sesi ujian yang pernah Anda kerjakan."
      />

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Memuat riwayat…
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={History}
          title="Belum ada riwayat ujian"
          description="Kerjakan tryout yang tersedia di dashboard untuk melihat riwayat di sini."
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="border-b bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Ujian</th>
                  <th className="px-4 py-3">Mulai</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Nilai</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <p className="font-medium">
                        {row.exam_assignments?.title ?? "Ujian"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {row.exam_assignments?.question_packages?.title ?? "-"}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      {formatDateTime(row.started_at)}
                    </td>
                    <td className="px-4 py-3">
                      {row.status === "submitted" && (
                        <Badge variant="success">Selesai</Badge>
                      )}
                      {row.status === "ongoing" && (
                        <Badge variant="warning">Berlangsung</Badge>
                      )}
                      {row.status === "reset" && (
                        <Badge variant="outline">Direset</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Trophy className="h-3.5 w-3.5 text-amber-500" />
                        {formatScore(Number(row.total_score))}
                      </span>
                      {row.violation_count > 0 && (
                        <p className="text-[11px] text-destructive">
                          {row.violation_count} pelanggaran
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.status === "submitted" ? (
                        <Button asChild size="sm" variant="outline">
                          <Link to={`/exam/${row.id}/result`}>Lihat hasil</Link>
                        </Button>
                      ) : row.status === "ongoing" ? (
                        <Button asChild size="sm">
                          <Link to={`/exam/${row.id}`}>Lanjutkan</Link>
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
