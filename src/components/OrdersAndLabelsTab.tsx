import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Flame,
  GitMerge,
  Landmark,
  Link2,
  Mic,
  MicOff,
  PackageCheck,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  TrendingUp,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import type { ContactLead, Language, PersonaProfile } from "../types/app";
import { sanitizeRefCode } from "../utils/affiliateProgram";
import {
  buildOrderTrackUrl,
  parseVietnameseVoiceOrder,
} from "../utils/ceoReportsAndForecast";
import { apiFetch } from "../utils/localApiRouter";
import {
  computeOrderNetProfitVnd,
  exportBatchOrdersPackPdf,
  exportDeliveryNotePdf,
  loadOrders,
  renderRoastDateBagLabelPng,
  saveOrders,
  type GrindType,
  type OrderStatus,
  type PaymentStatus,
  type RoarOrderRecord,
} from "../utils/orderLabelsPdf";
import { computeCustomerLoyalty } from "../utils/smartAutomationEngine";
import { broadcastWorkspaceSync } from "../utils/workspaceSync";
import {
  estimateUnitCostVnd,
  formatVnd,
  type CatalogProduct,
} from "../utils/productCatalog";
import { deductBomForRoastedOrders } from "../utils/rawMaterialsBom";
import {
  consolidateDailyRoastBatches,
  exportDailyRoastSheetPdf,
} from "../utils/roastSheetPdf";
import {
  loadBankVietQrConfig,
  renderVietQrDataUrl,
  saveBankVietQrConfig,
  VIETNAM_BANKS,
  type BankVietQrConfig,
} from "../utils/vietQrGenerator";
import {
  exportThermalReceipt80mmPdf,
  findMergeableOrderGroups,
  mergeOrderGroup,
} from "../utils/wave4OpsEngine";
import {
  SmartOrderAutomationModals,
  type SmartOrderModalTab,
} from "./SmartOrderAutomationModals";

interface OrdersAndLabelsTabProps {
  lang: Language;
  contacts: ContactLead[];
  catalog: CatalogProduct[];
  persona: PersonaProfile;
  onUpdateContact: (id: string, patch: Partial<ContactLead>) => void;
  onFeedback: (msg: string) => void;
  onOpenSelfOrderPortal?: (params?: { sku?: string; refCode?: string }) => void;
}

const GRIND_OPTIONS: GrindType[] = [
  "Nguyên hạt (Whole Bean)",
  "Xay Pha Máy (Espresso)",
  "Xay Pha Phin",
  "Xay Pour-Over V60",
];

const STATUS_META: Record<
  OrderStatus,
  { vi: string; en: string; badgeClass: string }
