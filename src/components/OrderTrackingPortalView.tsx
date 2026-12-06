import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  Coffee,
  Copy,
  Flame,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Thermometer,
  Truck,
} from "lucide-react";
import type { Language } from "../types/app";
import { loadOrders, type OrderStatus, type RoarOrderRecord } from "../utils/orderLabelsPdf";
import { computeCustomerLoyalty } from "../utils/smartAutomationEngine";
import { getRoastQcForBatch } from "../utils/wave4OpsEngine";

interface OrderTrackingPortalViewProps {
  lang: Language;
  initialQuery?: string;
  onExitPortal: () => void;
  onReorderSku: (sku: string, refCode?: string, lot?: string) => void;
}

const STEPS: { id: OrderStatus; labelVi: string; labelEn: string; icon: React.ElementType }[] = [
  { id: "pending_roast", labelVi: "Chờ rang mới", labelEn: "Queued to Roast", icon: Flame },
  { id: "packing", labelVi: "Đóng gói & Tem QR", labelEn: "Packing & QR", icon: Package },
  { id: "shipping", labelVi: "Đang giao hàng", labelEn: "In Transit", icon: Truck },
  { id: "completed", labelVi: "Đã giao thành công", labelEn: "Delivered", icon: CheckCircle2 },
];

function getBrewGuide(grindType: string, lang: Language): { title: string; ratio: string; tip: string } {
  const lower = grindType.toLowerCase();
  if (lower.includes("espresso") || lower.includes("pha máy")) {
    return {
      title: lang === "vi" ? "Công thức Pha Máy (Espresso 9-bar)" : "Espresso 9-Bar Guide",
      ratio: "18g cà phê → 36–40ml trong 26–30 giây (92–93°C)",
      tip:
        lang === "vi"
          ? "Ngon nhất sau ngày rang 5–7 ngày để khí CO₂ ổn định và lớp crema dày mịn."
          : "Best rested 5–7 days post-roast for dense, sweet crema.",
    };
  }
  if (lower.includes("phin")) {
    return {
      title: lang === "vi" ? "Công thức Pha Phin Chuẩn Gu Việt" : "Vietnamese Phin Guide",
      ratio: "25g cà phê · ủ 30ml nước sôi 92°C (45s) · châm thêm 50ml",
      tip:
        lang === "vi"
          ? "Tráng nóng phin nhôm trước khi ủ giúp chiết xuất trọn vị đậm và hậu ngọt."
          : "Pre-warm your aluminum phin for balanced body and sweet finish.",
    };
  }
  if (lower.includes("pour") || lower.includes("v60")) {
    return {
      title: lang === "vi" ? "Công thức Pour-Over V60 / Cold Brew" : "Pour-Over V60 Guide",
      ratio: "15g cà phê : 240ml nước 90–92°C · tổng thời gian 2 phút 30 giây",
      tip:
        lang === "vi"
          ? "Rót bloom 35ml trong 35 giây đầu để mở bung hương hoa quả chín Cầu Đất."
          : "Bloom 35ml for 35s to unlock bright highland aromatics.",
    };
  }
  return {
    title: lang === "vi" ? "Bảo Quản & Xay Nguyên Hạt Tươi" : "Whole Bean Care Guide",
    ratio: lang === "vi" ? "Xay ngay trước khi pha · Đóng kín van 1 chiều" : "Grind fresh right before brewing",
    tip:
      lang === "vi"
        ? "Giữ túi nơi khô ráo, tránh ánh nắng trực tiếp. Ngon nhất trong 45 ngày từ ngày rang."
        : "Store cool and dry away from sunlight; peak flavor within 45 days of roast.",
  };
}

