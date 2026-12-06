// Wave 4 Operations & Automation Engine (100% 0đ Client-Side Offline):
// 1. Smart Bank SMS / Statement Auto-Match & Batch Payment Reconciliation
// 2. Bulk Zalo / Excel Order Importer (multi-line text & .xlsx/.csv)
// 3. Smart Duplicate Customer Order Detector & 1-Click Auto-Merge
// 4. B2B Receivables Aging Statement & Unified VietQR PDF Generator
// 5. 80mm Thermal POS Receipt PDF Generator (K80 Printer Ready)
// 6. Roast QC & Cupping Log per Batch Code (displayed on ?track=1)

import { parseVietnameseVoiceOrder } from "./ceoReportsAndForecast";
import {
  loadOrders,
  saveOrders,
  type GrindType,
  type PaymentStatus,
  type RoarOrderRecord,
} from "./orderLabelsPdf";
import {
  estimateUnitCostVnd,
  formatVnd,
  loadProductCatalog,
  type CatalogProduct,
} from "./productCatalog";
import { loadBankVietQrConfig, renderVietQrDataUrl } from "./vietQrGenerator";
import { broadcastWorkspaceSync } from "./workspaceSync";

const ROAST_QC_STORAGE_KEY = "socialflow_roast_qc_v1";

function stripDiacritics(input: string): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function normalizePhone(raw: string): string {
  return String(raw || "").replace(/[^0-9]/g, "");
}

function formatVndPlain(amount: number): string {
  return `${Math.round(amount).toLocaleString("en-US")} VND`;
}

// ============================================================================
// 1. Smart Bank SMS / Statement Auto-Match (0đ Offline Reconciliation)
// ============================================================================

export interface BankSmsMatchResult {
  lineIndex: number;
  rawLine: string;
  orderId: string;
  orderCode: string;
  customerName: string;
  expectedVnd: number;
  detectedAmountVnd: number;
  txRef: string;
  suggestedStatus: PaymentStatus;
  confidence: "exact" | "partial" | "code_only";
  alreadyPaid: boolean;
}

function parseAmountFromBankLine(line: string): number {
  // Match patterns like +3,500,000 VND / +1.750.000d / 2,400,000 VND / +850000
  const plusMatch = line.match(/[+]\s*([0-9][0-9.,]{3,14})\s*(?:vnd|đ|d\b)?/i);
  if (plusMatch) {
    const cleaned = plusMatch[1].replace(/[.,]/g, "");
    const num = Number(cleaned);
    if (Number.isFinite(num) && num >= 10_000) return num;
  }
  const vndMatch = line.match(/([0-9][0-9.,]{3,14})\s*(?:vnd|vnđ|đồng|dong|đ)\b/i);
  if (vndMatch) {
    const cleaned = vndMatch[1].replace(/[.,]/g, "");
    const num = Number(cleaned);
    if (Number.isFinite(num) && num >= 10_000) return num;
  }
  // Fallback: CSV column with 6-9 digit integer
  const tokens = line.split(/[,\t;|]+/);
  for (const tk of tokens) {
    const digits = tk.trim().replace(/[.,]/g, "");
    if (/^\d{5,9}$/.test(digits)) {
      const num = Number(digits);
      if (num >= 50_000 && num <= 500_000_000) return num;
    }
  }
  return 0;
}

