import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button } from "@/components/ui/button";
import { Field, Spinner } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export default function RegisterPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  if (!loading && user) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(event: React.FormEvent) {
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
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() } },
    });
    setBusy(false);

    if (signUpError) {
      setError(
        signUpError.message.includes("already registered")
          ? "Email sudah terdaftar. Silakan masuk."
          : signUpError.message,
      );
      return;
    }

    if (!data.session) {
      setNeedsConfirmation(true);
      return;
    }

    toast.success("Akun berhasil dibuat.");
    navigate("/dashboard", { replace: true });
  }

  if (needsConfirmation) {
    return (
      <AuthLayout
        title="Cek email Anda"
        description="Pendaftaran berhasil. Konfirmasi email untuk mengaktifkan akun."
        footer={
          <Link className="font-medium text-primary hover:underline" to="/login">
            Kembali ke halaman masuk
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          Kami mengirim tautan konfirmasi ke <strong>{email}</strong>. Setelah
          dikonfirmasi, Anda bisa masuk dan mengerjakan tryout.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Daftar akun"
      description="Akun baru otomatis masuk ke kelas Free Tier."
      footer={
        <>
          Sudah punya akun?{" "}
          <Link className="font-medium text-primary hover:underline" to="/login">
            Masuk
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Field label="Nama lengkap" htmlFor="full-name">
          <Input
            id="full-name"
            required
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            placeholder="Nama sesuai identitas"
          />
        </Field>

        <Field label="Email" htmlFor="register-email">
          <Input
            id="register-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nama@email.com"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kata sandi" htmlFor="register-password">
            <Input
              id="register-password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Min. 6 karakter"
            />
          </Field>
          <Field label="Ulangi kata sandi" htmlFor="register-confirm">
            <Input
              id="register-confirm"
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="••••••••"
            />
          </Field>
        </div>

        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Spinner />} Daftar
        </Button>
      </form>
    </AuthLayout>
  );
}
