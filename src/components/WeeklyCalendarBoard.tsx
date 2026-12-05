import React, { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Sparkles,
  Wand2,
} from "lucide-react";
import type { FanpageAccount, Language, ScheduledPost } from "../types/app";

interface WeeklyCalendarBoardProps {
  lang: Language;
  posts: ScheduledPost[];
  fanpages: FanpageAccount[];
  publishingPostId: string | null;
  onPublishNow: (post: ScheduledPost) => void;
  onQuickFillDay: (dateIso: string, dayLabel: string) => void;
  onAutoFillEntireWeek?: (emptyDays: { dateIso: string; dayLabel: string }[]) => void;
  onMovePostDate?: (postId: string, newDateIso: string) => void;
}

const DAY_NAMES_VI = ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
const DAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function WeeklyCalendarBoard({
  lang,
  posts,
  fanpages,
  publishingPostId,
  onPublishNow,
  onQuickFillDay,
  onAutoFillEntireWeek,
  onMovePostDate,
}: WeeklyCalendarBoardProps) {
  const [dragPostId, setDragPostId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  const weekDays = useMemo(() => {
    const today = new Date();
    const list: { dateIso: string; dayLabel: string; shortDate: string; isToday: boolean }[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(today.getTime() + i * 86_400_000);
      const dateIso = d.toISOString().slice(0, 10);
      const dow = d.getDay();
      list.push({
        dateIso,
        dayLabel: lang === "vi" ? DAY_NAMES_VI[dow] : DAY_NAMES_EN[dow],
        shortDate: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`,
        isToday: i === 0,
      });
    }
    return list;
  }, [lang]);

  const postsByDate = useMemo(() => {
    const map: Record<string, ScheduledPost[]> = {};
    for (const day of weekDays) {
      map[day.dateIso] = [];
    }
    for (const post of posts) {
      const key = post.scheduledAt.split(" ")[0];
      if (map[key]) {
        map[key].push(post);
      }
    }
    return map;
  }, [posts, weekDays]);

  const emptyDays = useMemo(
    () =>
      weekDays
        .filter((d) => (postsByDate[d.dateIso]?.length || 0) === 0)
        .map((d) => ({ dateIso: d.dateIso, dayLabel: `${d.dayLabel} ${d.shortDate}` })),
    [weekDays, postsByDate],
  );

  return (
    <div className="p-4 space-y-3">
      {/* Board Summary Strip + 1-Click Auto-Fill Entire Week */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
        <div className="inline-flex items-center gap-2 text-slate-700 font-medium">
          <CalendarDays className="w-4 h-4 text-blue-600 shrink-0" />
          <span>
            {lang === "vi"
              ? `Bảng lịch 7 ngày (${fanpages.length} kênh) · ${emptyDays.length} ngày trống · Kéo thả thẻ bài để đổi ngày`
              : `7-Day Visual Board (${fanpages.length} channels) · ${emptyDays.length} empty days · Drag cards to reschedule`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {emptyDays.length > 0 && onAutoFillEntireWeek && (
            <button
              type="button"
              onClick={() => onAutoFillEntireWeek(emptyDays)}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-2xs"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>
                {lang === "vi"
                  ? `Tự lấp đầy cả tuần (${emptyDays.length} ngày trống)`
                  : `Auto-Fill All ${emptyDays.length} Empty Days`}
              </span>
            </button>
          )}
          {emptyDays.length === 0 && (
            <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{lang === "vi" ? "Đã phủ kín lịch cả tuần!" : "Full week covered!"}</span>
            </span>
          )}
        </div>
      </div>

      {/* 7-Column Drag-and-Drop Responsive Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
        {weekDays.map((day, dayIdx) => {
          const dayPosts = postsByDate[day.dateIso] || [];
          const isEmpty = dayPosts.length === 0;
          const isDropTarget = dragOverDate === day.dateIso;

          return (
            <div
              key={day.dateIso}
              onDragOver={(e) => {
                if (!onMovePostDate) return;
                e.preventDefault();
                setDragOverDate(day.dateIso);
              }}
              onDragLeave={() => setDragOverDate(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverDate(null);
                const droppedId = e.dataTransfer.getData("text/plain") || dragPostId;
                if (droppedId && onMovePostDate) {
                  onMovePostDate(droppedId, day.dateIso);
                }
                setDragPostId(null);
              }}
              className={`rounded-xl border flex flex-col min-h-[220px] overflow-hidden transition-colors ${
                isDropTarget
                  ? "border-blue-500 ring-2 ring-blue-300 bg-blue-50/40"
                  : day.isToday
                    ? "border-blue-400 bg-blue-50/20"
                    : isEmpty
                      ? "border-dashed border-amber-300 bg-amber-50/25"
                      : "border-slate-200 bg-white"
              }`}
            >
              {/* Column Header */}
              <div
                className={`px-2.5 py-2 border-b flex items-center justify-between text-xs ${
                  day.isToday
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-slate-50 text-slate-800 border-slate-200"
                }`}
              >
                <span className="font-bold">{day.dayLabel}</span>
                <span
                  className={`font-mono text-[11px] ${
                    day.isToday ? "text-blue-100" : "text-slate-500"
                  }`}
                >
                  {day.shortDate}
                </span>
              </div>

              {/* Column Body */}
              <div className="p-2 space-y-2 flex-1 flex flex-col">
                {dayPosts.map((post) => (
                  <div
                    key={post.id}
                    draggable={Boolean(onMovePostDate && post.status !== "published")}
                    onDragStart={(e) => {
                      setDragPostId(post.id);
                      e.dataTransfer.setData("text/plain", post.id);
                    }}
                    onDragEnd={() => {
                      setDragPostId(null);
                      setDragOverDate(null);
                    }}
                    className={`p-2 rounded-lg bg-white border border-slate-200 shadow-2xs space-y-1.5 ${
                      onMovePostDate && post.status !== "published" ? "cursor-grab active:cursor-grabbing" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-blue-700">
                        <Clock className="w-2.5 h-2.5" />
                        {post.scheduledAt.split(" ")[1] || "19:30"}
                      </span>
                      <span
                        className={`font-semibold ${
                          post.status === "published"
                            ? "text-emerald-700"
                            : post.status === "pending_approval"
                              ? "text-amber-700"
                              : "text-slate-500"
                        }`}
                      >
                        {post.status === "published"
                          ? "OK"
                          : post.status === "pending_approval"
                            ? lang === "vi"
                              ? "Chờ"
                              : "Wait"
                            : lang === "vi"
                              ? "Lịch"
                              : "Plan"}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-900 line-clamp-2 leading-snug">
                      {post.title}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">{post.targetPage}</div>

                    {/* Quick Date Shift Arrows + Publish Button */}
                    {post.status !== "published" && (
                      <div className="flex items-center gap-1 pt-0.5">
                        {onMovePostDate && dayIdx > 0 && (
                          <button
                            type="button"
                            onClick={() => onMovePostDate(post.id, weekDays[dayIdx - 1].dateIso)}
                            title={lang === "vi" ? "Lùi 1 ngày" : "Move previous day"}
                            className="p-1 text-slate-500 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 rounded"
                          >
                            <ChevronLeft className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={publishingPostId === post.id}
                          onClick={() => onPublishNow(post)}
                          className="flex-1 py-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded inline-flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          <span>
                            {publishingPostId === post.id
                              ? "..."
                              : lang === "vi"
                                ? "Đăng"
                                : "Go"}
                          </span>
                        </button>
                        {onMovePostDate && dayIdx < weekDays.length - 1 && (
                          <button
                            type="button"
                            onClick={() => onMovePostDate(post.id, weekDays[dayIdx + 1].dateIso)}
                            title={lang === "vi" ? "Đẩy sang ngày mai" : "Move next day"}
                            className="p-1 text-slate-500 hover:text-blue-700 bg-slate-100 hover:bg-blue-50 rounded"
                          >
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}

                {isEmpty && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-4 px-1 gap-2">
                    <span className="text-[11px] font-medium text-amber-800">
                      {lang === "vi" ? "Trống lịch đăng" : "No post yet"}
                    </span>
                    <button
                      type="button"
                      onClick={() => onQuickFillDay(day.dateIso, `${day.dayLabel} ${day.shortDate}`)}
                      className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 rounded-lg shadow-2xs"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{lang === "vi" ? "Lấp lịch" : "Fill day"}</span>
                    </button>
                  </div>
                )}

                {!isEmpty && (
                  <button
                    type="button"
                    onClick={() => onQuickFillDay(day.dateIso, `${day.dayLabel} ${day.shortDate}`)}
                    className="mt-auto w-full py-1 text-[10px] font-medium text-slate-500 hover:text-blue-700 hover:bg-slate-50 rounded border border-dashed border-slate-200 inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    <span>{lang === "vi" ? "Thêm bài" : "Add"}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
