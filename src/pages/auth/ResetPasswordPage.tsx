import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button } from "@/components/ui/button";
import { Field, Spinner } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { supabase } from "@/lib/supabase";

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [mode, setMode] = useState<"request" | "update" | "sent">("request");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;

    // Tautan recovery dari email membuat sesi sementara; jika ada, tampilkan form ubah sandi.
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session && window.location.hash.includes("type=recovery")) {
        setMode("update");
      }
      setChecking(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setMode("update");
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function requestReset(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email.trim(),
      { redirectTo: `${window.location.origin}/reset-password` },
    );

    setBusy(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setMode("sent");
  }

  async function updatePassword(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("Kata sandi minimal 6 karakter.");
      return;
    }
    if (password !== confirm) {
      setError("Konfirmasi kata sandi tidak sama.");
      return;
    }

    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    toast.success("Kata sandi diperbarui. Silakan masuk kembali.");
    await supabase.auth.signOut();
    navigate("/login", { replace: true });
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Memeriksa tautan…
      </div>
    );
  }

  if (mode === "sent") {
    return (
      <AuthLayout
        title="Tautan terkirim"
        description="Periksa kotak masuk email Anda."
        footer={
          <Link className="font-medium text-primary hover:underline" to="/login">
            Kembali ke halaman masuk
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          Kami mengirim tautan reset kata sandi ke <strong>{email}</strong>. Tautan
          berlaku terbatas; buka di perangkat yang sama.
        </p>
      </AuthLayout>
    );
  }

  if (mode === "update") {
    return (
      <AuthLayout
        title="Atur kata sandi baru"
        description="Masukkan kata sandi baru untuk akun Anda."
      >
        <form className="space-y-4" onSubmit={updatePassword}>
          <Field label="Kata sandi baru" htmlFor="new-password">
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Field label="Ulangi kata sandi baru" htmlFor="new-password-confirm">
            <Input
              id="new-password-confirm"
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </Field>
          {error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Spinner />} Simpan kata sandi
          </Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Lupa kata sandi"
      description="Kami akan mengirim tautan untuk mengatur ulang kata sandi."
      footer={
        <Link className="font-medium text-primary hover:underline" to="/login">
          Kembali ke halaman masuk
        </Link>
      }
    >
      <form className="space-y-4" onSubmit={requestReset}>
        <Field label="Email terdaftar" htmlFor="reset-email">
          <Input
            id="reset-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nama@email.com"
          />
        </Field>
        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Spinner />} Kirim tautan reset
        </Button>
      </form>
    </AuthLayout>
  );
}
