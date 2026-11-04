import { Download, GraduationCap, RotateCcw, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Spinner } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import type { CategoryScores } from "@/lib/types";
import {
  downloadTextFile,
  formatDateTime,
  formatScore,
  slugify,
} from "@/lib/utils";

interface ResultRow {
  id: string;
  status: "ongoing" | "submitted" | "reset";
  total_score: number;
  started_at: string;
  submitted_at: string | null;
  violation_count: number;
  score_per_category: CategoryScores;
  profiles: { full_name: string; email: string } | null;
  exam_assignments: {
    title: string;
    question_packages: { title: string } | null;
  } | null;
}

export default function AdminResultsPage() {
  const [rows, setRows] = useState<ResultRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("exam_sessions")
      .select(
        "id, status, total_score, started_at, submitted_at, violation_count, score_per_category, profiles(full_name, email), exam_assignments(title, question_packages(title))",
      )
      .order("started_at", { ascending: false })
      .limit(500);

    if (error) toast.error("Gagal memuat hasil ujian.");
    setRows((data ?? []) as unknown as ResultRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        const term = search.trim().toLowerCase();
        const matchSearch =
          !term ||
          (row.profiles?.full_name ?? "").toLowerCase().includes(term) ||
          (row.profiles?.email ?? "").toLowerCase().includes(term) ||
          (row.exam_assignments?.title ?? "").toLowerCase().includes(term);
        const matchStatus = statusFilter === "ALL" || row.status === statusFilter;
        return matchSearch && matchStatus;
      }),
    [rows, search, statusFilter],
  );

  function exportCsv() {
    const header = [
      "Nama",
      "Email",
      "Ujian",
      "Paket",
      "Status",
      "Nilai",
      "Pelanggaran",
      "Mulai",
      "Dikumpulkan",
    ];
    const lines = filtered.map((row) => [
      row.profiles?.full_name ?? "-",
      row.profiles?.email ?? "-",
      row.exam_assignments?.title ?? "-",
      row.exam_assignments?.question_packages?.title ?? "-",
      row.status,
      String(row.total_score),
      String(row.violation_count),
      row.started_at,
      row.submitted_at ?? "-",
    ]);

    const csv = [header, ...lines]
      .map((line) =>
        line
          .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
          .join(","),
      )
      .join("\n");

    downloadTextFile(`hasil-ujian-${slugify(new Date().toISOString())}.csv`, csv);
  }

  async function resetSession(row: ResultRow) {
    if (
      !window.confirm(
        `Reset sesi ${row.profiles?.full_name ?? "peserta"}? Peserta dapat mengerjakan ulang.`,
      )
    ) {
      return;
    }
    setBusyId(row.id);
    const { error } = await supabase
      .from("exam_sessions")
      .update({
        status: "reset",
        submitted_at: null,
        total_score: 0,
        score_per_category: {},
        answers: {},
      })
      .eq("id", row.id);
    setBusyId(null);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Sesi direset.");
    void load();
  }

  async function deleteSession(row: ResultRow) {
    if (!window.confirm("Hapus sesi ini secara permanen?")) return;
    setBusyId(row.id);
    const { error } = await supabase.from("exam_sessions").delete().eq("id", row.id);
    setBusyId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Sesi dihapus.");
    void load();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hasil ujian"
        description="Rekap nilai peserta, ekspor CSV, dan reset sesi."
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={exportCsv}
            disabled={filtered.length === 0}
          >
            <Download /> Export CSV
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Cari nama, email, ujian…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Select
          className="w-40"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="ALL">Semua status</option>
          <option value="submitted">Selesai</option>
          <option value="ongoing">Berlangsung</option>
          <option value="reset">Direset</option>
        </Select>
        <span className="text-xs text-muted-foreground">
          {filtered.length} sesi
        </span>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Memuat hasil…
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Belum ada sesi ujian"
          description="Hasil akan muncul setelah peserta mengerjakan tryout."
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Peserta</th>
                  <th className="px-4 py-3">Ujian</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Nilai</th>
                  <th className="px-4 py-3">Dikumpulkan</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <p className="font-medium">{row.profiles?.full_name ?? "-"}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {row.profiles?.email ?? "-"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p>{row.exam_assignments?.title ?? "-"}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {row.exam_assignments?.question_packages?.title ?? "-"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          row.status === "submitted"
                            ? "success"
                            : row.status === "ongoing"
                              ? "warning"
                              : "outline"
                        }
                      >
                        {row.status === "submitted"
                          ? "Selesai"
                          : row.status === "ongoing"
                            ? "Berlangsung"
                            : "Direset"}
                      </Badge>
                      {row.violation_count > 0 && (
                        <p className="mt-0.5 text-[11px] text-destructive">
                          {row.violation_count} pelanggaran
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {formatScore(Number(row.total_score))}
                      {Object.keys(row.score_per_category ?? {}).length > 0 && (
                        <p className="text-[11px] font-normal text-muted-foreground">
                          {Object.entries(row.score_per_category)
                            .map(([key, value]) => `${key}: ${formatScore(Number(value.score))}`)
                            .join(" · ")}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                      {row.submitted_at ? formatDateTime(row.submitted_at) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === row.id || row.status === "reset"}
                          onClick={() => void resetSession(row)}
                        >
                          <RotateCcw /> Reset
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive"
                          disabled={busyId === row.id}
                          onClick={() => void deleteSession(row)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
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
