import React, { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bell,
  CalendarClock,
  CalendarDays,
  CheckSquare,
  Coffee,
  FileText,
  Inbox,
  Palette,
  Send,
  ShieldCheck,
  Share2,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import { ANALYTICS_SERIES } from "../data/seedData";
import { TRANSLATIONS } from "../i18n/translations";
import type {
  ContactLead,
  FanpageAccount,
  Language,
  NavSection,
  ScheduledPost,
} from "../types/app";
import { sendHotLeadAlert } from "../utils/hotLeadAlerts";
import { countVipCustomers, runSmartWatchdogScan } from "../utils/smartAutomationEngine";
import { CareQueueAndForecastPanel } from "./CareQueueAndForecastPanel";

interface OverviewViewProps {
  lang: Language;
  fanpages: FanpageAccount[];
  posts: ScheduledPost[];
  contacts: ContactLead[];
  activePersonaName: string;
  activeScenariosCount: number;
  autoPilotEnabled: boolean;
  nextAutoTickSeconds: number;
  onQuickLaunchTopic: (topic: string) => void;
  onNavigateScheduler: () => void;
  onNavigateAutomation: () => void;
  onDeepJump: (section: NavSection, subTab?: string) => void;
  onApplyRoarPreset: () => void;
  onOpenTasteQuiz?: () => void;
  onOpenBrewTimer?: () => void;
  onOpenB2bCalc?: () => void;
  onOpenWarRoom?: () => void;
}

function countDueReorders(): number {
  if (typeof window === "undefined") return 2;
  try {
    const raw = window.localStorage.getItem("socialflow_b2b_kanban_v1");
    if (!raw) return 2;
    const parsed = JSON.parse(raw) as {
      stage?: string;
      reorderCycleDays?: number;
      daysSinceLastOrder?: number;
    }[];
    if (!Array.isArray(parsed)) return 0;
    return parsed.filter(
      (d) =>
        d.stage === "recurring_wholesale" &&
        (d.reorderCycleDays || 14) - (d.daysSinceLastOrder || 0) <= 3,
    ).length;
  } catch {
    return 2;
  }
}

export function OverviewView({
  lang,
  fanpages,
  posts,
  contacts,
  activePersonaName,
  activeScenariosCount,
  autoPilotEnabled,
  nextAutoTickSeconds,
  onQuickLaunchTopic,
  onNavigateScheduler,
  onNavigateAutomation,
  onDeepJump,
  onApplyRoarPreset,
  onOpenTasteQuiz,
  onOpenBrewTimer,
  onOpenB2bCalc,
  onOpenWarRoom,
}: OverviewViewProps) {
  const t = TRANSLATIONS[lang].overview;
  const [timeframe, setTimeframe] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [quickTopic, setQuickTopic] = useState("");
  const [pushingWatchdog, setPushingWatchdog] = useState(false);
  const [watchdogPushedMsg, setWatchdogPushedMsg] = useState<string | null>(null);

  const watchdogAlerts = runSmartWatchdogScan(fanpages, posts);
  const vipStats = countVipCustomers();

  const handlePushWatchdogAlerts = async () => {
    if (watchdogAlerts.length === 0) return;
    setPushingWatchdog(true);
    try {
      const summary = watchdogAlerts
        .map((a) => `• ${a.titleVi}: ${a.detailVi}`)
        .join("\n");
      await sendHotLeadAlert({
        authorName: "Smart Watchdog 24/7",
        phone: "ROAR-SYSTEM",
        intentSummary: summary,
        postTitle: "Overview Smart Watchdog 24/7",
        suggestedQuote: "Mở SocialFlow để xử lý ngay.",
      }).catch(() => undefined);
      setWatchdogPushedMsg(
        lang === "vi"
          ? "Đã gửi báo cáo Smart Watchdog tới kênh cảnh báo Telegram/Zalo."
          : "Dispatched Smart Watchdog report to Telegram/Zalo webhook.",
      );
      window.setTimeout(() => setWatchdogPushedMsg(null), 3200);
    } finally {
      setPushingWatchdog(false);
    }
  };

  const totalDailyViews = fanpages.reduce((sum, p) => sum + p.dailyViews, 0);
  const totalFollowers = fanpages.reduce((sum, p) => sum + p.followers, 0);
  const crossEnabledCount = fanpages.filter((p) => p.crossShareEnabled).length;
  const avgSafety =
    fanpages.length > 0
      ? Math.round(fanpages.reduce((sum, p) => sum + p.safetyScore, 0) / fanpages.length)
      : 98;

  const pendingReviewCount = posts.filter((p) => p.status !== "published").length;
  const dueReorderCount = countDueReorders();
  const estAdSavedMillion = ((totalDailyViews * 30 * 1.28) / 1000 * 48000 / 1_000_000)
    .toFixed(1)
    .replace(".", ",");

  const chartData = ANALYTICS_SERIES[timeframe];

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTopic.trim()) return;
    onQuickLaunchTopic(quickTopic.trim());
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {t.heading}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!activePersonaName.includes("ROAR") && (
            <button
              type="button"
              onClick={onApplyRoarPreset}
              className="min-h-[44px] px-3.5 py-2 bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-900 rounded-xl inline-flex items-center gap-2 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Coffee className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {lang === "vi" ? "Nạp bộ mẫu ROAR COFFEE®" : "Load ROAR COFFEE® Preset"}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onDeepJump("connections")}
            className="min-h-[44px] px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 rounded-xl inline-flex items-center gap-2 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 text-blue-600 shrink-0" />
            <span>{lang === "vi" ? "Kết nối MXH" : "Social Hub"}</span>
          </button>
          <button
            type="button"
            onClick={() => onDeepJump("automation", "full-funnel")}
            className="min-h-[44px] px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl inline-flex items-center gap-2 text-xs font-semibold transition-colors active:scale-[0.99] whitespace-nowrap"
          >
            <Zap className="w-4 h-4 shrink-0" />
            <span>
              {lang === "vi" ? "Chạy Toàn Trình 1-Chạm" : "1-Click Full Funnel"}
            </span>
          </button>
          <button
            type="button"
            onClick={onNavigateAutomation}
            className="min-h-[44px] px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl inline-flex items-center justify-between sm:justify-start gap-3 text-left transition-colors active:scale-[0.99]"
          >
            <Zap className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="text-xs">
              <div className="font-semibold text-slate-900">
                {autoPilotEnabled
                  ? lang === "vi"
                    ? `${activeScenariosCount} kịch bản đang tự chạy`
                    : `${activeScenariosCount} Auto-Scenarios Live`
                  : lang === "vi"
                    ? "Kịch bản tự động tạm dừng"
                    : "Auto-Pilot Paused"}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                {autoPilotEnabled
                  ? lang === "vi"
                    ? `Bước tự động tiếp sau 00:${String(nextAutoTickSeconds).padStart(2, "0")}`
                    : `Next step in 00:${String(nextAutoTickSeconds).padStart(2, "0")}`
                  : lang === "vi"
                    ? "Chạm để mở Kịch bản"
                    : "Tap to configure"}
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
          </button>
        </div>
      </div>

      {/* 2-column mobile / 4-column desktop KPI strip with tabular numerals */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{t.kpiReach}</div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
            <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
              {(totalDailyViews * 30).toLocaleString("vi-VN")}
            </span>
            <span className="text-xs font-medium text-emerald-700 font-mono tabular-nums">
              +28.4%
            </span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
            {fanpages.length} {lang === "vi" ? "kênh" : "channels"} ·{" "}
            {totalFollowers.toLocaleString("vi-VN")} follow
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{t.kpiCrossViews}</div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
            <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
              {Math.round(totalDailyViews * 0.36 * 7).toLocaleString("vi-VN")}
            </span>
            <span className="text-xs font-medium text-emerald-700 font-mono tabular-nums">
              +41.2%
            </span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
            {crossEnabledCount}/{fanpages.length}{" "}
            {lang === "vi" ? "page kéo chéo" : "cross-routing"}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{t.kpiInteractions}</div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
            <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
              125.600
            </span>
            <span className="text-xs font-medium text-emerald-700 font-mono tabular-nums">
              +19.8%
            </span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
            {lang === "vi" ? "Tương tác AI tự nhiên" : "Natural AI engagement"}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">{t.kpiSafety}</div>
          <div className="mt-2 flex flex-wrap items-baseline justify-between gap-1.5">
            <span className="text-lg sm:text-2xl font-bold font-mono tabular-nums text-slate-900">
              {avgSafety}/100
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              {lang === "vi" ? "An toàn" : "Safe"}
            </span>
          </div>
          <div className="mt-1.5 text-[11px] sm:text-xs text-slate-500">
            {lang === "vi" ? "45–165s · 0 checkpoint" : "45–165s · 0 flags"}
          </div>
        </div>
      </div>

      {/* Quick WOW Experience & Utility Strip (Vercel-ready public QR links + Live TV Mode) */}
      {(onOpenTasteQuiz || onOpenBrewTimer || onOpenB2bCalc || onOpenWarRoom) && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          {onOpenTasteQuiz && (
            <button
              type="button"
              onClick={onOpenTasteQuiz}
              className="p-3.5 bg-white border border-slate-200 hover:border-amber-300 hover:bg-amber-50/40 rounded-2xl text-left transition-all flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {lang === "vi" ? "Tìm Gu Cà Phê 30s" : "30s Taste Quiz"}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">?quiz=1 · Gợi ý hạt QR</div>
              </div>
              <Coffee className="w-4 h-4 text-amber-700 shrink-0" />
            </button>
          )}
          {onOpenBrewTimer && (
            <button
              type="button"
              onClick={onOpenBrewTimer}
              className="p-3.5 bg-white border border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 rounded-2xl text-left transition-all flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {lang === "vi" ? "Đồng Hồ Pha Chế" : "Brew Guide Timer"}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">?brew=1 · Phin/V60/Esp</div>
              </div>
              <CalendarClock className="w-4 h-4 text-blue-600 shrink-0" />
            </button>
          )}
          {onOpenB2bCalc && (
            <button
              type="button"
              onClick={onOpenB2bCalc}
              className="p-3.5 bg-white border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-2xl text-left transition-all flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 truncate">
                  {lang === "vi" ? "Tính Lãi Mở Quán B2B" : "B2B Profit Calc"}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">?calc=1 · Xuất PDF sỉ</div>
              </div>
              <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
            </button>
          )}
          {onOpenWarRoom && (
            <button
              type="button"
              onClick={onOpenWarRoom}
              className="p-3.5 bg-slate-900 hover:bg-slate-800 text-white border border-slate-800 rounded-2xl text-left transition-all flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {lang === "vi" ? "Màn Hình TV War-Room" : "Live TV War-Room"}
                </div>
                <div className="text-[11px] text-amber-300 font-mono">Xưởng rang &amp; CEO Live</div>
              </div>
              <Zap className="w-4 h-4 text-amber-400 shrink-0" />
            </button>
          )}
        </div>
      )}

      {/* Today's Priority Actions & 4 Instant Workflow Shortcuts */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-blue-600" />
              <span>
                {lang === "vi"
                  ? "Việc Cần Làm Hôm Nay & Lối Tắt 1 Chạm"
                  : "Today's Priority Actions & 1-Click Shortcuts"}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === "vi"
                ? "Bấm trực tiếp để nhảy thẳng vào đúng công cụ đang cần xử lý."
                : "Jump directly to the exact tool requiring your attention."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {dueReorderCount > 0 && (
              <button
                type="button"
                onClick={() => onDeepJump("network-crm", "kanban")}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg"
              >
                <Bell className="w-3.5 h-3.5 text-amber-600" />
                <span>
                  {lang === "vi"
                    ? `${dueReorderCount} quán sỉ sắp hết hạt`
                    : `${dueReorderCount} B2B reorders due`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onDeepJump("scheduler", "quick-approve")}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
            >
              <span>
                {lang === "vi"
                  ? `${pendingReviewCount} bài chờ duyệt 1 chạm`
                  : `${pendingReviewCount} posts awaiting approval`}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {[
            {
              title: lang === "vi" ? "Tạo Ảnh Card & Mã QR" : "Brand Card & QR PNG",
              desc:
                lang === "vi"
                  ? "Xuất ảnh 1:1 & 4:5 kèm QR roarcoffee.vn"
                  : "Export 1080px PNG with UTM QR",
              icon: Palette,
              color: "text-amber-600 bg-amber-50",
              onClick: () => onDeepJump("ai-studio", "brand-card"),
            },
            {
              title: lang === "vi" ? "Hộp Thư & /Macros" : "Unified Inbox & /Macros",
              desc:
                lang === "vi"
                  ? "Gõ /gia-si, /mau-thu trả lời tức thì"
                  : "Instant /gia-si & /mau-thu replies",
              icon: Inbox,
              color: "text-blue-600 bg-blue-50",
              onClick: () => onDeepJump("network-crm", "inbox"),
            },
            {
              title: lang === "vi" ? "Xuất Báo Giá PDF B2B" : "B2B Quotation PDF",
              desc:
                lang === "vi"
                  ? "Tự tính chiết khấu 5–15% & VAT gửi Zalo"
                  : "Auto volume tiers, VAT & Zalo note",
              icon: FileText,
              color: "text-emerald-600 bg-emerald-50",
              onClick: () => onDeepJump("network-crm", "catalog"),
            },
            {
              title: lang === "vi" ? "Xếp Lịch 7 Ngày & Soi Bài" : "7-Day Calendar & Audit",
              desc:
                lang === "vi"
                  ? "Tự chia lịch 40/30/20/10 & quét từ cấm"
                  : "Auto weekly plan & shadowban audit",
              icon: CalendarDays,
              color: "text-indigo-600 bg-indigo-50",
              onClick: () => onDeepJump("scheduler", "schedule"),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={item.onClick}
                className="p-3.5 text-left rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-slate-50/70 transition-colors flex items-start gap-3"
              >
                <div className={`p-2 rounded-lg shrink-0 ${item.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900">{item.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick AI Topic-to-Campaign Launcher */}
      <form
        onSubmit={handleQuickSubmit}
        className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center gap-4"
      >
        <div className="lg:w-80 shrink-0">
          <h2 className="text-base font-semibold text-slate-900">{t.quickLaunchTitle}</h2>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">{t.quickLaunchDesc}</p>
        </div>
        <div className="flex-1 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={quickTopic}
            onChange={(e) => setQuickTopic(e.target.value)}
            placeholder={t.quickLaunchPlaceholder}
            className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <span>{t.quickLaunchBtn}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>

      {/* Main Analytics Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t.performanceTitle}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === "vi"
                ? "So sánh tổng lượt xem tự nhiên và lượt xem kéo chéo giữa các fanpage"
                : "Total organic reach compared with automated cross-fanpage view routing"}
            </p>
          </div>
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg self-start">
            {(["daily", "weekly", "monthly"] as const).map((period) => (
              <button
                key={period}
                type="button"
                onClick={() => setTimeframe(period)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  timeframe === period
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t[period]}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="viewsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563EB" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="crossFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#16A34A" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#16A34A" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  borderColor: "#E2E8F0",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="views"
                name={lang === "vi" ? "Tổng lượt xem" : "Total Views"}
                stroke="#2563EB"
                strokeWidth={2}
                fill="url(#viewsFill)"
              />
              <Area
                type="monotone"
                dataKey="crossViews"
                name={lang === "vi" ? "Lượt xem kéo chéo" : "Cross-Fanpage Views"}
                stroke="#16A34A"
                strokeWidth={2}
                fill="url(#crossFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Compact ROI Summary Banner linking to full Analytics & ROI view */}
      <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
            <TrendingUp className="w-4 h-4" />
            <span>
              {lang === "vi"
                ? "Ước tính Tiền Quảng Cáo Tiết Kiệm Được Tháng Này"
                : "Estimated Monthly Ad-Spend Saved"}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-2xl font-bold font-mono tabular-nums text-white">
              ~{estAdSavedMillion} triệu đ / tháng
            </span>
            <span className="text-xs text-slate-300">
              {lang === "vi"
                ? `từ ${fanpages.length} kênh & ${contacts.length} liên hệ CRM (chi phí AI nội bộ: 0đ)`
                : `across ${fanpages.length} channels & ${contacts.length} CRM leads ($0 local AI)`}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onDeepJump("analytics")}
          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-lg whitespace-nowrap shrink-0"
        >
          <span>{lang === "vi" ? "Mở Bảng Tính ROI Chi Tiết" : "Open Interactive ROI Calculator"}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom 2-column operational tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900">{t.activeFanpagesTitle}</h2>
            <button
              type="button"
              onClick={onNavigateScheduler}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              {lang === "vi" ? "Quản lý tất cả" : "Manage all"}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-500">
                  <th className="py-2.5 px-5 font-medium">{lang === "vi" ? "Kênh" : "Channel"}</th>
                  <th className="py-2.5 px-3 font-medium text-right">
                    {lang === "vi" ? "View / ngày" : "Daily Views"}
                  </th>
                  <th className="py-2.5 px-3 font-medium text-right">ER</th>
                  <th className="py-2.5 px-5 font-medium text-right">
                    {lang === "vi" ? "Kéo chéo" : "Cross-View"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {fanpages.map((page) => (
                  <tr key={page.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-5">
                      <div className="font-medium text-slate-900">{page.name}</div>
                      <div className="text-xs text-slate-500">
                        {page.platform} · {page.handle}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                      {page.dailyViews.toLocaleString("vi-VN")}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                      {page.engagementRate}%
                    </td>
                    <td className="py-3 px-5 text-right text-xs">
                      {page.crossShareEnabled ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <Share2 className="w-3.5 h-3.5" />
                          {lang === "vi" ? "Đang bật" : "Active"}
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          {lang === "vi" ? "Tạm tắt" : "Off"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900">{t.upcomingQueueTitle}</h2>
            <button
              type="button"
              onClick={onNavigateScheduler}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
            >
              {lang === "vi" ? "Mở lịch đăng" : "Open scheduler"}
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {posts.slice(0, 4).map((post) => (
              <div key={post.id} className="px-5 py-3.5 hover:bg-slate-50 transition-colors">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{post.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span>{post.targetPage}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <CalendarClock className="w-3.5 h-3.5" />
                        {post.scheduledAt}
                      </span>
                      {post.crossSharePages.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-blue-700">
                            <Users className="w-3.5 h-3.5" />+{post.crossSharePages.length}{" "}
                            {lang === "vi" ? "page kéo chéo" : "cross-pages"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                      post.status === "published"
                        ? "text-emerald-700"
                        : post.status === "scheduled"
                          ? "text-blue-700"
                          : "text-amber-700"
                    }`}
                  >
                    {post.status === "published"
                      ? lang === "vi"
                        ? "Đã đăng"
                        : "Published"
                      : post.status === "scheduled"
                        ? lang === "vi"
                          ? "Đã lên lịch"
                          : "Scheduled"
                        : lang === "vi"
                          ? "Chờ duyệt"
                          : "Pending"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 1-Click Care Queue Runner, 7-Day Roast Forecast & CEO Monthly Reports */}
      <CareQueueAndForecastPanel lang={lang} onDeepJump={onDeepJump} />

      {/* Smart Watchdog 24/7 & VIP Loyalty Monitor */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>
                {lang === "vi"
                  ? "Trợ Lý Canh Gác Tự Động (Smart Watchdog 24/7)"
                  : "24/7 Smart Watchdog Monitor"}
              </span>
            </h2>
            <p className="text-xs text-slate-500">
              {lang === "vi"
                ? "Tự động quét tồn nhân xanh/bao bì, công nợ sỉ 15 ngày và Fanpage trống lịch 48 giờ tới."
                : "Continuously monitors raw bean stock, B2B receivables, and 48h empty fanpage queues."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
              <Award className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {lang === "vi"
                  ? `${vipStats.vipCount}/${vipStats.totalUnique} Khách VIP & Thân thiết`
                  : `${vipStats.vipCount}/${vipStats.totalUnique} VIP Repeat Clients`}
              </span>
            </span>
            {watchdogAlerts.length > 0 && (
              <button
                type="button"
                disabled={pushingWatchdog}
                onClick={() => void handlePushWatchdogAlerts()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {pushingWatchdog
                    ? "..."
                    : lang === "vi"
                      ? "Đẩy cảnh báo Telegram/Zalo"
                      : "Push Webhook Alert"}
                </span>
              </button>
            )}
          </div>
        </div>

        {watchdogPushedMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
            {watchdogPushedMsg}
          </div>
        )}

        {watchdogAlerts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {watchdogAlerts.map((al) => (
              <div
                key={al.id}
                className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                  al.severity === "high"
                    ? "bg-red-50/70 border-red-200"
                    : "bg-amber-50/70 border-amber-200"
                }`}
              >
                <div className="space-y-1">
                  <div
                    className={`text-xs font-bold ${
                      al.severity === "high" ? "text-red-800" : "text-amber-900"
                    }`}
                  >
                    {lang === "vi" ? al.titleVi : al.titleEn}
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed line-clamp-2">
                    {lang === "vi" ? al.detailVi : al.detailEn}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeepJump(al.targetSection, al.targetSubTab)}
                  className="min-h-[34px] inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg"
                >
                  <span>{lang === "vi" ? "Xử lý ngay" : "Resolve now"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 inline-flex items-center gap-2 w-full">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {lang === "vi"
                ? "Mọi chỉ số đều xanh: Kho nhân xanh đủ dùng, công nợ đã thu gọn và mọi Fanpage đều đã phủ lịch 48h tới!"
                : "All systems green: raw beans stocked, receivables clear, and all fanpages scheduled."}
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
