import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

/**
 * Aplikasi tetap bisa dirender tanpa kredensial: halaman menampilkan
 * panduan konfigurasi alih-alih crash. Client memakai URL placeholder.
 */
export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase = createClient(
  isSupabaseConfigured ? (url as string) : "https://placeholder.supabase.co",
  isSupabaseConfigured ? (anonKey as string) : "placeholder-anon-key",
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);

export function requireConfig() {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di .env.local.",
    );
  }
}
