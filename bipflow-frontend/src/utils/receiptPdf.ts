import { jsPDF } from 'jspdf';
import type { ReceiptData } from '@/types/receipt';
import type { ReceiptPaperFormat, Store } from '@/types/store';
import { getPaymentLabel } from '@/constants/saleOrder';
import { formatBRL, formatDateTimeBR, formatWhatsAppPhone } from '@/utils/formatters';

/**
 * PDV receipts are built in the browser so shops can download them without
 * configuring a PDF service. Thermal formats keep a compact roll width and
 * measured height; A4 uses standard pages and repeats the item table header.
 */
const PAPER_WIDTH_MM: Record<ReceiptPaperFormat, number> = {
  '58mm': 58,
  '80mm': 80,
  a4: 210,
};

const THERMAL_MARGIN_MM = 4;
const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const A4_MARGIN_MM = 16;
const A4_CONTENT_WIDTH_MM = A4_WIDTH_MM - A4_MARGIN_MM * 2;
const A4_CONTENT_BOTTOM_MM = 274;
const A4_FOOTER_LINE_MM = A4_HEIGHT_MM - 15;
const A4_FOOTER_TEXT_MM = A4_HEIGHT_MM - 9;
const DARK_TEXT: RGBColor = [17, 24, 39];
const MUTED_TEXT: RGBColor = [100, 116, 139];
const LIGHT_RULE: RGBColor = [226, 232, 240];

type RGBColor = [number, number, number];

interface WriteOptions {
  bold?: boolean;
  center?: boolean;
  right?: boolean;
  size?: number;
  color?: 'primary' | 'muted' | 'dark';
}

interface ReceiptAmounts {
  subtotal: number;
  deliveryFee: number;
  total: number;
}

function parseAmount(value: string | undefined): number {
  const amount = Number.parseFloat(value ?? '');
  return Number.isFinite(amount) ? amount : 0;
}

function getReceiptAmounts(sale: ReceiptData): ReceiptAmounts {
  const subtotal = sale.subtotal === undefined
    ? sale.items.reduce((sum, item) => sum + parseAmount(item.line_total), 0)
    : parseAmount(sale.subtotal);

  return {
    subtotal,
    deliveryFee: parseAmount(sale.delivery_fee),
    total: parseAmount(sale.total),
  };
}

function paymentLabel(method: string): string {
  if (method === 'pix' || method === 'card' || method === 'cash') {
    return getPaymentLabel(method);
  }
  return method.trim() || 'Nao informado';
}

