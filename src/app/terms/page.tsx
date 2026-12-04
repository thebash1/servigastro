import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import {
  TERMS_METADATA,
  TERMS_SECTIONS,
  TERMS_VERSION,
} from "@/features/auth/terms-content";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ServiGastroLogo } from "@/components/brand/ServiGastroLogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href="/">
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al inicio
          </Link>
        </Button>
        <Badge variant="outline" className="font-mono">
          Versión {TERMS_VERSION}
        </Badge>
      </div>

      <Card>
        <CardHeader className="border-b border-zinc-100 pb-5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <ServiGastroLogo variant="horizontal" size="sm" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Contrato Legal SaaS · Colombia
            </span>
          </div>
          <CardTitle className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950">
            Términos, Condiciones y Licencia de Uso — ServiGastro
          </CardTitle>
          <CardDescription>
            Titular: <strong className="text-zinc-800">{TERMS_METADATA.companyName}</strong> ·
            Domicilio: {TERMS_METADATA.city} · Vigencia: {TERMS_METADATA.effectiveDate}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 sm:p-8 space-y-6">
          {TERMS_SECTIONS.map((section) => (
            <section
              key={section.id}
              className="space-y-2.5 border-b border-zinc-100 pb-6 last:border-b-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-950">
                  {section.number}. {section.title}
                </h2>
                <Badge variant="secondary" className="font-normal text-[11px]">
                  {section.legalBasis}
                </Badge>
              </div>
              {section.paragraphs.map((paragraph, idx) => (
                <p
                  key={idx}
                  className="text-sm leading-relaxed text-zinc-600"
                >
                  {paragraph}
                </p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="list-disc pl-5 space-y-1.5 text-sm text-zinc-600 pt-1">
                  {section.bullets.map((bullet, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {bullet}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <div className="rounded-lg border border-zinc-200 bg-zinc-50/80 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
              <p className="text-xs text-zinc-600 leading-relaxed">
                La aceptación de este contrato es obligatoria para iniciar sesión o
                registrarse en ServiGastro.
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <Button asChild size="sm" variant="outline">
                <Link href="/login">Ir a Login</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/register">Ir a Registro</Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