export function parseBankSmsAndMatchOrders(
  rawText: string,
  orders: RoarOrderRecord[],
): BankSmsMatchResult[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 6);

  const results: BankSmsMatchResult[] = [];
  const usedOrderIds = new Set<string>();

  lines.forEach((line, idx) => {
    const upper = line.toUpperCase();
    const detectedAmountVnd = parseAmountFromBankLine(line);

    // Try matching explicit DH-ROAR-... order code first
    let matchedOrder: RoarOrderRecord | undefined;
    const codeMatch = upper.match(/DH[-_\s]?ROAR[-_\s]?[A-Z0-9-]{4,14}/);
    if (codeMatch) {
      const normCode = codeMatch[0].replace(/[\s_]+/g, "-");
      matchedOrder = orders.find(
        (o) =>
          o.orderCode.toUpperCase() === normCode ||
          o.orderCode.toUpperCase().replace(/-/g, "") === normCode.replace(/-/g, ""),
      );
    }

    // Fallback: match by customer phone digits or exact unpaid amount
    if (!matchedOrder) {
      const digitsInLine = line.replace(/[^0-9]/g, "");
      if (digitsInLine.length >= 9) {
        matchedOrder = orders.find((o) => {
          const ph = normalizePhone(o.customerPhone);
          return ph.length >= 9 && digitsInLine.includes(ph.slice(-9)) && !usedOrderIds.has(o.id);
        });
      }
    }
    if (!matchedOrder && detectedAmountVnd >= 50_000) {
      matchedOrder = orders.find(
        (o) =>
          (o.paymentStatus ?? "unpaid") !== "paid" &&
          Math.abs(o.totalVnd - detectedAmountVnd) <= 1000 &&
          !usedOrderIds.has(o.id),
      );
    }

    if (!matchedOrder || usedOrderIds.has(matchedOrder.id)) return;
    usedOrderIds.add(matchedOrder.id);

    const refMatch = upper.match(/(?:FT|GD|REF|TX|MB|TCB|VCB)[A-Z0-9]{5,14}/);
    const txRef = refMatch ? refMatch[0] : `SMS-${new Date().toISOString().slice(5, 10).replace("-", "")}-${idx + 1}`;

    let confidence: BankSmsMatchResult["confidence"] = "code_only";
    let suggestedStatus: PaymentStatus = "paid";
    if (detectedAmountVnd > 0) {
      if (detectedAmountVnd >= matchedOrder.totalVnd - 2000) {
        confidence = "exact";
        suggestedStatus = "paid";
      } else {
        confidence = "partial";
        suggestedStatus = "deposit_paid";
      }
    }

    results.push({
      lineIndex: idx + 1,
      rawLine: line,
      orderId: matchedOrder.id,
      orderCode: matchedOrder.orderCode,
      customerName: matchedOrder.customerName,
      expectedVnd: matchedOrder.totalVnd,
      detectedAmountVnd,
      txRef,
      suggestedStatus,
      confidence,
      alreadyPaid: (matchedOrder.paymentStatus ?? "unpaid") === "paid",
    });
  });

  return results;
}

export function applyBankMatchesToOrders(
  orders: RoarOrderRecord[],
  matches: BankSmsMatchResult[],
): { updatedOrders: RoarOrderRecord[]; reconciledCount: number } {
  const matchByOrderId = new Map(matches.filter((m) => !m.alreadyPaid).map((m) => [m.orderId, m]));
  let reconciledCount = 0;

  const updatedOrders = orders.map((ord) => {
    const match = matchByOrderId.get(ord.id);
    if (!match) return ord;
    reconciledCount += 1;
    return {
      ...ord,
      paymentStatus: match.suggestedStatus,
      bankTxRef: match.txRef,
    };
  });

  if (reconciledCount > 0) {
    saveOrders(updatedOrders);
    broadcastWorkspaceSync(
      "orders_updated",
      `Đã tự động gạch nợ ${reconciledCount} đơn từ SMS/Sao kê ngân hàng.`,
    );
  }

  return { updatedOrders, reconciledCount };
}

// ============================================================================
// 2. Bulk Zalo / Excel Order Importer (Multi-Line Parser + XLSX/CSV)
// ============================================================================

export interface BulkOrderDraft {
  tempId: string;
  rawLine: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  grindType: GrindType;
  pricingTier: "wholesale" | "retail";
  totalVnd: number;
}

function buildDraftFromFields(
  tempId: string,
  rawLine: string,
  catalog: CatalogProduct[],
  fields: {
    customerName?: string;
    phone?: string;
    address?: string;
    sku?: string;
    qty?: number;
    grindType?: GrindType;
    pricingTier?: "wholesale" | "retail";
  },
): BulkOrderDraft {
  const product = catalog.find((p) => p.sku === fields.sku) ?? catalog[0];
  const qty = Math.max(1, fields.qty || 2);
  const pricingTier = fields.pricingTier ?? (qty >= 10 ? "wholesale" : "retail");
  const baseUnit =
    pricingTier === "wholesale" ? product.wholesalePriceVnd : product.retailPriceVnd;
  const discountRate = qty >= 50 ? 0.1 : qty >= 20 ? 0.05 : 0;
  const totalVnd = Math.round(baseUnit * qty * (1 - discountRate));

  return {
    tempId,
    rawLine,
    customerName: fields.customerName?.trim() || "Khách Zalo ROAR",
    customerPhone: fields.phone?.trim() || "0900000000",
    shippingAddress: fields.address?.trim() || "TP. Hồ Chí Minh (Xác nhận Zalo)",
    sku: product.sku,
    productName: product.name,
    unit: product.unit,
    qty,
    grindType: fields.grindType || "Nguyên hạt (Whole Bean)",
    pricingTier,
    totalVnd,
  };
}