function toRgbColor(value: string | null | undefined, fallback: RGBColor): RGBColor {
  const normalized = String(value ?? '').trim();
  const hex = /^#[\da-f]{6}$/i.test(normalized)
    ? normalized.slice(1)
    : /^#[\da-f]{3}$/i.test(normalized)
      ? normalized.slice(1).split('').map((channel) => `${channel}${channel}`).join('')
      : '';

  if (!hex) return [...fallback];

  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

function linearizeChannel(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.03928
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
}

function getReadableBrandColor(store: Store | null): RGBColor {
  const color = toRgbColor(store?.theme?.primary, DARK_TEXT);
  const luminance = (
    0.2126 * linearizeChannel(color[0])
    + 0.7152 * linearizeChannel(color[1])
    + 0.0722 * linearizeChannel(color[2])
  );
  const contrastWithWhite = 1.05 / (luminance + 0.05);

  return contrastWithWhite >= 4.5 ? color : [...DARK_TEXT];
}

function productLabel(item: ReceiptData['items'][number]): string {
  return item.variant_name
    ? `${item.product_name} - ${item.variant_name}`
    : item.product_name;
}

function setDocumentMetadata(doc: jsPDF, sale: ReceiptData, store: Store | null): void {
  doc.setProperties({
    title: `Comprovante de venda ${sale.order_reference}`,
    subject: 'Comprovante nao fiscal de venda',
    author: store?.display_name || store?.name || 'Bip Flow',
    creator: 'Bip Flow PDV',
  });
}

function layoutThermalReceipt(
  doc: jsPDF,
  sale: ReceiptData,
  store: Store | null,
  width: number,
  draw: boolean,
): number {
  const brandColor = getReadableBrandColor(store);
  const contentWidth = width - THERMAL_MARGIN_MM * 2;
  let y = THERMAL_MARGIN_MM;

  const writeLine = (text: string, options: WriteOptions = {}): void => {
    const size = options.size ?? 8.5;
    doc.setFont('helvetica', options.bold ? 'bold' : 'normal');
    doc.setFontSize(size);

    const lines = doc.splitTextToSize(text, contentWidth) as string[];
    const color = options.color === 'primary'
      ? brandColor
      : options.color === 'muted'
        ? MUTED_TEXT
        : DARK_TEXT;

    lines.forEach((line) => {
      if (draw) {
        doc.setTextColor(...color);
        const x = options.center
          ? width / 2
          : options.right
            ? width - THERMAL_MARGIN_MM
            : THERMAL_MARGIN_MM;
        const align = options.center ? 'center' : options.right ? 'right' : 'left';
        doc.text(line, x, y, { align });
      }
      y += Math.max(3.5, size * 0.48);
    });
  };

  const writeRow = (left: string, right: string, options: WriteOptions = {}): void => {
    const size = options.size ?? 8;
    doc.setFont('helvetica', options.bold ? 'bold' : 'normal');
    doc.setFontSize(size);

    if (doc.getTextWidth(left) + doc.getTextWidth(right) + 3 > contentWidth) {
      writeLine(left, options);
      writeLine(right, { ...options, right: true });
      return;
    }

    if (draw) {
      const color = options.color === 'primary' ? brandColor : DARK_TEXT;
      doc.setTextColor(...color);
      doc.text(left, THERMAL_MARGIN_MM, y);
      doc.text(right, width - THERMAL_MARGIN_MM, y, { align: 'right' });
    }
    y += Math.max(3.5, size * 0.48);
  };

  const writeSeparator = (): void => {
    if (draw) {
      doc.setDrawColor(...brandColor);
      doc.setLineWidth(0.25);
      doc.line(THERMAL_MARGIN_MM, y, width - THERMAL_MARGIN_MM, y);
    }
    y += 3;
  };

  if (store?.display_name || store?.name) {
    writeLine(store.display_name || store.name, { bold: true, center: true, size: 11 });
  } else {
    writeLine('Comprovante de venda', { bold: true, center: true, size: 11 });
  }
  if (store?.whatsapp_phone) {
    writeLine(formatWhatsAppPhone(store.whatsapp_phone), { center: true, size: 7, color: 'muted' });
  }
  writeLine('COMPROVANTE NAO FISCAL', { bold: true, center: true, size: 7, color: 'primary' });
  y += 1;
  writeLine(`Pedido: ${sale.order_reference}`, { bold: true, center: true, size: 7.5 });
  writeLine(formatDateTimeBR(sale.created_at), { center: true, size: 7, color: 'muted' });

  if (sale.customer_name) writeLine(`Cliente: ${sale.customer_name}`, { size: 7.5 });
  if (sale.customer_phone) {
    writeLine(`Telefone: ${formatWhatsAppPhone(sale.customer_phone)}`, { size: 7, color: 'muted' });
  }
  if (sale.customer_email) {
    writeLine(`E-mail: ${sale.customer_email}`, { size: 7, color: 'muted' });
  }

  y += 2;
  writeSeparator();
  writeLine('ITENS DA VENDA', { bold: true, size: 7, color: 'muted' });
  y += 1;

  sale.items.forEach((item) => {
    writeLine(productLabel(item), { bold: true, size: 8 });
    writeRow(
      `${item.quantity} x ${formatBRL(item.unit_price)}`,
      formatBRL(item.line_total),
      { size: 7 },
    );
    y += 1;
  });

  const amounts = getReceiptAmounts(sale);
  if (Math.abs(amounts.subtotal - amounts.total) > 0.009 || amounts.deliveryFee > 0) {
    writeSeparator();
    writeRow('Subtotal', formatBRL(amounts.subtotal), { size: 7.5 });
    if (amounts.deliveryFee > 0) {
      writeRow('Entrega', formatBRL(amounts.deliveryFee), { size: 7.5 });
    }
  }

  y += 1;
  writeSeparator();
  writeRow('TOTAL', formatBRL(amounts.total), {
    bold: true,
    size: 10,
    color: 'primary',
  });
  writeLine(`Pagamento: ${paymentLabel(sale.payment_method)}`, { size: 7.5 });

  if (store?.receipt_exchange_policy) {
    y += 2;
    writeSeparator();
    writeLine('POLITICA DE TROCA', { bold: true, center: true, size: 7, color: 'muted' });
    writeLine(store.receipt_exchange_policy, { center: true, size: 7 });
  }

  y += 3;
  writeSeparator();
  writeLine('Obrigado pela preferencia!', { bold: true, center: true, size: 7.5 });
  writeLine('Este comprovante nao substitui nota fiscal.', {
    center: true,
    size: 6.5,
    color: 'muted',
  });

  return y + THERMAL_MARGIN_MM;
}

function drawA4InfoCell(
  doc: jsPDF,
  label: string,
  value: string,
  x: number,
  y: number,
  width: number,
): void {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(label, x, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...DARK_TEXT);
  const lines = doc.splitTextToSize(value, width) as string[];
  doc.text(lines, x, y + 5);
}

function drawA4CustomerBlock(
  doc: jsPDF,
  sale: ReceiptData,
  y: number,
): number {
  const details = [
    sale.customer_name ? { label: 'Cliente', value: sale.customer_name } : null,
    sale.customer_phone
      ? { label: 'Telefone', value: formatWhatsAppPhone(sale.customer_phone) }
      : null,
    sale.customer_email ? { label: 'E-mail', value: sale.customer_email } : null,
  ].filter((detail): detail is { label: string; value: string } => detail !== null);

  if (!details.length) return y;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const wrappedDetails = details.map((detail) => ({
    ...detail,
    lines: doc.splitTextToSize(detail.value, A4_CONTENT_WIDTH_MM - 42) as string[],
  }));
  const height = 7 + wrappedDetails.reduce(
    (total, detail) => total + Math.max(5, detail.lines.length * 4.2),
    0,
  );

  doc.setFillColor(248, 250, 252);
  doc.roundedRect(A4_MARGIN_MM, y, A4_CONTENT_WIDTH_MM, height, 2, 2, 'F');
  let lineY = y + 5;

  wrappedDetails.forEach((detail) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(detail.label.toUpperCase(), A4_MARGIN_MM + 4, lineY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...DARK_TEXT);
    doc.text(detail.lines, A4_MARGIN_MM + 34, lineY);
    lineY += Math.max(5, detail.lines.length * 4.2);
  });

  return y + height + 6;
}