export function OrderTrackingPortalView({
  lang,
  initialQuery = "",
  onExitPortal,
  onReorderSku,
}: OrderTrackingPortalViewProps) {
  const allOrders = useMemo(() => loadOrders(), []);
  const [query, setQuery] = useState(initialQuery);
  const [copiedTrack, setCopiedTrack] = useState(false);

  const matchedOrders = useMemo<RoarOrderRecord[]>(() => {
    const clean = query.trim().toLowerCase();
    const digits = clean.replace(/[^0-9]/g, "");
    if (!clean) return allOrders.slice(0, 3);
    return allOrders.filter((o) => {
      const codeMatch = o.orderCode.toLowerCase().includes(clean);
      const lotMatch = o.batchCode.toLowerCase().includes(clean);
      const trackMatch = (o.trackingCode || "").toLowerCase().includes(clean);
      const phoneMatch =
        digits.length >= 4 && o.customerPhone.replace(/[^0-9]/g, "").includes(digits);
      const nameMatch = o.customerName.toLowerCase().includes(clean);
      return codeMatch || lotMatch || trackMatch || phoneMatch || nameMatch;
    });
  }, [allOrders, query]);

  const handleCopyTrackUrl = async (orderCode?: string) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("track", "1");
    if (orderCode) url.searchParams.set("code", orderCode);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedTrack(true);
      window.setTimeout(() => setCopiedTrack(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">
                ROAR COFFEE® · {lang === "vi" ? "Tra Cứu Đơn & Hành Trình Mẻ Rang" : "Order & Roast Tracker"}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {lang === "vi"
                  ? "Nhập SĐT, Mã đơn hoặc Mã lô để xem tiến độ rang, đóng gói & vận đơn"
                  : "Enter phone, order code, or lot code for live roast & delivery tracking"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyTrackUrl(query.trim() || undefined)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg"
            >
              {copiedTrack ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {copiedTrack
                  ? lang === "vi"
                    ? "Đã chép link"
                    : "Copied"
                  : lang === "vi"
                    ? "Chép link tra cứu"
                    : "Copy Track Link"}
              </span>
            </button>
            <button
              type="button"
              onClick={onExitPortal}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-slate-900 hover:bg-slate-100 rounded-lg"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === "vi" ? "Quản trị" : "Dashboard"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Search Input */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-2.5 shadow-xs">
          <label className="block text-xs font-bold text-slate-800">
            {lang === "vi"
              ? "Tra cứu nhanh bằng Số điện thoại, Mã đơn (DH-...) hoặc Mã lô (LOT-...)"
              : "Track by Phone Number, Order Code, or Batch Lot"}
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="VD: 0908445123 hoặc DH-ROAR-1204-101..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          {!query.trim() && (
            <p className="text-[11px] text-slate-500">
              {lang === "vi"
                ? "Đang hiển thị các đơn gần nhất để bạn xem trước giao diện khách hàng."
                : "Showing recent orders for preview."}
            </p>
          )}
        </div>

        {/* Matched Order Tracking Cards */}
        <div className="space-y-4">
          {matchedOrders.map((order) => {
            const currentStepIdx = Math.max(
              0,
              STEPS.findIndex((s) => s.id === order.status),
            );
            const brew = getBrewGuide(order.grindType, lang);
            const loyalty = computeCustomerLoyalty(order.customerPhone, allOrders);
            const qc = getRoastQcForBatch(order.batchCode, order.sku);

            return (
              <article
                key={order.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {order.orderCode}
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                        {order.batchCode}
                      </span>
                      {loyalty.tier !== "new" && (
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded border font-semibold ${loyalty.badgeClass}`}
                        >
                          {loyalty.labelVi.split(" (")[0]}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-bold text-slate-900">{order.productName}</h2>
                    <div className="text-xs text-slate-600">
                      {order.customerName} · {order.qty} × {order.unit} ·{" "}
                      <strong className="text-slate-800">{order.grindType}</strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onReorderSku(order.sku, order.refCode, order.batchCode)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shrink-0"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>{lang === "vi" ? "Đặt tái đơn 1 chạm" : "1-Tap Reorder"}</span>
                  </button>
                </div>

                {/* 4-Step Visual Roast-to-Delivery Progress Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STEPS.map((step, idx) => {
                    const Icon = step.icon;
                    const reached = idx <= currentStepIdx;
                    const isCurrent = idx === currentStepIdx;
                    return (
                      <div
                        key={step.id}
                        className={`p-3 rounded-xl border flex items-center gap-2.5 text-xs ${
                          isCurrent
                            ? "bg-blue-50 border-blue-400 text-blue-900 font-bold"
                            : reached
                              ? "bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold"
                              : "bg-slate-50 border-slate-200 text-slate-400"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="leading-tight">
                          {lang === "vi" ? step.labelVi : step.labelEn}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Roast Date + Tracking + Tailored Brew Guide */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>{lang === "vi" ? "Truy xuất mẻ rang & vận chuyển" : "Roast & Shipping Info"}</span>
                    </div>
                    <div className="text-slate-700">
                      {lang === "vi" ? "Ngày rang (Roast Date):" : "Roast Date:"}{" "}
                      <strong className="font-mono text-slate-900">{order.roastDate}</strong>
                    </div>
                    <div className="text-slate-700">
                      {lang === "vi" ? "Địa chỉ giao:" : "Destination:"} {order.shippingAddress}
                    </div>
                    {order.trackingCode ? (
                      <div className="font-mono font-bold text-emerald-700">
                        {order.carrier || "GHTK"}: {order.trackingCode}
                      </div>
                    ) : (
                      <div className="text-slate-500">
                        {lang === "vi"
                          ? "Mã vận đơn sẽ tự động hiển thị ngay khi đóng gói xong."
                          : "Carrier tracking code will appear once packed."}
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                    <div className="font-bold text-amber-950 inline-flex items-center gap-1.5">
                      <Coffee className="w-3.5 h-3.5 text-amber-700" />
                      <span>{brew.title}</span>
                    </div>
                    <div className="font-mono text-[11px] font-semibold text-amber-900">
                      {brew.ratio}
                    </div>
                    <p className="text-[11px] text-amber-900/85 leading-relaxed">{brew.tip}</p>
                  </div>
                </div>

                {/* Verified Roast QC & Cupping Certificate */}
                {qc && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-emerald-950 inline-flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-emerald-700" />
                        <span>
                          {lang === "vi"
                            ? "Chứng Nhận Tươi Mới & Hồ Sơ QC Mẻ Rang"
                            : "Verified Roast QC & Cupping Certificate"}
                        </span>
                      </div>
                      <span className="font-mono font-bold px-2 py-0.5 rounded bg-emerald-700 text-white text-[11px]">
                        Cupping: {qc.cuppingScore}/100
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-emerald-900">
                      <span className="inline-flex items-center gap-1">
                        <Thermometer className="w-3.5 h-3.5" />
                        1st Crack: {qc.firstCrackTempC}°C · Xả hạt: {qc.dropTempC}°C
                      </span>
                      <span>Thời gian: {qc.roastDurationMin} phút</span>
                      <span>Hao hụt ẩm: {qc.actualLossPct}%</span>
                    </div>
                    <p className="text-[11px] text-emerald-900/90 leading-relaxed">
                      <strong>Hương vị kiểm định:</strong> {qc.tastingNotes} —{" "}
                      <span className="text-emerald-700">{qc.roasterName}</span>
                    </p>
                  </div>
                )}
              </article>
            );
          })}

          {matchedOrders.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              {lang === "vi"
                ? `Không tìm thấy đơn hàng nào khớp với "${query}". Vui lòng kiểm tra lại SĐT hoặc Mã đơn nhé!`
                : `No orders found matching "${query}".`}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
