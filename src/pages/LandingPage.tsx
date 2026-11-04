import {
  ArrowRight,
  BookOpenCheck,
  GraduationCap,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { Link, Navigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/settings";
import { APP_VERSION } from "@/lib/types";

const FEATURES = [
  {
    icon: Timer,
    title: "Timer & auto-submit",
    description: "Waktu tersimpan di server, jawaban dikumpulkan otomatis saat habis.",
  },
  {
    icon: BookOpenCheck,
    title: "Semua tipe soal",
    description: "PG, PG kompleks, benar/salah, dan TKP berskala bobot 1–5.",
  },
  {
    icon: ShieldCheck,
    title: "Anti-kecurangan",
    description: "Deteksi perpindahan tab, blokir salin-tempel, dan pembatasan pelanggaran.",
  },
];

export default function LandingPage() {
  const { settings, loading } = useSettings();
  const { user, loading: authLoading } = useAuth();

  if (authLoading) return null;
  if (user) return <Navigate to="/dashboard" replace />;
  if (!loading && !settings.show_landing) return <Navigate to="/login" replace />;

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-4">
        {settings.logo_url ? (
          <img
            src={settings.logo_url}
            alt={settings.app_name}
            className="h-9 w-9 rounded-md border bg-white object-contain p-0.5"
          />
        ) : (
          <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <GraduationCap className="h-5 w-5" />
          </span>
        )}
        <span className="font-semibold">{settings.app_name}</span>
        <div className="ml-auto flex items-center gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link to="/login">Masuk</Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/register">Daftar</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="space-y-5">
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              Versi {APP_VERSION} · Vite + Supabase
            </span>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Tryout CPNS, PPPK, UTBK-SNBT &amp; TKA dalam satu platform
            </h1>
            <p className="text-muted-foreground">{settings.app_description}</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="lg">
                <Link to="/register">
                  Mulai tryout gratis <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/login">Saya sudah punya akun</Link>
              </Button>
            </div>
          </div>

          <div className="grid gap-3">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="flex items-start gap-3 rounded-lg border bg-card p-4 shadow-sm"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <feature.icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold">{feature.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {feature.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      <footer className="border-t px-4 py-4 text-center text-xs text-muted-foreground">
        {settings.app_name} v{APP_VERSION}
      </footer>
    </div>
  );
}
