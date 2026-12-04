"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserPlus, Loader2 } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { TermsAcceptanceBox } from "@/features/auth/TermsAcceptanceBox";
import { TERMS_REJECTION_MESSAGE } from "@/features/auth/terms-content";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ServiGastroLogo } from "@/components/brand/ServiGastroLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function RegisterPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [acceptedTerms, setAcceptedTerms] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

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
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          password,
          acceptedTerms: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo completar el registro");
        return;
      }
      await refresh();
      router.push("/menu");
      router.refresh();
    } catch {
      setError("Error de conexión al registrar cuenta");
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
              Registro
            </span>
          </div>
          <CardTitle className="text-xl font-semibold tracking-[-0.02em] text-zinc-950">
            Crear cuenta
          </CardTitle>
          <CardDescription>
            Ordena desde la carta digital, consulta tu turno organizado y recibe cada
            factura POS directamente en tu correo electrónico.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reg-name">Nombre completo</Label>
              <Input
                id="reg-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Laura Camila Gómez"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="reg-email">Correo electrónico</Label>
                <Input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tucorreo@ejemplo.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-phone">Celular (opcional)</Label>
                <Input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="315 000 0000"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reg-password">Contraseña (mín. 6 caracteres)</Label>
              <Input
                id="reg-password"
                type="password"
                minLength={6}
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
                <UserPlus className="h-4 w-4" />
              )}
              {submitting ? "Creando cuenta..." : "Aceptar términos y registrarme"}
            </Button>
          </form>

          <p className="text-center text-xs text-zinc-500 pt-1">
            ¿Ya tienes una cuenta?{" "}
            <Link
              href="/login"
              className="font-medium text-zinc-950 underline underline-offset-2 hover:text-zinc-700"
            >
              Iniciar sesión
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
