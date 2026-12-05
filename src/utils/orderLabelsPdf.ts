import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { buildSelfOrderPortalUrl } from "./affiliateProgram";
import { formatVnd } from "./productCatalog";
import { renderVietQrDataUrl } from "./vietQrGenerator";

export type OrderStatus = "pending_roast" | "packing" | "shipping" | "completed";
export type PaymentStatus = "unpaid" | "deposit_paid" | "b2b_credit_15d" | "paid";
export type GrindType = "Nguyên hạt (Whole Bean)" | "Xay Pha Máy (Espresso)" | "Xay Pha Phin" | "Xay Pour-Over V60";

export interface RoarOrderRecord {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  unitPriceVnd: number;
  unitCostVnd?: number; // Giá vốn mỗi gói/hộp (hạt nhân + rang + bao bì)
  shippingFeeVnd?: number; // Phí giao hàng / vận chuyển thực tế
  totalVnd: number;
  grindType: GrindType;
  roastDate: string; // YYYY-MM-DD
  batchCode: string;
  status: OrderStatus;
  paymentStatus?: PaymentStatus;
  refCode?: string; // Mã CTV / Giới thiệu
  carrier?: "GHTK" | "GHN" | "ViettelPost";
  trackingCode?: string;
  bankTxRef?: string;
  paidAtLabel?: string;
  careSentAt?: string;
  createdAtLabel: string;
}

const ORDERS_STORAGE_KEY = "socialflow_orders_v1";

export const INITIAL_ROAR_ORDERS: RoarOrderRecord[] = [
  {
    id: "ord-1",
    orderCode: "DH-ROAR-1204-101",
    customerName: "Nguyễn Hoàng Long",
    customerPhone: "0908445123",
    shippingAddress: "Mộc Espresso, 45 Võ Văn Ngân, TP. Thủ Đức, TP.HCM",
    sku: "ROAR-ESP-G500",
    productName: "ROAR Espresso Gold (Blend Robusta Honey + Arabica Cầu Đất)",
    unit: "Gói 500g",
    qty: 20,
    unitPriceVnd: 175000,
    unitCostVnd: 112000,
    shippingFeeVnd: 45000,
    totalVnd: 3325000,
    grindType: "Nguyên hạt (Whole Bean)",
    roastDate: new Date().toISOString().slice(0, 10),
    batchCode: "LOT-ESP-2612A",
    status: "pending_roast",
    paymentStatus: "b2b_credit_15d",
    refCode: "BARISTA_KHOA",
    createdAtLabel: "Hôm nay · 08:45",
  },
  {
    id: "ord-2",
    orderCode: "DH-ROAR-1204-102",
    customerName: "Trần Minh Thư",
    customerPhone: "0912889456",
    shippingAddress: "Công ty TNHH An Khang, Quận 1, TP.HCM",
    sku: "ROAR-GIFT-RES",
    productName: "Hộp Quà Doanh Nghiệp ROAR Signature Reserve (In Logo Riêng)",
    unit: "Hộp cao cấp",
    qty: 30,
    unitPriceVnd: 520000,
    unitCostVnd: 315000,
    shippingFeeVnd: 120000,
    totalVnd: 14820000,
    grindType: "Xay Pha Phin",
    roastDate: new Date().toISOString().slice(0, 10),
    batchCode: "LOT-GIFT-2612B",
    status: "packing",
    paymentStatus: "paid",
    refCode: "THU_VIP",
    createdAtLabel: "Hôm nay · 09:20",
  },
];