> = {
  pending_roast: {
    vi: "Chờ rang mới",
    en: "Pending Roast",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  packing: {
    vi: "Đang đóng gói",
    en: "Packing",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
  },
  shipping: {
    vi: "Đang giao hàng",
    en: "Shipping",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  completed: {
    vi: "Hoàn tất",
    en: "Completed",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
};

const PAYMENT_META: Record<
  PaymentStatus,
  { vi: string; en: string; badgeClass: string }
> = {
  unpaid: {
    vi: "Chưa thanh toán",
    en: "Unpaid",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
  deposit_paid: {
    vi: "Đã đặt cọc",
    en: "Deposit Paid",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  b2b_credit_15d: {
    vi: "Công nợ sỉ 15 ngày",
    en: "B2B Net-15",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
  },
  paid: {
    vi: "Đã thu đủ tiền",
    en: "Paid in Full",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

function generateBatchCode(sku: string, roastDate: string): string {
  const shortSku = sku.replace(/^ROAR-/, "").split("-")[0] || "ROAR";
  const compactDate = roastDate.replace(/-/g, "").slice(2, 8) || "261204";
  const suffix = String.fromCharCode(65 + Math.floor(Math.random() * 6));
  return `LOT-${shortSku}-${compactDate}${suffix}`;
}

export function OrdersAndLabelsTab({
  lang,
  contacts,
  catalog,
  persona,
  onUpdateContact,
  onFeedback,
  onOpenSelfOrderPortal,
}: OrdersAndLabelsTabProps) {
  const [orders, setOrders] = useState<RoarOrderRecord[]>(() => loadOrders());
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateRangeFilter, setDateRangeFilter] = useState<"all" | "today" | "7d" | "30d">("all");
  const [deletedOrderUndo, setDeletedOrderUndo] = useState<{
    order: RoarOrderRecord;
    index: number;
  } | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState("");
  const [visibleCount, setVisibleCount] = useState(20);
  const [smartModalTab, setSmartModalTab] = useState<SmartOrderModalTab | null>(null);

  // Listen for Command Palette deep-open requests for Wave 4 Smart Modals
  useEffect(() => {
    const pending = window.sessionStorage?.getItem("sf_pending_order_modal") as
      | SmartOrderModalTab
      | null;
    if (pending) {
      window.sessionStorage.removeItem("sf_pending_order_modal");
      setSmartModalTab(pending);
    }
    const onOpenModal = (ev: Event) => {
      const detail = (ev as CustomEvent<SmartOrderModalTab>).detail;
      if (detail) setSmartModalTab(detail);
    };
    window.addEventListener("socialflow_open_order_modal", onOpenModal);
    return () => window.removeEventListener("socialflow_open_order_modal", onOpenModal);
  }, []);

  useEffect(() => {
    setVisibleCount(20);
  }, [statusFilter, searchQuery, dateRangeFilter]);

  // Bank / VietQR Receiver Config
  const [bankConfig, setBankConfig] = useState<BankVietQrConfig>(() => loadBankVietQrConfig());
  const [bankSettingsOpen, setBankSettingsOpen] = useState(false);

  // New Order Form state
  const [selectedContactId, setSelectedContactId] = useState<string>(contacts[0]?.id || "");
  const [customCustomerName, setCustomCustomerName] = useState("");
  const [customPhone, setCustomPhone] = useState("");
  const [shippingAddress, setShippingAddress] = useState(
    "Quận 1, TP. Hồ Chí Minh (Giao giờ hành chính)",
  );
  const [selectedSku, setSelectedSku] = useState<string>(catalog[0]?.sku || "ROAR-ESP-G500");
  const [pricingTier, setPricingTier] = useState<"wholesale" | "retail">("wholesale");
  const [qty, setQty] = useState<number>(10);
  const [grindType, setGrindType] = useState<GrindType>("Nguyên hạt (Whole Bean)");
  const [roastDate, setRoastDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [refCodeInput, setRefCodeInput] = useState<string>("");

  // Sticker & VietQR Preview Modals
  const [previewLabel, setPreviewLabel] = useState<{
    order: RoarOrderRecord;
    dataUrl: string;
  } | null>(null);
  const [renderingLabelId, setRenderingLabelId] = useState<string | null>(null);
  const [vietQrModal, setVietQrModal] = useState<{
    order: RoarOrderRecord;
    dataUrl: string;
    bankName: string;
    accountNo: string;
    accountName: string;
    description: string;
  } | null>(null);
  const [renderingQrId, setRenderingQrId] = useState<string | null>(null);
  const [dispatchingOrderId, setDispatchingOrderId] = useState<string | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [batchPrinting, setBatchPrinting] = useState(false);

  const toggleSelectOrder = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleBatchPrintSelected = async () => {
    const targets =
      selectedOrderIds.length > 0
        ? orders.filter((o) => selectedOrderIds.includes(o.id))
        : orders.filter((o) => o.status === "pending_roast" || o.status === "packing");
    const list = targets.length > 0 ? targets : orders;
    if (list.length === 0) return;
    setBatchPrinting(true);
    try {
      await exportBatchOrdersPackPdf(list);
      broadcastWorkspaceSync("orders_updated", `Đã xuất gộp PDF cho ${list.length} đơn hàng.`);
      onFeedback(
        lang === "vi"
          ? `Đã xuất 1 file PDF gộp Lệnh Rang + Tem QR + Phiếu Giao cho ${list.length} đơn!`
          : `Exported 1 unified Batch Print PDF for ${list.length} orders!`,
      );
    } finally {
      setBatchPrinting(false);
    }
  };

  const selectedProduct = useMemo(
    () => catalog.find((p) => p.sku === selectedSku) ?? catalog[0],
    [catalog, selectedSku],
  );

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) ?? null,
    [contacts, selectedContactId],
  );

  const calculatedPrice = useMemo(() => {
    const baseUnit = selectedProduct
      ? pricingTier === "wholesale"
        ? selectedProduct.wholesalePriceVnd
        : selectedProduct.retailPriceVnd
      : 175000;
    const discountRate = qty >= 50 ? 0.1 : qty >= 20 ? 0.05 : 0;
    const subtotal = baseUnit * qty;
    const finalTotal = Math.round(subtotal * (1 - discountRate));
    const unitCostVnd = selectedProduct ? estimateUnitCostVnd(selectedProduct) : 105000;
    const shippingFeeVnd = qty >= 10 || pricingTier === "wholesale" ? 0 : 35000;
    const estNetProfitVnd = finalTotal - unitCostVnd * qty - shippingFeeVnd;
    return { baseUnit, discountRate, finalTotal, unitCostVnd, shippingFeeVnd, estNetProfitVnd };
  }, [selectedProduct, pricingTier, qty]);

  const persistOrders = (next: RoarOrderRecord[]) => {
    setOrders(next);
    saveOrders(next);
  };

  const handleSaveBankConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const bankMatch = VIETNAM_BANKS.find((b) => b.bin === bankConfig.bankBin);
    const cleaned: BankVietQrConfig = {
      bankBin: bankConfig.bankBin,
      bankShortName: bankMatch?.shortName || bankConfig.bankShortName || "TCB",
      accountNo: bankConfig.accountNo.replace(/[^0-9A-Za-z]/g, "").slice(0, 24),
      accountName: bankConfig.accountName.trim().toUpperCase().slice(0, 64),
    };
    setBankConfig(cleaned);
    saveBankVietQrConfig(cleaned);
    setBankSettingsOpen(false);
    onFeedback(
      lang === "vi"
        ? `Đã lưu Tài khoản VietQR (${cleaned.bankShortName} · ${cleaned.accountNo}) — tự động nhúng vào Phiếu Giao PDF & Cổng Tự Đặt!`
        : `Saved VietQR bank receiver (${cleaned.bankShortName} · ${cleaned.accountNo}) for PDF slips & Self-Order portal!`,
    );
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;

    const customerName =
      customCustomerName.trim() || selectedContact?.fullName || "Khách lẻ ROAR COFFEE";
    const customerPhone = customPhone.trim() || selectedContact?.phone || "0900000000";
    const now = new Date();
    const mmdd = `${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
    const orderCode = `DH-ROAR-${mmdd}-${String(Math.floor(100 + Math.random() * 900))}`;
    const cleanRef = sanitizeRefCode(refCodeInput);

    const newRecord: RoarOrderRecord = {
      id: `ord-${Date.now()}`,
      orderCode,
      customerName,
      customerPhone,
      shippingAddress:
        shippingAddress.trim() || selectedContact?.city || "Giao toàn quốc (Xưởng ROAR)",
      sku: selectedProduct.sku,
      productName: selectedProduct.name,
      unit: selectedProduct.unit,
      qty: Math.max(1, qty),
      unitPriceVnd: calculatedPrice.baseUnit,
      unitCostVnd: calculatedPrice.unitCostVnd,
      shippingFeeVnd: calculatedPrice.shippingFeeVnd,
      totalVnd: calculatedPrice.finalTotal,
      paymentStatus: pricingTier === "wholesale" ? "b2b_credit_15d" : "unpaid",
      refCode: cleanRef || undefined,
      grindType,
      roastDate,
      batchCode: generateBatchCode(selectedProduct.sku, roastDate),
      status: "pending_roast",
      createdAtLabel: `${lang === "vi" ? "Hôm nay" : "Today"} · ${now.toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      })}`,
    };

    persistOrders([newRecord, ...orders]);

    if (selectedContact && !customCustomerName.trim()) {
      onUpdateContact(selectedContact.id, {
        friendStatus: "nurturing",
        lastInteractionSummary: `Đã chốt đơn ${orderCode}: ${newRecord.qty} ${newRecord.unit} ${newRecord.sku} (${formatVnd(newRecord.totalVnd)}) · Rang ngày ${roastDate}.`,
      });
    }

    setCustomCustomerName("");
    setCustomPhone("");
    setRefCodeInput("");
    onFeedback(
      lang === "vi"
        ? `Đã tạo đơn ${orderCode} (${formatVnd(newRecord.totalVnd)} · Lãi ròng ~${formatVnd(calculatedPrice.estNetProfitVnd)}) — sẵn sàng in Phiếu Giao VietQR & Tem QR!`
        : `Created order ${orderCode} (${formatVnd(newRecord.totalVnd)}) — ready for VietQR PDF slip & Roast Label!`,
    );
  };

  const handleChangeStatus = (id: string, status: OrderStatus) => {
    persistOrders(orders.map((o) => (o.id === id ? { ...o, status } : o)));
  };

  const handleChangePaymentStatus = (id: string, paymentStatus: PaymentStatus) => {
    persistOrders(orders.map((o) => (o.id === id ? { ...o, paymentStatus } : o)));
  };

  const handleDeleteOrder = (id: string) => {
    const idx = orders.findIndex((o) => o.id === id);
    if (idx === -1) return;
    const removed = orders[idx];
    persistOrders(orders.filter((o) => o.id !== id));
    setDeletedOrderUndo({ order: removed, index: idx });
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setDeletedOrderUndo(null);
    }, 5500);
  };

  const handleUndoDeleteOrder = () => {
    if (!deletedOrderUndo) return;
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    const next = [...orders];
    next.splice(Math.min(deletedOrderUndo.index, next.length), 0, deletedOrderUndo.order);
    persistOrders(next);
    const code = deletedOrderUndo.order.orderCode;
    setDeletedOrderUndo(null);
    onFeedback(
      lang === "vi"
        ? `Đã khôi phục đơn hàng ${code}!`
        : `Restored order ${code}!`,
    );
  };

  const handleCopyTrackLink = (order: RoarOrderRecord) => {
    const url = buildOrderTrackUrl(order.orderCode);
    void navigator.clipboard?.writeText(url);
    onFeedback(
      lang === "vi"
        ? `Đã chép link tra cứu đơn ${order.orderCode} (?track=1) — gửi Zalo cho khách tự xem tiến độ rang & vận đơn!`
        : `Copied public tracking link for ${order.orderCode}!`,
    );
  };

  const handleStartVoiceQuickOrder = () => {
    type SpeechRecCtor = new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      onFeedback(
        lang === "vi"
          ? "Trình duyệt hiện tại chưa bật Web Speech API — hãy dùng Chrome/Edge/Safari để đọc đơn bằng giọng nói."
          : "Web Speech API is not available in this browser — use Chrome, Edge, or Safari.",
      );
      return;
    }

    try {
      const recognition = new Rec();
      recognition.lang = "vi-VN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setVoiceListening(true);
      setVoiceTranscript("");

      recognition.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript || "";
        setVoiceTranscript(spoken);
        const parsed = parseVietnameseVoiceOrder(spoken, catalog);
        if (parsed.customerName) setCustomCustomerName(parsed.customerName);
        if (parsed.phone) setCustomPhone(parsed.phone);
        if (parsed.address) setShippingAddress(parsed.address);
        if (parsed.qty) setQty(parsed.qty);
        if (parsed.sku) setSelectedSku(parsed.sku);
        if (parsed.grindType) setGrindType(parsed.grindType);
        if (parsed.pricingTier) setPricingTier(parsed.pricingTier);
        onFeedback(
          lang === "vi"
            ? `Đã điền đơn từ giọng nói: "${spoken}" — kiểm tra nhanh rồi bấm Lưu Đơn Hàng!`
            : `Filled order from voice: "${spoken}"!`,
        );
      };
      recognition.onerror = () => {
        setVoiceListening(false);
        onFeedback(
          lang === "vi"
            ? "Không thu được micro — kiểm tra quyền Micro trên trình duyệt và thử lại."
            : "Microphone capture failed — check browser mic permissions.",
        );
      };
      recognition.onend = () => {
        setVoiceListening(false);
      };
      recognition.start();
    } catch {
      setVoiceListening(false);
    }
  };

  const handleGenerateBagLabel = async (order: RoarOrderRecord) => {
    setRenderingLabelId(order.id);
    try {
      const dataUrl = await renderRoastDateBagLabelPng(order);
      if (dataUrl) {
        setPreviewLabel({ order, dataUrl });
      }
    } finally {
      setRenderingLabelId(null);
    }
  };

  const handleOpenVietQr = async (order: RoarOrderRecord) => {
    setRenderingQrId(order.id);
    try {
      const description = `ROAR ${order.orderCode}`;
      const qr = await renderVietQrDataUrl({
        cfg: bankConfig,
        amountVnd: order.totalVnd,
        description,
        width: 320,
      });
      setVietQrModal({
        order,
        dataUrl: qr.dataUrl,
        bankName: qr.cfg.bankShortName,
        accountNo: qr.cfg.accountNo,
        accountName: qr.cfg.accountName,
        description,
      });
    } finally {
      setRenderingQrId(null);
    }
  };

  const handleDownloadLabelPng = () => {
    if (!previewLabel) return;
    const link = document.createElement("a");
    link.href = previewLabel.dataUrl;
    link.download = `TemNgayRang-${previewLabel.order.orderCode}-${previewLabel.order.batchCode}.png`;
    link.click();
  };

  const handleDownloadVietQrPng = () => {
    if (!vietQrModal) return;
    const link = document.createElement("a");
    link.href = vietQrModal.dataUrl;
    link.download = `VietQR-${vietQrModal.order.orderCode}.png`;
    link.click();
  };

  const totalRevenue = orders.reduce((sum, o) => sum + o.totalVnd, 0);
  const totalNetProfit = orders.reduce(
    (sum, o) => sum + computeOrderNetProfitVnd(o).netProfitVnd,
    0,
  );
  const overallMarginPct = totalRevenue > 0 ? Math.round((totalNetProfit / totalRevenue) * 100) : 0;
  const unpaidOrders = orders.filter((o) => (o.paymentStatus ?? "unpaid") !== "paid");
  const totalReceivablesVnd = unpaidOrders.reduce((sum, o) => sum + o.totalVnd, 0);
  const pendingRoastCount = orders.filter(
    (o) => o.status === "pending_roast" || o.status === "packing",
  ).length;
  const totalUnits = orders.reduce((sum, o) => sum + o.qty, 0);

  const visibleOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const todayIso = now.toISOString().slice(0, 10);
    const cutoff7d = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
    const cutoff30d = new Date(now.getTime() - 30 * 86_400_000).toISOString().slice(0, 10);

    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (dateRangeFilter === "today") {
        const isToday =
          o.roastDate === todayIso ||
          o.createdAtLabel.includes("Hôm nay") ||
          o.createdAtLabel.includes("Today");
        if (!isToday) return false;
      } else if (dateRangeFilter === "7d") {
        if (o.roastDate && o.roastDate < cutoff7d) return false;
      } else if (dateRangeFilter === "30d") {
        if (o.roastDate && o.roastDate < cutoff30d) return false;
      }
      if (q) {
        const haystack = `${o.orderCode} ${o.customerName} ${o.customerPhone} ${o.sku} ${o.productName} ${o.batchCode} ${o.trackingCode || ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, searchQuery, dateRangeFilter]);

  const roastSummary = useMemo(() => consolidateDailyRoastBatches(orders), [orders]);
  const mergeableGroups = useMemo(() => findMergeableOrderGroups(orders), [orders]);
  const paginatedOrders = useMemo(
    () => visibleOrders.slice(0, visibleCount),
    [visibleOrders, visibleCount],
  );

  const handleCompleteDailyRoastBatch = () => {
    if (roastSummary.pendingOrderCount === 0) return;
    const pendingOrders = orders.filter((o) => o.status === "pending_roast");
    const count = pendingOrders.length;
    const bomResult = deductBomForRoastedOrders(pendingOrders);
    persistOrders(
      orders.map((o) => (o.status === "pending_roast" ? { ...o, status: "packing" } : o)),
    );
    const lowStockNote =
      bomResult.lowStockAlerts.length > 0
        ? lang === "vi"
          ? ` ⚠️ Sắp hết kho nguyên liệu: ${bomResult.lowStockAlerts.map((a) => a.name).join(", ")} (mở Định Kỳ & Kho Nhân xuất PO).`
          : ` ⚠️ Low raw material: ${bomResult.lowStockAlerts.map((a) => a.name).join(", ")}.`
        : "";
    onFeedback(
      lang === "vi"
        ? `Đã hoàn tất mẻ rang hôm nay (${roastSummary.totalRoastedKg.toFixed(2)} kg) — tự trừ ${bomResult.totalGreenBeanDeductedKg.toFixed(2)} kg nhân xanh + ${bomResult.totalBagsDeducted} túi/tem & chuyển ${count} đơn sang "Đang đóng gói"!${lowStockNote}`
        : `Completed roast batch (${roastSummary.totalRoastedKg.toFixed(2)} kg) — auto-deducted ${bomResult.totalGreenBeanDeductedKg.toFixed(2)} kg green beans + ${bomResult.totalBagsDeducted} bags/labels and moved ${count} order(s) to Packing!${lowStockNote}`,
    );
  };

  const handleDispatchCarrier = async (
    order: RoarOrderRecord,
    carrier: "GHTK" | "GHN" | "ViettelPost" = "GHTK",
  ) => {
    setDispatchingOrderId(order.id);
    try {
      const res = await apiFetch("/api/webhooks/shipping-dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carrier,
          orderCode: order.orderCode,
          customerName: order.customerName,
          customerPhone: order.customerPhone,
          shippingAddress: order.shippingAddress,
          codAmountVnd: (order.paymentStatus ?? "unpaid") === "paid" ? 0 : order.totalVnd,
          weightGrams: Math.max(500, order.qty * 500),
          productSummary: `${order.qty}× ${order.productName}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback(data.error || "Không thể đẩy vận đơn.");
        return;
      }
      const trackingCode = String(data.trackingCode || `${carrier}-${order.orderCode.slice(-6)}`);
      persistOrders(
        orders.map((o) =>
          o.id === order.id
            ? {
                ...o,
                carrier,
                trackingCode,
                status: "shipping",
              }
            : o,
        ),
      );
      onFeedback(
        lang === "vi"
          ? `Đã tạo vận đơn ${carrier} mã ${trackingCode} cho ${order.orderCode} → Chuyển sang "Đang giao hàng"!`
          : `Dispatched ${carrier} tracking ${trackingCode} for ${order.orderCode}!`,
      );
    } catch {
      onFeedback(lang === "vi" ? "Lỗi kết nối cổng đẩy vận đơn." : "Carrier dispatch network error.");
    } finally {
      setDispatchingOrderId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top 4-Card Cashflow, Net Profit & Receivables KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === "vi" ? "Tổng doanh thu sổ đơn" : "Total Order Ledger Revenue"}
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatVnd(totalRevenue)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 font-medium">
            {orders.length} {lang === "vi" ? "đơn" : "orders"} · {totalUnits.toLocaleString("vi-VN")}{" "}
            {lang === "vi" ? "gói/hộp" : "units"}
          </div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-xl p-4">
          <div className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{lang === "vi" ? "Lãi ròng thực nhận (COGS)" : "Net Profit (After COGS)"}</span>
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
            {formatVnd(totalNetProfit)}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700/80 font-medium">
            {lang === "vi"
              ? `Biên lợi nhuận ròng: ~${overallMarginPct}%`
              : `Net profit margin: ~${overallMarginPct}%`}
          </div>
        </div>

        <div className="bg-white border border-amber-200 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-800 inline-flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5" />
            <span>{lang === "vi" ? "Công nợ & Chưa thu tiền" : "Receivables & Unpaid"}</span>
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700">
            {formatVnd(totalReceivablesVnd)}
          </div>
          <div className="mt-0.5 text-[11px] text-amber-800/80 font-medium">
            {unpaidOrders.length}{" "}
            {lang === "vi" ? "đơn chưa thu đủ (Bấm QR thu nhanh)" : "unpaid orders (tap VietQR)"}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === "vi" ? "Đơn chờ rang & đóng gói" : "Pending Roast & Packing"}
          </div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-blue-700">
            {pendingRoastCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {lang === "vi"
              ? "In Lệnh Rang, Phiếu VietQR & Tem QR"
              : "Ready for Roast Sheet & QR Labels"}
          </div>
        </div>
      </div>

      {/* Quick Action Bar: Bank VietQR Settings & Self-Order Portal Launcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs text-slate-700 min-w-0">
          <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
          <div className="truncate">
            <span className="font-semibold text-slate-900">
              {lang === "vi" ? "Tài khoản VietQR:" : "VietQR Bank:"}
            </span>{" "}
            <span className="font-mono font-semibold text-blue-700">
              {bankConfig.bankShortName} · {bankConfig.accountNo}
            </span>{" "}
            <span className="text-slate-500">({bankConfig.accountName})</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSmartModalTab("bank_sms")}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap"
          >
            <Landmark className="w-3.5 h-3.5 text-emerald-600" />
            <span>{lang === "vi" ? "Gạch Nợ SMS" : "Bank SMS"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSmartModalTab("bulk_paste")}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg whitespace-nowrap"
          >
            <ClipboardList className="w-3.5 h-3.5 text-indigo-600" />
            <span>{lang === "vi" ? "Nhập Zalo / Excel" : "Bulk Zalo/XLSX"}</span>
          </button>
          <button
            type="button"
            onClick={() => setSmartModalTab("b2b_statement")}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg whitespace-nowrap"
          >
            <Building2 className="w-3.5 h-3.5 text-amber-600" />
            <span>{lang === "vi" ? "Công Nợ Sỉ PDF" : "B2B Aging PDF"}</span>
          </button>
          <button
            type="button"
            onClick={() => setBankSettingsOpen((v) => !v)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>
              {bankSettingsOpen
                ? lang === "vi"
                  ? "Ẩn cấu hình VietQR"
                  : "Hide Bank Settings"
                : lang === "vi"
                  ? "Đổi STK nhận VietQR"
                  : "Edit VietQR Bank"}
            </span>
          </button>
          {onOpenSelfOrderPortal && (
            <button
              type="button"
              onClick={() => onOpenSelfOrderPortal({ sku: selectedSku })}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {lang === "vi" ? "Mở Cổng Khách Tự Đặt (?order=1)" : "Open Self-Order Portal"}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible VietQR Bank Settings Form */}
      {bankSettingsOpen && (
        <form
          onSubmit={handleSaveBankConfig}
          className="bg-blue-50/60 border border-blue-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              {lang === "vi" ? "Ngân hàng (NAPAS 247)" : "Vietnam Bank"}
            </label>
            <select
              value={bankConfig.bankBin}
              onChange={(e) => {
                const match = VIETNAM_BANKS.find((b) => b.bin === e.target.value);
                setBankConfig({
                  ...bankConfig,
                  bankBin: e.target.value,
                  bankShortName: match?.shortName || bankConfig.bankShortName,
                });
              }}
              className="w-full min-h-[40px] px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {VIETNAM_BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.shortName} — {b.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              {lang === "vi" ? "Số tài khoản" : "Account Number"}
            </label>
            <input
              type="text"
              required
              value={bankConfig.accountNo}
              onChange={(e) => setBankConfig({ ...bankConfig, accountNo: e.target.value })}
              className="w-full min-h-[40px] px-3 text-xs font-mono bg-white border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              {lang === "vi" ? "Tên chủ tài khoản (Không dấu)" : "Account Holder"}
            </label>
            <input
              type="text"
              required
              value={bankConfig.accountName}
              onChange={(e) => setBankConfig({ ...bankConfig, accountName: e.target.value })}
              className="w-full min-h-[40px] px-3 text-xs uppercase bg-white border border-slate-200 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="min-h-[40px] px-4 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
          >
            {lang === "vi" ? "Lưu Tài Khoản VietQR" : "Save VietQR"}
          </button>
        </form>
      )}

      {/* Daily Roast-Batch Consolidator & 1-Click Roastery Sheet PDF */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold inline-flex items-center gap-2 text-amber-400">
              <Flame className="w-4 h-4 shrink-0" />
              <span>
                {lang === "vi"
                  ? `Tự Gộp Lệnh Rang Xưởng Hôm Nay (${roastSummary.dateLabel})`
                  : `Auto Daily Roast-Batch Consolidator (${roastSummary.dateLabel})`}
              </span>
            </h2>
            <p className="text-xs text-slate-300">
              {lang === "vi"
                ? `${roastSummary.pendingOrderCount} đơn chờ rang · Thành phẩm: ${roastSummary.totalRoastedKg.toFixed(2)} kg · Hạt nhân xanh cần cân (+18% hao hụt): ${roastSummary.totalGreenBeanKg.toFixed(2)} kg`
                : `${roastSummary.pendingOrderCount} pending order(s) · Output: ${roastSummary.totalRoastedKg.toFixed(2)} kg · Green beans (+18% loss): ${roastSummary.totalGreenBeanKg.toFixed(2)} kg`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={roastSummary.pendingOrderCount === 0}
              onClick={() => exportDailyRoastSheetPdf(roastSummary, persona.name)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-900 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-lg whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === "vi" ? "Xuất Lệnh Rang PDF" : "Export Roast Sheet PDF"}</span>
            </button>
            <button
              type="button"
              disabled={roastSummary.pendingOrderCount === 0}
              onClick={handleCompleteDailyRoastBatch}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {lang === "vi"
                  ? "1-Chạm: Rang xong → Đóng gói"
                  : "1-Click: Mark Batch Roasted"}
              </span>
            </button>
          </div>
        </div>

        {roastSummary.rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="py-2.5 px-5 font-semibold">
                    {lang === "vi" ? "SKU & Dòng Cà Phê" : "SKU & Roast Line"}
                  </th>
                  <th className="py-2.5 px-3 font-semibold">
                    {lang === "vi" ? "Cỡ Xay" : "Grind"}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    {lang === "vi" ? "Số lượng" : "Units"}
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    {lang === "vi" ? "Kg Thành phẩm" : "Roasted kg"}
                  </th>
                  <th className="py-2.5 px-5 font-semibold text-right">
                    {lang === "vi" ? "Kg Nhân xanh (+18%)" : "Green Bean kg"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {roastSummary.rows.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-50">
                    <td className="py-3 px-5">
                      <div className="font-semibold text-slate-900">
                        <span className="font-mono text-blue-700 mr-1.5">[{row.sku}]</span>
                        {row.productName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {lang === "vi" ? "Gộp từ đơn:" : "Orders:"} {row.orderCodes.join(", ")}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{row.grindType}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {row.totalUnits} {row.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-amber-800 whitespace-nowrap">
                      {row.roastedKg.toFixed(2)} kg
                    </td>
                    <td className="py-3 px-5 text-right font-mono tabular-nums font-bold text-emerald-700 whitespace-nowrap">
                      {row.greenBeanKg.toFixed(2)} kg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-5 py-4 text-xs text-slate-500">
            {lang === "vi"
              ? "Tất cả đơn hàng hiện đã qua khâu rang — tạo đơn mới hoặc nhận đơn từ Webhook website để tự động gộp mẻ rang mới."
              : "All orders are already roasted — add a new order or receive a website webhook to auto-consolidate the next batch."}
          </div>
        )}
      </div>

      {/* Main 2-Column Layout: Create Order Form + Order Ledger */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateOrder}
          className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 self-start"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                <PackageCheck className="w-4 h-4 text-blue-600" />
                <span>
                  {lang === "vi"
                    ? "Tạo Đơn Hàng Mới & Gắn Lô Rang"
                    : "Create Order & Roast Batch"}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "vi"
                  ? "Tự động tính chiết khấu sỉ (≥20 giảm 5%, ≥50 giảm 10%) và sinh mã Lô Rang."
                  : "Auto-calculates volume discounts (20+ 5% off, 50+ 10% off) and generates a Roast Batch ID."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartVoiceQuickOrder}
              disabled={voiceListening}
              title={
                lang === "vi"
                  ? "Đọc đơn nhanh bằng giọng nói (VD: Anh Hùng 0909123456 giao Quận 3 đặt 15 gói Espresso xay pha máy)"
                  : "Dictate order in Vietnamese"
              }
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                voiceListening
                  ? "bg-red-600 text-white animate-pulse"
                  : "bg-blue-50 text-blue-800 hover:bg-blue-100 border border-blue-200"
              }`}
            >
              {voiceListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              <span>
                {voiceListening
                  ? lang === "vi"
                    ? "Đang nghe..."
                    : "Listening..."
                  : lang === "vi"
                    ? "Đọc Đơn Giọng Nói"
                    : "Voice Order"}
              </span>
            </button>
          </div>

          {voiceTranscript && (
            <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-900 flex items-center justify-between gap-2">
              <span className="truncate">
                <strong>Mic:</strong> &ldquo;{voiceTranscript}&rdquo;
              </span>
              <button
                type="button"
                onClick={() => setVoiceTranscript("")}
                className="text-blue-600 hover:text-blue-800 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === "vi" ? "Chọn khách từ CRM (hoặc nhập mới bên dưới)" : "Pick CRM Contact"}
              </label>
              <select
                value={selectedContactId}
                onChange={(e) => setSelectedContactId(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} — {c.phone} ({c.city})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={customCustomerName}
                onChange={(e) => setCustomCustomerName(e.target.value)}
                placeholder={lang === "vi" ? "Hoặc tên khách mới..." : "Or custom buyer name..."}
                className="min-h-[38px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white"
              />
              <input
                type="text"
                value={customPhone}
                onChange={(e) => setCustomPhone(e.target.value)}
                placeholder={lang === "vi" ? "SĐT nhận hàng (nếu khác)..." : "Phone override..."}
                className="min-h-[38px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === "vi" ? "Địa chỉ giao hàng" : "Shipping Address"}
              </label>
              <input
                type="text"
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === "vi" ? "Sản phẩm (Kho Giá SKU)" : "Product SKU"}
              </label>
              <select
                value={selectedSku}
                onChange={(e) => setSelectedSku(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {catalog.map((item) => (
                  <option key={item.id} value={item.sku}>
                    [{item.sku}] {item.name} ({item.unit})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi" ? "Bảng giá" : "Price Tier"}
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPricingTier("wholesale")}
                    className={`py-1.5 text-xs font-semibold rounded-md ${
                      pricingTier === "wholesale"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    {lang === "vi" ? "Giá Sỉ" : "B2B"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPricingTier("retail")}
                    className={`py-1.5 text-xs font-semibold rounded-md ${
                      pricingTier === "retail"
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    {lang === "vi" ? "Giá Lẻ" : "Retail"}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi" ? "Số lượng" : "Quantity"}
                </label>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono font-semibold border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi" ? "Cỡ xay / Chế biến" : "Grind Setting"}
                </label>
                <select
                  value={grindType}
                  onChange={(e) => setGrindType(e.target.value as GrindType)}
                  className="w-full min-h-[40px] px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  {GRIND_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi" ? "Ngày rang (Roast Date)" : "Roast Date"}
                </label>
                <input
                  type="date"
                  value={roastDate}
                  onChange={(e) => setRoastDate(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === "vi" ? "Mã CTV / Người giới thiệu (Tùy chọn)" : "Affiliate Ref Code (Optional)"}
              </label>
              <input
                type="text"
                value={refCodeInput}
                onChange={(e) => setRefCodeInput(e.target.value.toUpperCase())}
                placeholder={lang === "vi" ? "VD: BARISTA_KHOA, THU_VIP..." : "e.g. BARISTA_KHOA"}
                className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono uppercase bg-slate-50 border border-slate-200 rounded-lg focus:bg-white"
              />
            </div>

            {/* Live Pricing & Net Profit Summary */}
            <div className="p-3.5 rounded-xl bg-slate-900 text-white flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-slate-300">
                  {formatVnd(calculatedPrice.baseUnit)} × {qty}{" "}
                  {selectedProduct?.unit || "đơn vị"}
                  {calculatedPrice.discountRate > 0 && (
                    <span className="ml-1.5 text-amber-400 font-semibold">
                      (-{Math.round(calculatedPrice.discountRate * 100)}%)
                    </span>
                  )}
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-amber-400">
                  {formatVnd(calculatedPrice.finalTotal)}
                </div>
                <div className="text-[11px] font-mono text-emerald-400">
                  {lang === "vi" ? "Lãi ròng dự kiến:" : "Est. Net Profit:"}{" "}
                  {formatVnd(calculatedPrice.estNetProfitVnd)}
                </div>
              </div>
              <button
                type="submit"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-lg whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === "vi" ? "Lưu Đơn Hàng" : "Save Order"}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Order Ledger List */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" />
              <span>
                {lang === "vi" ? "Sổ Đơn Hàng & In Tem Xưởng Rang" : "Orders & Roastery Labels"} (
                {visibleOrders.length})
              </span>
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={batchPrinting || orders.length === 0}
                onClick={() => void handleBatchPrintSelected()}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>
                  {batchPrinting
                    ? lang === "vi"
                      ? "Đang xuất PDF..."
                      : "Generating..."
                    : selectedOrderIds.length > 0
                      ? lang === "vi"
                        ? `In gộp 1 PDF (${selectedOrderIds.length} đơn chọn)`
                        : `Batch PDF (${selectedOrderIds.length})`
                      : lang === "vi"
                        ? "In gộp 1 PDF (Lệnh rang + Tem QR)"
                        : "Batch Print 1 PDF"}
                </span>
              </button>
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
                {(["all", "pending_roast", "packing", "shipping", "completed"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap ${
                      statusFilter === st ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                    }`}
                  >
                    {st === "all"
                      ? lang === "vi"
                        ? "Tất cả"
                        : "All"
                      : lang === "vi"
                        ? STATUS_META[st].vi
                        : STATUS_META[st].en}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Instant Search & Date Range Filter Bar */}
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === "vi"
                    ? "Tìm mã đơn, tên khách, SĐT, SKU hoặc mã vận đơn..."
                    : "Search order code, customer, phone, SKU, tracking..."
                }
                className="w-full min-h-[36px] pl-8 pr-8 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg shrink-0">
              {(
                [
                  { id: "all", vi: "Mọi ngày", en: "All Dates" },
                  { id: "today", vi: "Hôm nay", en: "Today" },
                  { id: "7d", vi: "7 ngày", en: "7d" },
                  { id: "30d", vi: "30 ngày", en: "30d" },
                ] as const
              ).map((rng) => (
                <button
                  key={rng.id}
                  type="button"
                  onClick={() => setDateRangeFilter(rng.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap ${
                    dateRangeFilter === rng.id
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  {lang === "vi" ? rng.vi : rng.en}
                </button>
              ))}
            </div>
          </div>

          {/* 5-Second Undo Delete Banner */}
          {deletedOrderUndo && (
            <div className="px-5 py-2.5 bg-slate-900 text-white flex items-center justify-between gap-3 text-xs">
              <span className="truncate">
                {lang === "vi"
                  ? `Đã xóa đơn ${deletedOrderUndo.order.orderCode} (${deletedOrderUndo.order.customerName}).`
                  : `Deleted order ${deletedOrderUndo.order.orderCode}.`}
              </span>
              <button
                type="button"
                onClick={handleUndoDeleteOrder}
                className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{lang === "vi" ? "Hoàn tác (5s)" : "Undo (5s)"}</span>
              </button>
            </div>
          )}

          {/* Smart Duplicate Order Auto-Merge Alert Banner */}
          {mergeableGroups.length > 0 && (
            <div className="px-5 py-3 bg-indigo-50 border-b border-indigo-200 space-y-2">
              {mergeableGroups.map((grp) => (
                <div
                  key={grp.key}
                  className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GitMerge className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>
                      <strong>{grp.customerName}</strong> đang có{" "}
                      <strong>{grp.orders.length} đơn trùng {grp.sku}</strong> chờ rang (tổng{" "}
                      <strong>{grp.mergedQty}</strong>{" "}
                      {grp.orders[0].unit}
                      {grp.estimatedSavingsVnd > 0
                        ? ` · gộp tiết kiệm ~${formatVnd(grp.estimatedSavingsVnd)}`
                        : ""}
                      ).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = mergeOrderGroup(orders, grp);
                      setOrders(next);
                      onFeedback(
                        lang === "vi"
                          ? `Đã gộp ${grp.orders.length} đơn của ${grp.customerName} thành 1 đơn ${grp.mergedQty} ${grp.orders[0].unit}!`
                          : `Merged ${grp.orders.length} duplicate orders for ${grp.customerName}!`,
                      );
                    }}
                    className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg whitespace-nowrap shrink-0"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    <span>{lang === "vi" ? "Gộp đơn ngay" : "Merge Orders"}</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="divide-y divide-slate-100">
            {paginatedOrders.map((order) => {
              const meta = STATUS_META[order.status];
              const payStatus: PaymentStatus = order.paymentStatus ?? "unpaid";
              const payMeta = PAYMENT_META[payStatus];
              const { netProfitVnd, marginPct } = computeOrderNetProfitVnd(order);
              const loyalty = computeCustomerLoyalty(order.customerPhone, orders);
              const isSelected = selectedOrderIds.includes(order.id);

              return (
                <div key={order.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/70">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOrder(order.id)}
                          aria-label={`Select ${order.orderCode}`}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                        />
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {order.orderCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${meta.badgeClass}`}
                        >
                          {lang === "vi" ? meta.vi : meta.en}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${payMeta.badgeClass}`}
                        >
                          {lang === "vi" ? payMeta.vi : payMeta.en}
                        </span>
                        {loyalty.tier !== "new" && (
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${loyalty.badgeClass}`}
                          >
                            {loyalty.labelVi.split(" (")[0]} (-{loyalty.discountPct}%)
                          </span>
                        )}
                        {order.refCode && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded">
                            <Award className="w-3 h-3 text-amber-600" />
                            <span>CTV: {order.refCode}</span>
                          </span>
                        )}
                        {order.trackingCode && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded">
                            <Truck className="w-3 h-3 text-indigo-600" />
                            <span>
                              {order.carrier || "SHIP"}: {order.trackingCode}
                            </span>
                          </span>
                        )}
                        {order.bankTxRef && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded">
                            <span>Bank: {order.bankTxRef}</span>
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">{order.createdAtLabel}</span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900">
                        {order.customerName} ·{" "}
                        <span className="font-mono text-xs font-normal text-slate-600">
                          {order.customerPhone}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500">{order.shippingAddress}</div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono tabular-nums text-blue-700">
                        {formatVnd(order.totalVnd)}
                      </div>
                      <div className="text-[11px] font-mono font-semibold text-emerald-700">
                        {lang === "vi" ? "Lãi ròng:" : "Net:"} {formatVnd(netProfitVnd)} ({marginPct}%)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {order.qty} {order.unit} · {order.sku}
                      </div>
                    </div>
                  </div>

                  {/* Roast Batch Info Bar */}
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold text-slate-900">{order.productName}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-amber-800 font-semibold">
                        <Tag className="w-3 h-3" />
                        Rang: {order.roastDate}
                      </span>
                      <span className="font-mono text-slate-600">{order.batchCode}</span>
                      <span className="text-slate-600">{order.grindType}</span>
                    </div>
                  </div>

                  {/* Actions Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={order.status}
                        onChange={(e) => handleChangeStatus(order.id, e.target.value as OrderStatus)}
                        aria-label={lang === "vi" ? "Trạng thái đơn" : "Order status"}
                        className="min-h-[34px] px-2 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md"
                      >
                        {(["pending_roast", "packing", "shipping", "completed"] as const).map(
                          (st) => (
                            <option key={st} value={st}>
                              {lang === "vi" ? STATUS_META[st].vi : STATUS_META[st].en}
                            </option>
                          ),
                        )}
                      </select>

                      <select
                        value={payStatus}
                        onChange={(e) =>
                          handleChangePaymentStatus(order.id, e.target.value as PaymentStatus)
                        }
                        aria-label={lang === "vi" ? "Trạng thái thu tiền" : "Payment status"}
                        className="min-h-[34px] px-2 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md"
                      >
                        {(["unpaid", "deposit_paid", "b2b_credit_15d", "paid"] as const).map(
                          (ps) => (
                            <option key={ps} value={ps}>
                              {lang === "vi" ? PAYMENT_META[ps].vi : PAYMENT_META[ps].en}
                            </option>
                          ),
                        )}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={renderingQrId === order.id}
                        onClick={() => void handleOpenVietQr(order)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-60 rounded-lg whitespace-nowrap"
                      >
                        <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{lang === "vi" ? "QR VietQR" : "VietQR"}</span>
                      </button>

                      {!order.trackingCode && order.status !== "completed" && (
                        <button
                          type="button"
                          disabled={dispatchingOrderId === order.id}
                          onClick={() => void handleDispatchCarrier(order, "GHTK")}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 disabled:opacity-60 rounded-lg whitespace-nowrap"
                        >
                          <Truck className="w-3.5 h-3.5 text-indigo-600" />
                          <span>
                            {dispatchingOrderId === order.id
                              ? lang === "vi"
                                ? "Đang đẩy..."
                                : "Dispatching..."
                              : lang === "vi"
                                ? "Đẩy GHTK"
                                : "Ship GHTK"}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleCopyTrackLink(order)}
                        title={lang === "vi" ? "Chép link tra cứu đơn công khai (?track=1)" : "Copy public tracking link"}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5 text-blue-600" />
                        <span>{lang === "vi" ? "Link Tra Cứu" : "Track Link"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void exportThermalReceipt80mmPdf(order, persona.name)}
                        title={lang === "vi" ? "In hóa đơn nhiệt khổ K80 (80mm)" : "80mm Thermal POS Receipt"}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
                      >
                        <Receipt className="w-3.5 h-3.5 text-amber-600" />
                        <span>{lang === "vi" ? "Bill K80" : "K80 POS"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void exportDeliveryNotePdf(order, persona.name)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-600" />
                        <span>{lang === "vi" ? "Phiếu Giao PDF" : "Delivery Slip PDF"}</span>
                      </button>

                      <button
                        type="button"
                        disabled={renderingLabelId === order.id}
                        onClick={() => void handleGenerateBagLabel(order)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                      >
                        <QrCode className="w-3.5 h-3.5 text-amber-400" />
                        <span>
                          {renderingLabelId === order.id
                            ? lang === "vi"
                              ? "Đang tạo tem..."
                              : "Rendering..."
                            : lang === "vi"
                              ? "Tem Ngày Rang (.PNG)"
                              : "Roast Label (.PNG)"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteOrder(order.id)}
                        title={lang === "vi" ? "Xóa đơn hàng" : "Delete order"}
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {visibleOrders.length > visibleCount && (
              <div className="p-4 bg-slate-50/70 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + 20)}
                  className="min-h-[38px] px-4 py-2 text-xs font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg"
                >
                  {lang === "vi"
                    ? `Tải thêm 20 đơn (đang hiện ${paginatedOrders.length} / ${visibleOrders.length})`
                    : `Load 20 more (${paginatedOrders.length} / ${visibleOrders.length})`}
                </button>
              </div>
            )}

            {visibleOrders.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500">
                {lang === "vi"
                  ? "Chưa có đơn hàng nào ở trạng thái này."
                  : "No orders in this stage."}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Printable Roast-Date Bag Label Modal */}
      {previewLabel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setPreviewLabel(null)}
        >
          <div
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-blue-600" />
                <span className="text-sm font-bold text-slate-900">
                  {lang === "vi"
                    ? `Tem Ngày Rang & QR Truy Xuất — ${previewLabel.order.orderCode}`
                    : `Roast-Date & QR Bag Label — ${previewLabel.order.orderCode}`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewLabel(null)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 bg-slate-100 flex items-center justify-center">
              <img
                src={previewLabel.dataUrl}
                alt={`Roast Date Label ${previewLabel.order.orderCode}`}
                className="w-full max-w-xl rounded-lg shadow-md border border-slate-300 bg-white"
              />
            </div>

            <div className="px-5 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {lang === "vi"
                    ? "Khổ chuẩn 900×600px (tỉ lệ 3:2) — in trực tiếp máy in tem nhiệt hoặc giấy decal A4."
                    : "Print-ready 900×600px (3:2) sticker with ISO scannable QR brew & reorder link."}
                </span>
              </div>
              <button
                type="button"
                onClick={handleDownloadLabelPng}
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>{lang === "vi" ? "Tải Tem Dán Túi (.PNG)" : "Download Bag Label (.PNG)"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Live VietQR Payment Modal */}
      {vietQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          onClick={() => setVietQrModal(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                <span className="text-sm font-bold text-slate-900">
                  VietQR NAPAS 247 — {vietQrModal.order.orderCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setVietQrModal(null)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 flex flex-col items-center gap-3 text-center bg-slate-50">
              <img
                src={vietQrModal.dataUrl}
                alt={`VietQR ${vietQrModal.order.orderCode}`}
                className="w-60 h-60 rounded-xl border border-slate-200 bg-white p-2 shadow-sm"
              />
              <div className="space-y-1 text-xs">
                <div className="text-lg font-bold font-mono text-emerald-700">
                  {formatVnd(vietQrModal.order.totalVnd)}
                </div>
                <div className="font-semibold text-slate-900">
                  {vietQrModal.bankName} · <span className="font-mono">{vietQrModal.accountNo}</span>
                </div>
                <div className="text-slate-600">{vietQrModal.accountName}</div>
                <div className="text-[11px] font-mono text-blue-700 bg-blue-50 px-2.5 py-1 rounded border border-blue-200">
                  ND: {vietQrModal.description}
                </div>
              </div>
            </div>

            <div className="px-5 py-4 bg-white border-t border-slate-200 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  handleChangePaymentStatus(vietQrModal.order.id, "paid");
                  setVietQrModal(null);
                  onFeedback(
                    lang === "vi"
                      ? `Đã đánh dấu đơn ${vietQrModal.order.orderCode} "Đã thu đủ tiền"!`
                      : `Marked ${vietQrModal.order.orderCode} as Paid in Full!`,
                  );
                }}
                className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{lang === "vi" ? "Xác nhận Đã Thu Tiền" : "Mark Paid"}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadVietQrPng}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>.PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Wave 4 Smart Order Automation Modals (Bank SMS Match, Bulk Zalo/Excel, B2B Aging PDF) */}
      <SmartOrderAutomationModals
        openTab={smartModalTab}
        lang={lang}
        orders={orders}
        catalog={catalog}
        brandName={persona.name}
        onClose={() => setSmartModalTab(null)}
        onSwitchTab={(tab) => setSmartModalTab(tab)}
        onOrdersUpdated={(nextOrders, msg) => {
          setOrders(nextOrders);
          onFeedback(msg);
        }}
      />
    </div>
  );
}
