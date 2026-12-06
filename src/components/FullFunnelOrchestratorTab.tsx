import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Flame,
  HeartHandshake,
  Loader2,
  MessageSquareText,
  Play,
  Radar,
  Rocket,
  Sparkles,
  Target,
  UserPlus,
  Users,
  Wand2,
} from "lucide-react";
import type {
  AutomationScenario,
  ContactLead,
  FanpageAccount,
  Language,
  PersonaProfile,
  ScheduledPost,
} from "../types/app";
import { saveDailyAutoSnapshot } from "../utils/ceoReportsAndForecast";
import {
  buildMultiTouchCareQueue,
  extractLeadsFromComments,
  generateFullFunnelPlaybook,
  huntTargetLeads,
  loadDoneDripIds,
  markDripTaskDone,
  type CareStageId,
  type LeadSegmentId,
  type ScoredLeadCandidate,
} from "../utils/fullFunnelAutopilot";
import { loadOrders } from "../utils/orderLabelsPdf";
import { runDueRecurringSubscriptions } from "../utils/recurringSubscriptions";
import { runSmartWatchdogScan } from "../utils/smartAutomationEngine";
import { buildAutoGrowthPosts } from "../utils/socialGrowthEngine";

interface FullFunnelOrchestratorTabProps {
  lang: Language;
  fanpages: FanpageAccount[];
  posts: ScheduledPost[];
  contacts: ContactLead[];
  scenarios: AutomationScenario[];
  persona: PersonaProfile;
  ownerId: string;
  onAddScenarioWithPosts: (
    scenario: AutomationScenario,
    newPosts: Omit<ScheduledPost, "id" | "ownerId">[],
  ) => void;
  onScheduleSinglePost: (post: Omit<ScheduledPost, "id" | "ownerId">) => void;
  onImportContacts: (newContacts: ContactLead[]) => void;
  onUpdateContact?: (id: string, patch: Partial<ContactLead>) => void;
  onRunScenarioNow: (id: string) => void;
}

const SEGMENTS: { id: LeadSegmentId; vi: string; en: string }[] = [
  { id: "b2b_cafe", vi: "Chủ Quán Cà Phê (Sỉ B2B)", en: "B2B Café Owners" },
  { id: "office_corp", vi: "Văn Phòng & Công Ty", en: "Offices & Corporates" },
  { id: "gift_b2b", vi: "Quà Tặng Doanh Nghiệp", en: "Corporate Gifts" },
  { id: "barista_ctv", vi: "Barista / KOC / CTV 10%", en: "Barista Affiliates" },
];

const CITIES = [
  "Toàn quốc",
  "TP. Hồ Chí Minh",
  "Hà Nội",
  "Đà Nẵng",
  "Đà Lạt",
  "Bình Dương",
  "Cần Thơ",
];

const PLAYBOOK_PRESETS = [
  {
    label: "Bùng nổ sỉ chủ quán tháng này",
    goal: "Bùng nổ đơn sỉ chủ quán Espresso & Phin tháng này",
    segment: "b2b_cafe" as LeadSegmentId,
    city: "TP. Hồ Chí Minh",
  },
  {
    label: "Đẩy Hộp Quà Doanh Nghiệp VIP",
    goal: "Chốt 500 Hộp Quà ROAR Reserve cho doanh nghiệp cuối năm",
    segment: "gift_b2b" as LeadSegmentId,
    city: "Toàn quốc",
  },
  {
    label: "Giao định kỳ Văn phòng 14 ngày",
    goal: "Mở rộng gói cà phê văn phòng định kỳ 14 ngày/lần",
    segment: "office_corp" as LeadSegmentId,
    city: "Hà Nội",
  },
  {
    label: "Tuyển 20 CTV Barista hoa hồng 10%",
    goal: "Tuyển đội ngũ 20 CTV Barista & KOC gắn link ?ref=",
    segment: "barista_ctv" as LeadSegmentId,
    city: "Toàn quốc",
  },
];

interface OrchestrationStep {
  id: string;
  labelVi: string;
  labelEn: string;
  status: "idle" | "running" | "done";
  detail?: string;
}