const A4_COLUMNS = {
  item: 91,
  quantity: 18,
  unit: 33,
  total: 36,
};

function drawA4TableHeader(doc: jsPDF, y: number): number {
  const quantityRight = A4_MARGIN_MM + A4_COLUMNS.item + A4_COLUMNS.quantity - 3;
  const unitRight = quantityRight + A4_COLUMNS.unit;
  const totalRight = unitRight + A4_COLUMNS.total;

  doc.setFillColor(243, 246, 250);
  doc.roundedRect(A4_MARGIN_MM, y, A4_CONTENT_WIDTH_MM, 9, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED_TEXT);
  doc.text('PRODUTO', A4_MARGIN_MM + 3, y + 6);
  doc.text('QTD.', quantityRight, y + 6, { align: 'right' });
  doc.text('UNITARIO', unitRight, y + 6, { align: 'right' });
  doc.text('TOTAL', totalRight, y + 6, { align: 'right' });

  return y + 11;
}

function drawA4Header(
  doc: jsPDF,
  sale: ReceiptData,
  store: Store | null,
  brandColor: RGBColor,
): number {
  const displayName = store?.display_name || store?.name || 'Bip Flow';
  const headerTop = A4_MARGIN_MM;
  const headerHeight = 38;
  const rightEdge = A4_WIDTH_MM - A4_MARGIN_MM - 8;

  doc.setFillColor(...brandColor);
  doc.roundedRect(A4_MARGIN_MM, headerTop, A4_CONTENT_WIDTH_MM, headerHeight, 3, 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  const storeLines = doc.splitTextToSize(displayName, 92) as string[];
  doc.text(storeLines.slice(0, 2), A4_MARGIN_MM + 8, headerTop + 13);

  if (store?.whatsapp_phone) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(formatWhatsAppPhone(store.whatsapp_phone), A4_MARGIN_MM + 8, headerTop + 31);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('COMPROVANTE DE VENDA', rightEdge, headerTop + 17, { align: 'right' });
  doc.setFontSize(7.5);
  doc.text('DOCUMENTO NAO FISCAL', rightEdge, headerTop + 26, { align: 'right' });

  let y = headerTop + headerHeight + 11;
  drawA4InfoCell(doc, 'PEDIDO', sale.order_reference, A4_MARGIN_MM, y, 100);
  drawA4InfoCell(
    doc,
    'DATA E HORA',
    formatDateTimeBR(sale.created_at),
    A4_MARGIN_MM + 112,
    y,
    66,
  );
  y += 15;
  y = drawA4CustomerBlock(doc, sale, y);

  return drawA4TableHeader(doc, y + 2);
}

function drawA4ContinuationHeader(
  doc: jsPDF,
  sale: ReceiptData,
  store: Store | null,
  brandColor: RGBColor,
): number {
  const displayName = store?.display_name || store?.name || 'Bip Flow';
  const y = A4_MARGIN_MM + 5;

  doc.setDrawColor(...brandColor);
  doc.setLineWidth(1);
  doc.line(A4_MARGIN_MM, A4_MARGIN_MM, A4_WIDTH_MM - A4_MARGIN_MM, A4_MARGIN_MM);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...DARK_TEXT);
  doc.text(`${displayName} - CONTINUACAO`, A4_MARGIN_MM, y + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(sale.order_reference, A4_WIDTH_MM - A4_MARGIN_MM, y + 4, { align: 'right' });

  return drawA4TableHeader(doc, y + 10);
}

function drawA4MoneyRow(
  doc: jsPDF,
  label: string,
  amount: number,
  y: number,
  bold = false,
): void {
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
  doc.setFontSize(bold ? 9 : 8);
  doc.setTextColor(...DARK_TEXT);
  doc.text(label, A4_MARGIN_MM, y);
  doc.text(formatBRL(amount), A4_WIDTH_MM - A4_MARGIN_MM, y, { align: 'right' });
}

function drawA4Footer(doc: jsPDF): void {
  const pageCount = doc.getNumberOfPages();

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    doc.setPage(pageNumber);
    doc.setDrawColor(...LIGHT_RULE);
    doc.setLineWidth(0.25);
    doc.line(A4_MARGIN_MM, A4_FOOTER_LINE_MM, A4_WIDTH_MM - A4_MARGIN_MM, A4_FOOTER_LINE_MM);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED_TEXT);
    doc.text('Documento nao fiscal - nao substitui nota fiscal.', A4_MARGIN_MM, A4_FOOTER_TEXT_MM);
    doc.text(`${pageNumber} / ${pageCount}`, A4_WIDTH_MM - A4_MARGIN_MM, A4_FOOTER_TEXT_MM, {
      align: 'right',
    });
  }
}

