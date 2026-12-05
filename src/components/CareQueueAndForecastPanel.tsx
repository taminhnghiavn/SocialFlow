import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  FileText,
  Flame,
  HeartHandshake,
  MessageCircle,
  Wallet,
} from "lucide-react";
import type { Language, NavSection } from "../types/app";
import {
  computeSevenDayRoastForecast,
  exportCeoMonthlyReportExcel,
  exportCeoMonthlyReportPdf,
} from "../utils/ceoReportsAndForecast";
import { loadOrders } from "../utils/orderLabelsPdf";
import { formatVnd } from "../utils/productCatalog";

interface CareQueueAndForecastPanelProps {
  lang: Language;
  onDeepJump: (section: NavSection, subTab?: string) => void;
}

interface PostCareRecord {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  sku: string;
  stage: "day3_taste" | "day14_reorder" | "unpaid_followup";
  dueDate: string;
  status: "scheduled" | "done";
  messageTemplate: string;
  amountVnd?: number;
}

const POST_CARE_STORAGE_KEY = "socialflow_post_care_v1";
const DONE_FOLLOWUP_IDS_KEY = "socialflow_care_done_ids_v1";

function loadStoredCareItems(): PostCareRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(POST_CARE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PostCareRecord[]) : [];
  } catch {
    return [];
  }
}

function loadDoneFollowupIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DONE_FOLLOWUP_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function CareQueueAndForecastPanel({
  lang,
  onDeepJump,
}: CareQueueAndForecastPanelProps) {
  const [careFilter, setCareFilter] = useState<"all" | "day3_taste" | "day14_reorder" | "unpaid_followup">("all");
  const [doneIds, setDoneIds] = useState<string[]>(() => loadDoneFollowupIds());
  const [storedCare, setStoredCare] = useState<PostCareRecord[]>(() => loadStoredCareItems());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<"pdf" | "xlsx" | null>(null);

  const forecast = useMemo(() => computeSevenDayRoastForecast(), []);

  const unifiedQueue = useMemo<PostCareRecord[]>(() => {
    const orders = loadOrders();
    const todayIso = new Date().toISOString().slice(0, 10);

    // 1. Post-care records saved by Closed-Loop Engine (+3d & +14d)
    const fromCare = storedCare.filter((item) => item.status !== "done" && !doneIds.includes(item.id));

    // 2. Auto-synthesize +3d taste check for completed/shipping orders if queue is empty
    const synthesized: PostCareRecord[] = [];
    for (const ord of orders.slice(0, 8)) {
      const unpaidId = `unpaid-${ord.id}`;
      if ((ord.paymentStatus ?? "unpaid") !== "paid" && !doneIds.includes(unpaidId)) {
        synthesized.push({
          id: unpaidId,
          orderCode: ord.orderCode,
          customerName: ord.customerName,
          customerPhone: ord.customerPhone,
          sku: ord.sku,
          stage: "unpaid_followup",
          dueDate: todayIso,
          status: "scheduled",
          amountVnd: ord.totalVnd,
          messageTemplate: `Chào ${ord.customerName} ☕ Xưởng ROAR COFFEE® gửi nhắc nhẹ thanh toán đơn ${ord.orderCode} (${ord.qty} ${ord.unit} ${ord.productName}, tổng ${formatVnd(ord.totalVnd)}). Anh/chị cần gửi lại mã VietQR cứ nhắn em nhé!`,
        });
      }

      const d3Id = `auto-d3-${ord.id}`;
      const hasExistingD3 = fromCare.some((c) => c.orderCode === ord.orderCode && c.stage === "day3_taste");
      if (!hasExistingD3 && !doneIds.includes(d3Id) && (ord.status === "completed" || ord.status === "shipping")) {
        synthesized.push({
          id: d3Id,
          orderCode: ord.orderCode,
          customerName: ord.customerName,
          customerPhone: ord.customerPhone,
          sku: ord.sku,
          stage: "day3_taste",
          dueDate: todayIso,
          status: "scheduled",
          messageTemplate: `Chào ${ord.customerName} ☕ Anh/chị đã pha thử mẻ rang ${ord.productName} (${ord.batchCode}) chưa ạ? Gu đậm/thơm đã vừa ý chưa để lần sau xưởng ROAR canh lửa chuẩn nhất cho mình ạ!`,
        });
      }
    }

    const combined = [...fromCare, ...synthesized];
    return careFilter === "all"
      ? combined
      : combined.filter((item) => item.stage === careFilter);
  }, [storedCare, doneIds, careFilter]);

  const markAsDone = (item: PostCareRecord) => {
    const nextDone = Array.from(new Set([...doneIds, item.id]));
    setDoneIds(nextDone);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DONE_FOLLOWUP_IDS_KEY, JSON.stringify(nextDone));
    }
    if (storedCare.some((c) => c.id === item.id)) {
      const nextStored = storedCare.map((c) =>
        c.id === item.id ? { ...c, status: "done" as const } : c,
      );
      setStoredCare(nextStored);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(POST_CARE_STORAGE_KEY, JSON.stringify(nextStored));
      }
    }
  };

  const handleCopyMessage = (item: PostCareRecord) => {
    void navigator.clipboard?.writeText(item.messageTemplate);
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId(null), 2400);
  };

  const handleExportPdf = async () => {
    setExportingType("pdf");
    try {
      await exportCeoMonthlyReportPdf("ROAR COFFEE");
    } finally {
      setExportingType(null);
    }
  };

  const handleExportExcel = async () => {
    setExportingType("xlsx");
    try {
      await exportCeoMonthlyReportExcel();
    } finally {
      setExportingType(null);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* LEFT: 1-Click Care Queue Runner */}
      <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-rose-600" />
                <span>
                  {lang === "vi"
                    ? `Hàng Đợi Chăm Sóc Khách 1-Chạm (${unifiedQueue.length})`
                    : `1-Click Customer Care Queue (${unifiedQueue.length})`}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "vi"
                  ? "Tự gom khách +3 ngày hỏi gu, +14 ngày nhắc tái đặt và đơn công nợ cần thu tiền — bấm chép tin & mở Zalo ngay."
                  : "Auto-queued +3d taste checks, +14d reorder reminders, and unpaid receivables."}
              </p>
            </div>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
              {(
                [
                  { id: "all", vi: "Tất cả", en: "All" },
                  { id: "day3_taste", vi: "+3 ngày hỏi gu", en: "+3d Taste" },
                  { id: "day14_reorder", vi: "+14 ngày tái đặt", en: "+14d Reorder" },
                  { id: "unpaid_followup", vi: "Thu công nợ", en: "Receivables" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCareFilter(tab.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap ${
                    careFilter === tab.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                  }`}
                >
                  {lang === "vi" ? tab.vi : tab.en}
                </button>
              ))}
            </div>
          </div>

          {unifiedQueue.length > 0 ? (
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {unifiedQueue.slice(0, 6).map((item) => {
                const digits = item.customerPhone.replace(/[^0-9]/g, "");
                const zaloHref = digits.length >= 9 ? `https://zalo.me/${digits}` : "https://zalo.me/";
                const stageBadge =
                  item.stage === "unpaid_followup"
                    ? {
                        label: lang === "vi" ? "Thu công nợ" : "Receivable",
                        cls: "bg-amber-50 text-amber-800 border-amber-200",
                        Icon: Wallet,
                      }
                    : item.stage === "day14_reorder"
                      ? {
                          label: lang === "vi" ? "Nhắc tái đặt +14d" : "+14d Reorder",
                          cls: "bg-indigo-50 text-indigo-800 border-indigo-200",
                          Icon: Flame,
                        }
                      : {
                          label: lang === "vi" ? "Hỏi gu +3d" : "+3d Taste Check",
                          cls: "bg-emerald-50 text-emerald-800 border-emerald-200",
                          Icon: MessageCircle,
                        };
                const StageIcon = stageBadge.Icon;

                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded border ${stageBadge.cls}`}
                        >
                          <StageIcon className="w-3 h-3" />
                          <span>{stageBadge.label}</span>
                        </span>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {item.customerName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {item.customerPhone}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 shrink-0">
                        {item.orderCode}
                        {item.amountVnd ? ` · ${formatVnd(item.amountVnd)}` : ""}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed bg-white border border-slate-200/80 rounded-lg p-2.5">
                      {item.messageTemplate}
                    </p>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <a
                        href={zaloHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleCopyMessage(item)}
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>
                          {copiedId === item.id
                            ? lang === "vi"
                              ? "Đã chép tin · Đang mở Zalo!"
                              : "Copied · Opening Zalo!"
                            : lang === "vi"
                              ? "Chép tin & Mở Zalo"
                              : "Copy & Open Zalo"}
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={() => markAsDone(item)}
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{lang === "vi" ? "Đã chăm xong" : "Mark Done"}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {lang === "vi"
                  ? "Tuyệt vời! Bạn đã xử lý xong toàn bộ hàng đợi chăm sóc & nhắc công nợ hôm nay."
                  : "All customer care and follow-up reminders are cleared!"}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* RIGHT: 7-Day Roast & Green Bean Forecast + 1-Click CEO PDF/Excel */}
      <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-600" />
                <span>
                  {lang === "vi"
                    ? "Dự Báo Mẻ Rang & Nhân Xanh 7 Ngày"
                    : "7-Day Roast & Green Bean Forecast"}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "vi"
                  ? `${forecast.pendingOrdersCount} đơn chờ rang + ${forecast.dueSubsCount} lịch quán sỉ định kỳ đến hạn.`
                  : `${forecast.pendingOrdersCount} pending orders + ${forecast.dueSubsCount} recurring B2B schedules due.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onDeepJump("network-crm", "supply-recurring")}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>{lang === "vi" ? "Kho BOM" : "BOM"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 2x2 Forecast KPI tiles */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-medium text-slate-500">
                {lang === "vi" ? "Tổng hạt thành phẩm" : "Roasted Output"}
              </div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                {forecast.totalRoastedKg.toFixed(1)} kg
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                Đơn: {forecast.pendingOrdersKg}kg · Sỉ: {forecast.recurringSubsKg}kg
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
              <div className="text-[11px] font-medium text-amber-900">
                {lang === "vi" ? "Nhân xanh cần (hao 18%)" : "Green Beans Needed"}
              </div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-amber-900">
                {forecast.requiredGreenBeansKg.toFixed(1)} kg
              </div>
              <div className="text-[10px] text-amber-800 font-mono">
                Tồn kho: {forecast.currentGreenStockKg.toFixed(1)} kg
              </div>
            </div>
          </div>

          {/* Shortage Warning vs Healthy Banner */}
          {forecast.greenShortageKg > 0 || forecast.bagShortageCount > 0 ? (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold">
                  {lang === "vi" ? "Cảnh báo thiếu nguyên liệu 7 ngày tới!" : "7-Day Stock Shortage Alert!"}
                </div>
                <div className="text-[11px] leading-relaxed">
                  {forecast.greenShortageKg > 0 && (
                    <span>
                      Thiếu <strong>{forecast.greenShortageKg} kg</strong> nhân xanh.{" "}
                    </span>
                  )}
                  {forecast.bagShortageCount > 0 && (
                    <span>
                      Thiếu <strong>{forecast.bagShortageCount}</strong> túi van 1 chiều.
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 inline-flex items-center gap-2 w-full">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {lang === "vi"
                  ? `Đủ nhân xanh & túi (${forecast.requiredBagsCount}/${forecast.currentBagStock} túi) cho 7 ngày tới!`
                  : `Green beans & bags sufficient (${forecast.requiredBagsCount}/${forecast.currentBagStock}) for 7 days!`}
              </span>
            </div>
          )}

          {/* Top SKUs in 7-day forecast */}
          {forecast.skuBreakdown.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600">
                {lang === "vi" ? "Phân bổ theo dòng hạt (SKU):" : "Breakdown by SKU:"}
              </div>
              {forecast.skuBreakdown.slice(0, 3).map((row) => (
                <div
                  key={row.sku}
                  className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100"
                >
                  <span className="font-mono font-semibold text-slate-800 truncate">{row.sku}</span>
                  <span className="font-mono text-slate-600 shrink-0">
                    {row.totalRoastedKg.toFixed(1)} kg ({row.pendingUnits + row.recurringUnits} gói)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 1-Click CEO Monthly Reports (PDF & Excel) */}
        <div className="pt-3 border-t border-slate-200 space-y-2">
          <div className="text-[11px] font-semibold text-slate-600">
            {lang === "vi"
              ? "Xuất Báo Cáo Điều Hành Tháng (CEO · 0đ Offline):"
              : "1-Click CEO Monthly Reports (Offline):"}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={() => void handleExportPdf()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {exportingType === "pdf"
                  ? "..."
                  : lang === "vi"
                    ? "Báo Cáo CEO (.PDF)"
                    : "CEO Report (.PDF)"}
              </span>
            </button>
            <button
              type="button"
              disabled={exportingType !== null}
              onClick={() => void handleExportExcel()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 disabled:opacity-50 rounded-lg whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {exportingType === "xlsx"
                  ? "..."
                  : lang === "vi"
                    ? "Sổ Kế Toán (.XLSX)"
                    : "Ledger (.XLSX)"}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
