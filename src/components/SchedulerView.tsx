import React, { useEffect, useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Link2,
  List,
  Loader2,
  Plus,
  Repeat,
  Send,
  Share2,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { TRANSLATIONS } from "../i18n/translations";
import type {
  FanpageAccount,
  Language,
  PersonaProfile,
  ScheduledPost,
  SocialPlatform,
} from "../types/app";
import { aiPost } from "../utils/aiClient";
import {
  buildRecycledPost,
  findEvergreenWinners,
  type RecycleAngle,
} from "../utils/evergreenRecycle";
import { auditPostBeforePublish, autoFixPostContent } from "../utils/prePublishAudit";
import {
  buildUtmUrl,
  dispatchLivePublish,
  getAutoPublishConfig,
} from "../utils/publishBridge";
import { AbHeadlineLabTab } from "./AbHeadlineLabTab";
import { SeasonalCampaignsTab } from "./SeasonalCampaignsTab";
import { WeeklyCalendarBoard } from "./WeeklyCalendarBoard";

interface SchedulerViewProps {
  lang: Language;
  initialTab?: string;
  fanpages: FanpageAccount[];
  posts: ScheduledPost[];
  persona: PersonaProfile;
  onAddFanpage: (page: Omit<FanpageAccount, "id" | "ownerId">) => void;
  onToggleFanpageFlag: (id: string, field: "crossShareEnabled" | "autoInteractEnabled") => void;
  onAddPost: (post: Omit<ScheduledPost, "id" | "ownerId">) => void;
  onUpdatePostStatus: (id: string, status: ScheduledPost["status"]) => void;
  onReschedulePost?: (id: string, newScheduledAt: string) => void;
  onDeletePost: (id: string) => void;
}

const VALID_SCHEDULER_TABS = [
  "fanpages",
  "schedule",
  "seasonal",
  "ab-lab",
  "evergreen",
  "quick-approve",
  "groups",
] as const;

export function SchedulerView({
  lang,
  initialTab,
  fanpages,
  posts,
  persona,
  onAddFanpage,
  onToggleFanpageFlag,
  onAddPost,
  onUpdatePostStatus,
  onReschedulePost,
  onDeletePost,
}: SchedulerViewProps) {
  const t = TRANSLATIONS[lang].scheduler;
  const [activeTab, setActiveTab] = useState<(typeof VALID_SCHEDULER_TABS)[number]>(() =>
    initialTab && (VALID_SCHEDULER_TABS as readonly string[]).includes(initialTab)
      ? (initialTab as (typeof VALID_SCHEDULER_TABS)[number])
      : "fanpages",
  );

  useEffect(() => {
    if (initialTab && (VALID_SCHEDULER_TABS as readonly string[]).includes(initialTab)) {
      setActiveTab(initialTab as (typeof VALID_SCHEDULER_TABS)[number]);
    }
  }, [initialTab]);
  const [recycleOffsetDays, setRecycleOffsetDays] = useState<number>(30);
  const [angleByPostId, setAngleByPostId] = useState<Record<string, RecycleAngle>>({});
  const [recycledIds, setRecycledIds] = useState<Record<string, boolean>>({});
  const [recycleNotice, setRecycleNotice] = useState<string | null>(null);
  const [deckIndex, setDeckIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [deckToast, setDeckToast] = useState<string | null>(null);

  // Add Fanpage Form
  const [pageName, setPageName] = useState("");
  const [pagePlatform, setPagePlatform] = useState<SocialPlatform>("facebook");
  const [pageHandle, setPageHandle] = useState("");
  const [showAddPage, setShowAddPage] = useState(false);

  // Add Scheduled Post Form
  const [postTitle, setPostTitle] = useState("");
  const [postContent, setPostContent] = useState("");
  const [postTarget, setPostTarget] = useState(fanpages[0]?.name || "");
  const [postTime, setPostTime] = useState("2026-12-04 20:00");
  const [crossTargets, setCrossTargets] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | ScheduledPost["status"]>("all");
  const [scheduleViewMode, setScheduleViewMode] = useState<"list" | "week">("list");
  const [visiblePostLimit, setVisiblePostLimit] = useState<number>(20);

  useEffect(() => {
    setVisiblePostLimit(20);
  }, [statusFilter]);

  // 7-Day Batch Content Calendar Generator & Live Publish feedback
  const [batchTopic, setBatchTopic] = useState(
    lang === "vi"
      ? "Cà phê rang mộc Cầu Đất & giải pháp nguồn hạt B2B ROAR COFFEE"
      : "Specialty highland roasted coffee & B2B cafe solutions",
  );
  const [batchWebsite, setBatchWebsite] = useState(() => getAutoPublishConfig().defaultWebsiteUrl);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);
  const [publishingPostId, setPublishingPostId] = useState<string | null>(null);
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);

  // Quick UTM Link Builder inside Post Composer
  const [utmCampaign, setUtmCampaign] = useState("roar_organic");
  const [utmCopied, setUtmCopied] = useState(false);

  // Groups & Forums AI Spinner
  const [groupDraft, setGroupDraft] = useState(
    lang === "vi"
      ? "Mình vừa áp dụng lịch đăng xen kẽ khung 11:45 và 20:15 cho 3 fanpage cùng chủ đề, lượt xem tự nhiên tuần này tăng hơn 40% mà hoàn toàn không cần chạy quảng cáo. Mọi người đang dùng khung giờ nào hiệu quả nhất?"
      : "Just tested staggered 11:45 and 20:15 slots across 3 sister fanpages — organic reach rose over 40% this week without paid ads. What slots work best for your pages?",
  );
  const [selectedGroups, setSelectedGroups] = useState<string[]>([
    "Hội Chủ Shop & Sáng Tạo Nội Dung VN",
    "Cộng đồng Kinh doanh Online Thực chiến",
    "Diễn đàn Xây Kênh Đa Nền Tảng",
  ]);
  const [spinning, setSpinning] = useState(false);
  const [spinError, setSpinError] = useState<string | null>(null);
  const [spunVariants, setSpunVariants] = useState<
    { groupName: string; variationText: string; recommendedIntervalMinutes: number }[]
  >([]);

  const handleCreatePage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageName.trim()) return;
    onAddFanpage({
      name: pageName.trim(),
      platform: pagePlatform,
      handle: pageHandle.trim() || `@${pageName.toLowerCase().replace(/\s+/g, "")}`,
      followers: 1200,
      dailyViews: 3400,
      engagementRate: 5.2,
      safetyScore: 98,
      crossShareEnabled: true,
      autoInteractEnabled: true,
      status: "warmup",
    });
    setPageName("");
    setPageHandle("");
    setShowAddPage(false);
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postContent.trim()) return;
    const chosenPage = fanpages.find((f) => f.name === postTarget) ?? fanpages[0];
    onAddPost({
      title: postTitle.trim(),
      content: postContent.trim(),
      contentType: "post",
      platform: chosenPage?.platform || "facebook",
      targetPage: chosenPage?.name || "Nhật Ký Sáng Tạo Sài Gòn",
      scheduledAt: postTime,
      crossSharePages: crossTargets,
      status: "scheduled",
      estimatedReach: 18500 + crossTargets.length * 11000,
    });
    setPostTitle("");
    setPostContent("");
    setCrossTargets([]);
  };

  const handleSpinGroups = async () => {
    if (!groupDraft.trim() || selectedGroups.length === 0) return;
    setSpinning(true);
    setSpinError(null);
    try {
      const response = await aiPost("/api/ai/spin-group-post", {
        baseContent: groupDraft,
        groupNames: selectedGroups,
        personaTone: persona.tone,
        language: lang,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể biến thể nội dung hội nhóm.");
      setSpunVariants(data.variants || []);
    } catch (err) {
      setSpinError(err instanceof Error ? err.message : "Lỗi biến thể nội dung.");
    } finally {
      setSpinning(false);
    }
  };

  const queueAllGroupVariants = () => {
    spunVariants.forEach((variant, idx) => {
      const hour = 19 + Math.floor((idx * 35) / 60);
      const mins = String((idx * 35) % 60).padStart(2, "0");
      onAddPost({
        title: `[Hội nhóm] ${variant.groupName}`,
        content: variant.variationText,
        contentType: "group_post",
        platform: "group",
        targetPage: variant.groupName,
        scheduledAt: `2026-12-04 ${String(hour).padStart(2, "0")}:${mins}`,
        crossSharePages: [],
        status: "scheduled",
        estimatedReach: 16000,
      });
    });
    setActiveTab("schedule");
  };

  const filteredPosts =
    statusFilter === "all" ? posts : posts.filter((p) => p.status === statusFilter);

  const handleGenerateWeeklyBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchTopic.trim()) return;
    setBatchLoading(true);
    setBatchNotice(null);
    try {
      const res = await aiPost("/api/ai/weekly-batch", {
        brandTopic: batchTopic,
        websiteUrl: batchWebsite,
        personaName: persona.name,
        targetPages: fanpages.map((f) => f.name),
        language: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Không thể sinh lịch đăng 7 ngày.");
      const generated = (data.posts || []) as {
        title: string;
        content: string;
        contentType: ScheduledPost["contentType"];
        platform: SocialPlatform;
        targetPage: string;
        scheduledAt: string;
        crossSharePages: string[];
        estimatedReach: number;
      }[];
      generated.forEach((item) => {
        onAddPost({
          title: item.title,
          content: item.content,
          contentType: item.contentType || "post",
          platform: item.platform || "facebook",
          targetPage: item.targetPage || fanpages[0]?.name || "ROAR COFFEE® Vietnam",
          scheduledAt: item.scheduledAt,
          crossSharePages: item.crossSharePages || [],
          status: "scheduled",
          estimatedReach: item.estimatedReach || 28000,
        });
      });
      setBatchNotice(
        data.summary ||
          (lang === "vi"
            ? `Đã tự động xếp lịch ${generated.length} bài cho 7 ngày tới!`
            : `Auto-scheduled ${generated.length} balanced posts for the next 7 days!`),
      );
      setScheduleViewMode("week");
    } catch (err) {
      setBatchNotice(err instanceof Error ? err.message : "Lỗi tạo lịch 7 ngày.");
    } finally {
      setBatchLoading(false);
    }
  };

  const handlePublishNowLive = async (post: ScheduledPost) => {
    setPublishingPostId(post.id);
    setPublishFeedback(null);
    try {
      const result = await dispatchLivePublish(post);
      onUpdatePostStatus(post.id, "published");
      setPublishFeedback(`[${post.targetPage}] ${result.channelSummary}`);
    } finally {
      setPublishingPostId(null);
    }
  };

  const handleAppendUtmLink = () => {
    const activePage = fanpages.find((f) => f.name === postTarget) ?? fanpages[0];
    const utmUrl = buildUtmUrl({
      baseUrl: batchWebsite || "https://www.roarcoffee.vn",
      source: activePage?.platform || "facebook",
      medium: activePage?.name || "fanpage",
      campaign: utmCampaign || "socialflow",
    });
    setPostContent((prev) => (prev.trim() ? `${prev.trim()}\n\n👉 Xem chi tiết: ${utmUrl}` : utmUrl));
    setUtmCopied(true);
    window.setTimeout(() => setUtmCopied(false), 1600);
  };

  const groupedByDate = filteredPosts.reduce<Record<string, ScheduledPost[]>>((acc, post) => {
    const dateKey = post.scheduledAt.split(" ")[0] || "Chưa xếp ngày";
    if (!acc[dateKey]) acc[dateKey] = [];
    acc[dateKey].push(post);
    return acc;
  }, {});
  const sortedDateKeys = Object.keys(groupedByDate).sort();

  const reviewablePosts = posts.filter((p) => p.status !== "published");
  const currentDeckPost =
    reviewablePosts.length > 0 ? reviewablePosts[deckIndex % reviewablePosts.length] : null;

  const handleDeckApprove = () => {
    if (!currentDeckPost) return;
    onUpdatePostStatus(
      currentDeckPost.id,
      currentDeckPost.status === "scheduled" ? "published" : "scheduled",
    );
    setDeckToast(
      currentDeckPost.status === "scheduled"
        ? lang === "vi"
          ? `Đã đăng ngay: "${currentDeckPost.title}"`
          : `Published: "${currentDeckPost.title}"`
        : lang === "vi"
          ? `Đã duyệt & đưa vào lịch: "${currentDeckPost.title}"`
          : `Approved & scheduled: "${currentDeckPost.title}"`,
    );
    setDeckIndex((i) => (reviewablePosts.length > 1 ? i % (reviewablePosts.length - 1) : 0));
  };

  const handleDeckReject = () => {
    if (!currentDeckPost) return;
    onDeletePost(currentDeckPost.id);
    setDeckToast(
      lang === "vi"
        ? `Đã loại khỏi hàng đợi: "${currentDeckPost.title}"`
        : `Removed: "${currentDeckPost.title}"`,
    );
    setDeckIndex(0);
  };

  const handleDeckSkip = () => {
    if (reviewablePosts.length <= 1) return;
    setDeckIndex((i) => (i + 1) % reviewablePosts.length);
  };

  const evergreenCandidates = findEvergreenWinners(posts);

  const handleRecycleSingle = (source: ScheduledPost, fallbackAngle: RecycleAngle) => {
    const angle = angleByPostId[source.id] || fallbackAngle;
    const recycled = buildRecycledPost({
      source,
      angle,
      offsetDays: recycleOffsetDays,
      lang,
    });
    onAddPost(recycled);
    setRecycledIds((prev) => ({ ...prev, [source.id]: true }));
    setRecycleNotice(
      lang === "vi"
        ? `Đã tái chế "${source.title}" sang góc nhìn mới và xếp lịch vào ${recycled.scheduledAt}.`
        : `Recycled "${source.title}" and scheduled for ${recycled.scheduledAt}.`,
    );
  };

  const handleRecycleAllWinners = () => {
    const pending = evergreenCandidates.filter((c) => !recycledIds[c.post.id]);
    if (pending.length === 0) return;
    const nextDone: Record<string, boolean> = { ...recycledIds };
    pending.forEach((candidate, idx) => {
      const angle = angleByPostId[candidate.post.id] || candidate.recommendedAngle;
      const recycled = buildRecycledPost({
        source: candidate.post,
        angle,
        offsetDays: recycleOffsetDays + idx * 2,
        lang,
      });
      onAddPost(recycled);
      nextDone[candidate.post.id] = true;
    });
    setRecycledIds(nextDone);
    setRecycleNotice(
      lang === "vi"
        ? `Đã tự động tái chế ${pending.length} bài tương tác cao nhất sang góc nhìn mới & xếp rải cách 2 ngày vào Lịch đăng!`
        : `Auto-recycled ${pending.length} top evergreen posts with fresh angles into your schedule!`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.heading}</h1>
          <p className="mt-1 text-sm text-slate-600">{t.subtitle}</p>
        </div>
        <div className="flex items-center p-1 bg-slate-100 rounded-xl self-start overflow-x-auto max-w-full">
          {[
            { id: "fanpages", label: lang === "vi" ? `Fanpage (${fanpages.length})` : `Pages (${fanpages.length})` },
            { id: "schedule", label: lang === "vi" ? "Lịch & Soi Bài" : "Schedule & Audit" },
            { id: "seasonal", label: lang === "vi" ? "Mùa Vụ & Lễ" : "Seasonal" },
            { id: "ab-lab", label: lang === "vi" ? "Test A/B" : "A/B Lab" },
            {
              id: "evergreen",
              label:
                lang === "vi"
                  ? `Tái Chế (${evergreenCandidates.length})`
                  : `Recycle (${evergreenCandidates.length})`,
            },
            {
              id: "quick-approve",
              label:
                lang === "vi"
                  ? `Duyệt 1-Chạm (${reviewablePosts.length})`
                  : `Approve (${reviewablePosts.length})`,
            },
            { id: "groups", label: lang === "vi" ? "Hội Nhóm" : "Groups" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: Multi-Fanpage & Cross-View Matrix */}
      {activeTab === "fanpages" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-500">
              {fanpages.length}{" "}
              {lang === "vi"
                ? "Fanpage & kênh được kết nối trong mạng lưới kéo view chéo"
                : "Fanpages & channels connected in cross-view network"}
            </div>
            <button
              type="button"
              onClick={() => setShowAddPage((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.addFanpage}</span>
            </button>
          </div>

          {showAddPage && (
            <form
              onSubmit={handleCreatePage}
              className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi" ? "Tên Fanpage / Kênh" : "Page / Channel Name"}
                </label>
                <input
                  type="text"
                  required
                  value={pageName}
                  onChange={(e) => setPageName(e.target.value)}
                  placeholder="Ví dụ: Góc Bếp Gia Đình"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi" ? "Nền tảng" : "Platform"}
                </label>
                <select
                  value={pagePlatform}
                  onChange={(e) => setPagePlatform(e.target.value as SocialPlatform)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="facebook">Facebook Fanpage</option>
                  <option value="tiktok">TikTok</option>
                  <option value="instagram">Instagram</option>
                  <option value="youtube">YouTube Shorts</option>
                  <option value="threads">Threads</option>
                  <option value="group">Hội nhóm Facebook</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Handle / URL</label>
                <input
                  type="text"
                  value={pageHandle}
                  onChange={(e) => setPageHandle(e.target.value)}
                  placeholder="@tenkenh"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                {lang === "vi" ? "Kết nối kênh" : "Connect Channel"}
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-3 px-5 font-medium">Fanpage / Kênh</th>
                    <th className="py-3 px-4 font-medium text-right">Follow</th>
                    <th className="py-3 px-4 font-medium text-right">View / ngày</th>
                    <th className="py-3 px-4 font-medium text-right">An toàn</th>
                    <th className="py-3 px-4 font-medium text-center">Kéo view chéo</th>
                    <th className="py-3 px-5 font-medium text-center">Tự tương tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {fanpages.map((page) => (
                    <tr key={page.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-slate-900">{page.name}</div>
                        <div className="text-xs text-slate-500">
                          {page.platform} · {page.handle} ·{" "}
                          {page.status === "active"
                            ? lang === "vi"
                              ? "Hoạt động ổn định"
                              : "Active"
                            : lang === "vi"
                              ? "Đang làm ấm (Warm-up)"
                              : "Warming up"}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                        {page.followers.toLocaleString("vi-VN")}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800">
                        {page.dailyViews.toLocaleString("vi-VN")}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700 font-medium">
                        {page.safetyScore}%
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => onToggleFanpageFlag(page.id, "crossShareEnabled")}
                          className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors ${
                            page.crossShareEnabled
                              ? "bg-blue-50 border-blue-200 text-blue-700"
                              : "bg-slate-50 border-slate-200 text-slate-500"
                          }`}
                        >
                          {page.crossShareEnabled
                            ? lang === "vi"
                              ? "Đang bật"
                              : "Enabled"
                            : lang === "vi"
                              ? "Đang tắt"
                              : "Disabled"}
                        </button>
                      </td>
                      <td className="py-3.5 px-5 text-center">
                        <button
                          type="button"
                          onClick={() => onToggleFanpageFlag(page.id, "autoInteractEnabled")}
                          className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors ${
                            page.autoInteractEnabled
                              ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                              : "bg-slate-50 border-slate-200 text-slate-500"
                          }`}
                        >
                          {page.autoInteractEnabled
                            ? lang === "vi"
                              ? "Tự động"
                              : "Auto"
                            : lang === "vi"
                              ? "Thủ công"
                              : "Manual"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Custom Time-Slot Automated Scheduler + 7-Day Batch Generator & Calendar */}
      {activeTab === "schedule" && (
        <div className="space-y-5">
          {/* 1-Click 7-Day Balanced Content Calendar Batch Generator */}
          <form
            onSubmit={handleGenerateWeeklyBatch}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>
                    {lang === "vi"
                      ? "Tự Sinh Lịch Đăng 7 Ngày Cân Bằng (40% Giá trị · 30% Đời thường · 20% Cộng đồng · 10% Bán hàng)"
                      : "1-Click 7-Day Balanced Content Calendar Generator"}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === "vi"
                    ? "Tự động phân bổ 7 bài chủ lực qua cụm Fanpage + gắn sẵn link UTM đo đơn về website."
                    : "Auto-distributes 7 balanced posts across your pages with UTM conversion tracking."}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={batchTopic}
                onChange={(e) => setBatchTopic(e.target.value)}
                placeholder={lang === "vi" ? "Chủ đề trọng tâm tuần này..." : "Weekly brand focus..."}
                className="md:col-span-6 min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <input
                type="url"
                value={batchWebsite}
                onChange={(e) => setBatchWebsite(e.target.value)}
                placeholder="https://www.roarcoffee.vn"
                className="md:col-span-3 min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={batchLoading}
                className="md:col-span-3 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                {batchLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CalendarDays className="w-4 h-4" />
                )}
                <span>
                  {batchLoading
                    ? lang === "vi"
                      ? "Đang xếp lịch 7 ngày..."
                      : "Planning..."
                    : lang === "vi"
                      ? "Tự xếp lịch 7 ngày"
                      : "Generate 7-Day Plan"}
                </span>
              </button>
            </div>
            {batchNotice && (
              <div className="p-2.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                {batchNotice}
              </div>
            )}
          </form>

          {publishFeedback && (
            <div className="p-3 text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-xl flex items-center justify-between gap-3">
              <span>{publishFeedback}</span>
              <button
                type="button"
                onClick={() => setPublishFeedback(null)}
                className="font-semibold text-blue-700 shrink-0"
              >
                {lang === "vi" ? "Đóng" : "Dismiss"}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreatePost}
              className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 self-start"
            >
              <h2 className="text-sm font-semibold text-slate-900">{t.addSchedule}</h2>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi" ? "Tiêu đề chiến dịch / bài viết" : "Post Title"}
                </label>
                <input
                  type="text"
                  required
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder={lang === "vi" ? "Ví dụ: Chia sẻ công thức pha Phin sáng..." : "Weekend story..."}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi" ? "Nội dung bài đăng" : "Post Content"}
                </label>
                <textarea
                  rows={4}
                  required
                  value={postContent}
                  onChange={(e) => setPostContent(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {/* Built-in UTM Conversion Link Appender */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-blue-600" />
                  <span>
                    {lang === "vi"
                      ? "Gắn Link UTM đo đơn về Website"
                      : "Append Trackable UTM Website Link"}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={utmCampaign}
                    onChange={(e) => setUtmCampaign(e.target.value)}
                    placeholder="ten_chien_dich"
                    className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={handleAppendUtmLink}
                    className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md whitespace-nowrap shrink-0"
                  >
                    {utmCopied
                      ? lang === "vi"
                        ? "Đã chèn UTM!"
                        : "Inserted!"
                      : lang === "vi"
                        ? "+ Chèn link UTM"
                        : "+ Insert UTM"}
                  </button>
                </div>
              </div>

              {/* Live Pre-Publish Viral & Anti-Shadowban Audit Panel */}
              {(postTitle.trim() || postContent.trim()) && (() => {
                const report = auditPostBeforePublish(postTitle, postContent);
                return (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <ShieldCheck
                          className={`w-4 h-4 ${
                            report.totalScore >= 80
                              ? "text-emerald-600"
                              : report.totalScore >= 60
                                ? "text-amber-600"
                                : "text-red-600"
                          }`}
                        />
                        <span>
                          {lang === "vi"
                            ? `Điểm Soi Bài Trước Khi Đăng: ${report.totalScore}/100 (Hạng ${report.grade})`
                            : `Pre-Publish Audit: ${report.totalScore}/100 (Grade ${report.grade})`}
                        </span>
                      </div>
                      {report.totalScore < 92 && (
                        <button
                          type="button"
                          onClick={() => {
                            const fixed = autoFixPostContent({
                              title: postTitle,
                              content: postContent,
                              websiteUrl: batchWebsite,
                              targetPage: postTarget,
                              lang,
                            });
                            setPostTitle(fixed.title);
                            setPostContent(fixed.content);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md whitespace-nowrap"
                        >
                          <Wand2 className="w-3 h-3" />
                          <span>{lang === "vi" ? "Tối ưu 1 chạm" : "1-Click Fix"}</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {report.criteria.map((c) => (
                        <div
                          key={c.id}
                          className="p-2 rounded-lg bg-white border border-slate-200 text-[11px] space-y-0.5"
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span className="text-slate-800">
                              {lang === "vi" ? c.labelVi : c.labelEn}
                            </span>
                            <span
                              className={`font-mono ${
                                c.status === "pass"
                                  ? "text-emerald-700"
                                  : c.status === "warn"
                                    ? "text-amber-700"
                                    : "text-red-700"
                              }`}
                            >
                              {c.score}/{c.maxScore}
                            </span>
                          </div>
                          <p className="text-slate-500 leading-snug">
                            {lang === "vi" ? c.noteVi : c.noteEn}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Fanpage đăng chính" : "Primary Fanpage"}
                  </label>
                  <select
                    value={postTarget}
                    onChange={(e) => setPostTarget(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {fanpages.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Khung giờ cụ thể" : "Exact Time Slot"}
                  </label>
                  <input
                    type="text"
                    value={postTime}
                    onChange={(e) => setPostTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.crossShareMatrix} (+30–45 phút tự động kéo view chéo)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {fanpages
                    .filter((p) => p.name !== postTarget)
                    .map((p) => {
                      const selected = crossTargets.includes(p.name);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            setCrossTargets((prev) =>
                              prev.includes(p.name)
                                ? prev.filter((item) => item !== p.name)
                                : [...prev, p.name],
                            )
                          }
                          className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                            selected
                              ? "bg-blue-50 border-blue-200 text-blue-700 font-medium"
                              : "bg-slate-50 border-slate-200 text-slate-600"
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                </div>
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                <CalendarClock className="w-4 h-4" />
                <span>{lang === "vi" ? "Lưu vào hàng đợi tự động" : "Save to Automated Queue"}</span>
              </button>
            </form>

            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    {lang === "vi" ? "Hàng đợi bài viết" : "Scheduled Queue"} ({filteredPosts.length})
                  </h2>
                  <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setScheduleViewMode("list")}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md inline-flex items-center gap-1 ${
                        scheduleViewMode === "list"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      <List className="w-3 h-3" />
                      <span>{lang === "vi" ? "Danh sách" : "List"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleViewMode("week")}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md inline-flex items-center gap-1 ${
                        scheduleViewMode === "week"
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      <CalendarDays className="w-3 h-3" />
                      <span>{lang === "vi" ? "Lịch theo ngày" : "By Day"}</span>
                    </button>
                  </div>
                </div>
                <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                  {(["all", "scheduled", "pending_approval", "published"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
                        statusFilter === st ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                      }`}
                    >
                      {st === "all"
                        ? lang === "vi"
                          ? "Tất cả"
                          : "All"
                        : st === "scheduled"
                          ? lang === "vi"
                            ? "Đã lên lịch"
                            : "Scheduled"
                          : st === "pending_approval"
                            ? lang === "vi"
                              ? "Chờ duyệt"
                              : "Pending"
                            : lang === "vi"
                              ? "Đã đăng"
                              : "Published"}
                    </button>
                  ))}
                </div>
              </div>

              {scheduleViewMode === "week" ? (
                <WeeklyCalendarBoard
                  lang={lang}
                  posts={filteredPosts}
                  fanpages={fanpages}
                  publishingPostId={publishingPostId}
                  onPublishNow={(post) => void handlePublishNowLive(post)}
                  onQuickFillDay={(dateIso, dayLabel) => {
                    const primaryPage = fanpages[0];
                    onAddPost({
                      title:
                        lang === "vi"
                          ? `Mẻ rang mới ${dayLabel} · ROAR COFFEE® đậm gu nguyên chất`
                          : `Fresh Roast ${dayLabel} · ROAR COFFEE® Signature`,
                      content:
                        lang === "vi"
                          ? `Hạt Robusta Honey & Arabica Cầu Đất vừa ra lò mẻ rang mới tại xưởng ROAR COFFEE®. Quán cần mẫu thử 500g hoặc bảng giá sỉ tận xưởng bình luận "SỈ" bên dưới hoặc truy cập roarcoffee.vn nhé!`
                          : `Freshly roasted Robusta Honey & Cau Dat Arabica batch just dropped at ROAR COFFEE®. Comment "WHOLESALE" for a 500g café sample!`,
                      contentType: "post",
                      platform: primaryPage?.platform || "facebook",
                      targetPage: primaryPage?.name || "ROAR COFFEE® Official",
                      scheduledAt: `${dateIso} 19:30`,
                      crossSharePages: fanpages
                        .slice(1, 3)
                        .filter((p) => p.crossShareEnabled)
                        .map((p) => p.name),
                      status: "scheduled",
                      estimatedReach: 3800,
                    });
                  }}
                  onAutoFillEntireWeek={(emptyDays) => {
                    const goldenSlots = ["07:45", "11:30", "19:30", "20:15"];
                    const anglesVi = [
                      "Bí quyết kéo crema dày cho quán Espresso 9-bar với ROAR Gold",
                      "Mẻ rang mộc Robusta Honey + Arabica Cầu Đất vừa xuất xưởng hôm nay",
                      "Bảng giá sỉ tận xưởng & chương trình gửi mẫu thử 500g miễn phí cho chủ quán",
                      "Hậu vị cà phê rang mộc 100% không tẩm bơ — chuẩn gu cà phê sữa đá Sài Gòn",
                    ];
                    emptyDays.forEach((day, idx) => {
                      const page = fanpages[idx % Math.max(1, fanpages.length)];
                      const slot = goldenSlots[idx % goldenSlots.length];
                      const title =
                        lang === "vi"
                          ? `${anglesVi[idx % anglesVi.length]} (${day.dayLabel})`
                          : `Fresh Roast Spotlight (${day.dayLabel}) · ROAR COFFEE®`;
                      onAddPost({
                        title,
                        content:
                          lang === "vi"
                            ? `${title}. Đặt hàng nhanh qua Mini-Catalog hoặc bình luận "SỈ" để nhận bảng giá & mẫu thử 500g tại roarcoffee.vn!`
                            : `${title}. Order fresh roast batches directly at roarcoffee.vn!`,
                        contentType: idx % 2 === 0 ? "post" : "short_video",
                        platform: page?.platform || "facebook",
                        targetPage: page?.name || "ROAR COFFEE® Official",
                        scheduledAt: `${day.dateIso} ${slot}`,
                        crossSharePages: fanpages
                          .filter((p) => p.id !== page?.id && p.crossShareEnabled)
                          .slice(0, 2)
                          .map((p) => p.name),
                        status: "scheduled",
                        estimatedReach: 4200 + idx * 350,
                      });
                    });
                  }}
                  onMovePostDate={(postId, newDateIso) => {
                    const target = posts.find((p) => p.id === postId);
                    if (!target || !onReschedulePost) return;
                    const timePart = target.scheduledAt.split(" ")[1] || "19:30";
                    onReschedulePost(postId, `${newDateIso} ${timePart}`);
                  }}
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {filteredPosts.slice(0, visiblePostLimit).map((post) => (
                    <div key={post.id} className="p-5 hover:bg-slate-50 transition-colors space-y-2.5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900">{post.title}</h3>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>{post.targetPage}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{post.scheduledAt}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              ~{post.estimatedReach.toLocaleString("vi-VN")} reach
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {post.status !== "published" && (
                            <button
                              type="button"
                              disabled={publishingPostId === post.id}
                              onClick={() => void handlePublishNowLive(post)}
                              title={lang === "vi" ? "Đăng ngay (Đẩy Facebook/Webhook)" : "Publish now"}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 rounded-md"
                            >
                              {publishingPostId === post.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              )}
                              <span>{lang === "vi" ? "Đăng ngay" : "Publish"}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeletePost(post.id)}
                            aria-label="Delete scheduled post"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {post.content}
                      </p>
                      {post.crossSharePages.length > 0 && (
                        <div className="flex items-center gap-1.5 text-xs text-blue-700">
                          <Share2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {lang === "vi" ? "Kéo view chéo tới:" : "Cross-sharing to:"}{" "}
                            {post.crossSharePages.join(", ")}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                  {filteredPosts.length > 20 && (
                    <div className="px-5 py-3.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-600 font-mono tabular-nums">
                        {lang === "vi"
                          ? `Đang hiển thị ${Math.min(visiblePostLimit, filteredPosts.length)}/${filteredPosts.length} bài đăng`
                          : `Showing ${Math.min(visiblePostLimit, filteredPosts.length)}/${filteredPosts.length} posts`}
                      </span>
                      {visiblePostLimit < filteredPosts.length ? (
                        <button
                          type="button"
                          onClick={() => setVisiblePostLimit((prev) => prev + 20)}
                          className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                        >
                          {lang === "vi"
                            ? `Tải thêm ${Math.min(20, filteredPosts.length - visiblePostLimit)} bài`
                            : `Load ${Math.min(20, filteredPosts.length - visiblePostLimit)} more`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setVisiblePostLimit(20)}
                          className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                        >
                          {lang === "vi" ? "Thu gọn" : "Collapse"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2.5: Mobile-First 1-Tap & Swipe Quick-Approve Deck */}
      {activeTab === "quick-approve" && (
        <div className="max-w-xl mx-auto space-y-4">
          <div className="text-center space-y-1">
            <h2 className="text-base font-bold text-slate-900">
              {lang === "vi"
                ? "Trợ Lý Duyệt Bài Nhanh 1-Chạm (Vuốt Phải Duyệt · Vuốt Trái Bỏ)"
                : "1-Tap & Swipe Fast Approval Deck"}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === "vi"
                ? "Tối ưu riêng cho thao tác một tay trên điện thoại — duyệt hàng chục bài AI tạo chỉ trong 1 phút."
                : "Thumb-friendly swipe review for approving AI-generated drafts in seconds."}
            </p>
          </div>

          {deckToast && (
            <div className="p-3 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2">
              <span>{deckToast}</span>
              <button
                type="button"
                onClick={() => setDeckToast(null)}
                className="text-emerald-700 font-semibold shrink-0"
              >
                {lang === "vi" ? "Đóng" : "Close"}
              </button>
            </div>
          )}

          {currentDeckPost ? (
            <div
              onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
              onTouchEnd={(e) => {
                if (touchStartX === null) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartX;
                const delta = endX - touchStartX;
                setTouchStartX(null);
                if (delta > 70) {
                  handleDeckApprove();
                } else if (delta < -70) {
                  handleDeckReject();
                }
              }}
              className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5 select-none"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-blue-700 uppercase">
                  {currentDeckPost.platform} · {currentDeckPost.targetPage}
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {(deckIndex % reviewablePosts.length) + 1} / {reviewablePosts.length}
                </span>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-lg font-bold text-slate-900 leading-snug">
                  {currentDeckPost.title}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                  <span>{currentDeckPost.scheduledAt}</span>
                  <span aria-hidden="true">·</span>
                  <span>~{currentDeckPost.estimatedReach.toLocaleString("vi-VN")} reach</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans font-semibold text-amber-700">
                    {currentDeckPost.status === "scheduled"
                      ? lang === "vi"
                        ? "Đã lên lịch (chạm duyệt để đăng ngay)"
                        : "Scheduled (tap approve to publish)"
                      : lang === "vi"
                        ? "Chờ duyệt vào lịch"
                        : "Pending approval"}
                  </span>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 text-sm text-slate-700 whitespace-pre-line leading-relaxed max-h-64 overflow-y-auto">
                  {currentDeckPost.content}
                </div>
                {currentDeckPost.crossSharePages.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs text-blue-700">
                    <Share2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {lang === "vi" ? "Tự kéo view chéo:" : "Cross-view:"}{" "}
                      {currentDeckPost.crossSharePages.join(", ")}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleDeckReject}
                  className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-2xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 active:scale-[0.98] transition-all"
                >
                  <X className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">
                    {lang === "vi" ? "Loại bỏ" : "Reject"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDeckSkip}
                  className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 active:scale-[0.98] transition-all"
                >
                  <SkipForward className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">
                    {lang === "vi" ? "Xem sau" : "Skip"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDeckApprove}
                  className="min-h-[52px] flex flex-col items-center justify-center gap-1 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.98] transition-all"
                >
                  <Check className="w-5 h-5" />
                  <span className="text-[11px] font-semibold">
                    {currentDeckPost.status === "scheduled"
                      ? lang === "vi"
                        ? "Đăng ngay"
                        : "Publish"
                      : lang === "vi"
                        ? "Duyệt lịch"
                        : "Approve"}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <div className="text-sm font-bold text-slate-900">
                {lang === "vi" ? "Đã duyệt sạch toàn bộ hàng đợi!" : "All caught up!"}
              </div>
              <p className="text-xs text-slate-500">
                {lang === "vi"
                  ? "Tạo thêm chiến dịch trong AI Studio hoặc Radar đối thủ để nạp thêm bài vào hàng đợi duyệt."
                  : "Generate new posts in AI Studio or Competitor Radar to refill the approval deck."}
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Groups & Forums Auto-Poster with AI Anti-Spam Spinning */}
      {activeTab === "groups" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 self-start">
            <h2 className="text-sm font-semibold text-slate-900">
              {lang === "vi"
                ? "Tự động biến thể & đăng bài hội nhóm, diễn đàn"
                : "Groups & Forums Anti-Spam Auto-Poster"}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {lang === "vi"
                ? "AI tự động viết lại cấu trúc câu riêng cho từng hội nhóm và giãn cách thời gian đăng để tránh bị Facebook đánh dấu spam."
                : "AI rewrites unique natural variations per group and spaces posting intervals to prevent spam flags."}
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {lang === "vi" ? "Chọn hội nhóm / diễn đàn đích" : "Select Target Groups"}
              </label>
              <div className="space-y-1.5">
                {[
                  "Hội Chủ Shop & Sáng Tạo Nội Dung VN",
                  "Cộng đồng Kinh doanh Online Thực chiến",
                  "Diễn đàn Xây Kênh Đa Nền Tảng",
                  "Hội Cà Phê & Khởi Nghiệp Trẻ Sài Gòn",
                ].map((grp) => {
                  const checked = selectedGroups.includes(grp);
                  return (
                    <label
                      key={grp}
                      className="flex items-center gap-2.5 p-2.5 text-xs border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedGroups((prev) =>
                            prev.includes(grp)
                              ? prev.filter((item) => item !== grp)
                              : [...prev, grp],
                          )
                        }
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                      />
                      <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="text-slate-800">{grp}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === "vi" ? "Thông điệp gốc" : "Base Message"}
              </label>
              <textarea
                rows={4}
                value={groupDraft}
                onChange={(e) => setGroupDraft(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            {spinError && (
              <div className="p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {spinError}
              </div>
            )}
            <button
              type="button"
              disabled={spinning}
              onClick={handleSpinGroups}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {spinning && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t.spinForGroups}</span>
            </button>
          </div>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === "vi" ? "Các phiên bản tự nhiên cho từng hội nhóm" : "Generated Group Variants"}
              </h2>
              {spunVariants.length > 0 && (
                <button
                  type="button"
                  onClick={queueAllGroupVariants}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {lang === "vi"
                      ? `Đưa cả ${spunVariants.length} bài vào lịch`
                      : `Schedule All ${spunVariants.length} Variants`}
                  </span>
                </button>
              )}
            </div>

            {spunVariants.length > 0 ? (
              <div className="space-y-3">
                {spunVariants.map((variant, idx) => (
                  <div key={idx} className="p-4 border border-slate-200 rounded-lg space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{variant.groupName}</span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {lang === "vi"
                          ? `Giãn cách +${variant.recommendedIntervalMinutes} phút`
                          : `Delay +${variant.recommendedIntervalMinutes}m`}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                      {variant.variationText}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                {lang === "vi"
                  ? "Chọn hội nhóm và bấm 'AI Biến thể bài hội nhóm' để tạo phiên bản an toàn, khác biệt hoàn toàn cho từng diễn đàn."
                  : "Select target groups and click 'AI Spin for Groups' to create unique anti-spam variants."}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2.2: Evergreen Auto-Recycle Queue (Rewrite & Reschedule Top Winners) */}
      {activeTab === "evergreen" && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
                <Repeat className="w-4 h-4 text-emerald-600" />
                <span>
                  {lang === "vi"
                    ? "Tự Động Tái Chế Nội Dung Thắng Lớn (Evergreen Auto-Recycle)"
                    : "Evergreen Auto-Recycle — Rewrite & Reschedule Top Winners"}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {lang === "vi"
                  ? "Tự lọc ra các bài có lượt tiếp cận & kéo chéo cao nhất, đổi mở bài sang góc nhìn mới, gắn UTM vòng 2 và xếp lịch lặp lại sau 7–30 ngày."
                  : "Surfaces your highest-reach posts, rewrites the hook from a fresh angle, updates UTM tags, and reschedules 7–30 days ahead."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <select
                value={recycleOffsetDays}
                onChange={(e) => setRecycleOffsetDays(Number(e.target.value))}
                className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value={7}>{lang === "vi" ? "Lên lịch sau +7 ngày" : "+7 days ahead"}</option>
                <option value={14}>{lang === "vi" ? "Lên lịch sau +14 ngày" : "+14 days ahead"}</option>
                <option value={30}>{lang === "vi" ? "Lên lịch sau +30 ngày" : "+30 days ahead"}</option>
              </select>
              <button
                type="button"
                onClick={handleRecycleAllWinners}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap"
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>
                  {lang === "vi" ? "Tái chế tất cả Top bài thắng" : "Auto-Recycle All Winners"}
                </span>
              </button>
            </div>
          </div>

          {recycleNotice && (
            <div className="p-3.5 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3">
              <span>{recycleNotice}</span>
              <button
                type="button"
                onClick={() => setActiveTab("schedule")}
                className="font-semibold text-emerald-700 hover:underline shrink-0"
              >
                {lang === "vi" ? "Xem trong Lịch đăng →" : "Open Schedule →"}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {evergreenCandidates.map((cand, index) => {
              const selectedAngle = angleByPostId[cand.post.id] || cand.recommendedAngle;
              const done = Boolean(recycledIds[cand.post.id]);
              return (
                <div
                  key={cand.post.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-bold text-emerald-700">
                        TOP #{index + 1} · {cand.post.targetPage}
                      </span>
                      <span className="font-mono tabular-nums text-slate-500">
                        {lang === "vi" ? cand.reasonVi : cand.reasonEn}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug">
                      {cand.post.title}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      {cand.post.content}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                    <select
                      value={selectedAngle}
                      onChange={(e) =>
                        setAngleByPostId((prev) => ({
                          ...prev,
                          [cand.post.id]: e.target.value as RecycleAngle,
                        }))
                      }
                      className="min-h-[36px] flex-1 min-w-[170px] px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="owner_insight">
                        {lang === "vi"
                          ? "Đổi góc: Góc nhìn thực chiến"
                          : "Angle: Practical Owner Take"}
                      </option>
                      <option value="behind_scenes">
                        {lang === "vi"
                          ? "Đổi góc: Hậu trường xưởng rang"
                          : "Angle: Behind-the-Scenes"}
                      </option>
                      <option value="community_debate">
                        {lang === "vi"
                          ? "Đổi góc: Hỏi thật cộng đồng"
                          : "Angle: Community Poll"}
                      </option>
                    </select>

                    <button
                      type="button"
                      disabled={done}
                      onClick={() => handleRecycleSingle(cand.post, cand.recommendedAngle)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-emerald-600 rounded-lg whitespace-nowrap"
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
                      <span>
                        {done
                          ? lang === "vi"
                            ? "Đã xếp lịch mới"
                            : "Recycled"
                          : lang === "vi"
                            ? `Tái chế (+${recycleOffsetDays} ngày)`
                            : `Recycle (+${recycleOffsetDays}d)`}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2.1: A/B Headline Testing Lab & Golden-Hour Conversion Tracker */}
      {activeTab === "ab-lab" && (
        <AbHeadlineLabTab
          lang={lang}
          fanpages={fanpages}
          persona={persona}
          websiteUrl={batchWebsite}
          onAddPost={onAddPost}
        />
      )}

      {/* TAB 2.2: Seasonal Campaign Blueprints (7 Vietnam Peak Seasons) */}
      {activeTab === "seasonal" && (
        <SeasonalCampaignsTab
          lang={lang}
          fanpages={fanpages}
          persona={persona}
          websiteUrl={batchWebsite}
          onAddPost={onAddPost}
        />
      )}
    </div>
  );
}
