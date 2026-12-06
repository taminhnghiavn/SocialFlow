import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Loader2,
  MessageSquarePlus,
  Pause,
  Play,
  Radar,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  Split,
  Users,
  Zap,
} from "lucide-react";
import type {
  AbHookResult,
  AutomationScenario,
  CompetitorRadarResult,
  ContactLead,
  ExecutionLogEntry,
  FanpageAccount,
  Language,
  PersonaProfile,
  ScheduledPost,
  SeedingPodResult,
  SocialPlatform,
  TrendRadarItem,
} from "../types/app";
import { aiPost } from "../utils/aiClient";
import { AutonomousOpsTab } from "./AutonomousOpsTab";
import { FullFunnelOrchestratorTab } from "./FullFunnelOrchestratorTab";
import { SocialGrowthAutopilotTab } from "./SocialGrowthAutopilotTab";

interface AutomationViewProps {
  lang: Language;
  initialTab?: string;
  scenarios: AutomationScenario[];
  executionLogs: ExecutionLogEntry[];
  trendRadar: TrendRadarItem[];
  fanpages: FanpageAccount[];
  posts: ScheduledPost[];
  contacts: ContactLead[];
  persona: PersonaProfile;
  ownerId: string;
  autoPilotEnabled: boolean;
  nextAutoTickSeconds: number;
  runningScenarioId: string | null;
  onToggleAutoPilot: () => void;
  onToggleScenario: (id: string) => void;
  onRunScenarioNow: (id: string) => void;
  onAddScenarioWithPosts: (
    scenario: AutomationScenario,
    newPosts: Omit<ScheduledPost, "id" | "ownerId">[],
  ) => void;
  onScheduleSinglePost: (post: Omit<ScheduledPost, "id" | "ownerId">) => void;
  onUpdatePostStatus: (id: string, status: ScheduledPost["status"]) => void;
  onImportContacts: (newContacts: ContactLead[]) => void;
  onUpdateContact?: (id: string, patch: Partial<ContactLead>) => void;
}

function normalizePlatform(raw: string): SocialPlatform {
  const lower = raw.toLowerCase();
  if (lower.includes("tiktok")) return "tiktok";
  if (lower.includes("insta")) return "instagram";
  if (lower.includes("youtube")) return "youtube";
  if (lower.includes("group") || lower.includes("nhóm")) return "group";
  return "facebook";
}

const VALID_AUTO_TABS = [
  "full-funnel",
  "growth",
  "autonomous",
  "scenarios",
  "pro-lab",
  "logs",
] as const;

