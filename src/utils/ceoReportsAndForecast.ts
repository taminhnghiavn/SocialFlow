// Wave 3 Engine:
// 1. 7-Day Roast & Green Bean Demand Forecast (Pending Orders + Due Recurring B2B Subscriptions vs BOM Stock)
// 2. 1-Click CEO Monthly Executive Report Export (.PDF via lazy jsPDF & .XLSX via lazy SheetJS)
// 3. Offline Vietnamese Voice Quick-Order Parser (Web Speech API vi-VN)
// 4. Daily Auto-Snapshot Checkpoints (Max 7 days, strictly excluding auth/password hashes)

import type {
  AutomationScenario,
  ContactLead,
  FanpageAccount,
  PersonaProfile,
  ScheduledPost,
} from "../types/app";
import { loadAffiliates } from "./affiliateProgram";
import {
  computeOrderNetProfitVnd,
  loadOrders,
  type GrindType,
  type RoarOrderRecord,
} from "./orderLabelsPdf";
import { formatVnd, type CatalogProduct } from "./productCatalog";
import { loadRawMaterials } from "./rawMaterialsBom";
import { loadRecurringSubscriptions } from "./recurringSubscriptions";
import { computeCustomerLoyalty } from "./smartAutomationEngine";

const DAILY_SNAPSHOTS_KEY = "socialflow_daily_snapshots_v1";
const ROAST_LOSS_FACTOR = 0.82; // 18% roast weight loss

export interface SkuForecastRow {
  sku: string;
  productName: string;
  pendingUnits: number;
  recurringUnits: number;
  totalRoastedKg: number;
}

export interface SevenDayRoastForecast {
  pendingOrdersCount: number;
  dueSubsCount: number;
  pendingOrdersKg: number;
  recurringSubsKg: number;
  totalRoastedKg: number;
  requiredGreenBeansKg: number;
  requiredBagsCount: number;
  currentGreenStockKg: number;
  currentBagStock: number;
  greenShortageKg: number;
  bagShortageCount: number;
  skuBreakdown: SkuForecastRow[];
}

function estimateUnitKg(unit?: string, productName?: string): number {
  const txt = `${unit || ""} ${productName || ""}`.toLowerCase();
  if (txt.includes("1kg") || txt.includes("1 kg") || txt.includes("1000g")) return 1;
  if (txt.includes("250g")) return 0.25;
  if (txt.includes("200g")) return 0.2;
  return 0.5; // ROAR standard 500g bag / gift box
}

export function computeSevenDayRoastForecast(): SevenDayRoastForecast {
  const orders = loadOrders();
  const subs = loadRecurringSubscriptions();
  const materials = loadRawMaterials();

  const horizonMs = Date.now() + 7 * 86_400_000;
  const horizonIso = new Date(horizonMs).toISOString().slice(0, 10);

  const pendingOrders = orders.filter((o) => o.status === "pending_roast");
  const dueSubs = subs.filter((s) => s.active && s.nextRunDate <= horizonIso);

  const skuMap = new Map<string, SkuForecastRow>();
  let pendingOrdersKg = 0;
  let recurringSubsKg = 0;
  let requiredBagsCount = 0;

  for (const ord of pendingOrders) {
    const unitKg = estimateUnitKg(ord.unit, ord.productName);
    const kg = ord.qty * unitKg;
    pendingOrdersKg += kg;
    requiredBagsCount += ord.qty;
    const prev = skuMap.get(ord.sku) || {
      sku: ord.sku,
      productName: ord.productName,
      pendingUnits: 0,
      recurringUnits: 0,
      totalRoastedKg: 0,
    };
    prev.pendingUnits += ord.qty;
    prev.totalRoastedKg += kg;
    skuMap.set(ord.sku, prev);
  }

  for (const sub of dueSubs) {
    const unitKg = estimateUnitKg("500g", sub.sku);
    const kg = sub.qty * unitKg;
    recurringSubsKg += kg;
    requiredBagsCount += sub.qty;
    const prev = skuMap.get(sub.sku) || {
      sku: sub.sku,
      productName: sub.sku,
      pendingUnits: 0,
      recurringUnits: 0,
      totalRoastedKg: 0,
    };
    prev.recurringUnits += sub.qty;
    prev.totalRoastedKg += kg;
    skuMap.set(sub.sku, prev);
  }

  const totalRoastedKg = pendingOrdersKg + recurringSubsKg;
  const requiredGreenBeansKg =
    totalRoastedKg > 0 ? Number((totalRoastedKg / ROAST_LOSS_FACTOR).toFixed(2)) : 0;

  const currentGreenStockKg = materials
    .filter((m) => m.category === "green_bean")
    .reduce((sum, m) => sum + m.stockQty, 0);

  const currentBagStock = materials
    .filter((m) => m.category === "packaging" && /zipper|tui|túi|bag/i.test(m.name))
    .reduce((sum, m) => sum + m.stockQty, 0);

  const greenShortageKg = Math.max(0, Number((requiredGreenBeansKg - currentGreenStockKg).toFixed(2)));
  const bagShortageCount = Math.max(0, requiredBagsCount - currentBagStock);

  const skuBreakdown = Array.from(skuMap.values()).sort(
    (a, b) => b.totalRoastedKg - a.totalRoastedKg,
  );

  return {
    pendingOrdersCount: pendingOrders.length,
    dueSubsCount: dueSubs.length,
    pendingOrdersKg: Number(pendingOrdersKg.toFixed(2)),
    recurringSubsKg: Number(recurringSubsKg.toFixed(2)),
    totalRoastedKg: Number(totalRoastedKg.toFixed(2)),
    requiredGreenBeansKg,
    requiredBagsCount,
    currentGreenStockKg: Number(currentGreenStockKg.toFixed(2)),
    currentBagStock,
    greenShortageKg,
    bagShortageCount,
    skuBreakdown,
  };
}

