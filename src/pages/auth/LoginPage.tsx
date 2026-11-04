import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { AuthLayout } from "@/components/layout/AuthLayout";
import { Button } from "@/components/ui/button";
import { Field, Spinner } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const from =
    (location.state as { from?: string } | null)?.from ?? "/dashboard";

  if (!loading && user) return <Navigate to={from} replace />;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setBusy(false);

    if (signInError) {
      const message =
        signInError.message === "Invalid login credentials"
          ? "Email atau kata sandi salah."
          : signInError.message === "Email not confirmed"
            ? "Email belum dikonfirmasi. Cek kotak masuk atau hubungi admin."
            : signInError.message;
      setError(message);
      return;
    }

    toast.success("Berhasil masuk.");
    navigate(from, { replace: true });
  }

  return (
    <AuthLayout
      title="Masuk"
      description="Gunakan akun peserta atau admin Anda."
      footer={
        <>
          Belum punya akun?{" "}
          <Link className="font-medium text-primary hover:underline" to="/register">
            Daftar sekarang
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <Field label="Email" htmlFor="email">
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nama@email.com"
          />
        </Field>

        <Field
          label="Kata sandi"
          htmlFor="password"
          action={
            <Link
              to="/reset-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Lupa kata sandi?
            </Link>
          }
        >
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••"
          />
        </Field>

        {error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={busy}>
          {busy && <Spinner />} Masuk
        </Button>
      </form>
    </AuthLayout>
  );
}