export function FullFunnelOrchestratorTab({
  lang,
  fanpages,
  posts,
  contacts,
  scenarios,
  persona,
  ownerId,
  onAddScenarioWithPosts,
  onScheduleSinglePost,
  onImportContacts,
  onUpdateContact,
  onRunScenarioNow,
}: FullFunnelOrchestratorTabProps) {
  const brandName = persona.name || "ROAR COFFEE®";

  // 1. Playbook Builder State
  const [goalInput, setGoalInput] = useState(PLAYBOOK_PRESETS[0].goal);
  const [segment, setSegment] = useState<LeadSegmentId>("b2b_cafe");
  const [city, setCity] = useState("Toàn quốc");

  // 2. Lead Hunter & Comment Extractor State
  const [huntedLeads, setHuntedLeads] = useState<ScoredLeadCandidate[]>(() =>
    huntTargetLeads({
      segment: "b2b_cafe",
      cityFilter: "Toàn quốc",
      existingContacts: contacts,
      brandName,
      limit: 4,
    }),
  );
  const [commentInput, setCommentInput] = useState("");
  const [extractedLeads, setExtractedLeads] = useState<ScoredLeadCandidate[]>([]);

  // 3. Multi-Touch Care Drip State
  const [careFilter, setCareFilter] = useState<"all" | CareStageId>("all");
  const [doneDripIds, setDoneDripIds] = useState<string[]>(() => loadDoneDripIds());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // 4. Master 1-Click Run-All State
  const [runningAll, setRunningAll] = useState(false);
  const [steps, setSteps] = useState<OrchestrationStep[]>([
    {
      id: "hunt",
      labelVi: "1. Tự tìm kiếm & chấm điểm khách mục tiêu mới (0–100)",
      labelEn: "1. Hunt & score new target prospects",
      status: "idle",
    },
    {
      id: "playbook",
      labelVi: "2. Tự dựng kịch bản & xếp lịch bài đăng đa Fanpage",
      labelEn: "2. Generate playbook & fill multi-page schedule",
      status: "idle",
    },
    {
      id: "scenarios",
      labelVi: "3. Kích hoạt kéo view chéo & chạy kịch bản tự động",
      labelEn: "3. Trigger cross-view routing & active scenarios",
      status: "idle",
    },
    {
      id: "recurring",
      labelVi: "4. Sinh đơn định kỳ quán sỉ đến hạn (Recurring B2B)",
      labelEn: "4. Generate due recurring B2B orders",
      status: "idle",
    },
    {
      id: "care",
      labelVi: "5. Chạy làn chăm sóc đa chặng 1→3→14→30 ngày (Anti-Ban)",
      labelEn: "5. Advance multi-touch 1→3→14→30d care funnel",
      status: "idle",
    },
    {
      id: "snapshot",
      labelVi: "6. Quét Smart Watchdog 24/7 & lưu bản chụp Daily Snapshot",
      labelEn: "6. Run Watchdog 24/7 scan & save Daily Snapshot",
      status: "idle",
    },
  ]);
  const [banner, setBanner] = useState<string | null>(null);

  const careQueue = useMemo(
    () =>
      buildMultiTouchCareQueue({
        contacts,
        orders: loadOrders(),
        brandName,
        doneIds: doneDripIds,
      }),
    [contacts, brandName, doneDripIds],
  );

  const visibleCare = useMemo(
    () => (careFilter === "all" ? careQueue : careQueue.filter((t) => t.stage === careFilter)),
    [careQueue, careFilter],
  );

  const handleHuntNow = (nextSeg = segment, nextCity = city) => {
    const found = huntTargetLeads({
      segment: nextSeg,
      cityFilter: nextCity,
      existingContacts: contacts,
      brandName,
      limit: 5,
    });
    setHuntedLeads(found);
    setBanner(
      found.length > 0
        ? lang === "vi"
          ? `Đã quét được ${found.length} khách tiềm năng mới (điểm cao nhất ${found[0].score}/100) — bấm "Đẩy vào CRM" để bắt đầu chăm sóc!`
          : `Found ${found.length} fresh scored prospects!`
        : lang === "vi"
          ? "Toàn bộ danh sách mẫu ở phân khúc này đã có trong CRM của bạn — thử đổi phân khúc hoặc dán bình luận MXH bên phải!"
          : "All prospects in this segment are already in your CRM.",
    );
  };

  const handleImportScoredLeads = (list: ScoredLeadCandidate[], label: string) => {
    if (list.length === 0) return;
    const toImport: ContactLead[] = list.map((item) => ({
      id: item.id,
      ownerId,
      fullName: item.fullName,
      phone: item.phone,
      city: item.city,
      interest: item.interest,
      sourceGroup: item.sourceGroup,
      friendStatus: "discovered",
      lastInteractionSummary: `Lead Score ${item.score}/100 (${item.priority.toUpperCase()}) · Sẵn sàng gửi mẫu thử 500g.`,
    }));
    onImportContacts(toImport);
    setBanner(
      lang === "vi"
        ? `Đã nạp ${toImport.length} khách từ ${label} vào CRM & tự xếp vào Làn Chăm Sóc Ngày 1!`
        : `Imported ${toImport.length} leads from ${label} into CRM!`,
    );
  };

  const handleLoadSampleComments = () => {
    const sample = [
      "Anh Phong Quán Mộc: Shop báo giá sỉ 30kg/tháng Espresso giúp mình nhé 0908334512 ở Thủ Đức",
      "Chị Hoa HR: Mình cần đặt 80 hộp quà cà phê doanh nghiệp ở Quận 1, ib Zalo 0914556789",
      "Minh Khoa Barista: Cho mình đăng ký CTV giới thiệu hạt rang xưởng ở Đà Nẵng 0935882104",
      "Quán Góc Phố HN: Gửi mình mẫu thử 500g hạt pha máy với ạ 0982114567 Hà Nội",
    ].join("\n");
    setCommentInput(sample);
    setExtractedLeads(extractLeadsFromComments(sample, contacts, brandName));
  };

  const handleBuildFullPlaybook = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const bp = generateFullFunnelPlaybook({
      goalTitle: goalInput,
      segment,
      city,
      brandName,
      fanpages,
      existingContacts: contacts,
      ownerId,
      lang,
    });
    onAddScenarioWithPosts(bp.scenario, bp.posts);
    if (bp.targetLeads.length > 0) {
      onImportContacts(bp.targetLeads);
    }
    setBanner(lang === "vi" ? bp.summaryVi : bp.summaryEn);
  };

  const handleAdvanceCareDripBatch = () => {
    if (!onUpdateContact) return;
    let moved = 0;
    for (const c of contacts) {
      if (moved >= 5) break;
      if (c.friendStatus === "discovered") {
        onUpdateContact(c.id, {
          friendStatus: "requested",
          lastInteractionSummary:
            "Auto-Drip Ngày 1: Đã gửi kết bạn giãn cách Anti-Ban (+45s) & mời dùng mẫu thử 500g.",
        });
        moved += 1;
      } else if (c.friendStatus === "requested") {
        onUpdateContact(c.id, {
          friendStatus: "nurturing",
          lastInteractionSummary:
            "Auto-Drip Ngày 3: Đã kết bạn → Đẩy sang phễu gửi bảng giá sỉ & chăm sóc Zalo.",
        });
        moved += 1;
      }
    }
    setBanner(
      moved > 0
        ? lang === "vi"
          ? `Đã tự động đẩy ${moved} khách tiến thêm 1 chặng trong phễu chăm sóc (tuân thủ giãn cách Anti-Ban)!`
          : `Advanced ${moved} contacts to the next nurture stage!`
        : lang === "vi"
          ? "Tất cả khách mới đã được đưa vào diện chăm sóc — hãy quét thêm khách mới ở trên!"
          : "All leads are already in nurturing.",
    );
  };

  // MASTER 1-CLICK FULL-FUNNEL RUN ALL ORCHESTRATOR
  const handleRunAllOrchestration = async () => {
    if (runningAll) return;
    setRunningAll(true);
    setBanner(null);

    const setStepState = (
      id: string,
      status: OrchestrationStep["status"],
      detail?: string,
    ) => {
      setSteps((prev) =>
        prev.map((st) => (st.id === id ? { ...st, status, detail: detail ?? st.detail } : st)),
      );
    };
    const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

    setSteps((prev) => prev.map((st) => ({ ...st, status: "idle", detail: undefined })));

    // Phase 1: Lead Hunt & Scoring
    setStepState("hunt", "running");
    await pause(350);
    const freshLeads = huntTargetLeads({
      segment,
      cityFilter: city,
      existingContacts: contacts,
      brandName,
      limit: 3,
    });
    const importedContacts: ContactLead[] = freshLeads.map((item) => ({
      id: item.id,
      ownerId,
      fullName: item.fullName,
      phone: item.phone,
      city: item.city,
      interest: item.interest,
      sourceGroup: item.sourceGroup,
      friendStatus: "discovered",
      lastInteractionSummary: `Run-All Auto-Hunter (${item.score}/100): Sẵn sàng chào hỏi Ngày 1.`,
    }));
    if (importedContacts.length > 0) {
      onImportContacts(importedContacts);
    }
    setHuntedLeads(freshLeads);
    setStepState("hunt", "done", `+${importedContacts.length} khách mới`);

    // Phase 2: Playbook & Multi-Page Post Fill
    setStepState("playbook", "running");
    await pause(380);
    const autoPosts = buildAutoGrowthPosts({
      fanpages,
      existingPosts: posts,
      brandName,
      count: 3,
      autoCrossShare: true,
      lang,
    });
    autoPosts.forEach((p) => onScheduleSinglePost(p));
    setStepState("playbook", "done", `+${autoPosts.length} bài kéo chéo`);

    // Phase 3: Run First Enabled Scenario
    setStepState("scenarios", "running");
    await pause(360);
    const activeScenario = scenarios.find((s) => s.enabled);
    if (activeScenario) {
      onRunScenarioNow(activeScenario.id);
    }
    setStepState(
      "scenarios",
      "done",
      activeScenario ? `Đã kích hoạt "${activeScenario.name.slice(0, 26)}..."` : "Đã kiểm tra",
    );

    // Phase 4: Recurring B2B Orders
    setStepState("recurring", "running");
    await pause(320);
    const { generatedOrders } = runDueRecurringSubscriptions();
    setStepState("recurring", "done", `+${generatedOrders.length} đơn định kỳ`);

    // Phase 5: Advance Multi-Touch Drip Care
    setStepState("care", "running");
    await pause(340);
    let advancedLeads = 0;
    if (onUpdateContact) {
      for (const c of contacts.slice(0, 4)) {
        if (c.friendStatus === "discovered") {
          onUpdateContact(c.id, {
            friendStatus: "requested",
            lastInteractionSummary: "Run-All Auto-Care: Đã gửi lời mời kết bạn an toàn Anti-Ban.",
          });
          advancedLeads += 1;
        }
      }
    }
    setStepState(
      "care",
      "done",
      `${careQueue.length} việc chăm sóc · đẩy ${advancedLeads} khách`,
    );

    // Phase 6: Watchdog & Daily Auto-Snapshot
    setStepState("snapshot", "running");
    await pause(300);
    const alerts = runSmartWatchdogScan(fanpages, posts);
    saveDailyAutoSnapshot({ fanpages, posts, contacts, scenarios, persona });
    setStepState("snapshot", "done", `${alerts.length} cảnh báo · Đã lưu Snapshot`);

    setRunningAll(false);
    setBanner(
      lang === "vi"
        ? `HOÀN TẤT CHẠY TOÀN BỘ 6 PHA: +${importedContacts.length} khách mới · +${autoPosts.length} bài đa kênh · +${generatedOrders.length} đơn định kỳ · ${careQueue.length} tác vụ chăm sóc sẵn sàng & đã lưu bản chụp an toàn!`
        : `ALL 6 PHASES COMPLETE: +${importedContacts.length} leads, +${autoPosts.length} posts, +${generatedOrders.length} recurring orders & snapshot saved!`,
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. MASTER HERO: 1-CLICK FULL-FUNNEL RUN ALL ORCHESTRATOR */}
      <section className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400">
              <Rocket className="w-4 h-4" />
              <span>
                {lang === "vi"
                  ? "TRUNG TÂM TỰ ĐỘNG TOÀN TRÌNH (0Đ OFFLINE · KHÔNG CẦN GEMINI)"
                  : "FULL-FUNNEL 1-CLICK AUTOPILOT CENTER (100% FREE)"}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">
              {lang === "vi"
                ? "Tự Tìm Khách · Tự Chăm Sóc Đa Chặng · Tự Lên Kịch Bản & Chạy Toàn Bộ"
                : "Auto-Hunt Leads · Multi-Touch Care · Auto-Playbook & Run All"}
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              {lang === "vi"
                ? "Bấm 1 nút duy nhất để hệ thống tự quét khách tiềm năng, lấp lịch bài đăng đa Fanpage, kích hoạt kéo view chéo, sinh đơn định kỳ quán sỉ, đẩy làn chăm sóc 1→3→14→30 ngày và lưu bản chụp an toàn."
                : "Execute all 6 growth & operations phases in one tap — zero manual setup."}
            </p>
          </div>

          <button
            type="button"
            disabled={runningAll}
            onClick={() => void handleRunAllOrchestration()}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 rounded-xl shadow-lg whitespace-nowrap shrink-0 transition-transform active:scale-[0.98]"
          >
            {runningAll ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-slate-950" />
            )}
            <span>
              {runningAll
                ? lang === "vi"
                  ? "Đang chạy toàn bộ 6 pha..."
                  : "Running All 6 Phases..."
                : lang === "vi"
                  ? "CHẠY TOÀN BỘ NGAY (1 CHẠM)"
                  : "RUN ALL PHASES (1-CLICK)"}
            </span>
          </button>
        </div>

        {/* 6-Phase Live Progress Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {steps.map((st) => (
            <div
              key={st.id}
              className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 transition-colors ${
                st.status === "done"
                  ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-100"
                  : st.status === "running"
                    ? "bg-amber-400/15 border-amber-400/50 text-amber-100"
                    : "bg-white/5 border-white/10 text-slate-300"
              }`}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="font-semibold leading-snug">
                  {lang === "vi" ? st.labelVi : st.labelEn}
                </div>
                {st.detail && (
                  <div className="text-[11px] font-mono text-amber-300">{st.detail}</div>
                )}
              </div>
              <div className="shrink-0 mt-0.5">
                {st.status === "done" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : st.status === "running" ? (
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                ) : (
                  <span className="inline-block w-2 h-2 rounded-full bg-slate-500 mt-1" />
                )}
              </div>
            </div>
          ))}
        </div>

        {banner && (
          <div className="p-3.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs font-medium text-emerald-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{banner}</span>
          </div>
        )}
      </section>

      {/* 2. AUTO-PLAYBOOK GENERATOR (SCENARIO + 4 POSTS + TARGET LEADS) */}
      <form
        onSubmit={handleBuildFullPlaybook}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
              <Wand2 className="w-4 h-4 text-blue-600" />
              <span>
                {lang === "vi"
                  ? "Tự Lên Kịch Bản Toàn Trình (Sinh 1 Kịch Bản 5 Bước + 4 Bài Đăng + Khách Mục Tiêu)"
                  : "1-Click Full-Funnel Playbook Builder"}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === "vi"
                ? "Chọn nhanh mục tiêu mẫu hoặc gõ 1 dòng mục tiêu bất kỳ — hệ thống tự dựng trọn bộ kịch bản, bài viết gắn link ?order=1 và tệp khách mới."
                : "Pick a preset or enter any campaign goal to generate a scenario, 4 posts, and target leads."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {PLAYBOOK_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setGoalInput(p.goal);
                setSegment(p.segment);
                setCity(p.city);
              }}
              className="min-h-[34px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-blue-50 hover:text-blue-800 border border-slate-200 rounded-lg transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
            placeholder={lang === "vi" ? "Nhập mục tiêu chiến dịch..." : "Enter campaign goal..."}
            className="md:col-span-5 min-h-[42px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <select
            value={segment}
            onChange={(e) => setSegment(e.target.value as LeadSegmentId)}
            className="md:col-span-3 min-h-[42px] px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            {SEGMENTS.map((s) => (
              <option key={s.id} value={s.id}>
                {lang === "vi" ? s.vi : s.en}
              </option>
            ))}
          </select>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="md:col-span-2 min-h-[42px] px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
          >
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="md:col-span-2 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{lang === "vi" ? "Dựng Kịch Bản" : "Build Playbook"}</span>
          </button>
        </div>
      </form>

      {/* 3. DUAL LEAD DISCOVERY ENGINE: TARGET HUNTER + COMMENT/INBOX EXTRACTOR */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Target Segment & City Lead Hunter */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                <Target className="w-4 h-4 text-emerald-600" />
                <span>
                  {lang === "vi"
                    ? "Tự Tìm Kiếm & Chấm Điểm Khách Tiềm Năng (Lead Hunter)"
                    : "Automated Lead Hunter & Scorer"}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "vi"
                  ? "Lọc theo phân khúc & khu vực, tự loại trùng SĐT cũ và chấm điểm nóng 0–100."
                  : "Discover non-duplicate prospects by segment & city with 0–100 intent scoring."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleHuntNow(segment, city)}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Radar className="w-3.5 h-3.5 text-blue-600" />
                <span>{lang === "vi" ? "Quét lại tệp" : "Scan Segment"}</span>
              </button>
              <button
                type="button"
                disabled={huntedLeads.length === 0}
                onClick={() => handleImportScoredLeads(huntedLeads, "Lead Hunter")}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>
                  {lang === "vi"
                    ? `Lưu ${huntedLeads.length} khách vào CRM`
                    : `Save ${huntedLeads.length} to CRM`}
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {huntedLeads.map((lead) => {
              const digits = lead.phone.replace(/[^0-9]/g, "");
              return (
                <div
                  key={lead.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 text-[11px] font-mono font-bold rounded border ${
                          lead.priority === "hot"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {lead.score}/100 {lead.priority === "hot" ? "HOT" : "WARM"}
                      </span>
                      <span className="text-xs font-bold text-slate-900">{lead.fullName}</span>
                      <span className="text-[11px] font-mono text-slate-600">{lead.phone}</span>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">{lead.city}</span>
                  </div>
                  <div className="text-xs text-slate-700">{lead.interest}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="truncate">{lead.sourceGroup}</span>
                    <a
                      href={`https://zalo.me/${digits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        void navigator.clipboard?.writeText(lead.suggestedFirstMessage);
                        setCopiedId(lead.id);
                        window.setTimeout(() => setCopiedId(null), 2200);
                      }}
                      className="min-h-[30px] inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md whitespace-nowrap"
                    >
                      <Copy className="w-3 h-3" />
                      <span>
                        {copiedId === lead.id ? "Đã chép · Mở Zalo!" : "Chép chào & Mở Zalo"}
                      </span>
                    </a>
                  </div>
                </div>
              );
            })}
            {huntedLeads.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
                {lang === "vi"
                  ? "Khách trong phân khúc này đã được đưa hết vào CRM. Hãy đổi phân khúc ở trên và bấm Quét lại tệp!"
                  : "All leads in this segment are already saved in CRM."}
              </div>
            )}
          </div>
        </section>

        {/* Right: Comment / Inbox Hot Lead Extractor */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                <MessageSquareText className="w-4 h-4 text-indigo-600" />
                <span>
                  {lang === "vi"
                    ? "Bóc Tách Khách Nóng Từ Bình Luận MXH"
                    : "Social Comment Hot-Lead Extractor"}
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === "vi"
                  ? "Dán bình luận Facebook/TikTok/Zalo → tự lọc SĐT, khu vực & đẩy thẳng CRM."
                  : "Paste social comments to auto-extract phones, intent & push to CRM."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLoadSampleComments}
              className="min-h-[32px] px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg whitespace-nowrap shrink-0"
            >
              {lang === "vi" ? "Nạp mẫu" : "Sample"}
            </button>
          </div>

          <textarea
            rows={4}
            value={commentInput}
            onChange={(e) => {
              setCommentInput(e.target.value);
              setExtractedLeads(extractLeadsFromComments(e.target.value, contacts, brandName));
            }}
            placeholder={
              lang === "vi"
                ? "Dán bình luận hỏi giá/SĐT vào đây (mỗi dòng 1 bình luận)..."
                : "Paste Facebook/TikTok comments here..."
            }
            className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />

          {extractedLeads.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Bóc tách được <strong>{extractedLeads.length}</strong> khách nóng:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    handleImportScoredLeads(extractedLeads, "Bình luận MXH");
                    setCommentInput("");
                    setExtractedLeads([]);
                  }}
                  className="min-h-[32px] inline-flex items-center gap-1 px-3 py-1 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Đẩy hết vào CRM</span>
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {extractedLeads.map((ex) => (
                  <div
                    key={ex.id}
                    className="p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-200 text-[11px] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {ex.fullName} · <span className="font-mono text-indigo-800">{ex.phone}</span>
                      </div>
                      <div className="text-slate-600 truncate">{ex.interest}</div>
                    </div>
                    <span className="font-mono font-bold text-red-700 shrink-0">{ex.score}đ</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 4. AUTONOMOUS MULTI-TOUCH CARE DRIP (DAY 1 -> DAY 3 -> DAY 14 -> DAY 30+ WIN-BACK) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-rose-600" />
              <span>
                {lang === "vi"
                  ? `Phễu Chăm Sóc Tự Động Đa Chặng 1→3→14→30 Ngày (${visibleCare.length} khách cần chăm)`
                  : `Multi-Touch Care Drip 1→3→14→30d (${visibleCare.length} queued)`}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === "vi"
                ? "Tự soạn sẵn lời nhắn cá nhân hóa theo từng chặng (chào mới, hỏi gu, nhắc tái đặt & kéo khách ngủ quên Win-Back)."
                : "Personalized messages for Day-1 Welcome, Day-3 Taste, Day-14 Reorder & Day-30 Win-Back."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onUpdateContact && (
              <button
                type="button"
                onClick={handleAdvanceCareDripBatch}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5 text-amber-400" />
                <span>{lang === "vi" ? "Tự đẩy phễu Anti-Ban (5 khách)" : "Auto-Advance Funnel (5)"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Stage Filter Strip */}
        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
          {(
            [
              { id: "all", vi: `Tất cả (${careQueue.length})`, en: `All (${careQueue.length})` },
              { id: "day1_welcome", vi: "Ngày 1 · Chào & Mẫu thử", en: "Day 1 · Welcome" },
              { id: "day3_taste", vi: "Ngày 3 · Hỏi gu & 5 sao", en: "Day 3 · Taste" },
              { id: "day14_reorder", vi: "Ngày 14 · Nhắc tái đặt", en: "Day 14 · Reorder" },
              { id: "day30_winback", vi: "Ngày 30+ · Kéo khách cũ", en: "Day 30+ · Win-Back" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCareFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                careFilter === tab.id ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
              }`}
            >
              {lang === "vi" ? tab.vi : tab.en}
            </button>
          ))}
        </div>

        {visibleCare.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {visibleCare.slice(0, 8).map((task) => {
              const digits = task.phone.replace(/[^0-9]/g, "");
              const zaloHref = digits.length >= 9 ? `https://zalo.me/${digits}` : "https://zalo.me/";
              const badge =
                task.stage === "day1_welcome"
                  ? { label: "Ngày 1 · Chào mới", cls: "bg-blue-50 text-blue-800 border-blue-200" }
                  : task.stage === "day3_taste"
                    ? { label: "Ngày 3 · Hỏi gu", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" }
                    : task.stage === "day14_reorder"
                      ? { label: "Ngày 14 · Tái đặt", cls: "bg-amber-50 text-amber-800 border-amber-200" }
                      : { label: "Ngày 30+ · Win-Back", cls: "bg-rose-50 text-rose-800 border-rose-200" };

              return (
                <div
                  key={task.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{task.customerName}</span>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500">{task.phone}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <Flame className="w-3 h-3 text-amber-500 shrink-0" />
                      <span className="truncate">{task.reason}</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed bg-white border border-slate-200/80 rounded-lg p-2.5">
                      {task.message}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <a
                      href={zaloHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        void navigator.clipboard?.writeText(task.message);
                        setCopiedId(task.id);
                        window.setTimeout(() => setCopiedId(null), 2200);
                      }}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>
                        {copiedId === task.id ? "Đã chép · Mở Zalo!" : "Chép tin & Mở Zalo"}
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setDoneDripIds(markDripTaskDone(task.id));
                        if (task.contactId && onUpdateContact) {
                          onUpdateContact(task.contactId, {
                            friendStatus: "nurturing",
                            lastInteractionSummary: `Đã chăm sóc chặng ${badge.label} qua Zalo.`,
                          });
                        }
                      }}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Đã chăm</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Đã chăm sóc hoàn tất toàn bộ khách hàng trong làn này!</span>
          </div>
        )}
      </section>
    </div>
  );
}
