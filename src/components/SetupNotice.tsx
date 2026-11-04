import { Database, ExternalLink, Terminal } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function SetupNotice() {
  return (
    <div className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-10">
      <Card>
        <CardHeader className="gap-2">
          <div className="flex items-center gap-2 text-primary">
            <Database className="h-5 w-5" />
            <CardTitle>Hubungkan Supabase terlebih dahulu</CardTitle>
          </div>
          <p className="text-sm text-muted-foreground">
            Aplikasi CBT sudah berjalan, tetapi belum memiliki database. Ikuti tiga
            langkah berikut agar bisa digunakan.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ol className="list-decimal space-y-3 pl-5">
            <li>
              Jalankan skrip <code className="rounded bg-muted px-1">supabase/schema.sql</code>{" "}
              di <strong>SQL Editor</strong> proyek Supabase Anda.
            </li>
            <li>
              Salin <code className="rounded bg-muted px-1">.env.example</code> menjadi{" "}
              <code className="rounded bg-muted px-1">.env.local</code>, lalu isi:
              <pre className="mt-1 overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100">
{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...`}
              </pre>
            </li>
            <li>
              Jalankan ulang <code className="rounded bg-muted px-1">npm run dev</code>,
              daftar akun lewat halaman Registrasi, lalu jadikan admin:
              <pre className="mt-1 overflow-x-auto rounded-md bg-slate-950 p-3 text-xs text-slate-100">
{`update public.profiles set role = 'admin'
where email = 'admin@email-anda.com';`}
              </pre>
            </li>
          </ol>

          <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
            <Terminal className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              Kredensial anon key aman dipakai di sisi klien karena seluruh akses data
              dilindungi Row Level Security. Jangan pernah memakai service role key di
              aplikasi ini.
            </p>
          </div>

          <a
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            href="https://supabase.com/dashboard"
            target="_blank"
            rel="noreferrer"
          >
            Buka Supabase Dashboard <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </CardContent>
      </Card>
    </div>
  );
}
