import { GraduationCap, Ticket } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, Field, Spinner } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";
import type { ClassRow } from "@/lib/types";
import { formatDate } from "@/lib/utils";

interface ClaimResult {
  class_id: string;
  class_name: string;
  already_member: boolean;
}

export default function ClaimCodePage() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("classes")
      .select("id, name, description, is_free_tier, created_at")
      .order("created_at");
    if (error) toast.error("Gagal memuat daftar kelas.");
    setClasses((data ?? []) as ClassRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  async function handleClaim(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);

    const { data, error } = await supabase.rpc("claim_class_code", {
      p_code: code.trim(),
    });

    setBusy(false);

    if (error) {
      toast.error(error.message.replace(/^ERROR:\s*/i, ""));
      return;
    }

    const result = (Array.isArray(data) ? data[0] : data) as ClaimResult | null;
    if (!result) {
      toast.error("Kode klaim tidak dapat diproses.");
      return;
    }

    toast.success(
      result.already_member
        ? `Anda sudah terdaftar di kelas ${result.class_name}.`
        : `Berhasil bergabung ke kelas ${result.class_name}.`,
    );
    setCode("");
    void loadClasses();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Klaim kode kelas"
        description="Masukkan kode dari admin untuk membuka paket tryout kelas tersebut."
      />

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-primary" /> Kode klaim
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-3 sm:flex-row" onSubmit={handleClaim}>
            <Field className="flex-1" htmlFor="claim-code">
              <Input
                id="claim-code"
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="CONTOH: CPNS2026"
                className="font-mono tracking-wider"
                required
              />
            </Field>
            <Button type="submit" disabled={busy} className="sm:mt-0">
              {busy && <Spinner />} Klaim
            </Button>
          </form>
          <p className="mt-3 text-xs text-muted-foreground">
            Kode tidak membedakan huruf besar/kecil. Satu kode hanya bisa dipakai sesuai
            kuota yang ditetapkan admin.
          </p>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold">Kelas yang Anda ikuti</h2>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Memuat kelas…
          </div>
        ) : classes.length === 0 ? (
          <EmptyState icon={GraduationCap} title="Belum tergabung di kelas mana pun" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {classes.map((item) => (
              <Card key={item.id}>
                <CardContent className="flex items-start gap-3 p-4">
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <GraduationCap className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-medium">{item.name}</p>
                      {item.is_free_tier && <Badge variant="secondary">Free</Badge>}
                    </div>
                    {item.description && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {item.description}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Dibuat {formatDate(item.created_at)}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
