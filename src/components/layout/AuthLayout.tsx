import { GraduationCap } from "lucide-react";

import { useSettings } from "@/lib/settings";
import { APP_VERSION } from "@/lib/types";

export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const { settings } = useSettings();

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center text-center">
            {settings.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings.app_name}
                className="mb-3 h-14 w-14 rounded-xl border bg-white object-contain p-1"
              />
            ) : (
              <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <GraduationCap className="h-7 w-7" />
              </span>
            )}
            <h1 className="text-xl font-semibold">{settings.app_name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {settings.app_description}
            </p>
          </div>

          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <h2 className="text-lg font-semibold">{title}</h2>
            {description && (
              <p className="mt-1 text-sm text-muted-foreground">{description}</p>
            )}
            <div className="mt-5">{children}</div>
          </div>

          {footer && (
            <div className="mt-4 text-center text-sm text-muted-foreground">
              {footer}
            </div>
          )}

          <p className="mt-6 text-center text-[11px] text-muted-foreground">
            Versi {APP_VERSION}
          </p>
        </div>
      </div>
    </div>
  );
}
