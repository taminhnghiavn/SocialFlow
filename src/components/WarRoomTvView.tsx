import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Coffee,
  Flame,
  Link2,
  Package,
  TrendingUp,
  Truck,
  X,
  Zap,
} from "lucide-react";
import type { FanpageAccount, Language, ScheduledPost } from "../types/app";
import { loadOrders } from "../utils/orderLabelsPdf";
import { formatVnd } from "../utils/productCatalog";
import { loadSocialConnections } from "../utils/socialConnectionsStore";

interface WarRoomTvViewProps {
  lang: Language;
  fanpages: FanpageAccount[];
  posts: ScheduledPost[];
  autoPilotEnabled: boolean;
  onExit: () => void;
}

export function WarRoomTvView({
  lang,
  fanpages,
  posts,
  autoPilotEnabled,
  onExit,
}: WarRoomTvViewProps) {
  const [now, setNow] = useState(() => new Date());
  const [monthlyGoalVnd] = useState(120_000_000);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearInterval(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [onExit]);

  const orders = useMemo(() => loadOrders(), [now.getMinutes()]);
  const connections = useMemo(() => loadSocialConnections(), [now.getMinutes()]);

  const stats = useMemo(() => {
    const totalRevenue = orders.reduce((s, o) => s + (o.totalVnd || 0), 0);
    const pendingRoast = orders.filter((o) => o.status === "pending_roast");
    const packing = orders.filter((o) => o.status === "packing");
    const shipping = orders.filter((o) => o.status === "shipping");
    const roastKg = pendingRoast.reduce((sum, o) => {
      const unitKg = o.unit.includes("250g") ? 0.25 : 0.5;
      return sum + o.qty * unitKg;
    }, 0);
    const connectedSocials = connections.filter((c) => c.status === "connected").length;
    const totalDailyViews = fanpages.reduce((s, f) => s + f.dailyViews, 0);
    const goalPct = Math.min(100, Math.round((totalRevenue / monthlyGoalVnd) * 100));
    return {
      totalRevenue,
      pendingRoast,
      packing,
      shipping,
      roastKg,
      connectedSocials,
      totalSocials: connections.length,
      totalDailyViews,
      goalPct,
    };
  }, [orders, connections, fanpages, monthlyGoalVnd]);

  const scheduledToday = useMemo(
    () => posts.filter((p) => p.status !== "published").slice(0, 5),
    [posts],
  );

  return (
    <div className="min-h-screen bg-slate-950 text-white p-5 sm:p-8 flex flex-col justify-between gap-6">
      {/* Top Command Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-500 text-slate-950 flex items-center justify-center">
            <Coffee className="w-6 h-6" />
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold tracking-tight">
              ROAR COFFEE® · LIVE ROASTERY &amp; GROWTH WAR-ROOM
            </div>
            <div className="text-xs text-slate-400 flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                <Activity className="w-3.5 h-3.5" />
                {autoPilotEnabled ? "AUTOPILOT ACTIVE" : "STANDBY"}
              </span>
              <span>·</span>
              <span>roarcoffee.vn</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-300">
              {now.toLocaleTimeString("vi-VN")}
            </div>
            <div className="text-xs text-slate-400">
              {now.toLocaleDateString("vi-VN", {
                weekday: "long",
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              })}
            </div>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-xl inline-flex items-center gap-1.5"
          >
            <X className="w-4 h-4" />
            <span>{lang === "vi" ? "Thoát TV Mode (Esc)" : "Exit TV Mode"}</span>
          </button>
        </div>
      </header>

      {/* Main Executive KPI Row */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-slate-400 inline-flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span>Doanh thu đơn hiện có</span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-400">
            {formatVnd(stats.totalRevenue)}
          </div>
          <div className="mt-3 space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>Mục tiêu tháng</span>
              <span className="font-mono text-white">{stats.goalPct}%</span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-400 rounded-full transition-all"
                style={{ width: `${Math.max(4, stats.goalPct)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-slate-400 inline-flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-amber-400" />
            <span>Hàng đợi Xưởng Rang</span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-300">
            {stats.roastKg.toFixed(1)} kg
          </div>
          <div className="mt-2 text-xs text-slate-400">
            {stats.pendingRoast.length} đơn chờ rang · {stats.packing.length} đang đóng gói
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-slate-400 inline-flex items-center gap-1.5">
            <Truck className="w-4 h-4 text-sky-400" />
            <span>Đang giao vận (GHTK/GHN)</span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-sky-300">
            {stats.shipping.length} đơn
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Tổng {orders.length} đơn đang quản lý trên hệ thống
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-slate-400 inline-flex items-center gap-1.5">
            <Link2 className="w-4 h-4 text-blue-400" />
            <span>Mạng Xã Hội &amp; Traffic</span>
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-bold font-mono tabular-nums text-blue-300">
            {stats.totalDailyViews.toLocaleString("vi-VN")}
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Lượt xem/ngày · {stats.connectedSocials}/{stats.totalSocials} kênh sẵn sàng
          </div>
        </div>
      </div>

      {/* Live Queues Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1">
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-amber-300 inline-flex items-center gap-2">
            <Package className="w-4 h-4" />
            <span>Danh Sách Đơn Xưởng Rang &amp; Đóng Gói Trực Tiếp</span>
          </h2>
          <div className="divide-y divide-slate-800">
            {orders.slice(0, 6).map((ord) => (
              <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {ord.customerName}{" "}
                    <span className="font-mono text-xs text-slate-400">({ord.orderCode})</span>
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    {ord.qty}× {ord.productName} · {ord.grindType}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-bold font-mono text-emerald-300">
                    {formatVnd(ord.totalVnd)}
                  </div>
                  <div className="text-[11px] font-semibold text-amber-300">
                    {ord.status === "pending_roast"
                      ? "Chờ rang"
                      : ord.status === "packing"
                        ? "Đang đóng gói"
                        : ord.status === "shipping"
                          ? "Đang giao"
                          : "Hoàn tất"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-sky-300 inline-flex items-center gap-2">
            <Zap className="w-4 h-4" />
            <span>Lịch Xuất Bản Đa Kênh Sắp Tới ({scheduledToday.length})</span>
          </h2>
          <div className="divide-y divide-slate-800">
            {scheduledToday.length === 0 ? (
              <p className="text-xs text-slate-400 py-4">
                Tất cả bài đăng đã xuất bản xong — bấm Chạy Toàn Trình 1-Chạm để nạp lịch mới.
              </p>
            ) : (
              scheduledToday.map((p) => (
                <div key={p.id} className="py-3 space-y-1">
                  <div className="text-sm font-semibold text-white line-clamp-1">{p.title}</div>
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>{p.targetPage}</span>
                    <span className="font-mono text-amber-300">{p.scheduledAt}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
