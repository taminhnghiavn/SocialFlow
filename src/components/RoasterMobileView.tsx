import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Coffee,
  Flame,
  LogOut,
  Package,
  Printer,
  Shield,
  Thermometer,
  Truck,
  UserCircle2,
  X,
} from "lucide-react";
import type { Language, UserRole } from "../types/app";
import { apiFetch } from "../utils/localApiRouter";
import {
  exportBatchOrdersPackPdf,
  loadOrders,
  renderRoastDateBagLabelPng,
  saveOrders,
  type RoarOrderRecord,
} from "../utils/orderLabelsPdf";
import { deductBomForRoastedOrders } from "../utils/rawMaterialsBom";
import type { AuthenticatedAccount } from "../utils/rbacAuth";
import {
  loadRoastQcLogs,
  saveRoastQcLog,
  type RoastQcLogRecord,
} from "../utils/wave4OpsEngine";
import { broadcastWorkspaceSync } from "../utils/workspaceSync";

interface RoasterMobileViewProps {
  lang: Language;
  currentRole: UserRole;
  activeAccount: AuthenticatedAccount | null;
  onExitToDashboard?: () => void;
  onOpenAccountModal: () => void;
  onSignOut: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

function estimateOrderKg(order: RoarOrderRecord): number {
  const unitLower = order.unit.toLowerCase();
  if (unitLower.includes("250g")) return +(order.qty * 0.25).toFixed(2);
  if (unitLower.includes("500g")) return +(order.qty * 0.5).toFixed(2);
  if (unitLower.includes("kg")) return +order.qty.toFixed(2);
  if (unitLower.includes("hộp")) return +(order.qty * 0.5).toFixed(2);
  return +(order.qty * 0.5).toFixed(2);
}

export function RoasterMobileView({
  lang,
  currentRole,
  activeAccount,
  onExitToDashboard,
  onOpenAccountModal,
  onSignOut,
  onNotify,
}: RoasterMobileViewProps) {
  const [orders, setOrders] = useState<RoarOrderRecord[]>(() => loadOrders());
  const [statusTab, setStatusTab] = useState<"pending_roast" | "packing" | "shipping" | "all">(
    "pending_roast",
  );
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [qcLogs, setQcLogs] = useState<RoastQcLogRecord[]>(() => loadRoastQcLogs());
  const [qcModalOrder, setQcModalOrder] = useState<RoarOrderRecord | null>(null);
  const [qcDuration, setQcDuration] = useState(11.2);
  const [qcFirstCrack, setQcFirstCrack] = useState(196);
  const [qcDropTemp, setQcDropTemp] = useState(210);
  const [qcLossPct, setQcLossPct] = useState(17.6);
  const [qcScore, setQcScore] = useState(85.5);
  const [qcNotes, setQcNotes] = useState(
    "Socola đen đậm, caramel nướng, hậu vị ngọt sạch, crema dày mịn.",
  );

  const openQcModal = (order: RoarOrderRecord) => {
    const existing = qcLogs.find(
      (r) => r.batchCode.toUpperCase() === order.batchCode.toUpperCase(),
    );
    if (existing) {
      setQcDuration(existing.roastDurationMin);
      setQcFirstCrack(existing.firstCrackTempC);
      setQcDropTemp(existing.dropTempC);
      setQcLossPct(existing.actualLossPct);
      setQcScore(existing.cuppingScore);
      setQcNotes(existing.tastingNotes);
    }
    setQcModalOrder(order);
  };

  const handleSaveQcLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qcModalOrder) return;
    const updated = saveRoastQcLog({
      batchCode: qcModalOrder.batchCode,
      sku: qcModalOrder.sku,
      roastDate: qcModalOrder.roastDate,
      roastDurationMin: qcDuration,
      firstCrackTempC: qcFirstCrack,
      dropTempC: qcDropTemp,
      actualLossPct: qcLossPct,
      cuppingScore: qcScore,
      tastingNotes: qcNotes.trim() || "Vị cân bằng, thơm sạch, tươi mới chuẩn xưởng ROAR.",
      roasterName: activeAccount?.displayName || "Tổ Rang ROAR COFFEE®",
      loggedAt: `Hôm nay · ${new Date().toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      })}`,
    });
    setQcLogs(updated);
    const code = qcModalOrder.batchCode;
    setQcModalOrder(null);
    pushNotice(
      lang === "vi"
        ? `Đã lưu hồ sơ QC & Cupping (${qcScore}/100) cho lô ${code} — tự hiển thị trên trang Tra cứu khách hàng!`
        : `Saved Roast QC & Cupping log (${qcScore}/100) for ${code}!`,
    );
  };

  const pushNotice = (msg: string) => {
    setToastMsg(msg);
    onNotify?.(msg);
    window.setTimeout(() => setToastMsg(null), 3200);
  };

  const pendingOrders = useMemo(
    () => orders.filter((o) => o.status === "pending_roast"),
    [orders],
  );
  const packingOrders = useMemo(() => orders.filter((o) => o.status === "packing"), [orders]);
  const shippingOrders = useMemo(() => orders.filter((o) => o.status === "shipping"), [orders]);

  const totalPendingKg = useMemo(
    () => +pendingOrders.reduce((acc, o) => acc + estimateOrderKg(o), 0).toFixed(2),
    [pendingOrders],
  );

  const grindBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    for (const o of [...pendingOrders, ...packingOrders]) {
      map[o.grindType] = (map[o.grindType] || 0) + o.qty;
    }
    return Object.entries(map);
  }, [pendingOrders, packingOrders]);

  const visibleOrders = useMemo(() => {
    if (statusTab === "all") return orders;
    return orders.filter((o) => o.status === statusTab);
  }, [orders, statusTab]);

  const persistOrders = (next: RoarOrderRecord[], syncSummary?: string) => {
    setOrders(next);
    saveOrders(next);
    broadcastWorkspaceSync("orders_updated", syncSummary || "Xưởng rang vừa cập nhật trạng thái đơn.");
  };

  const handleBatchPrintRoastPack = async () => {
    const queue = visibleOrders.length > 0 ? visibleOrders : orders;
    if (queue.length === 0) return;
    setBusyOrderId("batch");
    try {
      await exportBatchOrdersPackPdf(queue, { hidePrices: true });
      pushNotice(
        lang === "vi"
          ? `Đã xuất 1 file PDF gộp Lệnh Rang + Tem QR cho ${queue.length} đơn (ẩn giá).`
          : `Exported unified Roast Sheet + QR Pack PDF for ${queue.length} orders.`,
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleMarkRoasted = (order: RoarOrderRecord) => {
    const next = orders.map((o) =>
      o.id === order.id
        ? { ...o, status: "packing" as const, roastDate: new Date().toISOString().slice(0, 10) }
        : o,
    );
    persistOrders(next, `Xưởng rang xong đơn ${order.orderCode} → chuyển Đóng gói.`);
    const bom = deductBomForRoastedOrders([order]);
    pushNotice(
      lang === "vi"
        ? `Đã hoàn tất mẻ rang ${order.orderCode} · Tự trừ ${bom.totalGreenBeanDeductedKg}kg nhân xanh & ${bom.totalBagsDeducted} túi.`
        : `Roast completed for ${order.orderCode} · Deducted ${bom.totalGreenBeanDeductedKg}kg green beans.`,
    );
  };

  const handlePrintQrLabel = async (order: RoarOrderRecord) => {
    setBusyOrderId(order.id);
    try {
      const dataUrl = await renderRoastDateBagLabelPng(order);
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `TEM-QR-${order.orderCode}.png`;
      link.click();
      pushNotice(
        lang === "vi"
          ? `Đã xuất Tem Ngày Rang & QR tái đặt cho đơn ${order.orderCode}.`
          : `Downloaded Roast-Date QR Label for ${order.orderCode}.`,
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDispatchGhtk = async (order: RoarOrderRecord) => {
    setBusyOrderId(order.id);
    try {
      const res = await apiFetch("/api/webhooks/shipping-dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderCode: order.orderCode,
          customerName: order.customerName,
          phone: order.customerPhone,
          address: order.shippingAddress,
          carrier: "GHTK",
          weightGrams: Math.max(500, Math.round(estimateOrderKg(order) * 1000)),
          codAmount: 0,
        }),
      });
      const data = (await res.json()) as { trackingCode?: string };
      const trackingCode = data.trackingCode || `GHTK-${order.orderCode.slice(-6)}`;
      const next = orders.map((o) =>
        o.id === order.id
          ? { ...o, status: "shipping" as const, carrier: "GHTK" as const, trackingCode }
          : o,
      );
      persistOrders(next);
      pushNotice(
        lang === "vi"
          ? `Đã tạo vận đơn GHTK (${trackingCode}) cho đơn ${order.orderCode}.`
          : `Dispatched GHTK (${trackingCode}) for ${order.orderCode}.`,
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleMarkCompleted = (order: RoarOrderRecord) => {
    const next = orders.map((o) =>
      o.id === order.id ? { ...o, status: "completed" as const } : o,
    );
    persistOrders(next);
    pushNotice(
      lang === "vi"
        ? `Đã xác nhận bàn giao đơn ${order.orderCode} cho đơn vị vận chuyển.`
        : `Confirmed handover for ${order.orderCode}.`,
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-10">
      {/* Compact Sticky Mobile Header */}
      <header className="sticky top-0 z-20 bg-slate-900 text-white border-b border-slate-800 px-4 py-3">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">
                {lang === "vi" ? "Xưởng Rang & Đóng Gói ROAR" : "ROAR Roastery & Packing"}
              </div>
              <div className="text-[11px] text-slate-300 truncate flex items-center gap-1">
                <Shield className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>
                  {activeAccount ? activeAccount.displayName : "Nhân viên Xưởng"} ·{" "}
                  {lang === "vi" ? "Ẩn toàn bộ giá & doanh thu" : "Financials hidden"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {currentRole !== "roaster" && onExitToDashboard && (
              <button
                type="button"
                onClick={onExitToDashboard}
                className="min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-900 rounded-lg"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{lang === "vi" ? "Quản trị" : "Admin"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAccountModal}
              aria-label="Account"
              className="min-h-[38px] p-2 bg-white/10 hover:bg-white/20 rounded-lg"
            >
              <UserCircle2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              aria-label="Sign out"
              className="min-h-[38px] p-2 bg-red-500/20 hover:bg-red-500/35 text-red-200 rounded-lg"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {toastMsg && (
          <div className="p-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold shadow-md">
            {toastMsg}
          </div>
        )}

        {/* Today's Roast Summary (NO financials, ONLY kg & grind counts) */}
        <section className="grid grid-cols-3 gap-2.5">
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
            <div className="text-[11px] text-slate-500">
              {lang === "vi" ? "Cần rang hôm nay" : "To Roast Today"}
            </div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-orange-600">
              {totalPendingKg} kg
            </div>
            <div className="text-[11px] text-slate-500">
              {pendingOrders.length} {lang === "vi" ? "đơn chờ" : "orders"}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
            <div className="text-[11px] text-slate-500">
              {lang === "vi" ? "Đang đóng gói" : "Packing"}
            </div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-blue-700">
              {packingOrders.length}
            </div>
            <div className="text-[11px] text-slate-500">
              {lang === "vi" ? "Cần dán tem QR" : "Need QR label"}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
            <div className="text-[11px] text-slate-500">
              {lang === "vi" ? "Chờ shipper" : "Shipping"}
            </div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
              {shippingOrders.length}
            </div>
            <div className="text-[11px] text-slate-500">GHTK / GHN</div>
          </div>
        </section>

        {/* Grind Breakdown + 1-Tap Batch Print PDF Card */}
        {grindBreakdown.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                <Coffee className="w-4 h-4 text-amber-700" />
                <span>
                  {lang === "vi"
                    ? "Phân loại cối xay cho các đơn chờ rang & đóng gói"
                    : "Grind Breakdown for Active Queue"}
                </span>
              </div>
              <button
                type="button"
                disabled={busyOrderId === "batch"}
                onClick={() => void handleBatchPrintRoastPack()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>
                  {lang === "vi"
                    ? `In gộp 1 PDF (${visibleOrders.length} đơn)`
                    : `Batch Print PDF (${visibleOrders.length})`}
                </span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {grindBreakdown.map(([grind, qty]) => (
                <div
                  key={grind}
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-slate-700 truncate">{grind}</span>
                  <span className="font-mono font-bold text-slate-900 shrink-0">{qty}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Filter Tabs */}
        <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-200/80 rounded-xl">
          {[
            { id: "pending_roast", label: lang === "vi" ? `Chờ rang (${pendingOrders.length})` : `Roast (${pendingOrders.length})` },
            { id: "packing", label: lang === "vi" ? `Đóng gói (${packingOrders.length})` : `Pack (${packingOrders.length})` },
            { id: "shipping", label: lang === "vi" ? `Vận đơn (${shippingOrders.length})` : `Ship (${shippingOrders.length})` },
            { id: "all", label: lang === "vi" ? "Tất cả" : "All" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatusTab(t.id as typeof statusTab)}
              className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                statusTab === t.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Order Production Cards (NO PRICES, NO REVENUE, NO RECEIVABLES) */}
        <div className="space-y-3">
          {visibleOrders.map((order) => (
            <div
              key={order.id}
              className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {order.orderCode}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">{order.batchCode}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{order.productName}</div>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg shrink-0 ${
                    order.status === "pending_roast"
                      ? "bg-orange-50 text-orange-700 border border-orange-200"
                      : order.status === "packing"
                        ? "bg-blue-50 text-blue-700 border border-blue-200"
                        : order.status === "shipping"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {order.status === "pending_roast"
                    ? lang === "vi"
                      ? "Chờ rang"
                      : "Pending Roast"
                    : order.status === "packing"
                      ? lang === "vi"
                        ? "Đóng gói"
                        : "Packing"
                      : order.status === "shipping"
                        ? lang === "vi"
                          ? "Đang giao"
                          : "Shipping"
                        : lang === "vi"
                          ? "Hoàn tất"
                          : "Completed"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-3 border border-slate-100">
                <div>
                  <span className="text-slate-500">{lang === "vi" ? "Số lượng:" : "Qty:"}</span>{" "}
                  <strong className="font-mono text-slate-900">
                    {order.qty} × {order.unit} (~{estimateOrderKg(order)}kg)
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">{lang === "vi" ? "Mức xay:" : "Grind:"}</span>{" "}
                  <strong className="text-amber-800">{order.grindType}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">{lang === "vi" ? "Người nhận:" : "Recipient:"}</span>{" "}
                  <strong className="text-slate-800">{order.customerName}</strong> ·{" "}
                  <span className="text-slate-600">{order.shippingAddress}</span>
                </div>
                {order.trackingCode && (
                  <div className="col-span-2 text-emerald-700 font-mono text-[11px]">
                    {order.carrier || "GHTK"}: {order.trackingCode}
                  </div>
                )}
              </div>

              {/* Large Touch-Friendly 1-Tap Staff Actions */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {order.status === "pending_roast" && (
                  <button
                    type="button"
                    onClick={() => handleMarkRoasted(order)}
                    className="col-span-2 sm:col-span-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-xl"
                  >
                    <Flame className="w-4 h-4" />
                    <span>{lang === "vi" ? "Rang xong (-BOM)" : "Roasted (-BOM)"}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyOrderId === order.id}
                  onClick={() => void handlePrintQrLabel(order)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  <Printer className="w-4 h-4" />
                  <span>{lang === "vi" ? "In Tem QR" : "QR Label"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openQcModal(order)}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl"
                >
                  <Thermometer className="w-4 h-4 text-amber-700" />
                  <span>
                    {(() => {
                      const existing = qcLogs.find(
                        (r) => r.batchCode.toUpperCase() === order.batchCode.toUpperCase(),
                      );
                      return existing
                        ? `QC ${existing.cuppingScore}/100`
                        : lang === "vi"
                          ? "Chấm QC Rang"
                          : "Roast QC";
                    })()}
                  </span>
                </button>

                {order.status === "packing" && (
                  <button
                    type="button"
                    disabled={busyOrderId === order.id}
                    onClick={() => void handleDispatchGhtk(order)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl"
                  >
                    <Truck className="w-4 h-4" />
                    <span>{lang === "vi" ? "Đẩy GHTK" : "Ship GHTK"}</span>
                  </button>
                )}

                {order.status === "shipping" && (
                  <button
                    type="button"
                    onClick={() => handleMarkCompleted(order)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{lang === "vi" ? "Đã giao xong" : "Mark Done"}</span>
                  </button>
                )}
              </div>
            </div>
          ))}

          {visibleOrders.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-medium text-slate-600">
                {lang === "vi"
                  ? "Không có đơn hàng nào trong mục này."
                  : "No orders in this queue."}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Roast QC & Cupping Log Modal */}
      {qcModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setQcModalOrder(null)}
          />
          <form
            onSubmit={handleSaveQcLog}
            className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-amber-600" />
                  <span>
                    {lang === "vi"
                      ? `Hồ Sơ QC & Cupping · ${qcModalOrder.batchCode}`
                      : `Roast QC Log · ${qcModalOrder.batchCode}`}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">{qcModalOrder.productName}</p>
              </div>
              <button
                type="button"
                onClick={() => setQcModalOrder(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Thời gian rang (phút)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={qcDuration}
                  onChange={(e) => setQcDuration(Number(e.target.value) || 0)}
                  className="w-full min-h-[38px] px-2.5 font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Hao hụt thực tế (%)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={qcLossPct}
                  onChange={(e) => setQcLossPct(Number(e.target.value) || 0)}
                  className="w-full min-h-[38px] px-2.5 font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nhiệt nổ lần 1 (°C)
                </label>
                <input
                  type="number"
                  value={qcFirstCrack}
                  onChange={(e) => setQcFirstCrack(Number(e.target.value) || 0)}
                  className="w-full min-h-[38px] px-2.5 font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nhiệt xả hạt (°C)
                </label>
                <input
                  type="number"
                  value={qcDropTemp}
                  onChange={(e) => setQcDropTemp(Number(e.target.value) || 0)}
                  className="w-full min-h-[38px] px-2.5 font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Điểm thử nếm Cupping Score (thang 100)
                </label>
                <input
                  type="number"
                  step="0.25"
                  min={70}
                  max={100}
                  value={qcScore}
                  onChange={(e) => setQcScore(Number(e.target.value) || 85)}
                  className="w-full min-h-[38px] px-2.5 font-mono font-bold text-amber-800 border border-amber-300 bg-amber-50/50 rounded-lg"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Ghi chú hương vị (Tasting Notes)
                </label>
                <textarea
                  rows={2}
                  value={qcNotes}
                  onChange={(e) => setQcNotes(e.target.value)}
                  className="w-full p-2.5 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQcModalOrder(null)}
                className="min-h-[38px] px-3.5 text-xs font-semibold text-slate-600 bg-slate-100 rounded-lg"
              >
                {lang === "vi" ? "Hủy" : "Cancel"}
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
              >
                {lang === "vi" ? "Lưu Hồ Sơ QC Lô Rang" : "Save Batch QC"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
