import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
} from "@/lib/types";
import { hexToHsl, readableForeground } from "@/lib/utils";

interface SettingsContextValue {
  settings: AppSettings;
  loading: boolean;
  refresh: () => Promise<void>;
  applyLocal: (settings: AppSettings) => void;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  loading: false,
  refresh: async () => {},
  applyLocal: () => {},
});

function applyTheme(settings: AppSettings) {
  const root = document.documentElement;
  const primary = settings.primary_color || DEFAULT_SETTINGS.primary_color;
  const accent = settings.accent_color || DEFAULT_SETTINGS.accent_color;

  root.style.setProperty("--primary", hexToHsl(primary));
  root.style.setProperty("--primary-foreground", readableForeground(primary));
  root.style.setProperty("--ring", hexToHsl(primary));
  root.style.setProperty("--primary-soft", hexToHsl(primary).replace(/(\S+%)$/, "96%"));
  root.style.setProperty("--accent", hexToHsl(accent));
  root.style.setProperty("--accent-foreground", readableForeground(accent));

  document.title = settings.app_name || DEFAULT_SETTINGS.app_name;

  let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "description";
    document.head.appendChild(meta);
  }
  meta.content = settings.app_description;

  const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (favicon && settings.logo_url) favicon.href = settings.logo_url;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(isSupabaseConfigured);

  const applyLocal = useCallback((next: AppSettings) => {
    setSettings(next);
    applyTheme(next);
  }, []);

  const refresh = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from("app_settings")
      .select(
        "app_name, app_description, logo_url, primary_color, accent_color, show_landing, updated_at",
      )
      .eq("id", 1)
      .maybeSingle();

    if (!error && data) {
      const merged = { ...DEFAULT_SETTINGS, ...data } as AppSettings;
      setSettings(merged);
      applyTheme(merged);
    } else {
      applyTheme(DEFAULT_SETTINGS);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ settings, loading, refresh, applyLocal }),
    [settings, loading, refresh, applyLocal],
  );

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