function buildA4ReceiptPdf(sale: ReceiptData, store: Store | null): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const brandColor = getReadableBrandColor(store);
  setDocumentMetadata(doc, sale, store);

  let y = drawA4Header(doc, sale, store, brandColor);
  const startContinuationPage = (): void => {
    doc.addPage();
    y = drawA4ContinuationHeader(doc, sale, store, brandColor);
  };
  const ensureSpace = (height: number): void => {
    if (y + height > A4_CONTENT_BOTTOM_MM) startContinuationPage();
  };

  if (!sale.items.length) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED_TEXT);
    doc.text('Nenhum item registrado.', A4_MARGIN_MM, y + 5);
    y += 12;
  }

  sale.items.forEach((item) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const lines = doc.splitTextToSize(productLabel(item), A4_COLUMNS.item - 5) as string[];
    const rowHeight = Math.max(10, lines.length * 4.5 + 5);
    ensureSpace(rowHeight);

    const baseline = y + 5;
    const quantityRight = A4_MARGIN_MM + A4_COLUMNS.item + A4_COLUMNS.quantity - 3;
    const unitRight = quantityRight + A4_COLUMNS.unit;
    const totalRight = unitRight + A4_COLUMNS.total;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...DARK_TEXT);
    doc.text(lines, A4_MARGIN_MM + 3, baseline);
    doc.text(String(item.quantity), quantityRight, baseline, { align: 'right' });
    doc.text(formatBRL(item.unit_price), unitRight, baseline, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(formatBRL(item.line_total), totalRight, baseline, { align: 'right' });

    y += rowHeight;
    doc.setDrawColor(...LIGHT_RULE);
    doc.setLineWidth(0.2);
    doc.line(A4_MARGIN_MM, y, A4_WIDTH_MM - A4_MARGIN_MM, y);
    y += 1;
  });

  const amounts = getReceiptAmounts(sale);
  const showBreakdown = Math.abs(amounts.subtotal - amounts.total) > 0.009
    || amounts.deliveryFee > 0;
  ensureSpace(showBreakdown ? 37 : 29);

  y += 3;
  if (showBreakdown) {
    drawA4MoneyRow(doc, 'Subtotal', amounts.subtotal, y);
    y += 6;
    if (amounts.deliveryFee > 0) {
      drawA4MoneyRow(doc, 'Entrega', amounts.deliveryFee, y);
      y += 6;
    }
  }

  doc.setFillColor(...brandColor);
  doc.roundedRect(A4_MARGIN_MM, y, A4_CONTENT_WIDTH_MM, 16, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('TOTAL', A4_MARGIN_MM + 5, y + 10);
  doc.text(formatBRL(amounts.total), A4_WIDTH_MM - A4_MARGIN_MM - 5, y + 10, { align: 'right' });
  y += 23;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...DARK_TEXT);
  doc.text(`Pagamento: ${paymentLabel(sale.payment_method)}`, A4_MARGIN_MM, y);
  y += 8;

  if (store?.receipt_exchange_policy) {
    const policyLines = doc.splitTextToSize(
      store.receipt_exchange_policy,
      A4_CONTENT_WIDTH_MM - 10,
    ) as string[];
    const policyHeight = 10 + policyLines.length * 4.2;
    ensureSpace(policyHeight);

    doc.setFillColor(248, 250, 252);
    doc.roundedRect(A4_MARGIN_MM, y, A4_CONTENT_WIDTH_MM, policyHeight, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED_TEXT);
    doc.text('POLITICA DE TROCA', A4_MARGIN_MM + 5, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...DARK_TEXT);
    doc.text(policyLines, A4_MARGIN_MM + 5, y + 10);
    y += policyHeight + 7;
  }

  if (y + 6 > A4_CONTENT_BOTTOM_MM) startContinuationPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...brandColor);
  doc.text('Obrigado pela preferencia!', A4_WIDTH_MM / 2, y + 4, { align: 'center' });

  drawA4Footer(doc);
  return doc;
}

export function buildReceiptPdf(sale: ReceiptData, store: Store | null): jsPDF {
  if (store?.receipt_paper_format === 'a4') {
    return buildA4ReceiptPdf(sale, store);
  }

  const width = PAPER_WIDTH_MM[store?.receipt_paper_format ?? '80mm'];
  const measureDoc = new jsPDF({ unit: 'mm', format: [width, 1000], orientation: 'portrait' });
  const totalHeight = layoutThermalReceipt(measureDoc, sale, store, width, false);
  const pageHeight = Math.max(totalHeight, width + 10);
  const doc = new jsPDF({ unit: 'mm', format: [width, pageHeight], orientation: 'portrait' });

  setDocumentMetadata(doc, sale, store);
  layoutThermalReceipt(doc, sale, store, width, true);

  return doc;
}

export function buildReceiptPdfBase64(sale: ReceiptData, store: Store | null): string {
  return buildReceiptPdf(sale, store).output('datauristring').split(',')[1] ?? '';
}
