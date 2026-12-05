import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Coffee,
  Loader2,
  PackageCheck,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
} from "lucide-react";
import type { Language } from "../types/app";
import { apiFetch } from "../utils/localApiRouter";
import { sanitizeRefCode } from "../utils/affiliateProgram";
import {
  loadOrders,
  saveOrders,
  type GrindType,
  type RoarOrderRecord,
} from "../utils/orderLabelsPdf";
import {
  estimateUnitCostVnd,
  formatVnd,
  loadProductCatalog,
  saveProductCatalog,
} from "../utils/productCatalog";
import {
  computeCustomerLoyalty,
  runOrderClosedLoopPipeline,
} from "../utils/smartAutomationEngine";
import { renderVietQrDataUrl, type BankVietQrConfig } from "../utils/vietQrGenerator";

interface SelfOrderPortalViewProps {
  lang: Language;
  initialSku?: string;
  initialRefCode?: string;
  initialLotCode?: string;
  onExitPortal: () => void;
  onOrderCreated?: (order: RoarOrderRecord) => void;
}

const GRIND_OPTIONS: GrindType[] = [
  "Nguyên hạt (Whole Bean)",
  "Xay Pha Máy (Espresso)",
  "Xay Pha Phin",
  "Xay Pour-Over V60",
];

