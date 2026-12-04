import { Link, useSearchParams } from "react-router-dom";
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
  Wrench,
  Sparkles,
} from "lucide-react";
import {
  ALLIANCE_SPONSORSHIP_INFO,
  COMMERCIAL_LICENSE,
  TERMS_REJECTION_MESSAGE,
  formatCOP,
  formatUSD,
} from "@servigastro/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ServiGastroLogo } from "@/components/brand/ServiGastroLogo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const WORKSPACES = [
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
    subtitle: "Cola FIFO en tiempo real",
    desc: "Recepción ordenada de comandas vía WebSockets con cambio rápido a preparación y listo.",
    href: "/kitchen",
    icon: ChefHat,
    demo: "cocina@servigastro.co",
  },
  {
    title: "Mesero",
    subtitle: "Despacho a mesa",
    desc: "Alertas instantáneas de platos terminados en cocina para recoger, llevar a la mesa y marcar entrega.",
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
    desc: "KPIs de ventas y gastos, usuarios, transferencia de titularidad, inventario y sucursales.",
    href: "/admin",
    icon: ShieldCheck,
    demo: "superadmin@servigastro.co",
  },
];

export function HomePage() {
  const [searchParams] = useSearchParams();
  const showTermsRejected = searchParams.get("termsRejected") === "1";
  const rejectionText =
    searchParams.get("reason") || TERMS_REJECTION_MESSAGE;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-16">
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
              <Button
                asChild
                size="sm"
                variant="outline"
                className="bg-white border-red-200 text-red-800 hover:bg-red-50"
              >
                <Link to="/terms">Leer Términos y Condiciones</Link>
              </Button>
              <Button asChild size="sm" variant="default">
                <Link to="/register">Intentar registrarme de nuevo</Link>
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Editorial Hero */}
      <section className="border-b border-zinc-200/80 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-xs text-[#1D4ED8]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#3B86FA]" />
              <span className="font-medium">{COMMERCIAL_LICENSE.companyName}</span>
              <span className="text-[#93C5FD]">·</span>
              <span>Arquitectura desacoplada NestJS + Vite/React</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-[-0.03em] leading-[1.12] text-zinc-950">
              Operación gastronómica integrada, del pedido en mesa al{" "}
              <span className="text-[#2563EB]">cierre de caja</span>.
            </h1>

            <p className="text-base text-zinc-600 leading-relaxed max-w-2xl">
              ServiGastro unifica carta digital con 7 categorías, turnos organizados en vivo,
              pantallas de cocina y meseros por WebSockets, caja POS exclusiva en efectivo
              con envío automático de facturas PDF y control financiero para restaurantes y
              bares.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button asChild size="lg" variant="accent">
                <Link to="/menu">
                  Explorar Carta Digital
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="default">
                <Link to="/login">Ingresar por Rol</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/register">Crear cuenta de cliente</Link>
              </Button>
            </div>
          </div>

          <div className="lg:col-span-4 flex justify-start lg:justify-end">
            <div className="w-full max-w-xs rounded-lg border border-zinc-200/90 bg-white p-8 flex flex-col items-center justify-center text-center gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <ServiGastroLogo variant="stacked" size="lg" />
              <p className="text-xs text-zinc-500 border-t border-zinc-100 pt-3 w-full">
                Desarrollado por {COMMERCIAL_LICENSE.companyName}
              </p>
            </div>
          </div>
        </div>

        {/* 3-Column Operational Pillars */}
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
                Arquitectura desacoplada para producción
              </p>
              <p className="text-xs text-zinc-500 leading-relaxed">
                API NestJS sobre Express + Socket.IO, Frontend Vite/React con shadcn/ui,
                Supabase PostgreSQL, caché Redis y Docker.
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
            to="/login"
            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-950 transition-colors"
          >
            Ver credenciales de demostración
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {WORKSPACES.map((role) => {
            const Icon = role.icon;
            return (
              <Link
                key={role.title}
                to={role.href}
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
                    <h3 className="text-sm font-semibold text-zinc-950">
                      {role.title}
                    </h3>
                    <p className="text-[11px] font-medium text-zinc-400 mt-0.5">
                      {role.subtitle}
                    </p>
                  </div>
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {role.desc}
                  </p>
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

      {/* Commercial Model: One-Time $1,000 USD License + Maintenance + Custom Features */}
      <section className="space-y-5">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Modelo comercial · {COMMERCIAL_LICENSE.companyName}
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950">
            Licencia completa de pago único, sin suscripciones mensuales
          </h2>
          <p className="text-sm text-zinc-500">
            Adquiere ServiGastro con todas las funciones desbloqueadas, más mantenimiento y
            funcionalidades a medida bajo cotización.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Primary $1,000 USD One-Time Card */}
          <Card className="lg:col-span-7 border-[#2563EB] ring-1 ring-[#3B86FA]/25 flex flex-col justify-between">
            <CardHeader className="pb-4 border-b border-zinc-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge variant="default">{COMMERCIAL_LICENSE.billingType}</Badge>
                <Badge variant="outline" className="font-mono">
                  Todos los módulos incluidos
                </Badge>
              </div>
              <CardTitle className="text-lg pt-2">
                {COMMERCIAL_LICENSE.name}
              </CardTitle>
              <div className="pt-2 flex items-baseline gap-2">
                <span className="text-3xl font-semibold tracking-tight tabular-nums text-zinc-950">
                  {formatUSD(COMMERCIAL_LICENSE.oneTimePriceUsd)}
                </span>
                <span className="text-xs text-zinc-500">
                  pago único · sin cuotas mensuales
                </span>
              </div>
            </CardHeader>
            <CardContent className="pt-5 space-y-4">
              <ul className="space-y-2.5 text-xs text-zinc-600">
                {COMMERCIAL_LICENSE.includedHighlights.map((highlight) => (
                  <li key={highlight} className="flex items-start gap-2">
                    <Check className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{highlight}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 flex flex-wrap gap-2">
                <Button asChild size="sm" variant="accent">
                  <Link to="/login">
                    Probar Demo Completa
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link to="/terms">Ver condiciones de licencia</Link>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Maintenance & Custom Feature Add-Ons */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <Card className="flex-1">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2 text-zinc-900">
                  <Wrench className="h-4 w-4 text-[#2563EB]" />
                  <CardTitle className="text-sm font-semibold">
                    {COMMERCIAL_LICENSE.maintenancePolicy.title}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-xs text-zinc-600 leading-relaxed">
                  {COMMERCIAL_LICENSE.maintenancePolicy.description}
                </p>
                <Badge variant="secondary" className="text-[11px] font-medium">
                  {COMMERCIAL_LICENSE.maintenancePolicy.pricingModel}
                </Badge>
              </CardContent>
            </Card>

            <Card className="flex-1">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2 text-zinc-900">
                  <Sparkles className="h-4 w-4 text-[#2563EB]" />
                  <CardTitle className="text-sm font-semibold">
                    {COMMERCIAL_LICENSE.customFeaturesPolicy.title}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-xs text-zinc-600 leading-relaxed">
                  {COMMERCIAL_LICENSE.customFeaturesPolicy.description}
                </p>
                <Badge variant="secondary" className="text-[11px] font-medium">
                  {COMMERCIAL_LICENSE.customFeaturesPolicy.pricingModel}
                </Badge>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Provider Alliances Row */}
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
            <Link to="/admin">
              Gestionar Alianzas
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