export function AutomationView({
  lang,
  initialTab,
  scenarios,
  executionLogs,
  trendRadar,
  fanpages,
  posts,
  contacts,
  persona,
  ownerId,
  autoPilotEnabled,
  nextAutoTickSeconds,
  runningScenarioId,
  onToggleAutoPilot,
  onToggleScenario,
  onRunScenarioNow,
  onAddScenarioWithPosts,
  onScheduleSinglePost,
  onUpdatePostStatus,
  onImportContacts,
  onUpdateContact,
}: AutomationViewProps) {
  const [activeTab, setActiveTab] = useState<(typeof VALID_AUTO_TABS)[number]>(() =>
    initialTab && (VALID_AUTO_TABS as readonly string[]).includes(initialTab)
      ? (initialTab as (typeof VALID_AUTO_TABS)[number])
      : "full-funnel",
  );

  useEffect(() => {
    if (initialTab && (VALID_AUTO_TABS as readonly string[]).includes(initialTab)) {
      setActiveTab(initialTab as (typeof VALID_AUTO_TABS)[number]);
    }
  }, [initialTab]);
  const [expandedId, setExpandedId] = useState<string>(scenarios[0]?.id || "");

  // AI Auto-Scenario Builder state
  const [topicInput, setTopicInput] = useState("");
  const [goalInput, setGoalInput] = useState(
    lang === "vi"
      ? "Kéo view chéo 3 fanpage + tự tương tác bình luận & kết bạn an toàn"
      : "Cross-fanpage views + natural AI replies & safe friend drip",
  );
  const [buildingScenario, setBuildingScenario] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [buildBanner, setBuildBanner] = useState<string | null>(null);

  // Standout Feature: A/B Hook Split-Test state
  const [abTopic, setAbTopic] = useState(
    lang === "vi"
      ? "Sai lầm khiến fanpage đăng đều mỗi ngày nhưng vẫn dưới 200 lượt xem"
      : "Why posting daily still gets under 200 views and how to fix it",
  );
  const [abPlatform, setAbPlatform] = useState<SocialPlatform>("facebook");
  const [abLoading, setAbLoading] = useState(false);
  const [abError, setAbError] = useState<string | null>(null);
  const [abResult, setAbResult] = useState<AbHookResult | null>(null);
  const [abScheduled, setAbScheduled] = useState(false);

  // Smart Viral Rescue feedback
  const [rescuedPostIds, setRescuedPostIds] = useState<Record<string, boolean>>({});

  // Feature #3: Real-Time Competitor Intelligence Radar (Google Search Grounding)
  const [competitorQuery, setCompetitorQuery] = useState(
    lang === "vi"
      ? "Kinh doanh cà phê đặc sản & nội dung ngắn Reels/TikTok tại Việt Nam"
      : "Specialty coffee & short-form Reels/TikTok creator marketing",
  );
  const [competitorPlatform, setCompetitorPlatform] = useState<SocialPlatform>("facebook");
  const [radarLoading, setRadarLoading] = useState(false);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [radarResult, setRadarResult] = useState<CompetitorRadarResult | null>(null);
  const [radarScheduled, setRadarScheduled] = useState(false);

  // Feature #4: Multi-Persona 15-Minute Golden Window Seeding Pod
  const [seedingPostId, setSeedingPostId] = useState<string>(posts[0]?.id || "");
  const [seedingLoading, setSeedingLoading] = useState(false);
  const [seedingError, setSeedingError] = useState<string | null>(null);
  const [seedingResult, setSeedingResult] = useState<SeedingPodResult | null>(null);
  const [seedingArmed, setSeedingArmed] = useState(false);

  const activeCount = scenarios.filter((s) => s.enabled).length;
  const totalRuns = scenarios.reduce((sum, s) => sum + s.runsCompleted, 0);

  const handleScanCompetitor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!competitorQuery.trim()) return;
    setRadarLoading(true);
    setRadarError(null);
    setRadarScheduled(false);
    try {
      const response = await aiPost("/api/ai/competitor-radar", {
        nicheOrCompetitor: competitorQuery,
        platform: competitorPlatform,
        personaTone: persona.tone,
        language: lang,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể quét dữ liệu đối thủ.");
      setRadarResult(data as CompetitorRadarResult);
    } catch (err) {
      setRadarError(err instanceof Error ? err.message : "Lỗi kết nối Radar đối thủ.");
    } finally {
      setRadarLoading(false);
    }
  };

  const handleScheduleRecycledCompetitorPost = () => {
    if (!radarResult?.recycledPost) return;
    onScheduleSinglePost({
      title: radarResult.recycledPost.title.slice(0, 190),
      content: radarResult.recycledPost.content.slice(0, 4800),
      contentType: "post",
      platform: competitorPlatform,
      targetPage: fanpages[0]?.name || "Nhật Ký Sáng Tạo Sài Gòn",
      scheduledAt: `2026-12-04 ${radarResult.recycledPost.recommendedTime || "19:30"}`,
      crossSharePages: fanpages
        .filter((f) => f.crossShareEnabled)
        .slice(1, 3)
        .map((f) => f.name),
      status: "scheduled",
      estimatedReach: 41200,
    });
    setRadarScheduled(true);
  };

  const handleGenerateSeedingPod = async () => {
    const targetPost = posts.find((p) => p.id === seedingPostId) ?? posts[0];
    if (!targetPost) return;
    setSeedingLoading(true);
    setSeedingError(null);
    setSeedingArmed(false);
    try {
      const response = await aiPost("/api/ai/seeding-pod", {
        postTitle: targetPost.title,
        postContent: targetPost.content,
        personaName: persona.name,
        language: lang,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể tạo biệt đội Seeding.");
      setSeedingResult(data as SeedingPodResult);
    } catch (err) {
      setSeedingError(err instanceof Error ? err.message : "Lỗi kết nối AI Seeding Pod.");
    } finally {
      setSeedingLoading(false);
    }
  };

  const handleArmSeedingPodScenario = () => {
    if (!seedingResult?.comments?.length) return;
    const targetPost = posts.find((p) => p.id === seedingPostId) ?? posts[0];
    const newScenario: AutomationScenario = {
      id: `sc-seed-${Date.now()}`,
      name:
        lang === "vi"
          ? `Seeding 15 Phút Vàng: ${(targetPost?.title || "Bài mới").slice(0, 40)}`
          : `15-Min Seeding Pod: ${(targetPost?.title || "Post").slice(0, 40)}`,
      description: seedingResult.algorithmTip,
      category: "viral_rescue",
      cadence: lang === "vi" ? "Tự chạy 15 phút đầu sau khi đăng" : "First 15m post-publish",
      nextRunSlot: "+02m",
      enabled: true,
      runsCompleted: 0,
      lastRunAt: lang === "vi" ? "Sẵn sàng kích hoạt" : "Armed & Ready",
      steps: seedingResult.comments.map((c, idx) => ({
        id: `seed-step-${Date.now()}-${idx}`,
        timeSlot: `+${c.minuteOffset}m`,
        actionTitle: `${c.displayName} (${c.personaRole})`,
        channel: targetPost?.targetPage || fanpages[0]?.name || "Fanpage chính",
        detail: c.commentText,
        delaySeconds: c.jitterSeconds,
        status: "pending",
      })),
    };
    onAddScenarioWithPosts(newScenario, []);
    setSeedingArmed(true);
  };

  const handleBuildAutoScenario = async (overrideTopic?: string) => {
    const finalTopic = (overrideTopic ?? topicInput).trim();
    if (!finalTopic) return;

    setBuildingScenario(true);
    setBuildError(null);
    setBuildBanner(null);

    try {
      const response = await aiPost("/api/ai/auto-scenario", {
        topic: finalTopic,
        goal: goalInput,
        personaName: persona.name,
        personaTone: persona.tone,
        targetPages: fanpages.map((f) => f.name),
        language: lang,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể tạo kịch bản tự động.");

      const newScenarioId = `sc-ai-${Date.now()}`;
      const createdScenario: AutomationScenario = {
        id: newScenarioId,
        name: data.name || `Kịch bản: ${finalTopic.slice(0, 48)}`,
        description: data.description || goalInput,
        category: "cross_view",
        cadence: data.cadence || "Hàng ngày · Tự động tối ưu",
        nextRunSlot: data.nextRunSlot || "Hôm nay · 19:30",
        enabled: true,
        runsCompleted: 0,
        lastRunAt: lang === "vi" ? "Vừa kích hoạt" : "Just armed",
        steps: (data.steps || []).map(
          (
            step: {
              timeSlot: string;
              actionTitle: string;
              channel: string;
              detail: string;
              delaySeconds: number;
            },
            idx: number,
          ) => ({
            id: `st-${Date.now()}-${idx}`,
            timeSlot: step.timeSlot,
            actionTitle: step.actionTitle,
            channel: step.channel,
            detail: step.detail,
            delaySeconds: step.delaySeconds || 60,
            status: "pending" as const,
          }),
        ),
      };

      const crossPages = fanpages
        .filter((f) => f.crossShareEnabled)
        .slice(1, 3)
        .map((f) => f.name);

      const newPosts: Omit<ScheduledPost, "id" | "ownerId">[] = (
        data.autoScheduledPosts || []
      ).map(
        (p: {
          title: string;
          content: string;
          platform: string;
          scheduledTime: string;
        }) => {
          const plat = normalizePlatform(p.platform || "facebook");
          const pageMatch = fanpages.find((f) => f.platform === plat) ?? fanpages[0];
          return {
            title: p.title,
            content: p.content,
            contentType: plat === "tiktok" ? "short_video" : "post",
            platform: plat,
            targetPage: pageMatch?.name || "Nhật Ký Sáng Tạo Sài Gòn",
            scheduledAt: `2026-12-04 ${p.scheduledTime?.match(/\d{2}:\d{2}/)?.[0] || "20:00"}`,
            crossSharePages: crossPages,
            status: "scheduled" as const,
            estimatedReach: 34000,
          };
        },
      );

      onAddScenarioWithPosts(createdScenario, newPosts);
      setExpandedId(newScenarioId);
      setTopicInput("");
      setActiveTab("scenarios");
      setBuildBanner(
        lang === "vi"
          ? `Đã tạo kịch bản "${createdScenario.name}", kích hoạt tự chạy và tự động đẩy ${newPosts.length} bài vào Lịch đăng!`
          : `Created "${createdScenario.name}", armed auto-runner, and auto-scheduled ${newPosts.length} posts!`,
      );
    } catch (err) {
      setBuildError(err instanceof Error ? err.message : "Lỗi khởi tạo kịch bản AI.");
    } finally {
      setBuildingScenario(false);
    }
  };

  const handleRunAbHook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!abTopic.trim()) return;
    setAbLoading(true);
    setAbError(null);
    setAbScheduled(false);
    try {
      const response = await aiPost("/api/ai/ab-hook", {
        topic: abTopic,
        platform: abPlatform,
        personaTone: persona.tone,
        language: lang,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể phân tích A/B Hook.");
      setAbResult(data as AbHookResult);
    } catch (err) {
      setAbError(err instanceof Error ? err.message : "Lỗi kết nối A/B Hook Lab.");
    } finally {
      setAbLoading(false);
    }
  };

  const handleScheduleWinnerHook = () => {
    if (!abResult) return;
    const pageMatch = fanpages.find((f) => f.platform === abPlatform) ?? fanpages[0];
    onScheduleSinglePost({
      title: `[A/B Winner] ${abTopic.slice(0, 120)}`,
      content: abResult.winningFullPost,
      contentType: abPlatform === "tiktok" ? "short_video" : "post",
      platform: abPlatform,
      targetPage: pageMatch?.name || "Nhật Ký Sáng Tạo Sài Gòn",
      scheduledAt: "2026-12-04 20:15",
      crossSharePages: fanpages
        .filter((f) => f.crossShareEnabled && f.name !== pageMatch?.name)
        .slice(0, 2)
        .map((f) => f.name),
      status: "scheduled",
      estimatedReach: 44500,
    });
    setAbScheduled(true);
  };

  const handleSmartRescue = (post: ScheduledPost) => {
    setRescuedPostIds((prev) => ({ ...prev, [post.id]: true }));
    onScheduleSinglePost({
      title: `[Smart Rescue · Hook mới] ${post.title}`,
      content: `${lang === "vi" ? "Bạn có từng gặp tình huống này chưa?" : "Have you ever run into this?"}\n\n${post.content}`,
      contentType: post.contentType,
      platform: post.platform,
      targetPage:
        fanpages.find((f) => f.name !== post.targetPage)?.name || post.targetPage,
      scheduledAt: "2026-12-04 20:30",
      crossSharePages: [post.targetPage],
      status: "scheduled",
      estimatedReach: Math.round(post.estimatedReach * 1.45),
    });
  };

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="space-y-5">
      {/* Header + Auto-Pilot Master Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {lang === "vi"
              ? "Kịch bản Tự động & Tính năng Vượt trội"
              : "Automated Scenarios & Pro Growth Lab"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {lang === "vi"
              ? "Tự động lên lịch và thực thi chuỗi hành động đa nền tảng 24/7 — tối ưu thao tác một tay trên di động."
              : "Auto-schedule and execute end-to-end multi-platform workflows 24/7 with mobile-first touch control."}
          </p>
        </div>

        {/* Auto-Pilot Master Control (44px+ touch target) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:px-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="text-xs">
              <div className="font-semibold text-slate-900">
                {autoPilotEnabled
                  ? lang === "vi"
                    ? "Tự động chạy theo lịch: BẬT"
                    : "Auto-Pilot Scheduler: ON"
                  : lang === "vi"
                    ? "Tự động chạy theo lịch: TẠM DỪNG"
                    : "Auto-Pilot Scheduler: PAUSED"}
              </div>
              <div className="text-slate-500 font-mono tabular-nums mt-0.5">
                {activeCount}/{scenarios.length}{" "}
                {lang === "vi" ? "kịch bản" : "active"} ·{" "}
                {autoPilotEnabled
                  ? `${lang === "vi" ? "Bước tiếp sau" : "Next step in"} ${formatCountdown(nextAutoTickSeconds)}`
                  : `${totalRuns} ${lang === "vi" ? "lượt đã chạy" : "runs"}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleAutoPilot}
            className={`min-h-[44px] px-4 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors active:scale-[0.98] whitespace-nowrap shrink-0 ${
              autoPilotEnabled
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-slate-900 hover:bg-slate-800 text-white"
            }`}
          >
            {autoPilotEnabled ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>
              {autoPilotEnabled
                ? lang === "vi"
                  ? "Tạm dừng"
                  : "Pause"
                : lang === "vi"
                  ? "Bật chạy tự động"
                  : "Resume Auto-Run"}
            </span>
          </button>
        </div>
      </div>

      {/* Touch-Friendly Segmented Tabs (min-h-[44px]) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1 p-1 bg-slate-100 rounded-2xl">
        {[
          {
            id: "full-funnel",
            label: lang === "vi" ? "Toàn Trình 1-Chạm" : "1-Click Full Funnel",
          },
          {
            id: "growth",
            label: lang === "vi" ? "Tăng Trưởng MXH" : "Social & Lead Growth",
          },
          {
            id: "autonomous",
            label: lang === "vi" ? "Cron, Bank & Ship" : "24/7 Cron & Bank",
          },
          {
            id: "scenarios",
            label: lang === "vi" ? `Kịch bản (${scenarios.length})` : `Scenarios (${scenarios.length})`,
          },
          {
            id: "pro-lab",
            label: lang === "vi" ? "Pro Lab" : "Pro Lab",
          },
          {
            id: "logs",
            label: lang === "vi" ? `Nhật ký (${executionLogs.length})` : `Logs (${executionLogs.length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`min-h-[44px] px-2 sm:px-3 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap truncate ${
              activeTab === tab.id
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 000: 1-Click Full-Funnel Autonomous Orchestrator (Lead Hunter + Drip Care + Playbook + Run All) */}
      {activeTab === "full-funnel" && (
        <FullFunnelOrchestratorTab
          lang={lang}
          fanpages={fanpages}
          posts={posts}
          contacts={contacts}
          scenarios={scenarios}
          persona={persona}
          ownerId={ownerId}
          onAddScenarioWithPosts={onAddScenarioWithPosts}
          onScheduleSinglePost={onScheduleSinglePost}
          onImportContacts={onImportContacts}
          onUpdateContact={onUpdateContact || (() => {})}
          onRunScenarioNow={onRunScenarioNow}
        />
      )}

      {/* TAB 00: Autonomous Social Media Growth, Customer Acquisition, 24/7 Daily Clock & +3d Care */}
      {activeTab === "growth" && (
        <SocialGrowthAutopilotTab
          lang={lang}
          fanpages={fanpages}
          posts={posts}
          contacts={contacts}
          persona={persona}
          ownerId={ownerId}
          onScheduleSinglePost={onScheduleSinglePost}
          onImportContacts={onImportContacts}
          onUpdateContact={onUpdateContact || (() => {})}
        />
      )}

      {/* TAB 0: 24/7 Autonomous Ops (Backend Cron, Inbound/Bank/Shipping Webhooks, IF-THEN Rules, Morning CEO Digest) */}
      {activeTab === "autonomous" && (
        <AutonomousOpsTab
          lang={lang}
          posts={posts}
          fanpages={fanpages}
          contacts={contacts}
          persona={persona}
          ownerId={ownerId}
          onScheduleSinglePost={onScheduleSinglePost}
          onUpdatePostStatus={onUpdatePostStatus}
          onImportContacts={onImportContacts}
        />
      )}

      {/* TAB 1: Automated Scenarios & AI Auto-Schedule Builder */}
      {activeTab === "scenarios" && (
        <div className="space-y-5">
          {/* AI 1-Tap Create & Auto-Schedule Form */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    {lang === "vi"
                      ? "AI Tự tạo Kịch bản & Tự lên lịch chạy luôn"
                      : "AI Auto-Scenario Builder & Instant Scheduler"}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === "vi"
                    ? "Chỉ cần nhập chủ đề — AI tự thiết kế chuỗi 5 bước tự động, bật lịch chạy và tự đẩy bài viết sẵn vào Hàng đợi đăng bài."
                    : "Enter a topic — AI builds a 5-step workflow, arms auto-execution, and pushes ready posts straight into your Scheduler."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <input
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder={
                  lang === "vi"
                    ? "Nhập chủ đề (VD: Review quán ăn đêm Sài Gòn, Thời trang công sở...)"
                    : "Enter topic (e.g., Saigon street food review, minimalist desk setup...)"
                }
                className="md:col-span-5 min-h-[44px] px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <input
                type="text"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                className="md:col-span-4 min-h-[44px] px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                disabled={buildingScenario || !topicInput.trim()}
                onClick={() => handleBuildAutoScenario()}
                className="md:col-span-3 min-h-[44px] px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] whitespace-nowrap"
              >
                {buildingScenario ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>
                  {buildingScenario
                    ? lang === "vi"
                      ? "Đang dựng lịch..."
                      : "Building..."
                    : lang === "vi"
                      ? "Tạo & Chạy luôn"
                      : "Build & Arm"}
                </span>
              </button>
            </div>

            {buildError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
                {buildError}
              </div>
            )}
            {buildBanner && (
              <div className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl font-medium">
                {buildBanner}
              </div>
            )}
          </div>

          {/* Scenarios List (Mobile-First Cards, 2-col on XL Desktop) */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {scenarios.map((scenario) => {
              const isExpanded = expandedId === scenario.id;
              const isRunning = runningScenarioId === scenario.id;
              const completedSteps = scenario.steps.filter((s) => s.status === "done").length;

              return (
                <div
                  key={scenario.id}
                  className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? "" : scenario.id)}
                        className="text-left flex-1 min-w-0"
                      >
                        <h3 className="text-base font-semibold text-slate-900 leading-snug">
                          {scenario.name}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span className="font-mono tabular-nums">{scenario.cadence}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {completedSteps}/{scenario.steps.length}{" "}
                            {lang === "vi" ? "bước xong" : "steps done"}
                          </span>
                        </div>
                      </button>

                      {/* Touch-sized Toggle Switch */}
                      <button
                        type="button"
                        onClick={() => onToggleScenario(scenario.id)}
                        className={`min-h-[44px] px-3.5 text-xs font-semibold rounded-xl border transition-colors shrink-0 ${
                          scenario.enabled
                            ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                            : "bg-slate-50 border-slate-200 text-slate-500"
                        }`}
                      >
                        {scenario.enabled
                          ? lang === "vi"
                            ? "Đang bật"
                            : "Armed"
                          : lang === "vi"
                            ? "Tạm tắt"
                            : "Paused"}
                      </button>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">{scenario.description}</p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {lang === "vi" ? "Chạy tiếp:" : "Next:"} {scenario.nextRunSlot} ·{" "}
                        {scenario.runsCompleted} {lang === "vi" ? "lượt" : "runs"}
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? "" : scenario.id)}
                          className="flex-1 sm:flex-none min-h-[44px] px-3.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
                        >
                          {isExpanded
                            ? lang === "vi"
                              ? "Thu gọn"
                              : "Hide steps"
                            : lang === "vi"
                              ? `Xem ${scenario.steps.length} bước`
                              : `View ${scenario.steps.length} steps`}
                        </button>
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => {
                            setExpandedId(scenario.id);
                            onRunScenarioNow(scenario.id);
                          }}
                          className="flex-1 sm:flex-none min-h-[44px] px-4 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] whitespace-nowrap"
                        >
                          {isRunning ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {isRunning
                              ? lang === "vi"
                                ? "Đang chạy..."
                                : "Running..."
                              : lang === "vi"
                                ? "Chạy ngay"
                                : "Run Now"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Step-by-Step Timeline */}
                  {isExpanded && (
                    <div className="border-t border-slate-200 bg-slate-50/70 divide-y divide-slate-200/70">
                      {scenario.steps.map((step) => (
                        <div
                          key={step.id}
                          className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-x-2 text-xs">
                              <span className="font-mono tabular-nums font-semibold text-blue-700">
                                {step.timeSlot}
                              </span>
                              <span className="font-semibold text-slate-900">
                                {step.actionTitle}
                              </span>
                            </div>
                            <div className="text-xs text-slate-600 leading-relaxed">
                              {step.detail}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {step.channel} · Anti-Ban +{step.delaySeconds}s
                            </div>
                          </div>
                          <div className="shrink-0 pt-0.5 text-xs font-medium">
                            {step.status === "done" ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <CheckCircle2 className="w-4 h-4" />
                                <span className="hidden sm:inline">
                                  {lang === "vi" ? "Xong" : "Done"}
                                </span>
                              </span>
                            ) : step.status === "running" ? (
                              <span className="inline-flex items-center gap-1 text-blue-700">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>{lang === "vi" ? "Đang chạy" : "Running"}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-slate-400">
                                <Clock className="w-4 h-4" />
                                <span className="hidden sm:inline">
                                  {lang === "vi" ? "Chờ giờ" : "Queued"}
                                </span>
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Standout Pro Features (Trend Radar + A/B Hook Auto-Winner + Smart Viral Rescue) */}
      {activeTab === "pro-lab" && (
        <div className="space-y-5">
          {/* 1. Trend-to-Auto-Post Radar */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-600" />
                <span>
                  {lang === "vi"
                    ? "01. Radar Bắt Trend & Tự Động Chuyển Hóa Thành Kịch Bản"
                    : "01. Live Trend-to-Scenario Auto Radar"}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "vi"
                  ? "Phát hiện chủ đề đang bùng nổ theo giờ — chạm 1 lần để AI tự dựng kịch bản 5 bước và tự lên lịch đăng ngay."
                  : "Spot rising topics and convert them into armed 5-step workflows in one tap."}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
              {trendRadar.map((item) => (
                <div
                  key={item.id}
                  className="p-4 border border-slate-200 rounded-2xl flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-blue-700 capitalize">
                        {item.platform}
                      </span>
                      <span className="font-mono tabular-nums text-emerald-700 font-medium">
                        {item.velocity}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                      {item.topic}
                    </h3>
                    <div className="text-xs text-slate-500">
                      {item.suggestedFormat} · {item.peakWindow}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={buildingScenario}
                    onClick={() => handleBuildAutoScenario(item.topic)}
                    className="w-full min-h-[44px] px-3.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      {lang === "vi"
                        ? "Bắt trend & Tự chạy kịch bản"
                        : "Auto-Build & Schedule"}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 2. A/B Hook Split-Tester & Auto-Winner */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                <Split className="w-4 h-4 text-blue-600" />
                <span>
                  {lang === "vi"
                    ? "02. A/B Testing Hook 3 Giây & Tự Chọn Bản Thắng"
                    : "02. 3-Second Hook A/B Split-Test & Auto-Winner"}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "vi"
                  ? "So sánh 2 góc mở đầu (Kể chuyện đời thường vs Đánh thẳng nỗi đau), dự đoán tỷ lệ giữ chân và tự đẩy bản thắng vào lịch đăng."
                  : "Compare two competing hooks, predict 3-second retention, and schedule the winning post automatically."}
              </p>
            </div>

            <form onSubmit={handleRunAbHook} className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <input
                type="text"
                value={abTopic}
                onChange={(e) => setAbTopic(e.target.value)}
                className="md:col-span-6 min-h-[44px] px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <select
                value={abPlatform}
                onChange={(e) => setAbPlatform(e.target.value as SocialPlatform)}
                className="md:col-span-3 min-h-[44px] px-3 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="facebook">Facebook Fanpage</option>
                <option value="tiktok">TikTok / Reels</option>
                <option value="instagram">Instagram</option>
              </select>
              <button
                type="submit"
                disabled={abLoading}
                className="md:col-span-3 min-h-[44px] px-4 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 active:scale-[0.98]"
              >
                {abLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{lang === "vi" ? "Chạy thử A/B Hook" : "Run A/B Test"}</span>
              </button>
            </form>

            {abError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
                {abError}
              </div>
            )}

            {abResult && (
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { key: "A", data: abResult.variantA },
                    { key: "B", data: abResult.variantB },
                  ].map((v) => {
                    const isWinner = abResult.winner.toUpperCase().includes(v.key);
                    return (
                      <div
                        key={v.key}
                        className={`p-4 rounded-2xl border space-y-2 ${
                          isWinner
                            ? "border-emerald-300 bg-emerald-50/40"
                            : "border-slate-200 bg-slate-50/40"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">
                            {lang === "vi" ? `Phương án ${v.key}` : `Variant ${v.key}`} ·{" "}
                            {v.data.angle}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-emerald-700">
                            {v.data.predictedRetentionPct}% giữ chân
                          </span>
                        </div>
                        <p className="text-sm text-slate-800 leading-relaxed">{v.data.hookText}</p>
                        {isWinner && (
                          <div className="text-xs font-semibold text-emerald-700">
                            {lang === "vi" ? "Bản thắng cuộc được đề xuất" : "Auto-selected winner"}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-900">
                      {lang === "vi" ? "Lý do thắng cuộc:" : "Why it wins:"} {abResult.reason}
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2">{abResult.winningFullPost}</p>
                  </div>
                  <button
                    type="button"
                    disabled={abScheduled}
                    onClick={handleScheduleWinnerHook}
                    className="min-h-[44px] px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 rounded-xl whitespace-nowrap shrink-0"
                  >
                    {abScheduled
                      ? lang === "vi"
                        ? "Đã đưa bản thắng vào lịch"
                        : "Winner Scheduled"
                      : lang === "vi"
                        ? "Đẩy bản thắng vào lịch đăng"
                        : "Auto-Schedule Winner"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3. Smart Viral Rescue & Anti-Footprint Staggered Relay */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-emerald-600" />
                  <span>
                    {lang === "vi"
                      ? "03. Tự Cứu Bài Tương Tác Thấp & Chống Trùng Dấu Vết"
                      : "03. Smart Viral Rescue & Anti-Footprint Relay"}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === "vi"
                    ? "Tự đổi góc mở đầu và lên lịch kéo chéo lệch pha 45 phút trên fanpage vệ tinh cho các bài chưa bùng nổ."
                    : "Re-hook underperforming posts and re-route across sister fanpages with organic 45-minute delays."}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <ShieldCheck className="w-4 h-4" />
                {lang === "vi" ? "An toàn thuật toán" : "Algorithm-safe"}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {posts.slice(0, 3).map((post) => {
                const rescued = Boolean(rescuedPostIds[post.id]);
                return (
                  <div
                    key={post.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {post.title}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {post.targetPage} ·{" "}
                        <span className="font-mono tabular-nums">
                          {post.estimatedReach.toLocaleString("vi-VN")} reach
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={rescued}
                      onClick={() => handleSmartRescue(post)}
                      className="min-h-[44px] px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-emerald-600 rounded-xl whitespace-nowrap shrink-0"
                    >
                      {rescued
                        ? lang === "vi"
                          ? "Đã lên lịch cứu bài 20:30"
                          : "Rescue Scheduled 20:30"
                        : lang === "vi"
                          ? "Tự cứu bài & Kéo chéo"
                          : "Trigger Viral Rescue"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. Real-Time Competitor Intelligence Radar (Google Search Grounding) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                <Radar className="w-4 h-4 text-blue-600" />
                <span>
                  {lang === "vi"
                    ? "04. Radar Soi Đối Thủ Thời Gian Thực & Tái Chế Viral"
                    : "04. Real-Time Competitor Intelligence & Viral Recycler"}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "vi"
                  ? "Kết hợp Google Search thời gian thực để phân tích công thức hook, khung giờ vàng và điểm yếu đối thủ — rồi viết lại bài vượt trội hơn."
                  : "Uses live Google Search grounding to uncover competitor hooks, gaps, and generate a stronger recycled post."}
              </p>
            </div>

            <form onSubmit={handleScanCompetitor} className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <input
                type="text"
                value={competitorQuery}
                onChange={(e) => setCompetitorQuery(e.target.value)}
                placeholder={
                  lang === "vi"
                    ? "Nhập tên đối thủ, thương hiệu hoặc ngách nội dung..."
                    : "Enter competitor name or niche..."
                }
                className="md:col-span-6 min-h-[44px] px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <select
                value={competitorPlatform}
                onChange={(e) => setCompetitorPlatform(e.target.value as SocialPlatform)}
                className="md:col-span-3 min-h-[44px] px-3 text-sm border border-slate-200 rounded-xl bg-white"
              >
                <option value="facebook">Facebook Fanpage</option>
                <option value="tiktok">TikTok / Reels</option>
                <option value="instagram">Instagram</option>
                <option value="youtube">YouTube Shorts</option>
              </select>
              <button
                type="submit"
                disabled={radarLoading}
                className="md:col-span-3 min-h-[44px] px-4 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2"
              >
                {radarLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radar className="w-4 h-4" />}
                <span>{lang === "vi" ? "Quét đối thủ Live" : "Scan Competitor"}</span>
              </button>
            </form>

            {radarError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
                {radarError}
              </div>
            )}

            {radarResult && (
              <div className="space-y-4 pt-3 border-t border-slate-100">
                <p className="text-sm text-slate-700 leading-relaxed">{radarResult.marketOverview}</p>

                {radarResult.viralPatterns?.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {radarResult.viralPatterns.slice(0, 3).map((pat, i) => (
                      <div key={i} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-blue-700">Hook #{i + 1}</span>
                          <span className="font-mono tabular-nums text-slate-500">{pat.goldenWindow}</span>
                        </div>
                        <div className="text-xs font-semibold text-slate-900">{pat.hookFormula}</div>
                        <p className="text-xs text-slate-600 leading-relaxed">{pat.whyItWorks}</p>
                      </div>
                    ))}
                  </div>
                )}

                {radarResult.competitorWeaknesses?.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200 space-y-1.5">
                    <div className="text-xs font-semibold text-amber-900">
                      {lang === "vi" ? "Khoảng trống đối thủ đang bỏ ngỏ:" : "Competitor Gaps to Exploit:"}
                    </div>
                    <ul className="text-xs text-amber-900/90 space-y-1 list-disc pl-4">
                      {radarResult.competitorWeaknesses.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {radarResult.recycledPost && (
                  <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-blue-700">
                          {lang === "vi" ? "Bài tái chế vượt trội hơn đối thủ" : "Superior Recycled Post"} ·{" "}
                          <span className="font-mono">{radarResult.recycledPost.recommendedTime}</span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {radarResult.recycledPost.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={radarScheduled}
                        onClick={handleScheduleRecycledCompetitorPost}
                        className="min-h-[44px] px-4 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-emerald-600 rounded-xl whitespace-nowrap shrink-0"
                      >
                        {radarScheduled
                          ? lang === "vi"
                            ? "Đã đẩy vào lịch đăng"
                            : "Scheduled"
                          : lang === "vi"
                            ? "Lên lịch bài tái chế"
                            : "Schedule Recycled Post"}
                      </button>
                    </div>
                    <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                      {radarResult.recycledPost.content}
                    </p>
                  </div>
                )}

                {radarResult.sources?.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-500">
                      {lang === "vi" ? "Nguồn tham khảo thời gian thực (Google Search):" : "Live Google Search Sources:"}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {radarResult.sources.map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-white border border-slate-200 hover:border-blue-300 rounded-lg"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="max-w-[200px] truncate">{src.title || src.uri}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 5. Multi-Persona 15-Minute Golden Window Seeding Pod */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 inline-flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-600" />
                  <span>
                    {lang === "vi"
                      ? "05. Biệt Đội Seeding Đa Nhân Cách 15 Phút Vàng"
                      : "05. Multi-Persona 15-Minute Golden Window Seeding Pod"}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === "vi"
                    ? "Điều phối 4 vai nhân vật tự nhiên (khách thật, người hỏi sâu, chủ kênh đáp lời, phản biện văn minh) ngay sau khi đăng bài để kích hoạt đề xuất."
                    : "Orchestrate 4 distinct natural personas in the first 15 minutes after publishing with randomized anti-spam delays."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <select
                value={seedingPostId}
                onChange={(e) => setSeedingPostId(e.target.value)}
                className="md:col-span-8 min-h-[44px] px-3 text-sm border border-slate-200 rounded-xl bg-slate-50 focus:bg-white"
              >
                {posts.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.targetPage}] {p.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={seedingLoading || posts.length === 0}
                onClick={handleGenerateSeedingPod}
                className="md:col-span-4 min-h-[44px] px-4 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2"
              >
                {seedingLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <MessageSquarePlus className="w-4 h-4" />
                )}
                <span>{lang === "vi" ? "Tạo kịch bản Seeding 15p" : "Generate 15m Seeding"}</span>
              </button>
            </div>

            {seedingError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
                {seedingError}
              </div>
            )}

            {seedingResult && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200">
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    <strong>{lang === "vi" ? "Mẹo thuật toán:" : "Algorithm Tip:"}</strong>{" "}
                    {seedingResult.algorithmTip}
                  </p>
                  <button
                    type="button"
                    disabled={seedingArmed}
                    onClick={handleArmSeedingPodScenario}
                    className="min-h-[44px] px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-emerald-600 rounded-xl whitespace-nowrap shrink-0"
                  >
                    {seedingArmed
                      ? lang === "vi"
                        ? "Đã nạp vào Auto-Pilot!"
                        : "Armed in Auto-Pilot!"
                      : lang === "vi"
                        ? "Kích hoạt Biệt đội Seeding"
                        : "Arm Seeding Pod"}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {seedingResult.comments.map((c, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900">
                          {c.displayName} · <span className="text-blue-700">{c.personaRole}</span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          +{c.minuteOffset}p (±{c.jitterSeconds}s)
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed">{c.commentText}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Live Execution Log */}
      {activeTab === "logs" && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              {lang === "vi" ? "Nhật ký chạy tự động theo thời gian thực" : "Real-Time Automation Execution Log"}
            </h2>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {executionLogs.length} {lang === "vi" ? "bước đã thực thi" : "executed"}
            </span>
          </div>
          {executionLogs.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {executionLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900">{log.stepTitle}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {log.scenarioName} · {log.channel} ·{" "}
                      <span className="text-emerald-700 font-medium">{log.outcome}</span>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                    {log.timestamp}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-slate-500">
              {lang === "vi"
                ? "Bấm 'Chạy ngay' ở bất kỳ kịch bản nào hoặc đợi đồng hồ đếm ngược để xem nhật ký thực thi."
                : "Tap 'Run Now' on any scenario or wait for the auto-pilot timer to see live logs."}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
