import { BookOpenCheck, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, Field, Spinner } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import {
  parsePassingGrades,
  passingGradesToText,
} from "@/lib/question";
import { supabase } from "@/lib/supabase";
import type { QuestionPackage } from "@/lib/types";
import { formatDurationMinutes } from "@/lib/utils";

interface PackageForm {
  id: string | null;
  title: string;
  description: string;
  duration: number;
  passing: string;
}

const EMPTY_FORM: PackageForm = {
  id: null,
  title: "",
  description: "",
  duration: 100,
  passing: "TWK: 65\nTIU: 80\nTKP: 166",
};

export default function AdminPackagesPage() {
  const [packages, setPackages] = useState<QuestionPackage[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PackageForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [packageResult, questionResult] = await Promise.all([
      supabase
        .from("question_packages")
        .select("id, title, description, duration_minutes, passing_grade_rules, created_at")
        .order("created_at", { ascending: false }),
      supabase.from("questions").select("package_id"),
    ]);

    if (packageResult.error) toast.error("Gagal memuat paket soal.");

    const tally: Record<string, number> = {};
    for (const row of (questionResult.data ?? []) as { package_id: string }[]) {
      tally[row.package_id] = (tally[row.package_id] ?? 0) + 1;
    }

    setPackages((packageResult.data ?? []) as QuestionPackage[]);
    setCounts(tally);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setForm(EMPTY_FORM);
    setOpen(true);
  }

  function openEdit(item: QuestionPackage) {
    setForm({
      id: item.id,
      title: item.title,
      description: item.description ?? "",
      duration: item.duration_minutes,
      passing: passingGradesToText(item.passing_grade_rules ?? {}),
    });
    setOpen(true);
  }

  async function handleSave() {
    if (!form.title.trim()) {
      toast.error("Judul paket wajib diisi.");
      return;
    }

    setSaving(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      duration_minutes: Number(form.duration) || 100,
      passing_grade_rules: parsePassingGrades(form.passing),
    };

    const { error } = form.id
      ? await supabase.from("question_packages").update(payload).eq("id", form.id)
      : await supabase.from("question_packages").insert(payload);

    setSaving(false);

    if (error) {
      toast.error(`Gagal menyimpan: ${error.message}`);
      return;
    }

    toast.success("Paket soal disimpan.");
    setOpen(false);
    void load();
  }

  async function handleDelete(item: QuestionPackage) {
    if (
      !window.confirm(
        `Hapus paket "${item.title}" beserta soal, penugasan, dan sesi ujiannya?`,
      )
    ) {
      return;
    }
    const { error } = await supabase.from("question_packages").delete().eq("id", item.id);
    if (error) {
      toast.error(`Gagal menghapus: ${error.message}`);
      return;
    }
    toast.success("Paket soal dihapus.");
    void load();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Paket soal"
        description="Kelola paket tryout, durasi, dan ambang batas nilai."
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus /> Paket baru
          </Button>
        }
      />

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Memuat paket…
        </div>
      ) : packages.length === 0 ? (
        <EmptyState
          icon={BookOpenCheck}
          title="Belum ada paket soal"
          description="Buat paket pertama, lalu tambahkan soal dan assign ke kelas."
          action={
            <Button onClick={openCreate}>
              <Plus /> Paket baru
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {packages.map((item) => (
            <Card key={item.id}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{item.title}</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {item.description ?? "Tanpa deskripsi"}
                    </p>
                  </div>
                  <Badge variant="secondary">
                    {counts[item.id] ?? 0} soal
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                  <span>{formatDurationMinutes(item.duration_minutes)}</span>
                  {Object.entries(item.passing_grade_rules ?? {}).map(([key, value]) => (
                    <span key={key} className="rounded-full bg-muted px-2 py-0.5">
                      {key}: {value}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <Link to={`/admin/packages/${item.id}/questions`}>
                      <BookOpenCheck /> Kelola soal
                    </Link>
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(item)}>
                    <Pencil /> Ubah
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => void handleDelete(item)}
                  >
                    <Trash2 /> Hapus
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{form.id ? "Ubah paket soal" : "Paket soal baru"}</DialogTitle>
            <DialogDescription>
              Ambang batas ditulis satu kategori per baris (KATEGORI: nilai).
            </DialogDescription>
          </DialogHeader>

          <Field label="Judul paket" htmlFor="pkg-title">
            <Input
              id="pkg-title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Tryout CPNS 2026 — Paket 1"
            />
          </Field>

          <Field label="Deskripsi" htmlFor="pkg-description">
            <Textarea
              id="pkg-description"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder="Deskripsi singkat paket"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Durasi (menit)" htmlFor="pkg-duration">
              <Input
                id="pkg-duration"
                type="number"
                min={1}
                value={form.duration}
                onChange={(event) =>
                  setForm({ ...form, duration: Number(event.target.value) })
                }
              />
            </Field>
            <Field
              label="Ambang batas"
              htmlFor="pkg-passing"
              hint="Kosongkan bila tidak ada ambang batas."
            >
              <Textarea
                id="pkg-passing"
                value={form.passing}
                onChange={(event) => setForm({ ...form, passing: event.target.value })}
                className="font-mono text-xs"
                rows={4}
              />
            </Field>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving && <Spinner />} Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