export function parseBulkZaloOrders(
  rawText: string,
  catalog: CatalogProduct[],
): BulkOrderDraft[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter((l) => l.length >= 6);

  return lines.map((line, idx) => {
    const parsed = parseVietnameseVoiceOrder(line, catalog);
    return buildDraftFromFields(`bulk-${Date.now()}-${idx}`, line, catalog, parsed);
  });
}

export async function parseBulkOrdersFromSpreadsheet(
  file: File,
  catalog: CatalogProduct[],
): Promise<BulkOrderDraft[]> {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!firstSheet) return [];

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: "" });
  const drafts: BulkOrderDraft[] = [];

  rows.forEach((row, idx) => {
    const vals = Object.entries(row);
    const findVal = (patterns: RegExp[]) => {
      for (const [k, v] of vals) {
        if (patterns.some((rx) => rx.test(k.toLowerCase()))) {
          const str = String(v ?? "").trim();
          if (str) return str;
        }
      }
      return "";
    };

    const name = findVal([/ten|tên|khach|khách|name|buyer/]);
    const phone = findVal([/sdt|sđt|phone|dien thoai|điện thoại/]);
    const address = findVal([/dia chi|địa chỉ|address|giao/]);
    const skuRaw = findVal([/sku|ma sp|mã sp|san pham|sản phẩm|product/]);
    const qtyRaw = findVal([/sl|so luong|số lượng|qty|quantity/]);
    const grindRaw = findVal([/xay|grind|co xay|cỡ xay/]);

    if (!name && !phone && !skuRaw) return;

    const combinedText = `${name} ${phone} ${address} ${skuRaw} ${qtyRaw} gói ${grindRaw}`;
    const fallbackParsed = parseVietnameseVoiceOrder(combinedText, catalog);
    const qtyNum = Number(qtyRaw.replace(/[^0-9]/g, "")) || fallbackParsed.qty || 5;

    const matchedSku =
      catalog.find((p) => p.sku.toLowerCase() === skuRaw.toLowerCase())?.sku ||
      fallbackParsed.sku;

    drafts.push(
      buildDraftFromFields(`xlsx-${Date.now()}-${idx}`, combinedText, catalog, {
        customerName: name || fallbackParsed.customerName,
        phone: phone || fallbackParsed.phone,
        address: address || fallbackParsed.address,
        sku: matchedSku,
        qty: qtyNum,
        grindType: fallbackParsed.grindType,
        pricingTier: qtyNum >= 10 ? "wholesale" : "retail",
      }),
    );
  });

  return drafts;
}

