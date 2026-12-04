import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { Injectable } from "@nestjs/common";
import type { Invoice, Tenant } from "@servigastro/shared";
import { formatCOP, formatDateTimeCO } from "@servigastro/shared";

const PAGE_WIDTH = 260; // ~91mm thermal POS ticket width
const MARGIN_X = 14;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const MARGIN_TOP = 18;
const MARGIN_BOTTOM = 20;

type DrawOp =
  | {
      kind: "text";
      text: string;
      font: PDFFont;
      size: number;
      align: "left" | "center" | "right";
      color: ReturnType<typeof rgb>;
      lineHeight: number;
    }
  | {
      kind: "pair";
      left: string;
      right: string;
      fontLeft: PDFFont;
      fontRight: PDFFont;
      size: number;
      color: ReturnType<typeof rgb>;
      lineHeight: number;
    }
  | {
      kind: "divider";
      dashed?: boolean;
      height: number;
    }
  | {
      kind: "spacer";
      height: number;
    };

/**
 * Sanitizes text for PDF Helvetica WinAnsi encoding:
 * - Normalizes smart quotes, dashes, and non-breaking spaces.
 * - Preserves standard ASCII and Latin-1 Spanish characters (á, é, í, ó, ú, ñ, ü, etc.).
 * - Safely strips emojis or unsupported Unicode code points so `pdf-lib` never throws.
 */
export function sanitizeWinAnsi(input: string): string {
  const normalized = input
    .normalize("NFC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "*")
    .replace(/\u00A0/g, " ")
    .replace(/[\r\n\t]+/g, " ");

  let result = "";
  for (const ch of normalized) {
    const code = ch.codePointAt(0) ?? 0;
    if (
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa1 && code <= 0xff && code !== 0xad)
    ) {
      result += ch;
    } else {
      // Attempt ASCII fallback for accented characters outside Latin-1
      const stripped = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (stripped.length === 1) {
        const sCode = stripped.codePointAt(0) ?? 0;
        if (sCode >= 0x20 && sCode <= 0x7e) {
          result += stripped;
        }
      }
    }
  }
  return result.trim();
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number
): string[] {
  const safe = sanitizeWinAnsi(text);
  if (!safe) return [""];

  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  const pushOversizedWord = (word: string) => {
    let chunk = "";
    for (const ch of word) {
      const candidate = chunk + ch;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth || chunk.length === 0) {
        chunk = candidate;
      } else {
        lines.push(chunk);
        chunk = ch;
      }
    }
    if (chunk) {
      current = chunk;
    }
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = "";
      }
      if (font.widthOfTextAtSize(word, size) > maxWidth) {
        pushOversizedWord(word);
      } else {
        current = word;
      }
    }
  }

  if (current) {
    lines.push(current);
  }

  return lines.length > 0 ? lines : [""];
}

/**
 * Generates a real downloadable thermal-POS-style PDF receipt (`Uint8Array`)
 * using `pdf-lib` with dynamic height based on the number of items and wrapped text.
 */
