import { ImageIcon, Palette, Save, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Spinner } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useSettings } from "@/lib/settings";
import { supabase } from "@/lib/supabase";
import { DEFAULT_SETTINGS, type AppSettings } from "@/lib/types";
import { isValidUrl } from "@/lib/utils";

const PRESETS = [
  { name: "Biru BKN", primary: "#1E40AF", accent: "#0F766E" },
  { name: "Hijau UTBK", primary: "#047857", accent: "#0369A1" },
  { name: "Maroon PPPK", primary: "#9F1239", accent: "#7C2D12" },
  { name: "Ungu TKA", primary: "#6D28D9", accent: "#0E7490" },
  { name: "Jingga", primary: "#C2410C", accent: "#1D4ED8" },
];

export default function AdminSettingsPage() {
  const { settings, applyLocal, refresh } = useSettings();
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [logoDraft, setLogoDraft] = useState(settings.logo_url ?? "");

  useEffect(() => {
    setForm(settings);
    setLogoDraft(settings.logo_url ?? "");
  }, [settings]);

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    setUploading(true);

    const extension = file.name.split(".").pop()?.toLowerCase() ?? "png";
    const path = `branding/logo-${Date.now()}.${extension}`;

    const { error } = await supabase.storage
      .from("question-images")
      .upload(path, file, { cacheControl: "3600", upsert: true });

    if (error) {
      setUploading(false);
      toast.error(`Gagal mengunggah logo: ${error.message}`);
      return;
    }

    const { data } = supabase.storage.from("question-images").getPublicUrl(path);
    setForm((previous) => ({ ...previous, logo_url: data.publicUrl }));
    setLogoDraft(data.publicUrl);
    setUploading(false);
    toast.success("Logo diunggah. Klik Simpan untuk menerapkan.");
  }

  async function handleSave() {
    if (!form.app_name.trim()) {
      toast.error("Nama aplikasi wajib diisi.");
      return;
    }
    if (logoDraft.trim() && !isValidUrl(logoDraft.trim())) {
      toast.error("URL logo tidak valid (harus http/https).");
      return;
    }
    if (
      !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(form.primary_color) ||
      !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(form.accent_color)
    ) {
      toast.error("Warna harus dalam format hex, contoh #1E40AF.");
      return;
    }

    setSaving(true);
    const payload = {
      app_name: form.app_name.trim(),
      app_description: form.app_description.trim(),
      logo_url: logoDraft.trim() || null,
      primary_color: form.primary_color,
      accent_color: form.accent_color,
      show_landing: form.show_landing,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase
      .from("app_settings")
      .update(payload)
      .eq("id", 1);

    setSaving(false);

    if (error) {
      toast.error(`Gagal menyimpan pengaturan: ${error.message}`);
      return;
    }

    const next = { ...form, ...payload } as AppSettings;
    applyLocal(next);
    await refresh();
    toast.success("Pengaturan situs diperbarui.");
  }

  function applyPreset(primary: string, accent: string) {
    setForm((previous) => ({
      ...previous,
      primary_color: primary,
      accent_color: accent,
    }));
  }

  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader
        title="Pengaturan situs"
        description="Ubah logo, judul, deskripsi, dan warna tema aplikasi."
        actions={
          <Button size="sm" onClick={() => void handleSave()} disabled={saving}>
            {saving ? <Spinner /> : <Save />} Simpan
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-primary" /> Identitas aplikasi
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field label="Nama aplikasi" htmlFor="app-name">
            <Input
              id="app-name"
              value={form.app_name}
              onChange={(event) => setForm({ ...form, app_name: event.target.value })}
              placeholder="CBT Indonesia"
            />
          </Field>

          <Field
            label="Deskripsi singkat"
            htmlFor="app-description"
            hint="Tampil di halaman login, header, dan meta description."
          >
            <Textarea
              id="app-description"
              value={form.app_description}
              onChange={(event) =>
                setForm({ ...form, app_description: event.target.value })
              }
            />
          </Field>

          <Field
            label="URL logo (direct link)"
            htmlFor="app-logo"
            hint="Boleh tautan eksternal atau unggah file di bawah (maks. 2 MB, JPG/PNG/SVG)."
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="app-logo"
                value={logoDraft}
                onChange={(event) => setLogoDraft(event.target.value)}
                placeholder="https://contoh.com/logo.png"
                className="font-mono text-xs"
              />
              <Button asChild variant="outline" disabled={uploading}>
                <label className="cursor-pointer">
                  {uploading ? <Spinner /> : <Upload />} Unggah
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    className="hidden"
                    onChange={(event) => void handleUpload(event.target.files?.[0])}
                  />
                </label>
              </Button>
            </div>
          </Field>

          {(logoDraft || settings.logo_url) && (
            <div className="flex items-center gap-3 rounded-md border bg-muted/30 p-3">
              <img
                src={logoDraft || (settings.logo_url ?? "")}
                alt="Pratinjau logo"
                className="h-12 w-12 rounded border bg-white object-contain p-1"
              />
              <div className="min-w-0 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">{form.app_name}</p>
                <p className="truncate">{logoDraft || settings.logo_url}</p>
              </div>
              {logoDraft && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto text-destructive"
                  onClick={() => {
                    setLogoDraft("");
                    setForm({ ...form, logo_url: null });
                  }}
                >
                  Hapus logo
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" /> Warna tema
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Warna utama" htmlFor="primary-color">
              <div className="flex items-center gap-2">
                <input
                  id="primary-color-picker"
                  type="color"
                  value={form.primary_color}
                  onChange={(event) =>
                    setForm({ ...form, primary_color: event.target.value.toUpperCase() })
                  }
                  className="h-9 w-12 cursor-pointer rounded border bg-background p-0.5"
                  aria-label="Pilih warna utama"
                />
                <Input
                  id="primary-color"
                  value={form.primary_color}
                  onChange={(event) =>
                    setForm({ ...form, primary_color: event.target.value })
                  }
                  className="font-mono text-xs uppercase"
                />
              </div>
            </Field>

            <Field label="Warna aksen" htmlFor="accent-color">
              <div className="flex items-center gap-2">
                <input
                  id="accent-color-picker"
                  type="color"
                  value={form.accent_color}
                  onChange={(event) =>
                    setForm({ ...form, accent_color: event.target.value.toUpperCase() })
                  }
                  className="h-9 w-12 cursor-pointer rounded border bg-background p-0.5"
                  aria-label="Pilih warna aksen"
                />
                <Input
                  id="accent-color"
                  value={form.accent_color}
                  onChange={(event) =>
                    setForm({ ...form, accent_color: event.target.value })
                  }
                  className="font-mono text-xs uppercase"
                />
              </div>
            </Field>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Preset cepat
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => applyPreset(preset.primary, preset.accent)}
                  className="flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs hover:bg-accent"
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: preset.primary }}
                  />
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: preset.accent }}
                  />
                  {preset.name}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-md border p-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Pratinjau
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" style={{ backgroundColor: form.primary_color }}>
                Tombol utama
              </Button>
              <Button
                size="sm"
                variant="outline"
                style={{
                  borderColor: form.accent_color,
                  color: form.accent_color,
                }}
              >
                Tombol aksen
              </Button>
              <span
                className="rounded-full px-3 py-1 text-xs font-medium text-white"
                style={{ backgroundColor: form.accent_color }}
              >
                Badge
              </span>
              <button
                type="button"
                className="text-xs underline"
                onClick={() =>
                  applyPreset(DEFAULT_SETTINGS.primary_color, DEFAULT_SETTINGS.accent_color)
                }
              >
                Kembalikan warna bawaan
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-medium">Tampilkan halaman pembuka</p>
            <p className="text-xs text-muted-foreground">
              Jika dimatikan, pengunjung langsung diarahkan ke halaman masuk.
            </p>
          </div>
          <Switch
            checked={form.show_landing}
            onCheckedChange={(checked) => setForm({ ...form, show_landing: checked })}
          />
        </CardContent>
      </Card>
    </div>
  );
}
