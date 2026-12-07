import React, { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  Video,
  Webhook,
  Zap,
} from "lucide-react";
import type { FanpageAccount, Language } from "../types/app";
import {
  buildFanpageFromConnection,
  buildMakeN8nPayloadTemplate,
  deleteSocialConnection,
  exportConnectionsConfigJson,
  loadSocialConnections,
  mapConnectionToFanpagePlatform,
  parseConnectionsConfigJson,
  resetDefaultSocialConnections,
  saveSocialConnections,
  SOCIAL_PLATFORM_META,
  testSocialConnection,
  upsertSocialConnection,
  type ChannelRole,
  type ConnectionMode,
  type SocialChannelConnection,
  type SocialConnectionPlatform,
} from "../utils/socialConnectionsStore";
import { getAutoPublishConfig, saveAutoPublishConfig } from "../utils/publishBridge";
import { apiFetch } from "../utils/localApiRouter";

interface SocialConnectionsViewProps {
  lang: Language;
  fanpages: FanpageAccount[];
  onAddFanpage: (page: Omit<FanpageAccount, "id" | "ownerId">) => void;
  onJumpScheduler?: () => void;
}

const PLATFORM_ORDER: SocialConnectionPlatform[] = [
  "facebook",
  "group",
  "tiktok",
  "instagram",
  "youtube",
  "threads",
  "zalo",
  "website",
];

function getPlatformIcon(platform: SocialConnectionPlatform) {
  switch (platform) {
    case "tiktok":
    case "youtube":
      return Video;
    case "zalo":
      return MessageCircle;
    case "website":
      return Globe;
    case "group":
      return Share2;
    case "threads":
      return Radio;
    default:
      return Link2;
  }
}

