import {
  BarChart3,
  BookOpenCheck,
  ClipboardList,
  GraduationCap,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Ticket,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/settings";
import { APP_VERSION } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

const participantNav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/history", label: "Riwayat Nilai", icon: History },
  { to: "/claim-code", label: "Klaim Kode", icon: Ticket },
];

const adminNav = [
  { to: "/admin", label: "Ringkasan", icon: BarChart3, end: true },
  { to: "/admin/classes", label: "Kelas & Pengguna", icon: Users },
  { to: "/admin/packages", label: "Paket Soal", icon: BookOpenCheck },
  { to: "/admin/assignments", label: "Penugasan", icon: ClipboardList },
  { to: "/admin/results", label: "Hasil Ujian", icon: GraduationCap },
  { to: "/admin/settings", label: "Pengaturan Situs", icon: Settings },
];

function NavItem({
  to,
  label,
  icon: Icon,
  end,
  onClick,
}: {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  onClick?: () => void;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          isActive
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )
      }
    >
      <Icon className="h-4 w-4" />
      {label}
    </NavLink>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  const { settings } = useSettings();
  return (
    <div className="flex items-center gap-2.5">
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
      {!compact && (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight">
            {settings.app_name}
          </p>
          <p className="text-[11px] text-muted-foreground">Versi {APP_VERSION}</p>
        </div>
      )}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, isAdmin, signOut } = useAuth();
  const { settings } = useSettings();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  async function handleSignOut() {
    await signOut();
    navigate("/login", { replace: true });
  }

  const close = () => setOpen(false);

  return (
    <div className="min-h-screen bg-muted/30 lg:grid lg:grid-cols-[260px_1fr]">
      {/* Sidebar desktop */}
      <aside className="hidden border-r bg-background lg:flex lg:h-screen lg:flex-col lg:sticky lg:top-0">
        <div className="border-b px-4 py-4">
          <Brand />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Peserta
          </p>
          {participantNav.map((item) => (
            <NavItem key={item.to} {...item} />
          ))}

          {isAdmin && (
            <>
              <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Admin
              </p>
              {adminNav.map((item) => (
                <NavItem key={item.to} {...item} />
              ))}
            </>
          )}
        </nav>
        <div className="border-t px-3 py-3">
          <div className="mb-2 flex items-center gap-2 rounded-md bg-muted/60 px-2 py-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
              {initials(profile?.full_name ?? profile?.email ?? "U")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">
                {profile?.full_name ?? "Pengguna"}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {profile?.email}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={handleSignOut}
          >
            <LogOut /> Keluar
          </Button>
        </div>
      </aside>

      {/* Sidebar mobile */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-950/50"
            onClick={close}
            aria-hidden
          />
          <aside className="absolute left-0 top-0 flex h-full w-72 flex-col border-r bg-background">
            <div className="flex items-center justify-between border-b px-4 py-4">
              <Brand />
              <Button variant="ghost" size="icon" onClick={close}>
                <X />
              </Button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {participantNav.map((item) => (
                <NavItem key={item.to} {...item} onClick={close} />
              ))}
              {isAdmin && (
                <>
                  <p className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Admin
                  </p>
                  {adminNav.map((item) => (
                    <NavItem key={item.to} {...item} onClick={close} />
                  ))}
                </>
              )}
            </nav>
            <div className="border-t p-3">
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={handleSignOut}
              >
                <LogOut /> Keluar
              </Button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur lg:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Buka menu"
          >
            <Menu />
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{settings.app_name}</p>
            <p className="hidden truncate text-xs text-muted-foreground sm:block">
              {settings.app_description}
            </p>
          </div>
          {profile && (
            <Badge variant={isAdmin ? "default" : "secondary"}>
              {isAdmin ? "Admin" : "Peserta"}
            </Badge>
          )}
        </header>
        <main className="flex-1 px-4 py-6 lg:px-6">{children}</main>
        <footer className="border-t px-4 py-3 text-center text-[11px] text-muted-foreground lg:px-6">
          {settings.app_name} v{APP_VERSION} · CBT CPNS, PPPK, UTBK-SNBT &amp; TKA
        </footer>
      </div>
    </div>
  );
}