export function computeOrderNetProfitVnd(order: RoarOrderRecord): {
  cogsVnd: number;
  shippingVnd: number;
  netProfitVnd: number;
  marginPct: number;
} {
  const unitCost =
    typeof order.unitCostVnd === "number" && order.unitCostVnd > 0
      ? order.unitCostVnd
      : Math.round(order.unitPriceVnd * 0.62);
  const cogsVnd = unitCost * order.qty;
  const shippingVnd = typeof order.shippingFeeVnd === "number" ? order.shippingFeeVnd : 35000;
  const netProfitVnd = order.totalVnd - cogsVnd - shippingVnd;
  const marginPct = order.totalVnd > 0 ? Math.round((netProfitVnd / order.totalVnd) * 100) : 0;
  return { cogsVnd, shippingVnd, netProfitVnd, marginPct };
}

export function loadOrders(): RoarOrderRecord[] {
  if (typeof window === "undefined") return INITIAL_ROAR_ORDERS;
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return INITIAL_ROAR_ORDERS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as RoarOrderRecord[])
      : INITIAL_ROAR_ORDERS;
  } catch {
    return INITIAL_ROAR_ORDERS;
  }
}

export function saveOrders(items: RoarOrderRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function stripDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function addMonthsLabel(isoDate: string, months: number): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  const d = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export async function exportDeliveryNotePdf(
  order: RoarOrderRecord,
  senderName: string,
): Promise<void> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  // Top Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595, 82, "F");
  doc.setTextColor(251, 191, 36);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("ROAR COFFEE® - PHIEU GIAO HANG / PACKING SLIP", 42, 40);
  doc.setTextColor(226, 232, 240);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(
    `Ma don: ${order.orderCode}  |  Ngay rang (Roast Date): ${order.roastDate}  |  Ma lo: ${order.batchCode}`,
    42,
    62,
  );

  // Shipping & Sender Box
  let y = 108;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(42, y, 511, 86, 6, 6, "FD");

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("NGUOI NHAN / SHIP TO:", 56, y + 22);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text(`Ho ten: ${stripDiacritics(order.customerName)}`, 56, y + 40);
  doc.text(`Dien thoai: ${stripDiacritics(order.customerPhone)}`, 56, y + 56);
  const addrLines = doc.splitTextToSize(`Dia chi: ${stripDiacritics(order.shippingAddress)}`, 320);
  doc.text(addrLines, 56, y + 72);

  doc.setFont("helvetica", "bold");
  doc.text("XUONG RANG XUAT KHO:", 385, y + 22);
  doc.setFont("helvetica", "normal");
  doc.text(stripDiacritics(senderName), 385, y + 40);
  doc.text("Website: roarcoffee.vn", 385, y + 56);
  doc.text(`HSD tot nhat: ${addMonthsLabel(order.roastDate, 6)}`, 385, y + 72);

  // Item Table
  y += 116;
  doc.setFillColor(241, 245, 249);
  doc.rect(42, y, 511, 26, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text("MA SKU & SAN PHAM", 54, y + 17);
  doc.text("CO XAY", 295, y + 17);
  doc.text("SL", 405, y + 17, { align: "right" });
  doc.text("THANH TIEN", 543, y + 17, { align: "right" });

  y += 42;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  const prodLines = doc.splitTextToSize(`[${order.sku}] ${stripDiacritics(order.productName)}`, 230);
  doc.text(prodLines, 54, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(stripDiacritics(order.grindType), 295, y);
  doc.text(`${order.qty} ${stripDiacritics(order.unit)}`, 405, y, { align: "right" });
  doc.setFont("helvetica", "bold");
  doc.text(`${Math.round(order.totalVnd).toLocaleString("en-US")} VND`, 543, y, { align: "right" });

  y += Math.max(40, prodLines.length * 14 + 24);
  doc.setDrawColor(203, 213, 225);
  doc.line(42, y, 553, y);

  y += 28;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(37, 99, 235);
  doc.text(
    `TONG THANH TOAN / VIETQR: ${Math.round(order.totalVnd).toLocaleString("en-US")} VND`,
    543,
    y,
    { align: "right" },
  );

  // Embedded VietQR Instant Bank Transfer Box
  y += 22;
  const vietQr = await renderVietQrDataUrl({
    amountVnd: order.totalVnd,
    description: `${order.orderCode} ${order.customerName}`,
    width: 220,
  });

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(42, y, 511, 116, 6, 6, "FD");
  doc.addImage(vietQr.dataUrl, "PNG", 54, y + 10, 96, 96);

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("QUET MA VIETQR THANH TOAN NHANH 24/7", 166, y + 28);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(`Ngan hang: ${vietQr.cfg.bankShortName} (BIN ${vietQr.cfg.bankBin})`, 166, y + 48);
  doc.text(`So tai khoan: ${vietQr.cfg.accountNo}`, 166, y + 64);
  doc.text(`Chu tai khoan: ${stripDiacritics(vietQr.cfg.accountName)}`, 166, y + 80);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(37, 99, 235);
  doc.text(`Noi dung CK: ${order.orderCode}`, 166, y + 98);

  // Signatures
  y += 154;
  doc.setTextColor(51, 65, 85);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.text("NGUOI XUAT KHO / XUONG RANG", 120, y, { align: "center" });
  doc.text("KHACH HANG KY NHAN", 445, y, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text("(Ky, ghi ro ho ten)", 120, y + 16, { align: "center" });
  doc.text("(Da kiem tra du so luong & ngay rang)", 445, y + 16, { align: "center" });

  doc.save(`PhieuGiaoHang-${order.orderCode}.pdf`);
}

export async function renderRoastDateBagLabelPng(order: RoarOrderRecord): Promise<string> {
  const canvas = document.createElement("canvas");
  const w = 900;
  const h = 600;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Clean thermal/kraft-inspired studio sticker layout
  ctx.fillStyle = "#FFFDF9";
  ctx.fillRect(0, 0, w, h);

  // Outer crisp border
  ctx.strokeStyle = "#0F172A";
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Dark Brand Header Band
  ctx.fillStyle = "#0F172A";
  ctx.fillRect(18, 18, w - 36, 108);

  ctx.fillStyle = "#F59E0B";
  ctx.font = "800 40px system-ui, -apple-system, sans-serif";
  ctx.fillText("ROAR COFFEE®", 48, 76);

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "600 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("KHƠI BẢN LĨNH. ĐẬM CHẤT RIÊNG. · 100% RANG MỘC", 48, 108);

  ctx.fillStyle = "#F59E0B";
  ctx.font = "700 22px ui-monospace, SFMono-Regular, monospace";
  ctx.textAlign = "right";
  ctx.fillText(order.sku, w - 48, 76);
  ctx.textAlign = "left";

  // Product Name
  ctx.fillStyle = "#0F172A";
  ctx.font = "800 32px system-ui, -apple-system, sans-serif";
  const words = order.productName.split(" ");
  let line1 = "";
  let line2 = "";
  for (const word of words) {
    if (ctx.measureText(`${line1} ${word}`).width < 580 && !line2) {
      line1 = line1 ? `${line1} ${word}` : word;
    } else {
      line2 = line2 ? `${line2} ${word}` : word;
    }
  }
  ctx.fillText(line1, 48, 178);
  if (line2) ctx.fillText(line2.slice(0, 42), 48, 218);

  // Roast Date & Batch Specs Grid (Left)
  const specY = 258;
  ctx.fillStyle = "#F8FAFC";
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(48, specY, 550, 215, 14);
  ctx.fill();
  ctx.stroke();

  const rows: [string, string][] = [
    ["NGÀY RANG (ROAST DATE):", order.roastDate],
    ["MÃ LÔ XƯỞNG (BATCH):", order.batchCode],
    ["CỠ XAY / CHẾ BIẾN:", order.grindType],
    ["HẠN DÙNG TỐT NHẤT:", addMonthsLabel(order.roastDate, 6)],
    ["KHÁCH / QUÁN NHẬN:", `${order.customerName} (${order.qty} ${order.unit})`],
  ];

  rows.forEach(([label, val], idx) => {
    const ry = specY + 38 + idx * 38;
    ctx.fillStyle = "#64748B";
    ctx.font = "700 18px system-ui, -apple-system, sans-serif";
    ctx.fillText(label, 68, ry);
    ctx.fillStyle = idx === 0 ? "#B45309" : "#0F172A";
    ctx.font = "700 20px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText(val.slice(0, 26), 316, ry);
  });

  // Right QR Code Block for 1-Click Self-Order Reorder Portal
  const qrSize = 210;
  const qrX = w - 48 - qrSize;
  const qrY = specY - 4;
  const qrUrl = buildSelfOrderPortalUrl({
    sku: order.sku,
    lot: order.batchCode,
    refCode: order.refCode,
  });
  const qrDataUrl = await QRCode.toDataURL(qrUrl, {
    width: qrSize,
    margin: 1,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });

  await new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = qrDataUrl;
  });

  ctx.fillStyle = "#0F172A";
  ctx.font = "700 16px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("QUÉT QR XEM CÁCH PHA", qrX + qrSize / 2, qrY + qrSize + 24);
  ctx.fillStyle = "#2563EB";
  ctx.font = "600 15px system-ui, -apple-system, sans-serif";
  ctx.fillText("& ĐẶT TÁI ĐƠN NHANH", qrX + qrSize / 2, qrY + qrSize + 46);
  ctx.textAlign = "left";

  // Bottom Footer Line
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, h - 76);
  ctx.lineTo(w - 48, h - 76);
  ctx.stroke();

  ctx.fillStyle = "#475569";
  ctx.font = "600 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Đơn #${order.orderCode} · ${formatVnd(order.totalVnd)} · www.roarcoffee.vn`,
    48,
    h - 42,
  );

  return canvas.toDataURL("image/png");
}