function stripDiacritics(input: string): string {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function formatVndPlain(amount: number): string {
  return `${Math.round(amount).toLocaleString("en-US")} VND`;
}

function buildCeoFinancialSummary(orders: RoarOrderRecord[]) {
  const affiliates = loadAffiliates();
  let totalRevenue = 0;
  let totalCogs = 0;
  let totalShipping = 0;
  let totalNetProfit = 0;
  let paidRevenue = 0;
  let unpaidReceivables = 0;

  const skuAgg = new Map<string, { sku: string; name: string; qty: number; revenue: number; profit: number }>();
  const clientAgg = new Map<string, { name: string; phone: string; orders: number; total: number; tier: string }>();
  const ctvAgg = new Map<string, { code: string; name: string; orders: number; revenue: number; commission: number }>();

  for (const ord of orders) {
    const p = computeOrderNetProfitVnd(ord);
    totalRevenue += ord.totalVnd;
    totalCogs += p.cogsVnd;
    totalShipping += p.shippingVnd;
    totalNetProfit += p.netProfitVnd;
    if (ord.paymentStatus === "paid") {
      paidRevenue += ord.totalVnd;
    } else {
      unpaidReceivables += ord.totalVnd;
    }

    const s = skuAgg.get(ord.sku) || {
      sku: ord.sku,
      name: ord.productName,
      qty: 0,
      revenue: 0,
      profit: 0,
    };
    s.qty += ord.qty;
    s.revenue += ord.totalVnd;
    s.profit += p.netProfitVnd;
    skuAgg.set(ord.sku, s);

    const phoneKey = ord.customerPhone.replace(/[^0-9]/g, "") || ord.customerName;
    const loyalty = computeCustomerLoyalty(ord.customerPhone, orders);
    const c = clientAgg.get(phoneKey) || {
      name: ord.customerName,
      phone: ord.customerPhone,
      orders: 0,
      total: 0,
      tier: loyalty.labelVi.split(" (")[0],
    };
    c.orders += 1;
    c.total += ord.totalVnd;
    clientAgg.set(phoneKey, c);

    if (ord.refCode) {
      const aff = affiliates.find((a) => a.code === ord.refCode);
      const ratePct = aff?.commissionRatePct ?? 10;
      const comm = Math.round((ord.totalVnd * ratePct) / 100);
      const row = ctvAgg.get(ord.refCode) || {
        code: ord.refCode,
        name: aff?.name || ord.refCode,
        orders: 0,
        revenue: 0,
        commission: 0,
      };
      row.orders += 1;
      row.revenue += ord.totalVnd;
      row.commission += comm;
      ctvAgg.set(ord.refCode, row);
    }
  }

  const marginPct = totalRevenue > 0 ? Math.round((totalNetProfit / totalRevenue) * 100) : 0;

  return {
    orderCount: orders.length,
    totalRevenue,
    totalCogs,
    totalShipping,
    totalNetProfit,
    marginPct,
    paidRevenue,
    unpaidReceivables,
    topSkus: Array.from(skuAgg.values()).sort((a, b) => b.revenue - a.revenue),
    topClients: Array.from(clientAgg.values()).sort((a, b) => b.total - a.total),
    affiliatesReport: Array.from(ctvAgg.values()).sort((a, b) => b.commission - a.commission),
  };
}

export async function exportCeoMonthlyReportPdf(brandName = "ROAR COFFEE"): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const orders = loadOrders();
  const summary = buildCeoFinancialSummary(orders);
  const forecast = computeSevenDayRoastForecast();
  const monthStamp = new Date().toISOString().slice(0, 7);

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 34, "F");
  doc.setTextColor(251, 191, 36);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(`${stripDiacritics(brandName).toUpperCase()} — CEO MONTHLY REPORT`, 14, 15);
  doc.setTextColor(226, 232, 240);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    `Ky bao cao: ${monthStamp}  |  Xuat luc: ${new Date().toLocaleString("en-GB")}  |  Tong don: ${summary.orderCount}`,
    14,
    24,
  );

  // KPI Grid (2x2)
  let y = 42;
  const kpis = [
    { label: "TONG DOANH THU", val: formatVndPlain(summary.totalRevenue), sub: `Da thu: ${formatVndPlain(summary.paidRevenue)}` },
    { label: "LAI RONG THUC NHAN (COGS)", val: formatVndPlain(summary.totalNetProfit), sub: `Bien loi nhuan: ~${summary.marginPct}%` },
    { label: "CONG NO & CHUA THU TIEN", val: formatVndPlain(summary.unpaidReceivables), sub: "Bao gom don Net-15 & COD" },
    { label: "DU BAO RANG 7 NGAY TOI", val: `${forecast.totalRoastedKg.toFixed(1)} kg thanh pham`, sub: `Can ${forecast.requiredGreenBeansKg.toFixed(1)} kg nhan xanh (18% loss)` },
  ];

  kpis.forEach((k, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 14 + col * 93;
    const ky = y + row * 22;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, ky, 89, 18, 2, 2, "FD");
    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text(k.label, x + 3.5, ky + 5.5);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(11);
    doc.text(k.val, x + 3.5, ky + 11.5);
    doc.setTextColor(71, 85, 105);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(k.sub, x + 3.5, ky + 16);
  });

  y += 50;

  // Section 1: Top SKUs
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("1. TOP SAN PHAM (SKU) THEO DOANH THU & LAI RONG", 14, y);
  y += 5;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, pageWidth - 28, 7, "F");
  doc.setFontSize(8);
  doc.text("SKU", 16, y + 4.8);
  doc.text("Ten san pham", 48, y + 4.8);
  doc.text("SL", 122, y + 4.8);
  doc.text("Doanh thu", 136, y + 4.8);
  doc.text("Lai rong", 168, y + 4.8);
  y += 10;

  doc.setFont("helvetica", "normal");
  summary.topSkus.slice(0, 7).forEach((s) => {
    doc.text(stripDiacritics(s.sku).slice(0, 18), 16, y);
    doc.text(stripDiacritics(s.name).slice(0, 38), 48, y);
    doc.text(String(s.qty), 122, y);
    doc.text(formatVndPlain(s.revenue), 136, y);
    doc.text(formatVndPlain(s.profit), 168, y);
    y += 6.2;
  });

  y += 5;
  // Section 2: Top VIP Clients
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("2. TOP KHACH HANG VIP & QUAN SI", 14, y);
  y += 5;
  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, pageWidth - 28, 7, "F");
  doc.setFontSize(8);
  doc.text("Khach hang", 16, y + 4.8);
  doc.text("SDT", 84, y + 4.8);
  doc.text("Hang VIP", 116, y + 4.8);
  doc.text("So don", 150, y + 4.8);
  doc.text("Tong chi tieu", 166, y + 4.8);
  y += 10;

  doc.setFont("helvetica", "normal");
  summary.topClients.slice(0, 6).forEach((c) => {
    doc.text(stripDiacritics(c.name).slice(0, 34), 16, y);
    doc.text(c.phone.slice(0, 14), 84, y);
    doc.text(stripDiacritics(c.tier).slice(0, 18), 116, y);
    doc.text(String(c.orders), 152, y);
    doc.text(formatVndPlain(c.total), 166, y);
    y += 6.2;
  });

  if (summary.affiliatesReport.length > 0 && y < 245) {
    y += 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("3. DOI SOAT HOA HONG CTV / BARISTA", 14, y);
    y += 6;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    summary.affiliatesReport.slice(0, 5).forEach((a) => {
      doc.text(
        `- ${a.code} (${stripDiacritics(a.name)}): ${a.orders} don | Doanh so ${formatVndPlain(a.revenue)} | Hoa hong: ${formatVndPlain(a.commission)}`,
        16,
        y,
      );
      y += 5.8;
    });
  }

  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    "Bao cao duoc tong hop tu dong tu he thong SocialFlow ROAR COFFEE®.",
    14,
    286,
  );

  doc.save(`ROAR-CEO-BaoCaoThang-${monthStamp}.pdf`);
}

