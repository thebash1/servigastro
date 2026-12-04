"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  BookOpen,
  ChefHat,
  ConciergeBell,
  Calculator,
  ShieldCheck,
  FileText,
  Menu,
  X,
  LogOut,
  LogIn,
  UserPlus,
  Banknote,
  Building2,
} from "lucide-react";
import type { UserRole } from "@/core/db/types";
import { ROLE_LABELS } from "@/core/utils/format";
import { useAuth } from "@/features/auth/AuthContext";
import { ServiGastroLogo } from "@/components/brand/ServiGastroLogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  allowedRoles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Inicio",
    icon: Home,
  },
  {
    href: "/menu",
    label: "Carta Digital",
    icon: BookOpen,
  },
  {
    href: "/kitchen",
    label: "Cocina",
    icon: ChefHat,
    allowedRoles: ["cook", "admin", "super_admin"],
  },
  {
    href: "/waiter",
    label: "Meseros",
    icon: ConciergeBell,
    allowedRoles: ["waiter", "admin", "super_admin"],
  },
  {
    href: "/cashier",
    label: "Caja POS",
    icon: Calculator,
    allowedRoles: ["cashier", "admin", "super_admin"],
  },
  {
    href: "/admin",
    label: "Panel Admin",
    icon: ShieldCheck,
    allowedRoles: ["admin", "super_admin"],
  },
  {
    href: "/terms",
    label: "Términos",
    icon: FileText,
  },
];

function canViewNavItem(item: NavItem, role: UserRole | undefined): boolean {
  if (!item.allowedRoles) return true;
  if (!role) return false;
  return item.allowedRoles.includes(role);
}

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getRoleBadgeVariant(
  role: UserRole
): "default" | "secondary" | "success" | "warning" | "outline" {
  switch (role) {
    case "super_admin":
    case "admin":
      return "default";
    case "cashier":
      return "success";
    case "cook":
    case "waiter":
      return "warning";
    default:
      return "secondary";
  }
}

export interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, tenant, loading, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);

  const visibleNavItems = React.useMemo(
    () => NAV_ITEMS.filter((item) => canViewNavItem(item, user?.role)),
    [user?.role]
  );

  React.useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setMobileMenuOpen(false);
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#fafafa] text-zinc-950">
      {/* Crisp 56px Vercel/Linear-style Navigation Bar */}
      <header className="sticky top-0 z-40 w-full border-b border-zinc-200/90 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* Official ServiGastro Logo + Tenant Context */}
          <div className="flex items-center gap-5 min-w-0">
            <Link
              href="/"
              className="flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B86FA]/30 rounded-md"
            >
              <ServiGastroLogo variant="horizontal" size="md" />
              <span className="hidden sm:inline-block h-3.5 w-px bg-zinc-200" />
              <span className="hidden sm:inline-block text-xs text-zinc-500 truncate max-w-[165px]">
                {tenant?.name ?? "JKA Devs S.A.S."}
              </span>
            </Link>

            {/* Desktop Navigation */}
            <nav
              aria-label="Navegación principal"
              className="hidden lg:flex items-center gap-0.5"
            >
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                      active
                        ? "bg-[#EFF6FF] text-[#1D4ED8]"
                        : "text-zinc-500 hover:bg-zinc-100/70 hover:text-zinc-900"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        active ? "text-[#2563EB]" : "text-zinc-400"
                      )}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right side: Auth Controls + Mobile Hamburger */}
          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-2">
              {loading ? (
                <div
                  aria-hidden="true"
                  className="h-8 w-32 animate-pulse rounded-md bg-zinc-100"
                />
              ) : user ? (
                <>
                  <div className="flex items-center gap-2.5 rounded-md border border-zinc-200/90 bg-zinc-50/70 px-2.5 py-1">
                    <div className="flex flex-col text-right leading-tight max-w-[130px]">
                      <span className="text-xs font-medium text-zinc-900 truncate">
                        {user.name}
                      </span>
                      <span className="text-[10px] text-zinc-500 truncate">
                        {user.email}
                      </span>
                    </div>
                    <Badge variant={getRoleBadgeVariant(user.role)}>
                      {ROLE_LABELS[user.role]}
                    </Badge>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    aria-label="Cerrar sesión"
                    className="text-zinc-500 hover:text-zinc-950"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{loggingOut ? "Saliendo..." : "Salir"}</span>
                  </Button>
                </>
              ) : (
                <>
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/login">
                      <span>Iniciar sesión</span>
                    </Link>
                  </Button>
                  <Button asChild variant="default" size="sm">
                    <Link href="/register">
                      <span>Crear cuenta</span>
                    </Link>
                  </Button>
                </>
              )}
            </div>

            {/* Mobile & Tablet Hamburger Trigger */}
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="lg:hidden h-8 w-8"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </header>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú de navegación móvil"
          id="mobile-navigation-drawer"
        >
          <div
            className="fixed inset-0 bg-zinc-950/40 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 flex w-full max-w-xs flex-col bg-white shadow-xl border-l border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-200 px-4 h-14">
              <ServiGastroLogo variant="horizontal" size="sm" />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Cerrar menú"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* User Summary inside Drawer */}
            <div className="border-b border-zinc-100 bg-zinc-50/70 px-4 py-3.5">
              {loading ? (
                <div className="h-10 animate-pulse rounded-md bg-zinc-200/70" />
              ) : user ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-zinc-950 truncate">
                      {user.name}
                    </span>
                    <Badge variant={getRoleBadgeVariant(user.role)}>
                      {ROLE_LABELS[user.role]}
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-500 truncate">{user.email}</p>
                  {tenant && (
                    <div className="flex items-center gap-1.5 text-xs text-zinc-600 pt-0.5">
                      <Building2 className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                      <span className="truncate">{tenant.name}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-zinc-500">
                    Inicia sesión o regístrate para ordenar desde la carta digital.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <Button asChild variant="outline" size="sm" className="w-full">
                      <Link href="/login">
                        <LogIn className="h-3.5 w-3.5" />
                        <span>Ingresar</span>
                      </Link>
                    </Button>
                    <Button asChild variant="default" size="sm" className="w-full">
                      <Link href="/register">
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Registro</span>
                      </Link>
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Navigation Links */}
            <nav
              aria-label="Navegación móvil"
              className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5"
            >
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            {/* Drawer Footer */}
            <div className="border-t border-zinc-200 p-4 space-y-3">
              {user && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}</span>
                </Button>
              )}
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
                <Banknote className="h-3.5 w-3.5 text-zinc-400" />
                <span>Pagos únicamente en efectivo (COP)</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 w-full">{children}</main>

      {/* Quiet Editorial Footer */}
      <footer className="mt-auto border-t border-zinc-200/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-5 text-center sm:flex-row sm:text-left sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 text-xs text-zinc-500">
            <ServiGastroLogo variant="horizontal" size="sm" />
            <span className="hidden sm:inline text-zinc-300">·</span>
            <span>JKA Devs S.A.S. · Aguachica, Cesar</span>
            <span className="hidden sm:inline text-zinc-300">·</span>
            <span className="inline-flex items-center justify-center sm:justify-start gap-1">
              <Banknote className="h-3.5 w-3.5 text-zinc-400" />
              Pagos en efectivo en caja (COP)
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs text-zinc-500">
            <Link
              href="/menu"
              className="transition-colors hover:text-zinc-950"
            >
              Carta Digital
            </Link>
            <Link
              href="/terms"
              className="transition-colors hover:text-zinc-950"
            >
              Términos y Condiciones
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