// Unified 1-File Batch Print PDF: Page 1 Roast Batch Summary + Following Pages Order Delivery & QR Labels
export async function exportBatchOrdersPackPdf(
  orders: RoarOrderRecord[],
  options?: { hidePrices?: boolean },
): Promise<void> {
  if (!orders.length) return;
  const hidePrices = Boolean(options?.hidePrices);
  const { jsPDF: JsPdfCtor } = await import("jspdf");
  const doc = new JsPdfCtor({ orientation: "portrait", unit: "mm", format: "a4" });
  const today = new Date().toISOString().slice(0, 10);

  // PAGE 1: Consolidated Roast Batch & Grind Summary Sheet
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 28, "F");
  doc.setTextColor(251, 191, 36);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("ROAR COFFEE - LENH RANG & IN GOP HANG LOAT", 14, 13);
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(
    `Ngay in: ${today}  |  Tong so don: ${orders.length}  |  www.roarcoffee.vn`,
    14,
    21,
  );

  // Consolidate by SKU + Grind
  const skuMap = new Map<string, { sku: string; name: string; grind: string; qty: number; unit: string }>();
  for (const o of orders) {
    const key = `${o.sku}__${o.grindType}`;
    const prev = skuMap.get(key);
    if (prev) {
      prev.qty += o.qty;
    } else {
      skuMap.set(key, {
        sku: o.sku,
        name: stripDiacritics(o.productName),
        grind: stripDiacritics(o.grindType),
        qty: o.qty,
        unit: stripDiacritics(o.unit),
      });
    }
  }

  let y = 38;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("1. TONG HOP ME RANG & COI XAY HOM NAY", 14, y);
  y += 6;

  doc.setFillColor(241, 245, 249);
  doc.rect(14, y, 182, 8, "F");
  doc.setFontSize(9);
  doc.text("SKU", 16, y + 5.5);
  doc.text("San pham", 48, y + 5.5);
  doc.text("Muc xay", 122, y + 5.5);
  doc.text("So luong", 172, y + 5.5);
  y += 12;

  doc.setFont("helvetica", "normal");
  for (const row of skuMap.values()) {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.text(row.sku.slice(0, 16), 16, y);
    doc.text(row.name.slice(0, 38), 48, y);
    doc.text(row.grind.slice(0, 24), 122, y);
    doc.setFont("helvetica", "bold");
    doc.text(`${row.qty} ${row.unit}`, 172, y);
    doc.setFont("helvetica", "normal");
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 2.5, 196, y + 2.5);
    y += 8;
  }

  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("2. DANH SACH DON TRONG DOT IN", 14, y);
  y += 7;
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  for (const o of orders) {
    if (y > 272) {
      doc.addPage();
      y = 20;
    }
    const priceSuffix = hidePrices ? "" : `  |  ${stripDiacritics(formatVnd(o.totalVnd))}`;
    doc.text(
      `[ ] ${o.orderCode} - ${stripDiacritics(o.customerName)} (${o.customerPhone}) - ${o.qty}x ${o.sku}${priceSuffix}`,
      14,
      y,
    );
    y += 6;
  }

  // SUBSEQUENT PAGES: 1 Page per Order (Delivery Note + Embedded Scannable QR Bag Label)
  for (const order of orders) {
    doc.addPage();
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 22, "F");
    doc.setTextColor(251, 191, 36);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(`PHIEU DONG GOI & TEM QR — ${order.orderCode}`, 14, 14);

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    let oy = 34;
    const lines: [string, string][] = [
      ["Nguoi nhan:", `${stripDiacritics(order.customerName)} (${order.customerPhone})`],
      ["Dia chi giao:", stripDiacritics(order.shippingAddress)],
      ["San pham:", `${order.sku} - ${stripDiacritics(order.productName)}`],
      ["So luong & Xay:", `${order.qty} ${stripDiacritics(order.unit)}  |  ${stripDiacritics(order.grindType)}`],
      ["Ngay rang / Lo:", `${order.roastDate}  |  ${order.batchCode}`],
    ];
    if (!hidePrices) {
      lines.push(["Tong thanh toan:", stripDiacritics(formatVnd(order.totalVnd))]);
    }
    if (order.trackingCode) {
      lines.push(["Van don:", `${order.carrier || "GHTK"} - ${order.trackingCode}`]);
    }

    for (const [k, v] of lines) {
      doc.setFont("helvetica", "bold");
      doc.text(k, 14, oy);
      doc.setFont("helvetica", "normal");
      doc.text(v.slice(0, 74), 52, oy);
      oy += 8;
    }

    // Generate & embed QR reorder code cleanly
    const qrUrl = buildSelfOrderPortalUrl({
      sku: order.sku,
      lot: order.batchCode,
      refCode: order.refCode,
    });
    const qrDataUrl = await QRCode.toDataURL(qrUrl, {
      width: 240,
      margin: 1,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    });

    const boxY = oy + 8;
    doc.setDrawColor(148, 163, 184);
    doc.roundedRect(14, boxY, 182, 74, 3, 3);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("TEM DAN TUI CA PHE RANG MOC — ROAR COFFEE", 20, boxY + 12);
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`San pham: ${stripDiacritics(order.productName).slice(0, 44)}`, 20, boxY + 23);
    doc.text(`Ngay rang (Roast Date): ${order.roastDate}`, 20, boxY + 32);
    doc.text(`Ma lo (Lot): ${order.batchCode}`, 20, boxY + 41);
    doc.text(`Muc xay: ${stripDiacritics(order.grindType)}`, 20, boxY + 50);
    doc.text("Bao quan noi kho rao, ngon nhat trong 45 ngay sau khi rang.", 20, boxY + 61);

    doc.addImage(qrDataUrl, "PNG", 142, boxY + 10, 48, 48);
    doc.setFontSize(8);
    doc.setFont("helvetica", "bold");
    doc.text("QUET QR DAT LAI", 150, boxY + 64);
  }

  doc.save(`ROAR-BATCH-PRINT-${today}-${orders.length}don.pdf`);
}