export async function exportCeoMonthlyReportExcel(): Promise<void> {
  const XLSX = await import("xlsx");
  const orders = loadOrders();
  const summary = buildCeoFinancialSummary(orders);
  const forecast = computeSevenDayRoastForecast();
  const monthStamp = new Date().toISOString().slice(0, 7);

  const wb = XLSX.utils.book_new();

  // Sheet 1: TongQuan_CEO
  const overviewRows = [
    { "Chỉ số điều hành": "Kỳ báo cáo", "Giá trị": monthStamp },
    { "Chỉ số điều hành": "Tổng số đơn hàng", "Giá trị": summary.orderCount },
    { "Chỉ số điều hành": "Tổng doanh thu (VND)", "Giá trị": summary.totalRevenue },
    { "Chỉ số điều hành": "Tổng giá vốn COGS (VND)", "Giá trị": summary.totalCogs },
    { "Chỉ số điều hành": "Chi phí giao vận (VND)", "Giá trị": summary.totalShipping },
    { "Chỉ số điều hành": "Lãi ròng thực nhận (VND)", "Giá trị": summary.totalNetProfit },
    { "Chỉ số điều hành": "Biên lợi nhuận ròng (%)", "Giá trị": `${summary.marginPct}%` },
    { "Chỉ số điều hành": "Đã thu tiền (VND)", "Giá trị": summary.paidRevenue },
    { "Chỉ số điều hành": "Công nợ & Chưa thu (VND)", "Giá trị": summary.unpaidReceivables },
    { "Chỉ số điều hành": "Dự báo rang 7 ngày tới (kg)", "Giá trị": forecast.totalRoastedKg },
    { "Chỉ số điều hành": "Nhu cầu nhân xanh 7 ngày (kg, hao hụt 18%)", "Giá trị": forecast.requiredGreenBeansKg },
    { "Chỉ số điều hành": "Thiếu hụt nhân xanh cần nhập (kg)", "Giá trị": forecast.greenShortageKg },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(overviewRows), "TongQuan_CEO");

  // Sheet 2: SoDonHang
  const orderRows = orders.map((o) => {
    const net = computeOrderNetProfitVnd(o);
    return {
      "Mã đơn": o.orderCode,
      "Ngày tạo": o.createdAtLabel,
      "Khách hàng": o.customerName,
      "SĐT": o.customerPhone,
      "Địa chỉ": o.shippingAddress,
      "SKU": o.sku,
      "Sản phẩm": o.productName,
      "Số lượng": o.qty,
      "Đơn vị": o.unit,
      "Cỡ xay": o.grindType,
      "Ngày rang": o.roastDate,
      "Mã Lô": o.batchCode,
      "Trạng thái đơn": o.status,
      "Thanh toán": o.paymentStatus || "unpaid",
      "Doanh thu (VND)": o.totalVnd,
      "Giá vốn (VND)": net.cogsVnd,
      "Lãi ròng (VND)": net.netProfitVnd,
      "Biên lãi (%)": net.marginPct,
      "Mã CTV": o.refCode || "",
      "Vận đơn": o.trackingCode ? `${o.carrier || ""} ${o.trackingCode}` : "",
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(orderRows), "SoDonHang");

  // Sheet 3: KhachVIP_CTV
  const vipRows = summary.topClients.map((c) => ({
    "Khách hàng": c.name,
    "SĐT": c.phone,
    "Hạng VIP": c.tier,
    "Số đơn": c.orders,
    "Tổng chi tiêu (VND)": c.total,
    "Hiển thị": formatVnd(c.total),
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(vipRows), "KhachVIP");

  if (summary.affiliatesReport.length > 0) {
    const ctvRows = summary.affiliatesReport.map((a) => ({
      "Mã CTV": a.code,
      "Tên đối tác": a.name,
      "Số đơn": a.orders,
      "Doanh số (VND)": a.revenue,
      "Hoa hồng (VND)": a.commission,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ctvRows), "HoaHong_CTV");
  }

  XLSX.writeFile(wb, `ROAR-CEO-SoKeToan-${monthStamp}.xlsx`);
}

// ============================================================================
// Offline Vietnamese Voice Quick-Order Parser (Web Speech API vi-VN)
// ============================================================================

export interface ParsedVoiceOrder {
  customerName?: string;
  phone?: string;
  address?: string;
  qty?: number;
  sku?: string;
  grindType?: GrindType;
  pricingTier?: "wholesale" | "retail";
}

export function parseVietnameseVoiceOrder(
  transcript: string,
  catalog: CatalogProduct[],
): ParsedVoiceOrder {
  const raw = transcript.trim();
  const lower = raw.toLowerCase();
  const result: ParsedVoiceOrder = {};

  // 1. Extract Vietnamese phone number (allowing spaces/dots between digits)
  const phoneMatch = raw.match(/(?:\+?84|0)(?:[\s.-]?\d){8,10}/);
  if (phoneMatch) {
    const digits = phoneMatch[0].replace(/[^0-9]/g, "");
    if (digits.length >= 9 && digits.length <= 11) {
      result.phone = digits.startsWith("84") ? `0${digits.slice(2)}` : digits;
    }
  }

  // 2. Extract quantity (e.g. "20 gói", "10 ký", "5 hộp", "đặt 12")
  const qtyMatch =
    lower.match(/(\d{1,4})\s*(?:gói|goi|túi|tui|kg|ký|ky|hộp|hop|bịch|bich|set|bộ|bo|thùng|thung)/i) ||
    lower.match(/(?:đặt|dat|lấy|lay|mua|gửi|gui)\s+(\d{1,4})\b/i);
  if (qtyMatch) {
    const parsedQty = Number(qtyMatch[1]);
    if (parsedQty >= 1 && parsedQty <= 5000) {
      result.qty = parsedQty;
      result.pricingTier = parsedQty >= 10 ? "wholesale" : "retail";
    }
  }
  if (/\b(?:giá sỉ|gia si|b2b|lấy sỉ|quán)\b/i.test(lower)) {
    result.pricingTier = "wholesale";
  } else if (/\b(?:giá lẻ|gia le|uống thử|mua lẻ)\b/i.test(lower)) {
    result.pricingTier = "retail";
  }

  // 3. Grind Type
  if (/pha\s*máy|espresso|máy\s*pha/i.test(lower)) {
    result.grindType = "Xay Pha Máy (Espresso)";
  } else if (/pha\s*phin|phin/i.test(lower)) {
    result.grindType = "Xay Pha Phin";
  } else if (/v60|pour|pha\s*giấy|drip/i.test(lower)) {
    result.grindType = "Xay Pour-Over V60";
  } else if (/nguyên\s*hạt|hạt\s*rang|whole/i.test(lower)) {
    result.grindType = "Nguyên hạt (Whole Bean)";
  }

  // 4. Match Catalog SKU by keywords or name tokens
  let bestSku: string | undefined;
  let bestScore = 0;
  for (const item of catalog) {
    let score = 0;
    const normSku = item.sku.toLowerCase();
    const normName = item.name.toLowerCase();
    if (lower.includes(normSku)) score += 10;
    for (const kw of item.keywords) {
      if (kw.length >= 3 && lower.includes(kw.toLowerCase())) score += 3;
    }
    const nameTokens = normName.split(/[\s\-–(),/]+/).filter((t) => t.length >= 3);
    for (const tk of nameTokens) {
      if (lower.includes(tk)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestSku = item.sku;
    }
  }
  if (bestSku && bestScore >= 2) {
    result.sku = bestSku;
  }

  // 5. Extract Customer Name (e.g. "Anh Hùng", "Chị Lan", "Quán Mộc Coffee")
  const nameMatch = raw.match(
    /(?:^|,\s*|\b)((?:Anh|Chị|Chi|Cô|Co|Chú|Chu|Em|Quán|Quan|Công ty|Khách)\s+[A-Za-zÀ-ỹ]+(?:\s+[A-Za-zÀ-ỹ]+){0,3})/i,
  );
  if (nameMatch) {
    const cleaned = nameMatch[1]
      .replace(/\b(?:đặt|dat|lấy|lay|mua|giao|số|sdt|điện thoại)\b.*$/i, "")
      .trim();
    if (cleaned.length >= 3) {
      result.customerName = cleaned;
    }
  }

  // 6. Extract Shipping Address (after "giao về / giao tại / giao / địa chỉ")
  const addrMatch = raw.match(
    /(?:giao\s*(?:về|ve|tại|tai|ở|o|đến|den)?|địa\s*chỉ|dia\s*chi)\s+([^,.;]+(?:,\s*[^,.;]+)?)/i,
  );
  if (addrMatch) {
    const cleanedAddr = addrMatch[1]
      .replace(/\b(?:đặt|dat|lấy|lay|mua|xay|nguyên hạt)\b.*$/i, "")
      .trim();
    if (cleanedAddr.length >= 4) {
      result.address = cleanedAddr;
    }
  }

  return result;
}

// ============================================================================
// Daily Auto-Snapshot (Max 7 checkpoints, ZERO auth/password hashes)
// ============================================================================

export interface DailyWorkspaceSnapshot {
  id: string; // YYYY-MM-DD
  savedAtLabel: string;
  counts: {
    fanpages: number;
    posts: number;
    contacts: number;
    orders: number;
  };
  data: {
    fanpages: FanpageAccount[];
    posts: ScheduledPost[];
    contacts: ContactLead[];
    scenarios: AutomationScenario[];
    persona: PersonaProfile;
    orders: RoarOrderRecord[];
  };
}

export function loadDailySnapshots(): DailyWorkspaceSnapshot[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DAILY_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DailyWorkspaceSnapshot[]) : [];
  } catch {
    return [];
  }
}

export function saveDailyAutoSnapshot(payload: {
  fanpages: FanpageAccount[];
  posts: ScheduledPost[];
  contacts: ContactLead[];
  scenarios: AutomationScenario[];
  persona: PersonaProfile;
}): DailyWorkspaceSnapshot {
  const todayId = new Date().toISOString().slice(0, 10);
  const orders = loadOrders();
  const snapshot: DailyWorkspaceSnapshot = {
    id: todayId,
    savedAtLabel: new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    counts: {
      fanpages: payload.fanpages.length,
      posts: payload.posts.length,
      contacts: payload.contacts.length,
      orders: orders.length,
    },
    data: {
      fanpages: payload.fanpages,
      posts: payload.posts,
      contacts: payload.contacts,
      scenarios: payload.scenarios,
      persona: payload.persona,
      orders,
    },
  };

  if (typeof window !== "undefined") {
    try {
      const existing = loadDailySnapshots().filter((s) => s.id !== todayId);
      const next = [snapshot, ...existing].slice(0, 7);
      window.localStorage.setItem(DAILY_SNAPSHOTS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }

  return snapshot;
}

export function buildOrderTrackUrl(orderCode: string): string {
  const origin =
    typeof window !== "undefined" && window.location.origin
      ? `${window.location.origin}${window.location.pathname}`
      : "https://www.roarcoffee.vn/";
  const params = new URLSearchParams();
  params.set("track", "1");
  if (orderCode.trim()) params.set("code", orderCode.trim());
  return `${origin}?${params.toString()}`;
}
