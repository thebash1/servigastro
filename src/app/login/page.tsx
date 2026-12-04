"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogIn, Loader2 } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { TermsAcceptanceBox } from "@/features/auth/TermsAcceptanceBox";
import { TERMS_REJECTION_MESSAGE } from "@/features/auth/terms-content";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ServiGastroLogo } from "@/components/brand/ServiGastroLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

const DEMO_ACCOUNTS = [
  { label: "Super Admin", email: "superadmin@servigastro.co", route: "/admin" },
  { label: "Admin", email: "admin@servigastro.co", route: "/admin" },
  { label: "Caja POS", email: "caja@servigastro.co", route: "/cashier" },
  { label: "Cocinero", email: "cocina@servigastro.co", route: "/kitchen" },
  { label: "Mesero", email: "mesero@servigastro.co", route: "/waiter" },
  { label: "Cliente", email: "cliente@servigastro.co", route: "/menu" },
];

export default function LoginPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [email, setEmail] = React.useState("cliente@servigastro.co");
  const [password, setPassword] = React.useState("123456");
  const [acceptedTerms, setAcceptedTerms] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const redirectByRole = (role: string) => {
    switch (role) {
      case "super_admin":
      case "admin":
        return "/admin";
      case "cashier":
        return "/cashier";
      case "cook":
        return "/kitchen";
      case "waiter":
        return "/waiter";
      default:
        return "/menu";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!acceptedTerms) {
      router.replace(
        `/?termsRejected=1&reason=${encodeURIComponent(TERMS_REJECTION_MESSAGE)}`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, acceptedTerms: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo iniciar sesión");
        return;
      }
      await refresh();
      router.push(redirectByRole(data.user.role));
      router.refresh();
    } catch {
      setError("Error de conexión al iniciar sesión");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-14">
      <Card>
        <CardHeader className="space-y-2 border-b border-zinc-100 pb-4">
          <div className="flex items-center justify-between">
            <ServiGastroLogo variant="horizontal" size="md" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Acceso RBAC
            </span>
          </div>
          <CardTitle className="text-xl font-semibold tracking-[-0.02em] text-zinc-950">
            Iniciar sesión
          </CardTitle>
          <CardDescription>
            Ingresa con tu cuenta de cliente, mesero, cocinero, caja o administrador.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5 space-y-5">
          {/* Quiet Demo Role Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span className="font-medium text-zinc-700">Cuentas de demostración</span>
              <span className="font-mono text-zinc-400">clave: 123456</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => {
                const selected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("123456");
                      setError(null);
                    }}
                    className={
                      selected
                        ? "rounded-md border border-[#2563EB] bg-[#2563EB] px-2.5 py-1 text-xs font-medium text-white transition-colors cursor-pointer"
                        : "rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 hover:border-[#3B86FA]/60 hover:text-zinc-950 transition-colors cursor-pointer"
                    }
                  >
                    {acc.label}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="usuario@servigastro.co"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">Contraseña</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            <TermsAcceptanceBox
              accepted={acceptedTerms}
              onAcceptedChange={setAcceptedTerms}
            />

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              {submitting ? "Ingresando..." : "Aceptar términos e ingresar"}
            </Button>
          </form>

          <p className="text-center text-xs text-zinc-500 pt-1">
            ¿Eres cliente nuevo?{" "}
            <Link
              href="/register"
              className="font-medium text-zinc-950 underline underline-offset-2 hover:text-zinc-700"
            >
              Crea tu cuenta aquí
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