export function SelfOrderPortalView({
  lang,
  initialSku,
  initialRefCode,
  initialLotCode,
  onExitPortal,
  onOrderCreated,
}: SelfOrderPortalViewProps) {
  const [catalog, setCatalog] = useState(() => loadProductCatalog());
  const inStockItems = useMemo(() => catalog.filter((p) => p.inStock), [catalog]);
  const [selectedSku, setSelectedSku] = useState<string>(() => {
    if (initialSku && catalog.some((c) => c.sku.toUpperCase() === initialSku.toUpperCase())) {
      return initialSku.toUpperCase();
    }
    return inStockItems[0]?.sku || catalog[0]?.sku || "ROAR-ESP-G500";
  });

  const [qty, setQty] = useState<number>(2);
  const [grindType, setGrindType] = useState<GrindType>("Nguyên hạt (Whole Bean)");
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("TP. Hồ Chí Minh");
  const [address, setAddress] = useState("");
  const [refCode, setRefCode] = useState(() =>
    initialRefCode ? sanitizeRefCode(initialRefCode) : "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [confirmation, setConfirmation] = useState<{
    order: RoarOrderRecord;
    vietQrDataUrl: string;
    bankCfg: BankVietQrConfig;
  } | null>(null);

  const activeProduct = useMemo(
    () => catalog.find((p) => p.sku.toUpperCase() === selectedSku.toUpperCase()) ?? catalog[0],
    [catalog, selectedSku],
  );

  const loyalty = useMemo(() => computeCustomerLoyalty(phone), [phone]);

  const pricing = useMemo(() => {
    const isWholesale = qty >= 10;
    const unitPrice = activeProduct
      ? isWholesale
        ? activeProduct.wholesalePriceVnd
        : activeProduct.retailPriceVnd
      : 195000;
    const volumeDiscountPct = qty >= 50 ? 10 : qty >= 20 ? 5 : 0;
    const vipDiscountPct = loyalty.discountPct;
    const discountPct = Math.min(20, volumeDiscountPct + vipDiscountPct);
    const totalVnd = Math.round(unitPrice * qty * (1 - discountPct / 100));
    return { isWholesale, unitPrice, volumeDiscountPct, vipDiscountPct, discountPct, totalVnd };
  }, [activeProduct, qty, loyalty.discountPct]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    if (customerName.trim().length < 2 || phone.trim().length < 8) {
      setErrorMsg(
        lang === "vi"
          ? "Vui lòng nhập đầy đủ họ tên và số điện thoại liên hệ."
          : "Please enter your name and valid phone number.",
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    const cleanRef = refCode.trim() ? sanitizeRefCode(refCode) : undefined;
    const todayIso = new Date().toISOString().slice(0, 10);
    const mmdd = `${todayIso.slice(5, 7)}${todayIso.slice(8, 10)}`;
    const orderCode = `DH-QR-${mmdd}-${String(Math.floor(100 + Math.random() * 900))}`;
    const shortSku = activeProduct.sku.replace(/^ROAR-/, "").split("-")[0] || "ROAR";

    const newOrder: RoarOrderRecord = {
      id: `ord-qr-${Date.now()}`,
      orderCode,
      customerName: customerName.trim(),
      customerPhone: phone.trim(),
      shippingAddress: `${address.trim() || "Xác nhận qua điện thoại"} (${city})`,
      sku: activeProduct.sku,
      productName: activeProduct.name,
      unit: activeProduct.unit,
      qty: Math.max(1, qty),
      unitPriceVnd: pricing.unitPrice,
      unitCostVnd: estimateUnitCostVnd(activeProduct),
      shippingFeeVnd: qty >= 10 ? 0 : 30000,
      totalVnd: pricing.totalVnd,
      grindType,
      roastDate: todayIso,
      batchCode: `LOT-${shortSku}-${todayIso.replace(/-/g, "").slice(2)}Q`,
      status: "pending_roast",
      paymentStatus: "unpaid",
      refCode: cleanRef,
      createdAtLabel: `Cổng Tự Đặt QR · ${new Date().toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      })}`,
    };

    try {
      // 1. Dispatch real backend Inbound Webhook so server records & alerts 24/7
      await apiFetch("/api/webhooks/inbound-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: newOrder.customerName,
          phone: newOrder.customerPhone,
          city,
          shippingAddress: address.trim() || city,
          sku: newOrder.sku,
          qty: newOrder.qty,
          grindType: newOrder.grindType,
          refCode: cleanRef,
          source: initialLotCode ? `QR Bag Reorder (${initialLotCode})` : "ROAR Self-Order Portal",
          notes: `Tự đặt qua cổng nhanh · Mã đơn ${orderCode}`,
        }),
      }).catch(() => {
        // Offline resilience: local order creation still succeeds cleanly
      });

      // 2. Deduct stock & persist order immediately
      const nextCatalog = catalog.map((item) => {
        if (item.sku !== activeProduct.sku) return item;
        const nextQty = Math.max(0, item.stockQty - newOrder.qty);
        return { ...item, stockQty: nextQty, inStock: nextQty > 0 };
      });
      setCatalog(nextCatalog);
      saveProductCatalog(nextCatalog);

      const existingOrders = loadOrders();
      saveOrders([newOrder, ...existingOrders]);
      runOrderClosedLoopPipeline(newOrder);
      onOrderCreated?.(newOrder);

      // 3. Render instant offline NAPAS VietQR for 5-second payment
      const qr = await renderVietQrDataUrl({
        amountVnd: newOrder.totalVnd,
        description: `${newOrder.orderCode} ${newOrder.customerName}`,
        width: 280,
      });

      setConfirmation({
        order: newOrder,
        vietQrDataUrl: qr.dataUrl,
        bankCfg: qr.cfg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Clean Storefront Header */}
      <header className="sticky top-0 z-20 bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-4xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400 text-slate-900 flex items-center justify-center shrink-0">
              <Coffee className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-tight text-amber-400">
                ROAR COFFEE® · {lang === "vi" ? "ĐẶT RANG MỚI NHANH" : "INSTANT ROAST ORDER"}
              </div>
              <div className="text-[11px] text-slate-300">
                {lang === "vi"
                  ? "Khơi Bản Lĩnh. Đậm Chất Riêng. · 100% Rang Mộc Từ Xưởng"
                  : "100% Craft Highland Coffee Roasted Fresh to Order"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitPortal}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {lang === "vi" ? "Về trang quản trị" : "Back to Admin"}
            </span>
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-6">
        {/* Contextual Banner for Bag-QR Reorder or Affiliate Referral */}
        {(initialLotCode || initialRefCode) && !confirmation && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-center gap-2 font-medium">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {initialLotCode
                  ? lang === "vi"
                    ? `Đang đặt tái đơn nhanh từ lô rang ${initialLotCode} — giữ đúng gu cũ, rang mẻ mới trong tuần!`
                    : `1-Click Reorder from batch ${initialLotCode} — roasted fresh this week!`
                  : lang === "vi"
                    ? `Đang áp dụng mã đối tác / giới thiệu: ${sanitizeRefCode(initialRefCode || "")}`
                    : `Partner referral active: ${sanitizeRefCode(initialRefCode || "")}`}
              </span>
            </div>
            {initialRefCode && (
              <span className="px-2.5 py-1 font-mono font-bold bg-amber-200/70 rounded-lg">
                REF: {sanitizeRefCode(initialRefCode)}
              </span>
            )}
          </div>
        )}

        {confirmation ? (
          /* Order Confirmation + Live VietQR Screen */
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="p-6 bg-emerald-600 text-white space-y-1">
              <div className="inline-flex items-center gap-2 text-sm font-bold">
                <CheckCircle2 className="w-5 h-5" />
                <span>
                  {lang === "vi"
                    ? "Đã ghi nhận đơn & Đẩy thẳng vào Lệnh Rang Xưởng!"
                    : "Order Confirmed & Sent Straight to Roastery Queue!"}
                </span>
              </div>
              <p className="text-xs text-emerald-100">
                {lang === "vi"
                  ? `Mã đơn ${confirmation.order.orderCode} · Xưởng ROAR sẽ rang mới và dán Tem Ngày Rang trước khi giao.`
                  : `Order ${confirmation.order.orderCode} · Freshly roasted and sealed with QR Roast Date.`}
              </p>
            </div>

            <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-5 flex flex-col items-center p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-blue-600" />
                  <span>
                    {lang === "vi" ? "Quét VietQR thanh toán 5 giây" : "Scan VietQR Instant Pay"}
                  </span>
                </div>
                <img
                  src={confirmation.vietQrDataUrl}
                  alt="VietQR Payment"
                  className="w-52 h-52 rounded-xl border border-slate-200 bg-white p-1.5"
                />
                <div className="text-center space-y-0.5 text-xs">
                  <div className="font-mono font-bold text-blue-700 text-sm">
                    {formatVnd(confirmation.order.totalVnd)}
                  </div>
                  <div className="text-slate-700 font-semibold">
                    {confirmation.bankCfg.bankShortName} · {confirmation.bankCfg.accountNo}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {confirmation.bankCfg.accountName}
                  </div>
                  <div className="text-[11px] font-mono text-slate-600">
                    ND: {confirmation.order.orderCode}
                  </div>
                </div>
              </div>

              <div className="md:col-span-7 space-y-3 text-sm">
                <h2 className="text-base font-bold text-slate-900">
                  {lang === "vi" ? "Chi tiết đơn hàng của bạn" : "Your Order Summary"}
                </h2>
                <div className="space-y-2 text-xs bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Sản phẩm:</span>
                    <span className="font-semibold text-slate-900 text-right">
                      [{confirmation.order.sku}] {confirmation.order.productName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Số lượng & Cỡ xay:</span>
                    <span className="font-semibold text-slate-900">
                      {confirmation.order.qty} {confirmation.order.unit} ·{" "}
                      {confirmation.order.grindType}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Người nhận:</span>
                    <span className="font-semibold text-slate-900">
                      {confirmation.order.customerName} ({confirmation.order.customerPhone})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Giao tới:</span>
                    <span className="text-slate-800 text-right">
                      {confirmation.order.shippingAddress}
                    </span>
                  </div>
                  {confirmation.order.refCode && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Mã giới thiệu (CTV):</span>
                      <span className="font-mono font-bold text-emerald-700">
                        {confirmation.order.refCode}
                      </span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-slate-600">
                      {lang === "vi" ? "Hạng thành viên & Mã tái đặt:" : "VIP Tier & Reorder Code:"}
                    </span>
                    <span className="font-mono font-bold text-amber-800">
                      {loyalty.labelVi.split(" (")[0]} · {loyalty.promoCode}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmation(null)}
                    className="min-h-[42px] px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                  >
                    {lang === "vi" ? "Đặt thêm đơn mới" : "Place Another Order"}
                  </button>
                  <button
                    type="button"
                    onClick={onExitPortal}
                    className="min-h-[42px] px-4 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl"
                  >
                    {lang === "vi"
                      ? "Xem đơn vừa tạo trong Sổ Đơn →"
                      : "View Order in Admin Ledger →"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Self-Order Catalog + Quick Checkout Form */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Product Picker */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h1 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-amber-600" />
                  <span>
                    {lang === "vi"
                      ? "1. Chọn dòng cà phê rang mộc sẵn kho"
                      : "1. Choose Fresh-Roast Coffee SKU"}
                  </span>
                </h1>
                <span className="text-[11px] font-semibold text-emerald-700">
                  {lang === "vi" ? "Từ 10 gói tự tính Giá Sỉ!" : "10+ units = Wholesale price!"}
                </span>
              </div>

              <div className="space-y-2.5">
                {catalog.map((item) => {
                  const selected = item.sku.toUpperCase() === selectedSku.toUpperCase();
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!item.inStock}
                      onClick={() => setSelectedSku(item.sku)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all ${
                        selected
                          ? "bg-white border-blue-600 ring-2 ring-blue-100 shadow-xs"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      } disabled:opacity-50`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-mono font-bold text-blue-700">{item.sku}</span>
                            <span className="text-amber-800 font-semibold">{item.category}</span>
                            <span className="text-emerald-700 font-medium">
                              {item.inStock ? `Sẵn kho (${item.stockQty})` : "Tạm hết"}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-900">{item.name}</div>
                          <p className="text-xs text-slate-500">{item.shortNote}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold font-mono tabular-nums text-slate-900">
                            {formatVnd(item.retailPriceVnd)}
                          </div>
                          <div className="text-[11px] font-mono text-emerald-700 font-semibold">
                            Sỉ: {formatVnd(item.wholesalePriceVnd)}
                          </div>
                          <div className="text-[10px] text-slate-400">/{item.unit}</div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Instant Checkout Card */}
            <form
              onSubmit={handleSubmitOrder}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 self-start lg:sticky lg:top-20"
            >
              <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-blue-600" />
                <span>{lang === "vi" ? "2. Thông tin rang & giao nhanh" : "2. Roast & Delivery"}</span>
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? `Số lượng (${activeProduct?.unit || "gói"})` : "Quantity"}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={qty}
                    onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full min-h-[42px] px-3 py-2 text-sm font-mono font-bold border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Cỡ xay" : "Grind Setting"}
                  </label>
                  <select
                    value={grindType}
                    onChange={(e) => setGrindType(e.target.value as GrindType)}
                    className="w-full min-h-[42px] px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  >
                    {GRIND_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2.5">
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={lang === "vi" ? "Họ tên / Tên quán cà phê *" : "Full name / Cafe name *"}
                  className="w-full min-h-[42px] px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder={lang === "vi" ? "Số điện thoại *" : "Phone *"}
                    className="w-full min-h-[42px] px-3.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white"
                  />
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={lang === "vi" ? "Tỉnh / Thành phố" : "City"}
                    className="w-full min-h-[42px] px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white"
                  />
                </div>
                {phone.replace(/[^0-9]/g, "").length >= 8 && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-1.5 ${loyalty.badgeClass}`}
                  >
                    <span className="font-bold">
                      {lang === "vi" ? loyalty.labelVi : loyalty.labelEn}
                      {loyalty.discountPct > 0
                        ? ` · ${lang === "vi" ? "Tự động giảm thêm" : "Auto extra"} -${loyalty.discountPct}%`
                        : ""}
                    </span>
                    <span className="text-[11px] opacity-85">{loyalty.nextTierHintVi}</span>
                  </div>
                )}
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={lang === "vi" ? "Địa chỉ nhận hàng chi tiết" : "Shipping street address"}
                  className="w-full min-h-[42px] px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white"
                />
                <div className="relative">
                  <Tag className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={refCode}
                    onChange={(e) => setRefCode(e.target.value.toUpperCase())}
                    placeholder={
                      lang === "vi"
                        ? "Mã giới thiệu / Barista (nếu có, VD: BARISTA_KHOA)"
                        : "Referral code (optional)"
                    }
                    className="w-full min-h-[40px] pl-9 pr-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
                  {errorMsg}
                </div>
              )}

              {/* Live Price Breakdown */}
              <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>
                    {pricing.isWholesale
                      ? lang === "vi"
                        ? "Đơn giá Sỉ B2B (≥10)"
                        : "Wholesale Tier"
                      : lang === "vi"
                        ? "Đơn giá lẻ xưởng"
                        : "Roastery Retail"}
                  </span>
                  <span className="font-mono">
                    {formatVnd(pricing.unitPrice)} × {qty}
                  </span>
                </div>
                {pricing.discountPct > 0 && (
                  <div className="flex items-center justify-between text-xs text-amber-400 font-semibold">
                    <span>Chiết khấu số lượng lớn</span>
                    <span>-{pricing.discountPct}%</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-700 flex items-center justify-between">
                  <span className="text-xs text-slate-300">
                    {lang === "vi" ? "Tổng thanh toán" : "Total"}
                  </span>
                  <span className="text-lg font-extrabold font-mono tabular-nums text-amber-400">
                    {formatVnd(pricing.totalVnd)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl transition-colors"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>
                  {submitting
                    ? lang === "vi"
                      ? "Đang gửi về xưởng rang..."
                      : "Submitting..."
                    : lang === "vi"
                      ? "Đặt Rang Mới Ngay & Lấy Mã VietQR"
                      : "Confirm Order & Get VietQR"}
                </span>
              </button>

              <div className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  {lang === "vi"
                    ? "Rang mới trong tuần · Có Tem Ngày Rang & Xuất VAT B2B"
                    : "Freshly roasted weekly · Roast-Date sealed"}
                </span>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
