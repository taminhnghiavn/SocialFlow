// Smart Automation Engine:
// 1. Customer VIP Loyalty Tier Calculator (New / Silver / Gold VIP / Diamond)
// 2. Closed-Loop Order-to-Roast-to-Care Pipeline (+3d taste check & +14d reorder reminder)
// 3. 24/7 Smart Watchdog Scanner (low raw beans, B2B credit due, 48h empty fanpages)

import type { FanpageAccount, ScheduledPost } from "../types/app";
import { loadOrders, type RoarOrderRecord } from "./orderLabelsPdf";
import { loadRawMaterials } from "./rawMaterialsBom";
import { broadcastWorkspaceSync } from "./workspaceSync";

export type LoyaltyTierId = "new" | "silver" | "gold" | "diamond";

export interface CustomerLoyaltyProfile {
  phoneNormalized: string;
  tier: LoyaltyTierId;
  labelVi: string;
  labelEn: string;
  discountPct: number;
  promoCode: string;
  orderCount: number;
  totalSpentVnd: number;
  badgeClass: string;
  nextTierHintVi: string;
}

export interface WatchdogAlertItem {
  id: string;
  category: "bom_stock" | "b2b_credit" | "empty_fanpage";
  severity: "high" | "medium";
  titleVi: string;
  titleEn: string;
  detailVi: string;
  detailEn: string;
  targetSection: "network-crm" | "scheduler";
  targetSubTab: string;
}

const POST_CARE_STORAGE_KEY = "socialflow_post_care_v1";

function normalizePhone(raw: string): string {
  return String(raw || "").replace(/[^0-9]/g, "");
}

export function computeCustomerLoyalty(
  phone: string,
  allOrders?: RoarOrderRecord[],
): CustomerLoyaltyProfile {
  const norm = normalizePhone(phone);
  const orders = allOrders ?? loadOrders();
  const matched =
    norm.length >= 8
      ? orders.filter((o) => normalizePhone(o.customerPhone).endsWith(norm.slice(-9)))
      : [];

  const orderCount = matched.length;
  const totalSpentVnd = matched.reduce((acc, o) => acc + (o.totalVnd || 0), 0);

  if (totalSpentVnd >= 12_000_000 || orderCount >= 5) {
    return {
      phoneNormalized: norm,
      tier: "diamond",
      labelVi: "Đại lý Chiến lược (VIP Kim Cương)",
      labelEn: "Diamond Strategic Partner",
      discountPct: 8,
      promoCode: "ROARVIP8",
      orderCount,
      totalSpentVnd,
      badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
      nextTierHintVi: "Đang hưởng mức chiết khấu cao nhất -8% trọn đời + ưu tiên rang riêng.",
    };
  }
  if (totalSpentVnd >= 3_000_000 || orderCount >= 2) {
    return {
      phoneNormalized: norm,
      tier: "gold",
      labelVi: "Quán VIP (Hạng Vàng)",
      labelEn: "Gold VIP Café",
      discountPct: 5,
      promoCode: "ROARVIP5",
      orderCount,
      totalSpentVnd,
      badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
      nextTierHintVi: "Tích lũy đủ 12 triệu để lên Hạng Kim Cương (-8%).",
    };
  }
  if (orderCount >= 1) {
    return {
      phoneNormalized: norm,
      tier: "silver",
      labelVi: "Khách Thân Thiết (Hạng Bạc)",
      labelEn: "Silver Returning Member",
      discountPct: 3,
      promoCode: "ROARVIP3",
      orderCount,
      totalSpentVnd,
      badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
      nextTierHintVi: "Thêm 1 đơn nữa để nâng hạng Quán VIP (-5%).",
    };
  }
  return {
    phoneNormalized: norm,
    tier: "new",
    labelVi: "Khách Mới",
    labelEn: "New Customer",
    discountPct: 0,
    promoCode: "ROARNEW",
    orderCount: 0,
    totalSpentVnd: 0,
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    nextTierHintVi: "Từ đơn thứ 2 tự động nâng Hạng Bạc (-3% tự động).",
  };
}

export function countVipCustomers(allOrders?: RoarOrderRecord[]): {
  totalUnique: number;
  vipCount: number;
} {
  const orders = allOrders ?? loadOrders();
  const uniquePhones = Array.from(
    new Set(orders.map((o) => normalizePhone(o.customerPhone)).filter((p) => p.length >= 8)),
  );
  let vipCount = 0;
  for (const p of uniquePhones) {
    const profile = computeCustomerLoyalty(p, orders);
    if (profile.tier !== "new") vipCount += 1;
  }
  return { totalUnique: uniquePhones.length, vipCount };
}

