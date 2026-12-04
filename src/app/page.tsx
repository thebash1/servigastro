import Link from "next/link";
import {
  UtensilsCrossed,
  ChefHat,
  ConciergeBell,
  Calculator,
  ShieldCheck,
  Banknote,
  MailCheck,
  AlertTriangle,
  Check,
  Handshake,
  ArrowRight,
  ArrowUpRight,
  Layers,
} from "lucide-react";
import {
  ALLIANCE_SPONSORSHIP_INFO,
  SUBSCRIPTION_PLANS,
} from "@/features/subscriptions/plans";
import { TERMS_REJECTION_MESSAGE } from "@/features/auth/terms-content";
import { formatCOP } from "@/core/utils/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ServiGastroLogo } from "@/components/brand/ServiGastroLogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface HomePageProps {
  searchParams: Promise<{ termsRejected?: string; reason?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const showTermsRejected = params.termsRejected === "1";
  const rejectionText = params.reason || TERMS_REJECTION_MESSAGE;
  const plans = Object.values(SUBSCRIPTION_PLANS);

  const workspaces = [
    {
      title: "Cliente",
      subtitle: "Carta digital y turnos",
      desc: "Carta con 7 categorías, turnos organizados en vivo y factura POS enviada automáticamente al correo.",
      href: "/menu",
      icon: UtensilsCrossed,
      demo: "cliente@servigastro.co",
    },
    {
      title: "Cocinero (KDS)",
      subtitle: "Cola FIFO de cocina",
      desc: "Recepción ordenada de comandas sin despachar con cambio rápido a preparación y listo.",
      href: "/kitchen",
      icon: ChefHat,
      demo: "cocina@servigastro.co",
    },
    {
      title: "Mesero",
      subtitle: "Despacho a mesa",
      desc: "Alertas de platos terminados en cocina para recoger, llevar a la mesa y marcar entrega.",
      href: "/waiter",
      icon: ConciergeBell,
      demo: "mesero@servigastro.co",
    },
    {
      title: "Caja POS",
      subtitle: "Solo dinero físico",
      desc: "Apertura y arqueo de turno en efectivo, cálculo de cambio y emisión de tirilla POS PDF.",
      href: "/cashier",
      icon: Calculator,
      demo: "caja@servigastro.co",
    },
    {
      title: "Admin / Super Admin",
      subtitle: "Control gerencial",
      desc: "KPIs de ventas y gastos, usuarios, transferencia de titularidad, inventario y suscripciones.",
      href: "/admin",
      icon: ShieldCheck,
      demo: "superadmin@servigastro.co",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-16">
      {/* Mandatory Rejection Banner when user refuses Terms & Conditions */}
      {showTermsRejected && (
        <Alert variant="destructive" className="bg-red-50/90 border-red-200">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Acceso cancelado por Términos y Condiciones</AlertTitle>
          <AlertDescription className="mt-1 space-y-2.5">
            <p className="font-medium text-red-900 text-sm">{rejectionText}</p>
            <p className="text-xs text-red-800/90">
              Para proteger tus datos personales (Ley 1581 de 2012) y operar bajo las
              condiciones de ServiGastro, debes aceptar nuestros términos antes de ingresar o
              registrarte.
            </p>
            <div className="pt-0.5 flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline" className="bg-white border-red-200 text-red-800 hover:bg-red-50">
                <Link href="/terms">Leer Términos y Condiciones</Link>
              </Button>
              <Button asChild size="sm" variant="default">
                <Link href="/register">Intentar registrarme de nuevo</Link>
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Editorial SaaS Hero — Clean White/Zinc Canvas with Official Brand Identity */}
      <section className="border-b border-zinc-200/80 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs text-[#1D4ED8]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#3B86FA]" />
              <span className="font-medium">JKA Devs S.A.S.</span>
              <span className="text-[#93C5FD]">·</span>
              <span>Aguachica, Cesar</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-[-0.03em] leading-[1.12] text-zinc-950">
              Operación gastronómica integrada, del pedido en mesa al{" "}
              <span className="text-[#2563EB]">cierre de caja</span>.
            </h1>

            <p className="text-base text-zinc-600 leading-relaxed max-w-2xl">
              ServiGastro unifica carta digital con 7 categorías, turnos organizados,
              pantallas de cocina y meseros, caja POS exclusiva en efectivo con envío
              automático de facturas PDF y control financiero para restaurantes y bares.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button asChild size="lg" variant="accent">
                <Link href="/menu">
                  Explorar Carta Digital
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="default">
                <Link href="/login">Ingresar por Rol</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/register">Crear cuenta de cliente</Link>
              </Button>
            </div>
          </div>

          <div className="lg:col-span-4 flex justify-start lg:justify-end">
            <div className="w-full max-w-xs rounded-lg border border-zinc-200/90 bg-white p-8 flex flex-col items-center justify-center text-center gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <ServiGastroLogo variant="stacked" size="lg" />
              <p className="text-xs text-zinc-500 border-t border-zinc-100 pt-3 w-full">
                Plataforma SaaS para restaurantes y bares
              </p>
            </div>
          </div>
        </div>

        {/* Quiet 3-Column Operational Pillars */}
        <div className="mt-10 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-zinc-200/80 rounded-lg border border-zinc-200/90 bg-white">
          <div className="p-4 sm:p-5 flex items-start gap-3">
            <Banknote className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-zinc-900">
                Cobro exclusivo en dinero físico
              </p>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Control de caja y cálculo automático de cambio en efectivo, sin pasarelas
                ni transferencias en línea.
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex items-start gap-3">
            <MailCheck className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-zinc-900">
                Factura POS PDF automática al correo
              </p>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Cada pedido genera comprobante POS descargable y enviado al correo
                registrado del comensal.
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex items-start gap-3">
            <Layers className="h-4 w-4 text-zinc-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-zinc-900">
                Arquitectura SaaS lista para escalar
              </p>
              <p className="text-xs text-zinc-500 leading-relaxed">
                Next.js, Medusa.js Adapter, Supabase/PostgreSQL multi-tenant, caché Redis y
                Docker Compose.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Role Workspaces Grid */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Espacios de trabajo
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950">
              Cinco roles coordinados en tiempo real
            </h2>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-950 transition-colors"
          >
            Ver credenciales de demostración
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {workspaces.map((role) => {
            const Icon = role.icon;
            return (
              <Link
                key={role.title}
                href={role.href}
                className="group flex flex-col justify-between rounded-lg border border-zinc-200/90 bg-white p-4 transition-colors hover:border-[#3B86FA]/60"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200/90 bg-zinc-50 text-zinc-700 group-hover:bg-[#2563EB] group-hover:text-white group-hover:border-[#2563EB] transition-colors">
                      <Icon className="h-4 w-4" />
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-zinc-300 group-hover:text-[#2563EB] transition-colors" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-950">{role.title}</h3>
                    <p className="text-[11px] font-medium text-zinc-400 mt-0.5">
                      {role.subtitle}
                    </p>
                  </div>
                  <p className="text-xs text-zinc-600 leading-relaxed">{role.desc}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100">
                  <p className="text-[11px] font-mono text-zinc-400 truncate">
                    {role.demo}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Subscription Models Section */}
      <section className="space-y-5">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Modelo comercial
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950">
            Suscripciones diseñadas para restaurantes en crecimiento
          </h2>
          <p className="text-sm text-zinc-500">
            Precios mensuales en pesos colombianos (COP, sin IVA) · Freemium, B2B y Alianzas.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {plans.map((plan) => {
            const highlighted = plan.id === "pro";
            return (
              <Card
                key={plan.id}
                className={
                  highlighted
                    ? "border-[#2563EB] ring-1 ring-[#3B86FA]/25 flex flex-col justify-between"
                    : "flex flex-col justify-between"
                }
              >
                <CardHeader className="pb-4 border-b border-zinc-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      {plan.model}
                    </span>
                    {plan.badge && (
                      <Badge variant={highlighted ? "default" : "secondary"}>
                        {plan.badge}
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-base pt-1">{plan.name}</CardTitle>
                  <div className="pt-2 flex items-baseline gap-1">
                    <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
                      {formatCOP(plan.monthlyPriceCop)}
                    </span>
                    <span className="text-xs text-zinc-500">/ mes</span>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 flex-1">
                  <ul className="space-y-2 text-xs text-zinc-600">
                    {plan.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{h}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* 3rd Income Model: Provider Sponsorship / Alliances — Clean Architectural Row */}
        <div className="rounded-lg border border-zinc-200/90 bg-white p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700">
              <Handshake className="h-4 w-4" />
            </span>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-zinc-950">
                  {ALLIANCE_SPONSORSHIP_INFO.model}
                </h3>
                <Badge variant="outline" className="font-mono tabular-nums">
                  {formatCOP(ALLIANCE_SPONSORSHIP_INFO.annualPriceCop)} / año
                </Badge>
              </div>
              <p className="text-xs text-zinc-500 leading-relaxed">
                {ALLIANCE_SPONSORSHIP_INFO.benefit} Dirigido a:{" "}
                <span className="text-zinc-700 font-medium">
                  {ALLIANCE_SPONSORSHIP_INFO.payer}
                </span>
                .
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link href="/admin">
              Gestionar Alianzas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
