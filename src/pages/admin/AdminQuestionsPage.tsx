import {
  ArrowLeft,
  FileSpreadsheet,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

import { QuestionEditor } from "@/components/admin/QuestionEditor";
import { SpreadsheetImporter } from "@/components/admin/SpreadsheetImporter";
import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, Spinner } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import {
  QUESTION_TYPE_LABEL,
  type Question,
  type QuestionPackage,
} from "@/lib/types";
import { formatScore, stripHtml, truncate } from "@/lib/utils";

export default function AdminQuestionsPage() {
  const { packageId } = useParams<{ packageId: string }>();
  const [pkg, setPkg] = useState<QuestionPackage | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Question | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const load = useCallback(async () => {
    if (!packageId) return;
    setLoading(true);

    const [packageResult, questionResult] = await Promise.all([
      supabase
        .from("question_packages")
        .select("id, title, description, duration_minutes, passing_grade_rules, created_at")
        .eq("id", packageId)
        .maybeSingle(),
      supabase
        .from("questions")
        .select(
          "id, package_id, category, type, question_text, image_url, options, explanation, score_weight, created_at",
        )
        .eq("package_id", packageId)
        .order("created_at"),
    ]);

    if (packageResult.error) toast.error("Gagal memuat paket.");
    if (questionResult.error) toast.error("Gagal memuat soal.");

    setPkg((packageResult.data as QuestionPackage | null) ?? null);
    setQuestions((questionResult.data ?? []) as Question[]);
    setLoading(false);
  }, [packageId]);

  useEffect(() => {
    void load();
  }, [load]);

  const categories = useMemo(
    () => Array.from(new Set(questions.map((question) => question.category))).sort(),
    [questions],
  );

  const filtered = useMemo(
    () =>
      questions.filter((question) => {
        const matchCategory =
          categoryFilter === "ALL" || question.category === categoryFilter;
        const term = search.trim().toLowerCase();
        const matchSearch =
          !term ||
          stripHtml(question.question_text).toLowerCase().includes(term) ||
          question.category.toLowerCase().includes(term);
        return matchCategory && matchSearch;
      }),
    [questions, categoryFilter, search],
  );

  async function handleDelete(question: Question) {
    if (!window.confirm("Hapus soal ini?")) return;
    const { error } = await supabase.from("questions").delete().eq("id", question.id);
    if (error) {
      toast.error(`Gagal menghapus: ${error.message}`);
      return;
    }
    toast.success("Soal dihapus.");
    void load();
  }

  return (
    <div className="space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
          <Link to="/admin/packages">
            <ArrowLeft /> Semua paket
          </Link>
        </Button>
        <PageHeader
          title={pkg?.title ?? "Soal paket"}
          description={`${questions.length} soal · ${pkg?.duration_minutes ?? 0} menit`}
          actions={
            <>
              <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                <FileSpreadsheet /> Import
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setEditorOpen(true);
                }}
              >
                <Plus /> Tambah soal
              </Button>
            </>
          }
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari soal…"
            className="pl-8"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(event) => setCategoryFilter(event.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="ALL">Semua kategori</option>
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted-foreground">
          {filtered.length} dari {questions.length} soal
        </span>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Memuat soal…
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="Belum ada soal pada filter ini"
          description="Tambahkan soal satu per satu, atau impor massal dari file Excel/CSV."
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((question, index) => (
            <Card key={question.id}>
              <CardContent className="flex items-start gap-3 p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">{question.category}</Badge>
                    <Badge variant="secondary">{QUESTION_TYPE_LABEL[question.type]}</Badge>
                    <span className="text-[11px] text-muted-foreground">
                      bobot soal {formatScore(Number(question.score_weight ?? 1))}
                    </span>
                    {question.image_url && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                        <ImageIcon className="h-3 w-3" /> gambar
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm">
                    {truncate(stripHtml(question.question_text), 160)}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {question.options.length} opsi ·{" "}
                    {question.type === "weighted_scale"
                      ? "bobot: " +
                        question.options.map((option) => option.weight ?? 0).join("/")
                      : "kunci: " +
                        (question.options
                          .filter((option) => option.is_correct)
                          .map((option) => option.id)
                          .join(", ") || "—")}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={() => {
                      setEditing(question);
                      setEditorOpen(true);
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-destructive"
                    onClick={() => void handleDelete(question)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {packageId && (
        <>
          <QuestionEditor
            open={editorOpen}
            onOpenChange={setEditorOpen}
            packageId={packageId}
            question={editing}
            defaultCategory={categoryFilter === "ALL" ? "TWK" : categoryFilter}
            onSaved={load}
          />
          <SpreadsheetImporter
            open={importOpen}
            onOpenChange={setImportOpen}
            packageId={packageId}
            onImported={load}
          />
        </>
      )}
    </div>
  );
}