// Closed-Loop Order-to-Roast-to-Care Pipeline
export function runOrderClosedLoopPipeline(order: RoarOrderRecord): {
  careScheduledCount: number;
  loyalty: CustomerLoyaltyProfile;
} {
  const allOrders = loadOrders();
  const loyalty = computeCustomerLoyalty(order.customerPhone, allOrders);
  let careScheduledCount = 0;

  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(POST_CARE_STORAGE_KEY);
      const list = raw ? (JSON.parse(raw) as Record<string, unknown>[]) : [];
      const base = new Date();
      const plus3 = new Date(base.getTime() + 3 * 86_400_000).toISOString().slice(0, 10);
      const plus14 = new Date(base.getTime() + 14 * 86_400_000).toISOString().slice(0, 10);

      const existsCare = list.some(
        (item) => item.orderCode === order.orderCode && item.stage === "day3_taste",
      );
      if (!existsCare) {
        list.unshift(
          {
            id: `care-d3-${Date.now()}`,
            orderCode: order.orderCode,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            sku: order.sku,
            stage: "day3_taste",
            dueDate: plus3,
            status: "scheduled",
            messageTemplate: `Chào ${order.customerName}, mẻ ${order.productName} (${order.batchCode}) bên ROAR COFFEE® bạn pha thử thấy hương vị và lớp crema ổn chưa ạ? Cần chỉnh cỡ xay nhắn mình nhé!`,
          },
          {
            id: `care-d14-${Date.now() + 1}`,
            orderCode: order.orderCode,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            sku: order.sku,
            stage: "day14_reorder",
            dueDate: plus14,
            status: "scheduled",
            messageTemplate: `Chào ${order.customerName}, đã 14 ngày từ đơn ${order.orderCode}. Xưởng ROAR đang lên mẻ rang mới sáng mai — ưu đãi ${loyalty.promoCode} dành riêng cho bạn, bấm link QR để giữ suất rang mới nhé!`,
          },
        );
        window.localStorage.setItem(POST_CARE_STORAGE_KEY, JSON.stringify(list.slice(0, 80)));
        careScheduledCount = 2;
      }
    } catch {
      // ignore storage quota errors
    }
  }

  broadcastWorkspaceSync(
    "orders_updated",
    `Đơn mới ${order.orderCode} (${order.customerName}) đã vào hàng chờ Xưởng Rang & lịch chăm +3/+14 ngày.`,
  );

  return { careScheduledCount, loyalty };
}

// 24/7 Smart Watchdog Scanner
export function runSmartWatchdogScan(
  fanpages: FanpageAccount[],
  posts: ScheduledPost[],
): WatchdogAlertItem[] {
  const alerts: WatchdogAlertItem[] = [];

  // 1. Check Raw Green Beans & Packaging BOM Low Stock
  const materials = loadRawMaterials();
  const lowMats = materials.filter((m) => m.stockQty <= m.reorderThreshold);
  if (lowMats.length > 0) {
    alerts.push({
      id: "wd-bom-low",
      category: "bom_stock",
      severity: "high",
      titleVi: `${lowMats.length} vật tư nhân xanh / bao bì dưới mức an toàn`,
      titleEn: `${lowMats.length} green bean / packaging items below minimum stock`,
      detailVi: lowMats.map((m) => `${m.name} (còn ${m.stockQty} ${m.unit})`).join(" · "),
      detailEn: lowMats.map((m) => `${m.name} (${m.stockQty} ${m.unit} left)`).join(" · "),
      targetSection: "network-crm",
      targetSubTab: "supply-recurring",
    });
  }

  // 2. Check Unpaid / B2B 15-Day Credit Receivables
  const orders = loadOrders();
  const creditOrders = orders.filter(
    (o) => o.paymentStatus === "b2b_credit_15d" || o.paymentStatus === "unpaid",
  );
  if (creditOrders.length > 0) {
    const totalDue = creditOrders.reduce((s, o) => s + (o.totalVnd || 0), 0);
    alerts.push({
      id: "wd-credit-due",
      category: "b2b_credit",
      severity: totalDue >= 5_000_000 ? "high" : "medium",
      titleVi: `${creditOrders.length} đơn công nợ / chưa thu (${(totalDue / 1_000_000).toFixed(1)} triệu)`,
      titleEn: `${creditOrders.length} unpaid / Net-15 B2B orders pending collection`,
      detailVi: creditOrders
        .slice(0, 3)
        .map((o) => `${o.orderCode} (${o.customerName})`)
        .join(" · "),
      detailEn: creditOrders
        .slice(0, 3)
        .map((o) => `${o.orderCode} (${o.customerName})`)
        .join(" · "),
      targetSection: "network-crm",
      targetSubTab: "orders",
    });
  }

  // 3. Check Fanpages with 0 scheduled posts in the next 48 hours
  const now = new Date();
  const d0 = now.toISOString().slice(0, 10);
  const d1 = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
  const d2 = new Date(now.getTime() + 2 * 86_400_000).toISOString().slice(0, 10);
  const nearDates = new Set([d0, d1, d2]);

  const emptyPages = fanpages.filter((page) => {
    if (page.status === "paused") return false;
    return !posts.some(
      (p) => p.targetPage === page.name && nearDates.has(p.scheduledAt.split(" ")[0]),
    );
  });
  if (emptyPages.length > 0) {
    alerts.push({
      id: "wd-empty-pages",
      category: "empty_fanpage",
      severity: "medium",
      titleVi: `${emptyPages.length} Fanpage trống lịch trong 48 giờ tới`,
      titleEn: `${emptyPages.length} Fanpages have no posts scheduled in next 48h`,
      detailVi: emptyPages
        .slice(0, 3)
        .map((p) => p.name)
        .join(" · "),
      detailEn: emptyPages
        .slice(0, 3)
        .map((p) => p.name)
        .join(" · "),
      targetSection: "scheduler",
      targetSubTab: "schedule",
    });
  }

  return alerts;
}
