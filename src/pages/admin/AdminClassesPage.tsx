import {
  Copy,
  Plus,
  ShieldCheck,
  Ticket,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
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
import { Input, Select, Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/lib/supabase";
import type { ClaimCodeRow, ClassRow, Profile, UserRole } from "@/lib/types";
import { formatDate } from "@/lib/utils";

interface MembershipRow {
  user_id: string;
  class_id: string;
  profiles: Pick<Profile, "id" | "full_name" | "email" | "role"> | null;
}

function generateCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let index = 0; index < 8; index += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export default function AdminClassesPage() {
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [codes, setCodes] = useState<ClaimCodeRow[]>([]);
  const [memberships, setMemberships] = useState<MembershipRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [classOpen, setClassOpen] = useState(false);
  const [classForm, setClassForm] = useState({ name: "", description: "" });
  const [saving, setSaving] = useState(false);

  const [codeClassId, setCodeClassId] = useState<string | null>(null);
  const [codeMaxUses, setCodeMaxUses] = useState(0);
  const [codeValue, setCodeValue] = useState(generateCode());

  const [memberClassId, setMemberClassId] = useState<string | null>(null);
  const [memberEmail, setMemberEmail] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [classResult, codeResult, memberResult] = await Promise.all([
      supabase
        .from("classes")
        .select("id, name, description, is_free_tier, created_at")
        .order("created_at"),
      supabase
        .from("class_claim_codes")
        .select("id, class_id, code, max_uses, used_count, is_active, created_at")
        .order("created_at", { ascending: false }),
      supabase
        .from("user_classes")
        .select("user_id, class_id, profiles(id, full_name, email, role)"),
    ]);

    if (classResult.error) toast.error("Gagal memuat kelas.");
    if (codeResult.error) toast.error("Gagal memuat kode klaim.");
    if (memberResult.error) toast.error("Gagal memuat anggota kelas.");

    setClasses((classResult.data ?? []) as ClassRow[]);
    setCodes((codeResult.data ?? []) as ClaimCodeRow[]);
    setMemberships((memberResult.data ?? []) as unknown as MembershipRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createClass() {
    if (!classForm.name.trim()) {
      toast.error("Nama kelas wajib diisi.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("classes").insert({
      name: classForm.name.trim(),
      description: classForm.description.trim() || null,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Kelas dibuat.");
    setClassOpen(false);
    setClassForm({ name: "", description: "" });
    void load();
  }

  async function deleteClass(item: ClassRow) {
    if (!window.confirm(`Hapus kelas "${item.name}" beserta kode & keanggotaannya?`)) {
      return;
    }
    const { error } = await supabase.from("classes").delete().eq("id", item.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Kelas dihapus.");
    void load();
  }

  async function createCode() {
    if (!codeClassId) return;
    if (!codeValue.trim()) {
      toast.error("Kode wajib diisi.");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("class_claim_codes").insert({
      class_id: codeClassId,
      code: codeValue.trim().toUpperCase(),
      max_uses: Number(codeMaxUses) || 0,
    });
    setSaving(false);
    if (error) {
      toast.error(
        error.code === "23505" ? "Kode tersebut sudah dipakai." : error.message,
      );
      return;
    }
    toast.success("Kode klaim dibuat.");
    setCodeClassId(null);
    setCodeValue(generateCode());
    setCodeMaxUses(0);
    void load();
  }

  async function toggleCode(item: ClaimCodeRow) {
    const { error } = await supabase
      .from("class_claim_codes")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    void load();
  }

  async function deleteCode(item: ClaimCodeRow) {
    if (!window.confirm(`Hapus kode ${item.code}?`)) return;
    const { error } = await supabase
      .from("class_claim_codes")
      .delete()
      .eq("id", item.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    void load();
  }

  async function addMember() {
    if (!memberClassId || !memberEmail.trim()) return;
    setSaving(true);

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id")
      .ilike("email", memberEmail.trim())
      .maybeSingle();

    if (profileError || !profile) {
      setSaving(false);
      toast.error("Pengguna dengan email tersebut tidak ditemukan.");
      return;
    }

    const { error } = await supabase.from("user_classes").insert({
      user_id: profile.id,
      class_id: memberClassId,
    });

    setSaving(false);
    if (error) {
      toast.error(
        error.code === "23505"
          ? "Pengguna sudah menjadi anggota kelas ini."
          : error.message,
      );
      return;
    }
    toast.success("Peserta ditambahkan ke kelas.");
    setMemberEmail("");
    void load();
  }

  async function removeMember(userId: string, classId: string) {
    const { error } = await supabase
      .from("user_classes")
      .delete()
      .eq("user_id", userId)
      .eq("class_id", classId);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Peserta dikeluarkan dari kelas.");
    void load();
  }

  async function changeRole(userId: string, role: UserRole) {
    const { error } = await supabase.rpc("admin_set_user_role", {
      p_user_id: userId,
      p_role: role,
    });
    if (error) {
      toast.error(error.message.replace(/^ERROR:\s*/i, ""));
      return;
    }
    toast.success("Role pengguna diperbarui.");
    void load();
  }

  const className = (classId: string) =>
    classes.find((item) => item.id === classId)?.name ?? "-";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kelas & pengguna"
        description="Kelola kelas, kode klaim, anggota, dan role pengguna."
        actions={
          <Button size="sm" onClick={() => setClassOpen(true)}>
            <Plus /> Kelas baru
          </Button>
        }
      />

      <Tabs defaultValue="classes">
        <TabsList>
          <TabsTrigger value="classes">
            <Users className="mr-1 h-3.5 w-3.5" /> Kelas
          </TabsTrigger>
          <TabsTrigger value="codes">
            <Ticket className="mr-1 h-3.5 w-3.5" /> Kode klaim
          </TabsTrigger>
          <TabsTrigger value="members">
            <UserPlus className="mr-1 h-3.5 w-3.5" /> Anggota
          </TabsTrigger>
        </TabsList>

        <TabsContent value="classes" className="space-y-3">
          {loading ? (
            <Spinner />
          ) : classes.length === 0 ? (
            <EmptyState icon={Users} title="Belum ada kelas" />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {classes.map((item) => {
                const total = memberships.filter(
                  (member) => member.class_id === item.id,
                ).length;
                return (
                  <Card key={item.id}>
                    <CardContent className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="flex items-center gap-2 font-medium">
                            {item.name}
                            {item.is_free_tier && (
                              <Badge variant="secondary">Free Tier</Badge>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.description ?? "Tanpa deskripsi"}
                          </p>
                        </div>
                        <Badge variant="outline">{total} peserta</Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Dibuat {formatDate(item.created_at)}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setCodeClassId(item.id);
                            setCodeValue(generateCode());
                          }}
                        >
                          <Ticket /> Buat kode
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setMemberClassId(item.id)}
                        >
                          <UserPlus /> Tambah peserta
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => void deleteClass(item)}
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
        </TabsContent>

        <TabsContent value="codes" className="space-y-3">
          {codes.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="Belum ada kode klaim"
              description="Buat kode dari tab Kelas untuk membagikan akses."
            />
          ) : (
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="border-b bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Kode</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3">Pemakaian</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {codes.map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 font-mono font-semibold"
                            onClick={() => {
                              void navigator.clipboard.writeText(item.code);
                              toast.success("Kode disalin.");
                            }}
                          >
                            {item.code} <Copy className="h-3 w-3 text-muted-foreground" />
                          </button>
                        </td>
                        <td className="px-4 py-3">{className(item.class_id)}</td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {item.used_count}/{item.max_uses === 0 ? "∞" : item.max_uses}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={item.is_active ? "success" : "outline"}>
                            {item.is_active ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void toggleCode(item)}
                            >
                              {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive"
                              onClick={() => void deleteCode(item)}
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
        </TabsContent>

        <TabsContent value="members" className="space-y-3">
          {memberships.length === 0 ? (
            <EmptyState icon={UserPlus} title="Belum ada anggota kelas" />
          ) : (
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full min-w-[680px] text-sm">
                  <thead className="border-b bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Nama</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {memberships.map((member) => (
                      <tr key={`${member.user_id}-${member.class_id}`}>
                        <td className="px-4 py-3 font-medium">
                          {member.profiles?.full_name ?? "-"}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {member.profiles?.email ?? "-"}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {className(member.class_id)}
                        </td>
                        <td className="px-4 py-3">
                          <Select
                            className="h-8 w-28 text-xs"
                            value={member.profiles?.role ?? "user"}
                            onChange={(event) =>
                              void changeRole(
                                member.user_id,
                                event.target.value as UserRole,
                              )
                            }
                          >
                            <option value="user">Peserta</option>
                            <option value="admin">Admin</option>
                          </Select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() =>
                              void removeMember(member.user_id, member.class_id)
                            }
                          >
                            <Trash2 /> Keluarkan
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Dialog kelas */}
      <Dialog open={classOpen} onOpenChange={setClassOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Kelas baru</DialogTitle>
            <DialogDescription>
              Peserta bergabung lewat kode klaim atau ditambahkan manual.
            </DialogDescription>
          </DialogHeader>
          <Field label="Nama kelas" htmlFor="class-name">
            <Input
              id="class-name"
              value={classForm.name}
              onChange={(event) =>
                setClassForm({ ...classForm, name: event.target.value })
              }
              placeholder="CPNS 2026 — Gelombang 1"
            />
          </Field>
          <Field label="Deskripsi" htmlFor="class-description">
            <Textarea
              id="class-description"
              value={classForm.description}
              onChange={(event) =>
                setClassForm({ ...classForm, description: event.target.value })
              }
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClassOpen(false)}>
              Batal
            </Button>
            <Button onClick={() => void createClass()} disabled={saving}>
              {saving && <Spinner />} Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog kode klaim */}
      <Dialog
        open={Boolean(codeClassId)}
        onOpenChange={(open) => !open && setCodeClassId(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Buat kode klaim</DialogTitle>
            <DialogDescription>
              Kelas: {codeClassId ? className(codeClassId) : "-"}
            </DialogDescription>
          </DialogHeader>
          <Field label="Kode" htmlFor="claim-code-value">
            <div className="flex gap-2">
              <Input
                id="claim-code-value"
                value={codeValue}
                onChange={(event) => setCodeValue(event.target.value.toUpperCase())}
                className="font-mono tracking-wider"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => setCodeValue(generateCode())}
              >
                Acak
              </Button>
            </div>
          </Field>
          <Field
            label="Kuota pemakaian"
            htmlFor="claim-code-uses"
            hint="0 = tanpa batas."
          >
            <Input
              id="claim-code-uses"
              type="number"
              min={0}
              value={codeMaxUses}
              onChange={(event) => setCodeMaxUses(Number(event.target.value))}
            />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCodeClassId(null)}>
              Batal
            </Button>
            <Button onClick={() => void createCode()} disabled={saving}>
              {saving && <Spinner />} Buat kode
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog tambah peserta */}
      <Dialog
        open={Boolean(memberClassId)}
        onOpenChange={(open) => !open && setMemberClassId(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah peserta</DialogTitle>
            <DialogDescription>
              Kelas: {memberClassId ? className(memberClassId) : "-"}
            </DialogDescription>
          </DialogHeader>
          <Field label="Email pengguna terdaftar" htmlFor="member-email">
            <Input
              id="member-email"
              type="email"
              value={memberEmail}
              onChange={(event) => setMemberEmail(event.target.value)}
              placeholder="peserta@email.com"
            />
          </Field>
          <div className="flex items-start gap-2 rounded-md bg-muted/50 p-2 text-[11px] text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Pengguna harus sudah mendaftar terlebih dahulu. Role diubah dari tab Anggota.
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMemberClassId(null)}>
              Batal
            </Button>
            <Button onClick={() => void addMember()} disabled={saving}>
              {saving && <Spinner />} Tambahkan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
