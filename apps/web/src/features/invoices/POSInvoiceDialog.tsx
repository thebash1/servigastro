import * as React from "react";
import { Download, Mail, CheckCircle2, Receipt, Banknote, Loader2 } from "lucide-react";
import type { Invoice } from "@servigastro/shared";
import { formatCOP, formatDateTimeCO } from "@servigastro/shared";
import { apiFetch, apiUrl } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface POSInvoiceDialogProps {
  invoice: Invoice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantName?: string;
}

export function POSInvoiceDialog({
  invoice,
  open,
  onOpenChange,
  restaurantName = "Brasa & Sazón Resto-Bar",
}: POSInvoiceDialogProps) {
  const [shareEmail, setShareEmail] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "err"; msg: string } | null>(null);

  React.useEffect(() => {
    if (invoice) {
      setShareEmail(invoice.customerEmail);
      setFeedback(null);
    }
  }, [invoice]);

  if (!invoice) return null;

  const handleShareEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shareEmail.trim()) return;
    setSending(true);
    setFeedback(null);
    try {
      const res = await apiFetch(`/api/invoices/${invoice.id}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: shareEmail.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", msg: data.error || "No se pudo compartir la factura" });
      } else {
        setFeedback({ type: "ok", msg: data.message });
      }
    } catch {
      setFeedback({ type: "err", msg: "Error de conexión al enviar correo" });
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-zinc-500" />
            <span>Factura POS</span>
            <span className="font-mono text-zinc-500 font-normal">
              {invoice.invoiceNumber}
            </span>
          </DialogTitle>
          <DialogDescription>
            Documento equivalente POS emitido para pago exclusivo en dinero físico.
          </DialogDescription>
        </DialogHeader>

        {/* Crisp Monospace Thermal POS Receipt */}
        <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 font-mono text-xs text-zinc-800 space-y-3">
          <div className="text-center border-b border-dashed border-zinc-300 pb-2.5 space-y-0.5">
            <p className="font-semibold text-[13px] text-zinc-950 uppercase tracking-tight">
              {restaurantName}
            </p>
            <p className="text-[11px] text-zinc-600">NIT: 901.845.231-7 · Aguachica, Cesar</p>
            <p className="text-[10px] text-zinc-400">Res. DIAN 18764068912345</p>
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span>
              Factura: <strong className="text-zinc-950">{invoice.invoiceNumber}</strong>
            </span>
            <span className="tabular-nums">
              Turno: <strong className="text-zinc-950">#{invoice.turnNumber}</strong>
            </span>
          </div>

          <div className="text-[11px] text-zinc-500 space-y-0.5">
            <p>Fecha: {formatDateTimeCO(invoice.createdAt)}</p>
            <p>Cliente: {invoice.customerName}</p>
            <p className="truncate">Correo: {invoice.customerEmail}</p>
          </div>

          <div className="border-y border-dashed border-zinc-300 py-2.5 space-y-1.5">
            {invoice.items.map((item, idx) => (
              <div
                key={`${item.productId}-${idx}`}
                className="flex justify-between gap-3 text-[11px]"
              >
                <span className="truncate text-zinc-700">
                  {item.quantity}x {item.productName}
                </span>
                <span className="shrink-0 font-medium tabular-nums text-zinc-950">
                  {formatCOP(item.subtotal)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1 text-[11px] tabular-nums">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span>{formatCOP(invoice.subtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>Impoconsumo (8%)</span>
              <span>{formatCOP(invoice.tax)}</span>
            </div>
            {invoice.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Descuento</span>
                <span>- {formatCOP(invoice.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-semibold text-zinc-950 pt-1.5 border-t border-zinc-200">
              <span>TOTAL</span>
              <span>{formatCOP(invoice.total)}</span>
            </div>
          </div>

          <div className="rounded-md border border-zinc-200 bg-white p-2.5 text-[11px] text-zinc-700 space-y-1 tabular-nums">
            <div className="flex items-center justify-between font-medium text-zinc-900">
              <span className="flex items-center gap-1.5">
                <Banknote className="h-3.5 w-3.5 text-zinc-500" />
                EFECTIVO FÍSICO
              </span>
              <Badge variant="success">
                {invoice.dianStatus === "accepted" ? "Pagada" : "Emitida"}
              </Badge>
            </div>
            <div className="flex justify-between text-zinc-500">
              <span>Recibido</span>
              <span className="text-zinc-900">{formatCOP(invoice.cashReceived)}</span>
            </div>
            <div className="flex justify-between text-zinc-500">
              <span>Cambio</span>
              <span className="text-zinc-900">{formatCOP(invoice.cashChange)}</span>
            </div>
          </div>

          <p className="text-center text-[10px] text-zinc-400 break-all">
            CUFE: {invoice.cufeMock}
          </p>
        </div>

        {/* Actions: Download PDF & Share via Email */}
        <div className="space-y-3">
          <Button asChild className="w-full" variant="default">
            <a
              href={apiUrl(`/api/invoices/${invoice.id}/pdf`)}
              download={`Factura-${invoice.invoiceNumber}.pdf`}
            >
              <Download className="h-4 w-4" />
              Descargar Factura POS (PDF)
            </a>
          </Button>

          <form
            onSubmit={handleShareEmail}
            className="space-y-2 border-t border-zinc-100 pt-3"
          >
            <p className="text-xs font-medium text-zinc-700 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-zinc-400" />
              Compartir factura a un correo electrónico
            </p>
            <div className="flex gap-2">
              <Input
                type="email"
                required
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="h-8 text-xs"
              />
              <Button type="submit" size="sm" variant="outline" disabled={sending}>
                {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Enviar"}
              </Button>
            </div>
          </form>

          {feedback && (
            <Alert variant={feedback.type === "ok" ? "success" : "destructive"}>
              <CheckCircle2 className="h-4 w-4" />
              <AlertDescription>{feedback.msg}</AlertDescription>
            </Alert>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