export function SocialConnectionsView({
  lang,
  fanpages,
  onAddFanpage,
  onJumpScheduler,
}: SocialConnectionsViewProps) {
  const [connections, setConnections] = useState<SocialChannelConnection[]>(() =>
    loadSocialConnections(),
  );
  const [platformFilter, setPlatformFilter] = useState<"all" | SocialConnectionPlatform>("all");
  const [selectedId, setSelectedId] = useState<string>(() => loadSocialConnections()[0]?.id || "");
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testingAll, setTestingAll] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "warn"; text: string } | null>(null);
  const [copiedPayload, setCopiedPayload] = useState(false);
  const [showPayload, setShowPayload] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [checkingVercel, setCheckingVercel] = useState(false);
  const [vercelHealth, setVercelHealth] = useState<{
    runtime: string;
    region: string;
    cronReady: boolean;
    webhookProxyReady: boolean;
    hasGeminiKey: boolean;
    checkedAt: string;
  } | null>(null);
  const [copiedPortalKey, setCopiedPortalKey] = useState<string | null>(null);

  const handleCheckVercelReadiness = async () => {
    setCheckingVercel(true);
    try {
      const res = await apiFetch("/api/health");
      const data = (await res.json()) as {
        runtime?: string;
        region?: string;
        cronReady?: boolean;
        webhookProxyReady?: boolean;
        hasGeminiKey?: boolean;
      };
      setVercelHealth({
        runtime: data.runtime || "static-browser",
        region: data.region || "edge",
        cronReady: Boolean(data.cronReady),
        webhookProxyReady: Boolean(data.webhookProxyReady),
        hasGeminiKey: Boolean(data.hasGeminiKey),
        checkedAt: new Date().toLocaleTimeString("vi-VN"),
      });
    } catch {
      setVercelHealth({
        runtime: "static-browser",
        region: "client",
        cronReady: true,
        webhookProxyReady: false,
        hasGeminiKey: false,
        checkedAt: new Date().toLocaleTimeString("vi-VN"),
      });
    } finally {
      setCheckingVercel(false);
    }
  };

  const handleCopyPortalLink = async (key: string, query: string) => {
    try {
      const fullUrl = `${window.location.origin}/${query}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedPortalKey(key);
      window.setTimeout(() => setCopiedPortalKey(null), 1600);
    } catch {
      // ignore
    }
  };

  // Global Website & Fallback Webhook sync
  const initialGlobalCfg = getAutoPublishConfig();
  const [globalWebsiteUrl, setGlobalWebsiteUrl] = useState(initialGlobalCfg.defaultWebsiteUrl);
  const [globalWebhookUrl, setGlobalWebhookUrl] = useState(initialGlobalCfg.webhookUrl);
  const [globalAutoDispatch, setGlobalAutoDispatch] = useState(initialGlobalCfg.autoDispatchWebhook);

  // New channel quick-add state
  const [newPlatform, setNewPlatform] = useState<SocialConnectionPlatform>("facebook");
  const [newName, setNewName] = useState("");
  const [newHandle, setNewHandle] = useState("");
  const [newUrl, setNewUrl] = useState("");

  // Active editing draft for selected channel
  const selectedChannel = useMemo(
    () => connections.find((c) => c.id === selectedId) || connections[0] || null,
    [connections, selectedId],
  );

  const [draft, setDraft] = useState<SocialChannelConnection | null>(() => selectedChannel);
  const [goldenHoursInput, setGoldenHoursInput] = useState(
    () => selectedChannel?.goldenHours.join(", ") || "08:30, 19:30",
  );

  const selectChannelForEdit = (conn: SocialChannelConnection) => {
    setSelectedId(conn.id);
    setDraft({ ...conn });
    setGoldenHoursInput(conn.goldenHours.join(", "));
    setShowPayload(false);
    setCopiedPayload(false);
  };

  const showNotice = (text: string, type: "ok" | "warn" = "ok") => {
    setBanner({ type, text });
    window.setTimeout(() => setBanner(null), 4200);
  };

  const filteredConnections = useMemo(
    () =>
      platformFilter === "all"
        ? connections
        : connections.filter((c) => c.platform === platformFilter),
    [connections, platformFilter],
  );

  const stats = useMemo(() => {
    const connected = connections.filter((c) => c.status === "connected").length;
    const autoPub = connections.filter((c) => c.autoPublish).length;
    const crossShare = connections.filter((c) => c.crossShareEnabled).length;
    const withWebhook = connections.filter((c) => c.webhookUrl.trim().length > 0).length;
    return { total: connections.length, connected, autoPub, crossShare, withWebhook };
  }, [connections]);

  const isSyncedInScheduler = (conn: SocialChannelConnection) =>
    fanpages.some(
      (f) => f.name.trim().toLowerCase() === conn.name.trim().toLowerCase(),
    );

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const parsedHours = goldenHoursInput
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{1,2}:\d{2}$/.test(s))
      .slice(0, 6);

    const updated: SocialChannelConnection = {
      ...draft,
      name: draft.name.trim() || "Kênh MXH mới",
      handle: draft.handle.trim(),
      profileUrl: draft.profileUrl.trim(),
      externalId: draft.externalId.trim(),
      webhookUrl: draft.webhookUrl.trim(),
      goldenHours: parsedHours.length > 0 ? parsedHours : ["08:30", "19:30"],
      defaultHashtags: draft.defaultHashtags.trim(),
      defaultFooter: draft.defaultFooter.trim(),
    };

    const next = upsertSocialConnection(updated);
    setConnections(next);
    setDraft(updated);
    showNotice(
      lang === "vi"
        ? `Đã lưu cấu hình kết nối cho "${updated.name}".`
        : `Saved connection settings for "${updated.name}".`,
    );
  };

  const handleQuickToggle = (
    conn: SocialChannelConnection,
    field: "autoPublish" | "crossShareEnabled" | "autoAppendUtm",
  ) => {
    const updated: SocialChannelConnection = { ...conn, [field]: !conn[field] };
    const next = upsertSocialConnection(updated);
    setConnections(next);
    if (draft?.id === conn.id) {
      setDraft(updated);
    }
  };

  const handleTestSingle = async (conn: SocialChannelConnection) => {
    setTestingId(conn.id);
    try {
      const target = draft?.id === conn.id ? draft : conn;
      const result = await testSocialConnection(target);
      const updated: SocialChannelConnection = {
        ...target,
        status: result.status,
        lastTestedAt: result.testedAt,
        lastTestNote: result.note,
        lastLatencyMs: result.latencyMs,
      };
      const next = upsertSocialConnection(updated);
      setConnections(next);
      if (draft?.id === updated.id) {
        setDraft(updated);
      }
      showNotice(
        `[${updated.name}] ${result.note}`,
        result.status === "error" ? "warn" : "ok",
      );
    } finally {
      setTestingId(null);
    }
  };

  const handleTestAll = async () => {
    setTestingAll(true);
    try {
      let current = [...connections];
      let okCount = 0;
      for (let i = 0; i < current.length; i += 1) {
        const res = await testSocialConnection(current[i]);
        current[i] = {
          ...current[i],
          status: res.status,
          lastTestedAt: res.testedAt,
          lastTestNote: res.note,
          lastLatencyMs: res.latencyMs,
        };
        if (res.status === "connected") okCount += 1;
      }
      saveSocialConnections(current);
      setConnections(current);
      const refreshedSelected = current.find((c) => c.id === selectedId);
      if (refreshedSelected) setDraft(refreshedSelected);
      showNotice(
        lang === "vi"
          ? `Đã kiểm tra ${current.length} kênh: ${okCount}/${current.length} kênh sẵn sàng hoạt động.`
          : `Checked ${current.length} channels: ${okCount}/${current.length} ready.`,
      );
    } finally {
      setTestingAll(false);
    }
  };

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const meta = SOCIAL_PLATFORM_META[newPlatform];
    const created: SocialChannelConnection = {
      id: `conn-${newPlatform}-${Date.now()}`,
      platform: newPlatform,
      name: newName.trim(),
      handle: newHandle.trim() || `@${newName.trim().toLowerCase().replace(/\s+/g, "")}`,
      profileUrl: newUrl.trim() || meta.urlPlaceholder,
      externalId: "",
      role: "satellite",
      connectionMode: newPlatform === "facebook" || newPlatform === "instagram" || newPlatform === "zalo" ? "webhook" : "manual_deeplink",
      webhookUrl: "",
      autoPublish: false,
      crossShareEnabled: true,
      autoAppendUtm: true,
      goldenHours: ["08:30", "19:30"],
      defaultHashtags: "#RoarCoffee #CaPheRangMoc",
      defaultFooter: "",
      status: "standby",
      lastTestNote: "Kênh mới tạo — hãy cấu hình URL/Webhook và bấm Kiểm thử.",
    };
    const next = upsertSocialConnection(created);
    setConnections(next);
    selectChannelForEdit(created);
    setNewName("");
    setNewHandle("");
    setNewUrl("");
    setShowAddForm(false);
    showNotice(
      lang === "vi"
        ? `Đã thêm kết nối "${created.name}" (${meta.labelVi}).`
        : `Added "${created.name}" (${meta.labelEn}).`,
    );
  };

  const handleDeleteChannel = (conn: SocialChannelConnection) => {
    const next = deleteSocialConnection(conn.id);
    setConnections(next);
    if (selectedId === conn.id) {
      const fallback = next[0] || null;
      setSelectedId(fallback?.id || "");
      setDraft(fallback);
      setGoldenHoursInput(fallback?.goldenHours.join(", ") || "08:30, 19:30");
    }
    showNotice(
      lang === "vi" ? `Đã gỡ kênh "${conn.name}".` : `Removed "${conn.name}".`,
      "warn",
    );
  };

  const handleSyncToScheduler = (conn: SocialChannelConnection) => {
    const mapped = buildFanpageFromConnection(conn);
    if (!mapped) return;
    if (isSyncedInScheduler(conn)) {
      showNotice(
        lang === "vi"
          ? `Kênh "${conn.name}" đã có trong danh sách Lịch đăng & Fanpage.`
          : `"${conn.name}" is already synced with Scheduler.`,
      );
      return;
    }
    onAddFanpage(mapped);
    showNotice(
      lang === "vi"
        ? `Đã đồng bộ "${conn.name}" sang Lịch đăng & Kịch bản tự động!`
        : `Synced "${conn.name}" into Scheduler & Automation!`,
    );
  };

  const handleSaveGlobalHub = (e: React.FormEvent) => {
    e.preventDefault();
    saveAutoPublishConfig({
      webhookUrl: globalWebhookUrl.trim(),
      autoDispatchWebhook: globalAutoDispatch,
      defaultWebsiteUrl: globalWebsiteUrl.trim() || "https://www.roarcoffee.vn",
    });
    showNotice(
      lang === "vi"
        ? "Đã lưu Website gốc & Webhook dự phòng toàn hệ thống."
        : "Saved global Website URL & fallback Webhook settings.",
    );
  };

  const handleExportJson = () => {
    const content = exportConnectionsConfigJson(connections);
    const blob = new Blob([content], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `socialflow-connections-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice(
      lang === "vi"
        ? `Đã xuất file cấu hình ${connections.length} trang mạng (.json).`
        : `Exported ${connections.length} channel connections (.json).`,
    );
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = parseConnectionsConfigJson(raw);
      if (!parsed) {
        showNotice(
          lang === "vi"
            ? "File JSON không đúng định dạng cấu hình kết nối SocialFlow."
            : "Invalid SocialFlow connections JSON file.",
          "warn",
        );
        return;
      }
      saveSocialConnections(parsed);
      setConnections(parsed);
      selectChannelForEdit(parsed[0]);
      showNotice(
        lang === "vi"
          ? `Đã nhập thành công ${parsed.length} cấu hình kết nối mạng xã hội!`
          : `Imported ${parsed.length} social network connections!`,
      );
    } finally {
      e.target.value = "";
    }
  };

  const handleCopyPayload = async () => {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(buildMakeN8nPayloadTemplate(draft));
      setCopiedPayload(true);
      window.setTimeout(() => setCopiedPayload(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Top Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {lang === "vi"
              ? "Trung Tâm Kết Nối Các Trang Mạng Xã Hội"
              : "Social Network Connections Hub"}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {lang === "vi"
              ? "Cấu hình tập trung Facebook, Group, TikTok, Instagram, YouTube, Threads, Zalo OA & Webhook Make/n8n — tự đồng bộ vào Lịch đăng & Kịch bản 1-chạm."
              : "Centralized setup for Facebook, Groups, TikTok, Instagram, YouTube, Threads, Zalo OA & Make/n8n Webhooks."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{lang === "vi" ? "Thêm trang mạng" : "Add Channel"}</span>
          </button>
          <button
            type="button"
            disabled={testingAll}
            onClick={() => void handleTestAll()}
            className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            {testingAll ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            ) : (
              <RefreshCw className="w-4 h-4 text-blue-600" />
            )}
            <span>{lang === "vi" ? "Kiểm tra tất cả" : "Ping All"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[40px] px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{lang === "vi" ? "Xuất JSON" : "Export"}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{lang === "vi" ? "Nhập JSON" : "Import"}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportJson(e)}
            className="hidden"
          />
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
            banner.type === "warn"
              ? "bg-amber-50 border-amber-200 text-amber-900"
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {banner.type === "warn" ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            {banner.text}
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="underline text-[11px] shrink-0"
          >
            {lang === "vi" ? "Đóng" : "Dismiss"}
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === "vi" ? "Trang mạng sẵn sàng" : "Ready Channels"}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
              {stats.connected}/{stats.total}
            </span>
            <span className="text-xs font-medium text-emerald-700 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              {lang === "vi" ? "Đa nền tảng" : "Multi-channel"}
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === "vi" ? "Bật tự động đẩy bài" : "Auto-Publish Active"}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
              {stats.autoPub}
            </span>
            <span className="text-xs text-slate-500">
              {stats.withWebhook} Webhook HTTPS
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === "vi" ? "Kênh kéo view chéo" : "Cross-Share Nodes"}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
              {stats.crossShare}
            </span>
            <span className="text-xs text-blue-700 font-medium">
              {lang === "vi" ? "Vệ tinh" : "Satellites"}
            </span>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {lang === "vi" ? "Đồng bộ Lịch đăng" : "Synced to Scheduler"}
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
              {fanpages.length}
            </span>
            {onJumpScheduler && (
              <button
                type="button"
                onClick={onJumpScheduler}
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                {lang === "vi" ? "Mở Lịch đăng →" : "Open Scheduler →"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Add New Channel Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleCreateChannel}
          className="bg-white border border-blue-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              {lang === "vi" ? "Thêm Trang Mạng / Kênh Kết Nối Mới" : "Add New Social Network Channel"}
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              {lang === "vi" ? "Đóng" : "Cancel"}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {lang === "vi" ? "Nền tảng" : "Platform"}
              </label>
              <select
                value={newPlatform}
                onChange={(e) => setNewPlatform(e.target.value as SocialConnectionPlatform)}
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
              >
                {PLATFORM_ORDER.map((pid) => (
                  <option key={pid} value={pid}>
                    {lang === "vi"
                      ? SOCIAL_PLATFORM_META[pid].labelVi
                      : SOCIAL_PLATFORM_META[pid].labelEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {lang === "vi" ? "Tên trang / kênh *" : "Channel Name *"}
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="VD: ROAR COFFEE® Chi Nhánh Hà Nội"
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Handle / SĐT Zalo
              </label>
              <input
                type="text"
                value={newHandle}
                onChange={(e) => setNewHandle(e.target.value)}
                placeholder="@roarcoffee.hanoi"
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {lang === "vi" ? "Đường dẫn trang (URL)" : "Profile URL"}
              </label>
              <input
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder={SOCIAL_PLATFORM_META[newPlatform].urlPlaceholder}
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              {lang === "vi" ? "Hủy" : "Cancel"}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{lang === "vi" ? "Tạo & mở cấu hình" : "Create & Configure"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Platform Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setPlatformFilter("all")}
          className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap border transition-colors ${
            platformFilter === "all"
              ? "bg-slate-900 text-white border-slate-900"
              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
          }`}
        >
          {lang === "vi" ? `Tất cả (${connections.length})` : `All (${connections.length})`}
        </button>
        {PLATFORM_ORDER.map((pid) => {
          const count = connections.filter((c) => c.platform === pid).length;
          return (
            <button
              key={pid}
              type="button"
              onClick={() => setPlatformFilter(pid)}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl whitespace-nowrap border transition-colors ${
                platformFilter === pid
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {SOCIAL_PLATFORM_META[pid].shortLabel} ({count})
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace: Left = Channel List Cards, Right = Active Channel Configurator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Column: Channel Directory */}
        <div className="xl:col-span-7 space-y-3">
          {filteredConnections.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">
                {lang === "vi"
                  ? "Chưa có trang nào thuộc nền tảng này."
                  : "No channels configured for this platform yet."}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (platformFilter !== "all") setNewPlatform(platformFilter);
                  setShowAddForm(true);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === "vi" ? "Thêm kênh ngay" : "Add Channel"}</span>
              </button>
            </div>
          ) : (
            filteredConnections.map((conn) => {
              const meta = SOCIAL_PLATFORM_META[conn.platform];
              const Icon = getPlatformIcon(conn.platform);
              const isSelected = draft?.id === conn.id;
              const canSyncScheduler = mapConnectionToFanpagePlatform(conn.platform) !== null;
              const synced = canSyncScheduler && isSyncedInScheduler(conn);

              return (
                <div
                  key={conn.id}
                  onClick={() => selectChannelForEdit(conn)}
                  className={`bg-white rounded-2xl border p-4 transition-all cursor-pointer ${
                    isSelected
                      ? "border-blue-600 ring-1 ring-blue-600/20"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${meta.accentBg} ${meta.accentText} ${meta.accentBorder}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {conn.name}
                          </h3>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                              conn.status === "connected"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : conn.status === "error"
                                  ? "bg-red-50 text-red-700 border-red-200"
                                  : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {conn.status === "connected"
                              ? lang === "vi"
                                ? "Đã kết nối"
                                : "Connected"
                              : conn.status === "error"
                                ? lang === "vi"
                                  ? "Cần kiểm tra"
                                  : "Error"
                                : lang === "vi"
                                  ? "Chờ gắn Webhook"
                                  : "Standby"}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                          <span className="font-medium text-slate-700">{meta.shortLabel}</span>
                          <span>·</span>
                          <span className="font-mono text-[11px]">{conn.handle || "Chưa có handle"}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                            <Clock className="w-3 h-3" />
                            {conn.goldenHours.join(", ")}
                          </span>
                        </div>
                        {conn.lastTestNote && (
                          <p className="mt-1.5 text-[11px] text-slate-500 line-clamp-1">
                            {conn.lastTestedAt ? `[${conn.lastTestedAt}] ` : ""}
                            {conn.lastTestNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-1.5 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={testingId === conn.id}
                        onClick={() => void handleTestSingle(conn)}
                        className="min-h-[34px] px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1"
                      >
                        {testingId === conn.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Zap className="w-3.5 h-3.5 text-blue-600" />
                        )}
                        <span>{lang === "vi" ? "Ping" : "Test"}</span>
                      </button>
                      {conn.profileUrl && (
                        <a
                          href={conn.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{lang === "vi" ? "Mở trang" : "Open"}</span>
                        </a>
                      )}
                      {canSyncScheduler && (
                        <button
                          type="button"
                          onClick={() => handleSyncToScheduler(conn)}
                          className={`min-h-[34px] px-2.5 py-1 text-xs font-medium rounded-lg inline-flex items-center gap-1 ${
                            synced
                              ? "text-emerald-700 bg-emerald-50"
                              : "text-slate-700 bg-white border border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {synced ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          <span>
                            {synced
                              ? lang === "vi"
                                ? "Trong Lịch"
                                : "Synced"
                              : lang === "vi"
                                ? "Đưa vào Lịch"
                                : "Add to Schedule"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Quick Inline Switches */}
                  <div
                    className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600">
                        <input
                          type="checkbox"
                          checked={conn.autoPublish}
                          onChange={() => handleQuickToggle(conn, "autoPublish")}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                        <span>{lang === "vi" ? "Tự đẩy bài" : "Auto-publish"}</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600">
                        <input
                          type="checkbox"
                          checked={conn.crossShareEnabled}
                          onChange={() => handleQuickToggle(conn, "crossShareEnabled")}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                        <span>{lang === "vi" ? "Kéo view chéo" : "Cross-share"}</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600">
                        <input
                          type="checkbox"
                          checked={conn.autoAppendUtm}
                          onChange={() => handleQuickToggle(conn, "autoAppendUtm")}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                        <span>{lang === "vi" ? "Tự gắn UTM" : "Auto UTM"}</span>
                      </label>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500">
                      {conn.connectionMode === "webhook"
                        ? conn.webhookUrl
                          ? "HTTPS Webhook Ready"
                          : "Webhook (chưa dán link)"
                        : conn.connectionMode === "server_proxy"
                          ? "Server Proxy"
                          : "1-Chạm Studio"}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right Column: Detailed Configurator for Selected Channel */}
        <div className="xl:col-span-5 space-y-4">
          {draft ? (
            <form
              onSubmit={handleSaveDraft}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-xs font-semibold text-blue-600 inline-flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>
                      {lang === "vi"
                        ? SOCIAL_PLATFORM_META[draft.platform].labelVi
                        : SOCIAL_PLATFORM_META[draft.platform].labelEn}
                    </span>
                  </div>
                  <h2 className="mt-0.5 text-base font-bold text-slate-900">
                    {lang === "vi" ? "Cấu Hình Chi Tiết Kênh" : "Channel Configuration"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === "vi"
                      ? SOCIAL_PLATFORM_META[draft.platform].capabilitiesVi
                      : SOCIAL_PLATFORM_META[draft.platform].capabilitiesEn}
                  </p>
                </div>
                <a
                  href={SOCIAL_PLATFORM_META[draft.platform].studioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1 shrink-0"
                >
                  <span>{SOCIAL_PLATFORM_META[draft.platform].studioName}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Tên hiển thị của trang / kênh" : "Channel Display Name"}
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Handle / SĐT
                  </label>
                  <input
                    type="text"
                    value={draft.handle}
                    onChange={(e) => setDraft({ ...draft, handle: e.target.value })}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Vai trò trong hệ thống" : "Channel Role"}
                  </label>
                  <select
                    value={draft.role}
                    onChange={(e) => setDraft({ ...draft, role: e.target.value as ChannelRole })}
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  >
                    <option value="primary">{lang === "vi" ? "Kênh chính (Nguồn phát)" : "Primary Hub"}</option>
                    <option value="satellite">{lang === "vi" ? "Kênh vệ tinh (Kéo chéo)" : "Satellite Cross-Share"}</option>
                    <option value="shop">{lang === "vi" ? "Kênh bán hàng / Shop" : "Commerce / Shop"}</option>
                    <option value="community">{lang === "vi" ? "Nhóm / Cộng đồng" : "Community Group"}</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Đường dẫn trang (URL thực tế)" : "Channel Profile URL"}
                  </label>
                  <input
                    type="url"
                    value={draft.profileUrl}
                    onChange={(e) => setDraft({ ...draft, profileUrl: e.target.value })}
                    placeholder={SOCIAL_PLATFORM_META[draft.platform].urlPlaceholder}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Page ID / OA ID / Channel ID
                  </label>
                  <input
                    type="text"
                    value={draft.externalId}
                    onChange={(e) => setDraft({ ...draft, externalId: e.target.value })}
                    placeholder={SOCIAL_PLATFORM_META[draft.platform].idPlaceholder}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Phương thức kết nối" : "Connection Mode"}
                  </label>
                  <select
                    value={draft.connectionMode}
                    onChange={(e) =>
                      setDraft({ ...draft, connectionMode: e.target.value as ConnectionMode })
                    }
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  >
                    <option value="webhook">
                      {lang === "vi" ? "Webhook tự đăng (Make / n8n / Zapier)" : "HTTPS Webhook (Make/n8n/Zapier)"}
                    </option>
                    <option value="manual_deeplink">
                      {lang === "vi" ? "Mở nhanh Studio 1 chạm (0đ)" : "1-Click Studio Deep Link"}
                    </option>
                    <option value="server_proxy">
                      {lang === "vi" ? "Server Proxy (Biến môi trường)" : "Server Proxy (Env Config)"}
                    </option>
                  </select>
                </div>

                {draft.connectionMode === "webhook" && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1 inline-flex items-center gap-1.5">
                      <Webhook className="w-3.5 h-3.5 text-blue-600" />
                      <span>
                        {lang === "vi"
                          ? "HTTPS Webhook URL riêng cho kênh này (Make.com / n8n / Zapier)"
                          : "Channel HTTPS Webhook URL (Make / n8n / Zapier)"}
                      </span>
                    </label>
                    <input
                      type="url"
                      value={draft.webhookUrl}
                      onChange={(e) => setDraft({ ...draft, webhookUrl: e.target.value })}
                      placeholder="https://hook.eu2.make.com/..."
                      className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      {lang === "vi"
                        ? "Khi bấm 'Đăng ngay' ở Lịch đăng, SocialFlow sẽ tự đẩy bài + chân trang + UTM sang Webhook này (không cần lưu API Key nhạy cảm trên trình duyệt)."
                        : "Live Publish automatically routes posts + UTM + footer to this HTTPS webhook securely."}
                    </p>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi"
                      ? "Khung giờ vàng mặc định (cách nhau bằng dấu phẩy)"
                      : "Golden Posting Hours (comma-separated)"}
                  </label>
                  <input
                    type="text"
                    value={goldenHoursInput}
                    onChange={(e) => setGoldenHoursInput(e.target.value)}
                    placeholder="08:30, 11:45, 19:30"
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Hashtag mặc định tự động chèn" : "Default Hashtags"}
                  </label>
                  <input
                    type="text"
                    value={draft.defaultHashtags}
                    onChange={(e) => setDraft({ ...draft, defaultHashtags: e.target.value })}
                    placeholder="#RoarCoffee #CaPheRangMoc"
                    className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi" ? "Chữ ký / CTA chân bài mặc định" : "Default Post Footer / CTA"}
                  </label>
                  <textarea
                    rows={2}
                    value={draft.defaultFooter}
                    onChange={(e) => setDraft({ ...draft, defaultFooter: e.target.value })}
                    placeholder="👉 Đặt hạt rang mới trực tiếp tại xưởng: https://www.roarcoffee.vn"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center gap-1.5"
                  >
                    <Save className="w-4 h-4" />
                    <span>{lang === "vi" ? "Lưu cấu hình kênh" : "Save Channel"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={testingId === draft.id}
                    onClick={() => void handleTestSingle(draft)}
                    className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5"
                  >
                    {testingId === draft.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Zap className="w-4 h-4 text-blue-600" />
                    )}
                    <span>{lang === "vi" ? "Kiểm thử kết nối" : "Test Connection"}</span>
                  </button>
                </div>

                {connections.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteChannel(draft)}
                    className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-lg inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{lang === "vi" ? "Gỡ kênh" : "Remove"}</span>
                  </button>
                )}
              </div>

              {/* Make / n8n / Zapier Payload Template Preview */}
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPayload((v) => !v)}
                  className="text-xs font-semibold text-slate-700 hover:text-blue-700 inline-flex items-center gap-1.5"
                >
                  <Code2 className="w-4 h-4" />
                  <span>
                    {showPayload
                      ? lang === "vi"
                        ? "Ẩn mẫu JSON Webhook (Make / n8n / Zapier)"
                        : "Hide Make / n8n JSON Payload"
                      : lang === "vi"
                        ? "Xem mẫu JSON Webhook cho Make.com / n8n / Zapier"
                        : "View Make / n8n / Zapier JSON Payload"}
                  </span>
                </button>
                {showPayload && (
                  <div className="mt-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">
                        {lang === "vi"
                          ? "Dán cấu trúc này vào module Custom Webhook của Make/n8n để map trường tự động:"
                          : "Use this payload schema in Make/n8n Custom Webhook trigger:"}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyPayload()}
                        className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md inline-flex items-center gap-1"
                      >
                        {copiedPayload ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedPayload ? "Đã copy" : "Copy JSON"}</span>
                      </button>
                    </div>
                    <pre className="p-3 text-[11px] font-mono bg-slate-900 text-slate-100 rounded-xl overflow-x-auto max-h-56">
                      {buildMakeN8nPayloadTemplate(draft)}
                    </pre>
                  </div>
                )}
              </div>
            </form>
          ) : null}

          {/* Global Website & Fallback Webhook Card */}
          <form
            onSubmit={handleSaveGlobalHub}
            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
                <Globe className="w-4 h-4 text-emerald-600" />
                <span>
                  {lang === "vi"
                    ? "Cấu Hình Chung: Website Gốc & Webhook Dự Phòng"
                    : "Global Defaults: Website & Fallback Webhook"}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  const defaults = resetDefaultSocialConnections();
                  setConnections(defaults);
                  selectChannelForEdit(defaults[0]);
                  showNotice(
                    lang === "vi"
                      ? "Đã khôi phục bộ 9 kết nối mặc định chuẩn ROAR COFFEE®."
                      : "Restored 9 default ROAR COFFEE® channel connections.",
                  );
                }}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{lang === "vi" ? "Khôi phục mặc định" : "Reset defaults"}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi" ? "Website gốc (tự gắn UTM cho mọi kênh)" : "Default Website URL (UTM base)"}
                </label>
                <input
                  type="url"
                  value={globalWebsiteUrl}
                  onChange={(e) => setGlobalWebsiteUrl(e.target.value)}
                  placeholder="https://www.roarcoffee.vn"
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {lang === "vi"
                    ? "Webhook tổng dự phòng (khi kênh chưa có Webhook riêng)"
                    : "Global Fallback Webhook URL"}
                </label>
                <input
                  type="url"
                  value={globalWebhookUrl}
                  onChange={(e) => setGlobalWebhookUrl(e.target.value)}
                  placeholder="https://hook.eu2.make.com/global-social-router"
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={globalAutoDispatch}
                  onChange={(e) => setGlobalAutoDispatch(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>
                  {lang === "vi"
                    ? "Tự động bắn Webhook tổng mỗi khi bấm Đăng ngay"
                    : "Auto-dispatch global webhook on Live Publish"}
                </span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl inline-flex items-center justify-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{lang === "vi" ? "Lưu cấu hình chung" : "Save Global Settings"}</span>
            </button>
          </form>

          {/* Vercel Full-Stack Readiness & 6 Public Shareable Portals */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  <span>
                    {lang === "vi"
                      ? "Sẵn Sàng Chạy Vercel & 6 Link Cổng Công Khai"
                      : "Vercel Full-Stack Readiness & Public Links"}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {lang === "vi"
                    ? "Đã cấu hình sẵn Serverless API (/api/*), Cron hàng ngày 0đ và định tuyến SPA."
                    : "Pre-configured Serverless API (/api/*), daily free Cron & SPA routing."}
                </p>
              </div>
              <button
                type="button"
                disabled={checkingVercel}
                onClick={() => void handleCheckVercelReadiness()}
                className="min-h-[34px] px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl inline-flex items-center gap-1.5 shrink-0"
              >
                {checkingVercel ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{lang === "vi" ? "Kiểm tra" : "Check"}</span>
              </button>
            </div>

            {vercelHealth && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Môi trường thực thi:</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {vercelHealth.runtime} ({vercelHealth.region})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">API Proxy &amp; Cron 24/7:</span>
                  <span className="font-semibold text-slate-800">
                    {vercelHealth.webhookProxyReady ? "Full-Stack API Live" : "0đ Static Fallback"} ·{" "}
                    {vercelHealth.cronReady ? "Cron OK" : "Off"}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Kiểm tra lúc {vercelHealth.checkedAt} · Chạy 100% không cần khóa trả phí.
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                { key: "order", label: "Cổng Tự Đặt Hàng QR", query: "?order=1" },
                { key: "catalog", label: "Mini-Catalog Link Bio", query: "?catalog=1" },
                { key: "track", label: "Tra Cứu Đơn & QC Lô Rang", query: "?track=1" },
                { key: "quiz", label: "Tìm Gu Cà Phê 30 Giây", query: "?quiz=1" },
                { key: "brew", label: "Đồng Hồ Pha Chế QR", query: "?brew=1" },
                { key: "calc", label: "Tính Giá Vốn & Lãi Quán B2B", query: "?calc=1" },
              ].map((item) => (
                <div
                  key={item.key}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 truncate">{item.label}</div>
                    <div className="text-[11px] font-mono text-slate-500">{item.query}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyPortalLink(item.key, item.query)}
                      className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg"
                    >
                      {copiedPortalKey === item.key ? "Đã copy" : "Copy"}
                    </button>
                    <a
                      href={`/${item.query}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg"
                      title={item.label}
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
