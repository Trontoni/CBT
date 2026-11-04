import { CalendarPlus, ClipboardList, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import { Input, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/lib/supabase";
import type { ClassRow, ExamAssignment, QuestionPackage } from "@/lib/types";
import {
  formatDateTime,
  isWithinWindow,
  isoToJakartaInput,
  jakartaInputToIso,
} from "@/lib/utils";

interface AssignmentRow extends ExamAssignment {
  question_packages: { title: string; duration_minutes: number } | null;
  classes: { name: string } | null;
}

interface AssignmentForm {
  id: string | null;
  packageId: string;
  classId: string;
  title: string;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

const EMPTY_FORM: AssignmentForm = {
  id: null,
  packageId: "",
  classId: "",
  title: "",
  startTime: "",
  endTime: "",
  isActive: true,
};

export default function AdminAssignmentsPage() {
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [packages, setPackages] = useState<QuestionPackage[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [sessionCounts, setSessionCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<AssignmentForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [assignmentResult, packageResult, classResult, sessionResult] =
      await Promise.all([
        supabase
          .from("exam_assignments")
          .select(
            "id, package_id, class_id, title, start_time, end_time, is_active, created_at, question_packages(title, duration_minutes), classes(name)",
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("question_packages")
          .select("id, title, description, duration_minutes, passing_grade_rules, created_at")
          .order("title"),
        supabase.from("classes").select("id, name, description, is_free_tier, created_at"),
        supabase.from("exam_sessions").select("assignment_id, status"),
      ]);

    if (assignmentResult.error) toast.error("Gagal memuat penugasan.");

    const counts: Record<string, number> = {};
    for (const row of (sessionResult.data ?? []) as {
      assignment_id: string;
      status: string;
    }[]) {
      if (row.status === "submitted") {
        counts[row.assignment_id] = (counts[row.assignment_id] ?? 0) + 1;
      }
    }

    setAssignments((assignmentResult.data ?? []) as unknown as AssignmentRow[]);
    setPackages((packageResult.data ?? []) as QuestionPackage[]);
    setClasses((classResult.data ?? []) as ClassRow[]);
    setSessionCounts(counts);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setForm({
      ...EMPTY_FORM,
      packageId: packages[0]?.id ?? "",
      classId: classes[0]?.id ?? "",
    });
    setOpen(true);
  }

  function openEdit(item: AssignmentRow) {
    setForm({
      id: item.id,
      packageId: item.package_id,
      classId: item.class_id,
      title: item.title,
      startTime: isoToJakartaInput(item.start_time),
      endTime: isoToJakartaInput(item.end_time),
      isActive: item.is_active,
    });
    setOpen(true);
  }

  async function handleSave() {
    if (!form.packageId || !form.classId) {
      toast.error("Pilih paket soal dan kelas.");
      return;
    }
    if (!form.title.trim()) {
      toast.error("Judul penugasan wajib diisi.");
      return;
    }

    const startIso = form.startTime ? jakartaInputToIso(form.startTime) : null;
    const endIso = form.endTime ? jakartaInputToIso(form.endTime) : null;

    if (startIso && endIso && new Date(endIso) <= new Date(startIso)) {
      toast.error("Waktu selesai harus setelah waktu mulai.");
      return;
    }

    setSaving(true);
    const payload = {
      package_id: form.packageId,
      class_id: form.classId,
      title: form.title.trim(),
      start_time: startIso,
      end_time: endIso,
      is_active: form.isActive,
    };

    const { error } = form.id
      ? await supabase.from("exam_assignments").update(payload).eq("id", form.id)
      : await supabase.from("exam_assignments").insert(payload);

    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Penugasan disimpan.");
    setOpen(false);
    void load();
  }

  async function toggleActive(item: AssignmentRow) {
    const { error } = await supabase
      .from("exam_assignments")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    void load();
  }

  async function handleDelete(item: AssignmentRow) {
    if (!window.confirm(`Hapus penugasan "${item.title}" dan semua sesinya?`)) return;
    const { error } = await supabase
      .from("exam_assignments")
      .delete()
      .eq("id", item.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Penugasan dihapus.");
    void load();
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Penugasan ujian"
        description="Hubungkan paket soal dengan kelas dan atur jadwal (WIB)."
        actions={
          <Button size="sm" onClick={openCreate} disabled={packages.length === 0}>
            <CalendarPlus /> Penugasan baru
          </Button>
        }
      />

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Memuat penugasan…
        </div>
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Belum ada penugasan"
          description="Buat paket soal dan kelas terlebih dahulu, lalu tugaskan ujian."
        />
      ) : (
        <div className="space-y-2">
          {assignments.map((item) => {
            const open_ = isWithinWindow(item.start_time, item.end_time);
            return (
              <Card key={item.id}>
                <CardContent className="flex flex-wrap items-start gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={item.is_active ? "success" : "outline"}>
                        {item.is_active ? "Aktif" : "Nonaktif"}
                      </Badge>
                      <Badge variant="secondary">{item.classes?.name ?? "-"}</Badge>
                      {open_ && item.is_active && (
                        <Badge variant="warning">Sedang berlangsung</Badge>
                      )}
                    </div>
                    <p className="mt-1 font-medium">{item.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.question_packages?.title ?? "Paket"} ·{" "}
                      {item.question_packages?.duration_minutes ?? 0} menit ·{" "}
                      {sessionCounts[item.id] ?? 0} peserta selesai
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Mulai: {item.start_time ? formatDateTime(item.start_time) : "tanpa batas"}{" "}
                      · Selesai:{" "}
                      {item.end_time ? formatDateTime(item.end_time) : "tanpa batas"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void toggleActive(item)}
                    >
                      {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => openEdit(item)}>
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
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {form.id ? "Ubah penugasan" : "Penugasan ujian baru"}
            </DialogTitle>
            <DialogDescription>
              Jadwal memakai zona waktu Asia/Jakarta (WIB).
            </DialogDescription>
          </DialogHeader>

          <Field label="Judul penugasan" htmlFor="assign-title">
            <Input
              id="assign-title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Tryout CPNS — Gelombang 1"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Paket soal" htmlFor="assign-package">
              <Select
                id="assign-package"
                value={form.packageId}
                onChange={(event) => setForm({ ...form, packageId: event.target.value })}
              >
                <option value="">Pilih paket…</option>
                {packages.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Kelas" htmlFor="assign-class">
              <Select
                id="assign-class"
                value={form.classId}
                onChange={(event) => setForm({ ...form, classId: event.target.value })}
              >
                <option value="">Pilih kelas…</option>
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Waktu mulai (WIB)" htmlFor="assign-start">
              <Input
                id="assign-start"
                type="datetime-local"
                value={form.startTime}
                onChange={(event) => setForm({ ...form, startTime: event.target.value })}
              />
            </Field>
            <Field label="Waktu selesai (WIB)" htmlFor="assign-end">
              <Input
                id="assign-end"
                type="datetime-local"
                value={form.endTime}
                onChange={(event) => setForm({ ...form, endTime: event.target.value })}
              />
            </Field>
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="assign-active"
              checked={form.isActive}
              onCheckedChange={(checked) => setForm({ ...form, isActive: checked })}
            />
            <label htmlFor="assign-active" className="text-sm">
              Aktifkan penugasan
            </label>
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
