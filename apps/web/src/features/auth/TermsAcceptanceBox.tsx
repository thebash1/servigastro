import * as React from "react";
import { Link } from "react-router-dom";
import { useNavigate } from "react-router-dom";
import { FileText, ExternalLink } from "lucide-react";
import {
  TERMS_REJECTION_MESSAGE,
  TERMS_SECTIONS,
  TERMS_VERSION,
} from "@servigastro/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";

interface TermsAcceptanceBoxProps {
  accepted: boolean;
  onAcceptedChange: (value: boolean) => void;
}

export function TermsAcceptanceBox({
  accepted,
  onAcceptedChange,
}: TermsAcceptanceBoxProps) {
  const navigate = useNavigate();

  const handleRejectTerms = () => {
    onAcceptedChange(false);
    navigate(
      `/?termsRejected=1&reason=${encodeURIComponent(TERMS_REJECTION_MESSAGE)}`,
      { replace: true }
    );
  };

  return (
    <div className="rounded-lg border border-zinc-200/90 bg-zinc-50/70 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-900 font-medium text-xs">
          <FileText className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
          <span>Términos y Condiciones</span>
          <span className="font-mono text-[11px] text-zinc-400">v{TERMS_VERSION}</span>
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              className="text-xs font-medium text-zinc-600 hover:text-zinc-950 transition-colors inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              Leer completo
              <ExternalLink className="h-3 w-3" />
            </button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Contrato de Términos y Condiciones — ServiGastro</DialogTitle>
              <DialogDescription>
                KoreLabs S.A.S. · Aguachica, Cesar, Colombia · Versión {TERMS_VERSION}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 text-sm text-zinc-600 py-2">
              {TERMS_SECTIONS.map((sec) => (
                <section
                  key={sec.id}
                  className="space-y-1.5 border-b border-zinc-100 pb-3 last:border-b-0"
                >
                  <h4 className="font-semibold text-zinc-900 text-sm">
                    {sec.number}. {sec.title}
                  </h4>
                  {sec.paragraphs.map((p, idx) => (
                    <p key={idx} className="leading-relaxed text-xs">
                      {p}
                    </p>
                  ))}
                </section>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Scrollable summary excerpt */}
      <div className="max-h-24 overflow-y-auto rounded-md border border-zinc-200/80 bg-white p-2.5 text-[11px] leading-relaxed text-zinc-500 space-y-2">
        {TERMS_SECTIONS.map((sec) => (
          <div key={sec.id}>
            <p className="font-medium text-zinc-800">{sec.title}</p>
            <p>{sec.paragraphs[0]}</p>
          </div>
        ))}
      </div>

      <label className="flex items-start gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onAcceptedChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-[#2563EB] cursor-pointer"
        />
        <span className="text-xs text-zinc-600 leading-relaxed">
          He leído y <strong className="font-medium text-zinc-950">acepto el Contrato de Términos y Condiciones</strong>,
          el tratamiento de datos personales (Ley 1581 de 2012), la licencia propietaria de
          KoreLabs S.A.S. y la política de pagos exclusivamente en dinero físico.{" "}
          <Link to="/terms" className="text-[#2563EB] underline underline-offset-2 font-medium hover:text-[#1D4ED8]">
            Ver contrato legal
          </Link>
        </span>
      </label>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-200/70">
        <span className="text-[11px] text-zinc-500">
          ¿No estás de acuerdo con las condiciones?
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleRejectTerms}
          className="h-7 px-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
        >
          No acepto los términos
        </Button>
      </div>
    </div>
  );
}