export function commitBulkOrderDrafts(
  drafts: BulkOrderDraft[],
  existingOrders: RoarOrderRecord[],
  catalog: CatalogProduct[],
): RoarOrderRecord[] {
  const now = new Date();
  const roastDate = now.toISOString().slice(0, 10);
  const mmdd = `${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
  const compactDate = roastDate.replace(/-/g, "").slice(2, 8);

  const created: RoarOrderRecord[] = drafts.map((d, i) => {
    const product = catalog.find((p) => p.sku === d.sku) ?? catalog[0];
    const baseUnit =
      d.pricingTier === "wholesale" ? product.wholesalePriceVnd : product.retailPriceVnd;
    const unitCostVnd = estimateUnitCostVnd(product);
    const shippingFeeVnd = d.qty >= 10 || d.pricingTier === "wholesale" ? 0 : 35000;
    const shortSku = d.sku.replace(/^ROAR-/, "").split("-")[0] || "ROAR";

    return {
      id: `ord-bulk-${Date.now()}-${i}`,
      orderCode: `DH-ROAR-${mmdd}-${String(Math.floor(100 + Math.random() * 890))}`,
      customerName: d.customerName,
      customerPhone: d.customerPhone,
      shippingAddress: d.shippingAddress,
      sku: d.sku,
      productName: d.productName,
      unit: d.unit,
      qty: d.qty,
      unitPriceVnd: baseUnit,
      unitCostVnd,
      shippingFeeVnd,
      totalVnd: d.totalVnd,
      paymentStatus: d.pricingTier === "wholesale" ? "b2b_credit_15d" : "unpaid",
      grindType: d.grindType,
      roastDate,
      batchCode: `LOT-${shortSku}-${compactDate}B`,
      status: "pending_roast",
      createdAtLabel: `Hôm nay · ${now.toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      })}`,
    };
  });

  const next = [...created, ...existingOrders];
  saveOrders(next);
  broadcastWorkspaceSync("orders_updated", `Đã nhập hàng loạt ${created.length} đơn mới từ Zalo/Excel!`);
  return next;
}

// ============================================================================
// 3. Smart Duplicate Customer Order Detector & Auto-Merger
// ============================================================================

export interface MergeableOrderGroup {
  key: string;
  customerName: string;
  customerPhone: string;
  sku: string;
  productName: string;
  orders: RoarOrderRecord[];
  mergedQty: number;
  previousTotalVnd: number;
  mergedTotalVnd: number;
  estimatedSavingsVnd: number;
}

export function findMergeableOrderGroups(orders: RoarOrderRecord[]): MergeableOrderGroup[] {
  const pending = orders.filter((o) => o.status === "pending_roast");
  const groups = new Map<string, RoarOrderRecord[]>();

  for (const ord of pending) {
    const phoneKey = normalizePhone(ord.customerPhone).slice(-9);
    if (phoneKey.length < 8) continue;
    const key = `${phoneKey}::${ord.sku}`;
    const list = groups.get(key) ?? [];
    list.push(ord);
    groups.set(key, list);
  }

  const catalog = loadProductCatalog();
  const result: MergeableOrderGroup[] = [];

  for (const [key, list] of groups.entries()) {
    if (list.length < 2) continue;
    const primary = list[0];
    const mergedQty = list.reduce((sum, o) => sum + o.qty, 0);
    const previousTotalVnd = list.reduce((sum, o) => sum + o.totalVnd, 0);
    const previousShipping = list.reduce((sum, o) => sum + (o.shippingFeeVnd ?? 0), 0);

    const product = catalog.find((p) => p.sku === primary.sku);
    const baseUnit =
      mergedQty >= 10 && product
        ? product.wholesalePriceVnd
        : primary.unitPriceVnd;
    const discountRate = mergedQty >= 50 ? 0.1 : mergedQty >= 20 ? 0.05 : 0;
    const mergedTotalVnd = Math.round(baseUnit * mergedQty * (1 - discountRate));
    const newShipping = mergedQty >= 10 ? 0 : 35000;
    const estimatedSavingsVnd = Math.max(
      0,
      previousTotalVnd - mergedTotalVnd + Math.max(0, previousShipping - newShipping),
    );

    result.push({
      key,
      customerName: primary.customerName,
      customerPhone: primary.customerPhone,
      sku: primary.sku,
      productName: primary.productName,
      orders: list,
      mergedQty,
      previousTotalVnd,
      mergedTotalVnd,
      estimatedSavingsVnd,
    });
  }

  return result;
}

export function mergeOrderGroup(
  orders: RoarOrderRecord[],
  group: MergeableOrderGroup,
): RoarOrderRecord[] {
  const idsToRemove = new Set(group.orders.slice(1).map((o) => o.id));
  const primaryId = group.orders[0].id;
  const newShipping = group.mergedQty >= 10 ? 0 : 35000;

  const updated = orders
    .filter((o) => !idsToRemove.has(o.id))
    .map((o) =>
      o.id === primaryId
        ? {
            ...o,
            qty: group.mergedQty,
            totalVnd: group.mergedTotalVnd,
            shippingFeeVnd: newShipping,
            createdAtLabel: `${o.createdAtLabel} (Gộp ${group.orders.length} đơn)`,
          }
        : o,
    );

  saveOrders(updated);
  broadcastWorkspaceSync(
    "orders_updated",
    `Đã gộp ${group.orders.length} đơn trùng của ${group.customerName} thành ${group.mergedQty} ${group.orders[0].unit}!`,
  );
  return updated;
}

// ============================================================================
// 4. B2B Receivables Aging Statement & Unified VietQR PDF
// ============================================================================

export interface B2BAgingCustomerStatement {
  phoneKey: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  orders: RoarOrderRecord[];
  totalDueVnd: number;
  oldestRoastDate: string;
  agingDays: number;
  isOverdue: boolean;
}

export function computeB2BAgingStatements(orders?: RoarOrderRecord[]): B2BAgingCustomerStatement[] {
  const list = orders ?? loadOrders();
  const unpaid = list.filter((o) => (o.paymentStatus ?? "unpaid") !== "paid");
  const byClient = new Map<string, RoarOrderRecord[]>();

  for (const ord of unpaid) {
    const key = normalizePhone(ord.customerPhone).slice(-9) || ord.customerName;
    const arr = byClient.get(key) ?? [];
    arr.push(ord);
    byClient.set(key, arr);
  }

  const nowMs = Date.now();
  const statements: B2BAgingCustomerStatement[] = [];

  for (const [phoneKey, clientOrders] of byClient.entries()) {
    const sortedDates = clientOrders
      .map((o) => o.roastDate)
      .filter(Boolean)
      .sort();
    const oldestRoastDate = sortedDates[0] || new Date().toISOString().slice(0, 10);
    const parsedOldest = new Date(`${oldestRoastDate}T00:00:00`).getTime();
    const agingDays = Number.isNaN(parsedOldest)
      ? 0
      : Math.max(0, Math.floor((nowMs - parsedOldest) / 86_400_000));
    const totalDueVnd = clientOrders.reduce((s, o) => s + o.totalVnd, 0);

    statements.push({
      phoneKey,
      customerName: clientOrders[0].customerName,
      customerPhone: clientOrders[0].customerPhone,
      shippingAddress: clientOrders[0].shippingAddress,
      orders: clientOrders,
      totalDueVnd,
      oldestRoastDate,
      agingDays,
      isOverdue: agingDays > 15,
    });
  }

  return statements.sort((a, b) => b.totalDueVnd - a.totalDueVnd);
}

export async function exportB2BStatementPdf(
  statement: B2BAgingCustomerStatement,
  brandName = "ROAR COFFEE",
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const bankCfg = loadBankVietQrConfig();
  const transferDesc = `CONGNO ${stripDiacritics(statement.customerName).toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, 18)}`;
  const qr = await renderVietQrDataUrl({
    cfg: bankCfg,
    amountVnd: statement.totalDueVnd,
    description: transferDesc,
    width: 240,
  });

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 32, "F");
  doc.setTextColor(251, 191, 36);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(`${stripDiacritics(brandName).toUpperCase()} — BANG DOI SOAT CONG NO SI`, 14, 14);
  doc.setTextColor(226, 232, 240);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(
    `Ngay lap: ${new Date().toLocaleDateString("en-GB")}  |  So don chua thanh toan: ${statement.orders.length}  |  Tuoi no: ${statement.agingDays} ngay`,
    14,
    23,
  );

  // Client Box
  let y = 40;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(`Kinh gui: ${stripDiacritics(statement.customerName)}`, 14, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(`SDT: ${statement.customerPhone}`, 14, y + 5.5);
  doc.text(`Dia chi: ${stripDiacritics(statement.shippingAddress).slice(0, 75)}`, 14, y + 11);

  y += 20;
  // Table header
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, pageWidth - 28, 7.5, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.2);
  doc.text("Ma don", 16, y + 5);
  doc.text("Ngay rang", 52, y + 5);
  doc.text("San pham / SKU", 78, y + 5);
  doc.text("SL", 146, y + 5);
  doc.text("Thanh tien", 164, y + 5);
  y += 11;

  doc.setFont("helvetica", "normal");
  statement.orders.forEach((ord) => {
    doc.text(ord.orderCode, 16, y);
    doc.text(ord.roastDate, 52, y);
    doc.text(`${stripDiacritics(ord.productName).slice(0, 32)} (${ord.sku})`, 78, y);
    doc.text(`${ord.qty}`, 146, y);
    doc.text(formatVndPlain(ord.totalVnd), 164, y);
    y += 6.8;
  });

  y += 4;
  doc.setDrawColor(203, 213, 225);
  doc.line(14, y, pageWidth - 14, y);
  y += 8;

  // Total & Unified VietQR Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, y, pageWidth - 28, 46, 3, 3, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text("TONG CONG NO CAN THANH TOAN:", 20, y + 10);
  doc.setTextColor(29, 78, 216);
  doc.setFontSize(15);
  doc.text(formatVndPlain(statement.totalDueVnd), 20, y + 19);

  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Ngan hang: ${bankCfg.bankShortName}  |  STK: ${bankCfg.accountNo}`, 20, y + 28);
  doc.text(`Chu TK: ${stripDiacritics(bankCfg.accountName)}`, 20, y + 34);
  doc.text(`Noi dung CK: ${transferDesc}`, 20, y + 40);

  if (qr.dataUrl) {
    doc.addImage(qr.dataUrl, "PNG", pageWidth - 54, y + 4, 36, 36);
  }

  const slug = stripDiacritics(statement.customerName)
    .replace(/[^A-Za-z0-9]+/g, "-")
    .slice(0, 24);
  doc.save(`ROAR-DoiSoatCongNo-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ============================================================================
// 5. 80mm Thermal POS Receipt PDF (K80 Printer Ready)
// ============================================================================

export async function exportThermalReceipt80mmPdf(
  order: RoarOrderRecord,
  brandName = "ROAR COFFEE",
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const bankCfg = loadBankVietQrConfig();
  const qr = await renderVietQrDataUrl({
    cfg: bankCfg,
    amountVnd: order.totalVnd,
    description: `ROAR ${order.orderCode}`,
    width: 180,
  });

  const doc = new jsPDF({ unit: "mm", format: [80, 158] });
  let y = 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(stripDiacritics(brandName).toUpperCase(), 40, y, { align: "center" });
  y += 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text("roarcoffee.vn  |  Xuong Rang Xay Moc", 40, y, { align: "center" });
  y += 4;
  doc.text("------------------------------------------------", 40, y, { align: "center" });
  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("PHIEU BAN HANG (K80)", 40, y, { align: "center" });
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.text(`Ma don: ${order.orderCode}`, 5, y);
  y += 4;
  doc.text(`Khach: ${stripDiacritics(order.customerName).slice(0, 32)}`, 5, y);
  y += 4;
  doc.text(`SDT: ${order.customerPhone}`, 5, y);
  y += 4;
  doc.text(`Ngay rang: ${order.roastDate} (${order.batchCode})`, 5, y);
  y += 4;
  doc.text("------------------------------------------------", 40, y, { align: "center" });
  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text(stripDiacritics(order.productName).slice(0, 38), 5, y);
  y += 4;
  doc.setFont("helvetica", "normal");
  doc.text(`SKU: ${order.sku} | ${stripDiacritics(order.grindType).slice(0, 22)}`, 5, y);
  y += 4;
  doc.text(
    `${order.qty} ${stripDiacritics(order.unit)} x ${formatVndPlain(order.unitPriceVnd)}`,
    5,
    y,
  );
  y += 5;
  doc.text("------------------------------------------------", 40, y, { align: "center" });
  y += 5.5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(`TONG: ${formatVndPlain(order.totalVnd)}`, 5, y);
  y += 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  const payLabel =
    order.paymentStatus === "paid"
      ? "DA THANH TOAN DU"
      : order.paymentStatus === "b2b_credit_15d"
        ? "CONG NO SI 15 NGAY"
        : "CHUA THANH TOAN (QUET VIETQR)";
  doc.text(`TT: ${payLabel}`, 5, y);
  y += 5;

  if (qr.dataUrl) {
    doc.addImage(qr.dataUrl, "PNG", 22, y, 36, 36);
    y += 39;
    doc.setFontSize(7);
    doc.text(`${bankCfg.bankShortName} - ${bankCfg.accountNo}`, 40, y, { align: "center" });
    y += 3.8;
    doc.text(`ND: ROAR ${order.orderCode}`, 40, y, { align: "center" });
    y += 5;
  }

  doc.setFontSize(7.2);
  doc.text("Cam on Quy Khach da dong hanh cung ROAR!", 40, y, { align: "center" });
  doc.save(`Bill-K80-${order.orderCode}.pdf`);
}

// ============================================================================
// 6. Roast QC & Cupping Log per Batch Code
// ============================================================================

export interface RoastQcLogRecord {
  batchCode: string;
  sku: string;
  roastDate: string;
  roastDurationMin: number; // e.g. 11.4
  firstCrackTempC: number; // e.g. 196
  dropTempC: number; // e.g. 211
  actualLossPct: number; // e.g. 17.8
  cuppingScore: number; // e.g. 85.5
  tastingNotes: string;
  roasterName: string;
  loggedAt: string;
}

const DEFAULT_ROAST_QC_LOGS: RoastQcLogRecord[] = [
  {
    batchCode: "LOT-ESP-261204A",
    sku: "ROAR-ESP-G500",
    roastDate: new Date().toISOString().slice(0, 10),
    roastDurationMin: 11.4,
    firstCrackTempC: 196,
    dropTempC: 211,
    actualLossPct: 17.6,
    cuppingScore: 85.5,
    tastingNotes: "Socola đen đậm, caramel nướng, hạt dẻ, hậu ngọt kéo dài, crema dày mịn.",
    roasterName: "Tổ Rang ROAR COFFEE®",
    loggedAt: "Hôm nay · 07:35",
  },
  {
    batchCode: "LOT-ARA-261204B",
    sku: "ROAR-ARABICA-CD",
    roastDate: new Date().toISOString().slice(0, 10),
    roastDurationMin: 10.6,
    firstCrackTempC: 194,
    dropTempC: 205,
    actualLossPct: 16.2,
    cuppingScore: 87.25,
    tastingNotes: "Hoa cam quýt thanh tao, mật ong rừng Cầu Đất, chua sáng sạch vị.",
    roasterName: "Tổ Rang ROAR COFFEE®",
    loggedAt: "Hôm nay · 08:20",
  },
];

export function loadRoastQcLogs(): RoastQcLogRecord[] {
  if (typeof window === "undefined") return DEFAULT_ROAST_QC_LOGS;
  try {
    const raw = window.localStorage.getItem(ROAST_QC_STORAGE_KEY);
    if (!raw) return DEFAULT_ROAST_QC_LOGS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as RoastQcLogRecord[])
      : DEFAULT_ROAST_QC_LOGS;
  } catch {
    return DEFAULT_ROAST_QC_LOGS;
  }
}

export function saveRoastQcLog(record: RoastQcLogRecord): RoastQcLogRecord[] {
  const existing = loadRoastQcLogs().filter(
    (r) => r.batchCode.toUpperCase() !== record.batchCode.toUpperCase(),
  );
  const next = [record, ...existing].slice(0, 100);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ROAST_QC_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  broadcastWorkspaceSync(
    "orders_updated",
    `Đã lưu hồ sơ QC & Cupping (${record.cuppingScore}/100) cho lô ${record.batchCode}!`,
  );
  return next;
}

export function getRoastQcForBatch(batchCode: string, sku?: string): RoastQcLogRecord | null {
  const logs = loadRoastQcLogs();
  const exact = logs.find((r) => r.batchCode.toUpperCase() === batchCode.toUpperCase());
  if (exact) return exact;
  if (sku) {
    const bySku = logs.find((r) => r.sku.toUpperCase() === sku.toUpperCase());
    if (bySku) return bySku;
  }
  return null;
}

export function formatStatementZaloReminder(st: B2BAgingCustomerStatement): string {
  const orderCodes = st.orders.map((o) => o.orderCode).join(", ");
  return `Chào ${st.customerName} ☕ Xưởng ROAR COFFEE® gửi bảng đối soát công nợ kỳ này gồm ${st.orders.length} đơn (${orderCodes}) với tổng số tiền ${formatVnd(st.totalDueVnd)}. Em có đính kèm file PDF đối soát kèm mã VietQR tổng, anh/chị kiểm tra giúp em nhé!`;
}