export async function generatePosInvoicePdf(
  invoice: Invoice,
  tenant: Tenant
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(sanitizeWinAnsi(`Factura POS ${invoice.invoiceNumber}`));
  pdfDoc.setAuthor("ServiGastro - KoreLabs S.A.S.");
  pdfDoc.setCreator("ServiGastro POS Engine");

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const inkDark = rgb(0.08, 0.1, 0.14);
  const inkMuted = rgb(0.32, 0.36, 0.42);
  const inkAccent = rgb(0.05, 0.05, 0.05);

  const ops: DrawOp[] = [];

  const addWrapped = (
    text: string,
    opts: {
      font?: PDFFont;
      size?: number;
      align?: "left" | "center" | "right";
      color?: ReturnType<typeof rgb>;
      lineHeight?: number;
    } = {}
  ) => {
    const font = opts.font ?? fontRegular;
    const size = opts.size ?? 8;
    const align = opts.align ?? "left";
    const color = opts.color ?? inkDark;
    const lineHeight = opts.lineHeight ?? size + 3;

    for (const line of wrapText(text, font, size, CONTENT_WIDTH)) {
      ops.push({ kind: "text", text: line, font, size, align, color, lineHeight });
    }
  };

  const addPair = (
    left: string,
    right: string,
    opts: {
      fontLeft?: PDFFont;
      fontRight?: PDFFont;
      size?: number;
      color?: ReturnType<typeof rgb>;
      lineHeight?: number;
    } = {}
  ) => {
    const fontLeft = opts.fontLeft ?? fontRegular;
    const fontRight = opts.fontRight ?? fontRegular;
    const size = opts.size ?? 8;
    const color = opts.color ?? inkDark;
    const lineHeight = opts.lineHeight ?? size + 3.5;

    ops.push({
      kind: "pair",
      left: sanitizeWinAnsi(left),
      right: sanitizeWinAnsi(right),
      fontLeft,
      fontRight,
      size,
      color,
      lineHeight,
    });
  };

  const addDivider = (dashed = true) => {
    ops.push({ kind: "divider", dashed, height: 9 });
  };

  const addSpacer = (height: number) => {
    ops.push({ kind: "spacer", height });
  };

  // --- Header: Restaurant identity ---
  addWrapped(tenant.name.toUpperCase(), {
    font: fontBold,
    size: 11,
    align: "center",
    color: inkAccent,
    lineHeight: 14,
  });
  addWrapped(`NIT: ${tenant.nit}`, {
    font: fontBold,
    size: 8.5,
    align: "center",
    lineHeight: 11,
  });
  addWrapped(`${tenant.address} - ${tenant.city}`, {
    size: 7.5,
    align: "center",
    color: inkMuted,
    lineHeight: 10.5,
  });
  addWrapped(`Tel: ${tenant.phone}`, {
    size: 7.5,
    align: "center",
    color: inkMuted,
    lineHeight: 10.5,
  });
  addSpacer(2);
  addWrapped(tenant.dianResolution, {
    size: 7,
    align: "center",
    color: inkMuted,
    lineHeight: 9.5,
  });

  addDivider(true);

  // --- Invoice metadata & Turn ---
  addWrapped(`FACTURA POS: ${invoice.invoiceNumber}`, {
    font: fontBold,
    size: 9.5,
    align: "center",
    lineHeight: 13,
  });
  addWrapped(`Turno #${invoice.turnNumber}`, {
    font: fontBold,
    size: 9,
    align: "center",
    lineHeight: 12,
  });
  addWrapped(`Fecha: ${formatDateTimeCO(invoice.createdAt)}`, {
    size: 7.5,
    align: "center",
    color: inkMuted,
    lineHeight: 10.5,
  });

  addDivider(true);

  // --- Customer block ---
  addWrapped(`Cliente: ${invoice.customerName}`, {
    font: fontBold,
    size: 8,
    lineHeight: 11,
  });
  addWrapped(`Correo: ${invoice.customerEmail}`, {
    size: 7.5,
    color: inkMuted,
    lineHeight: 10.5,
  });

  addDivider(true);

  // --- Itemized section ---
  addPair("CANT x PRODUCTO", "SUBTOTAL", {
    fontLeft: fontBold,
    fontRight: fontBold,
    size: 7.5,
    lineHeight: 11,
  });
  addSpacer(2);

  for (const item of invoice.items) {
    const subtotalStr = sanitizeWinAnsi(formatCOP(item.subtotal));
    const rightWidth = fontBold.widthOfTextAtSize(subtotalStr, 8);
    const maxLeftWidth = CONTENT_WIDTH - rightWidth - 8;
    const itemLabel = `${item.quantity} x ${item.productName}`;
    const wrappedLeft = wrapText(itemLabel, fontRegular, 8, Math.max(80, maxLeftWidth));

    ops.push({
      kind: "pair",
      left: wrappedLeft[0],
      right: subtotalStr,
      fontLeft: fontRegular,
      fontRight: fontBold,
      size: 8,
      color: inkDark,
      lineHeight: 11,
    });

    for (let i = 1; i < wrappedLeft.length; i += 1) {
      ops.push({
        kind: "text",
        text: `  ${wrappedLeft[i]}`,
        font: fontRegular,
        size: 7.5,
        align: "left",
        color: inkDark,
        lineHeight: 10,
      });
    }

    addWrapped(`   Unit: ${formatCOP(item.unitPrice)}`, {
      size: 7,
      color: inkMuted,
      lineHeight: 9.5,
    });

    if (item.notes) {
      addWrapped(`   Nota: ${item.notes}`, {
        size: 6.8,
        color: inkMuted,
        lineHeight: 9,
      });
    }
  }

  addDivider(true);

  // --- Totals ---
  const taxPercent = Math.round((tenant.settings.taxRate || 0) * 100);
  addPair("Subtotal:", formatCOP(invoice.subtotal), { size: 8, lineHeight: 11.5 });
  addPair(`Impoconsumo/IVA (${taxPercent}%):`, formatCOP(invoice.tax), {
    size: 8,
    lineHeight: 11.5,
  });
  addPair(
    "Descuento:",
    invoice.discount > 0 ? `-${formatCOP(invoice.discount)}` : formatCOP(0),
    { size: 8, lineHeight: 11.5 }
  );

  addDivider(false);

  addPair("TOTAL COP:", formatCOP(invoice.total), {
    fontLeft: fontBold,
    fontRight: fontBold,
    size: 10.5,
    color: inkAccent,
    lineHeight: 15,
  });

  addDivider(true);

  // --- Cash Payment Block ---
  addWrapped("METODO DE PAGO: EFECTIVO - DINERO FISICO", {
    font: fontBold,
    size: 7.5,
    align: "center",
    lineHeight: 11,
  });
  addSpacer(2);
  addPair("Recibido:", formatCOP(invoice.cashReceived), {
    fontRight: fontBold,
    size: 8.5,
    lineHeight: 12,
  });
  addPair("Cambio:", formatCOP(invoice.cashChange), {
    fontRight: fontBold,
    size: 8.5,
    lineHeight: 12,
  });

  addDivider(true);

  // --- Verification / CUFE & SaaS Footer ---
  addWrapped("Codigo de Verificacion / CUFE:", {
    font: fontBold,
    size: 7,
    align: "center",
    color: inkMuted,
    lineHeight: 10,
  });
  addWrapped(invoice.cufeMock, {
    size: 6.5,
    align: "center",
    color: inkMuted,
    lineHeight: 9,
  });

  addSpacer(6);

  addWrapped("Gracias por su visita!", {
    font: fontBold,
    size: 8,
    align: "center",
    lineHeight: 11,
  });
  addWrapped("Emitido por ServiGastro - KoreLabs S.A.S.", {
    size: 7,
    align: "center",
    color: inkMuted,
    lineHeight: 10,
  });

  // --- Compute exact page height ---
  let contentHeight = 0;
  for (const op of ops) {
    if (op.kind === "text" || op.kind === "pair") {
      contentHeight += op.lineHeight;
    } else {
      contentHeight += op.height;
    }
  }

  const pageHeight = Math.ceil(MARGIN_TOP + contentHeight + MARGIN_BOTTOM);
  const page = pdfDoc.addPage([PAGE_WIDTH, pageHeight]);

  // --- Render operations top-to-bottom ---
  let cursorY = pageHeight - MARGIN_TOP;

  for (const op of ops) {
    if (op.kind === "spacer") {
      cursorY -= op.height;
      continue;
    }

    if (op.kind === "divider") {
      const lineY = cursorY - op.height / 2;
      if (op.dashed) {
        const dashWidth = 3;
        const gapWidth = 2.5;
        for (let x = MARGIN_X; x < PAGE_WIDTH - MARGIN_X; x += dashWidth + gapWidth) {
          const endX = Math.min(x + dashWidth, PAGE_WIDTH - MARGIN_X);
          page.drawLine({
            start: { x, y: lineY },
            end: { x: endX, y: lineY },
            thickness: 0.6,
            color: rgb(0.55, 0.58, 0.64),
          });
        }
      } else {
        page.drawLine({
          start: { x: MARGIN_X, y: lineY },
          end: { x: PAGE_WIDTH - MARGIN_X, y: lineY },
          thickness: 0.9,
          color: inkDark,
        });
      }
      cursorY -= op.height;
      continue;
    }

    if (op.kind === "text") {
      const textWidth = op.font.widthOfTextAtSize(op.text, op.size);
      let x = MARGIN_X;
      if (op.align === "center") {
        x = (PAGE_WIDTH - textWidth) / 2;
      } else if (op.align === "right") {
        x = PAGE_WIDTH - MARGIN_X - textWidth;
      }

      page.drawText(op.text, {
        x: Math.max(MARGIN_X, x),
        y: cursorY - op.size,
        size: op.size,
        font: op.font,
        color: op.color,
      });
      cursorY -= op.lineHeight;
      continue;
    }

    if (op.kind === "pair") {
      const rightWidth = op.fontRight.widthOfTextAtSize(op.right, op.size);
      page.drawText(op.left, {
        x: MARGIN_X,
        y: cursorY - op.size,
        size: op.size,
        font: op.fontLeft,
        color: op.color,
      });
      page.drawText(op.right, {
        x: Math.max(MARGIN_X, PAGE_WIDTH - MARGIN_X - rightWidth),
        y: cursorY - op.size,
        size: op.size,
        font: op.fontRight,
        color: op.color,
      });
      cursorY -= op.lineHeight;
    }
  }

  return pdfDoc.save();
}

@Injectable()
export class PdfService {
  async generatePosInvoicePdf(invoice: Invoice, tenant: Tenant): Promise<Uint8Array> {
    return generatePosInvoicePdf(invoice, tenant);
  }
}
