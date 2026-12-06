import React, { useEffect, useRef, useState } from "react";
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  FileSpreadsheet,
  Flame,
  Loader2,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import { TRANSLATIONS } from "../i18n/translations";
import type {
  AnalyzedCommentLead,
  AntiBanConfig,
  ContactLead,
  DripFunnelPlan,
  FanpageAccount,
  IncomingCommentItem,
  Language,
  PersonaProfile,
  ScheduledPost,
} from "../types/app";
import { aiPost } from "../utils/aiClient";
import { downloadPhoneImportTemplate, parsePhoneContactsFile } from "../utils/exportReports";
import { getHotAlertSettings, sendHotLeadAlert } from "../utils/hotLeadAlerts";
import { apiFetch } from "../utils/localApiRouter";
import {
  buildAutoQuoteSnippet,
  formatVnd,
  loadProductCatalog,
  saveProductCatalog,
  type CatalogProduct,
} from "../utils/productCatalog";
import { AffiliatesCommissionTab } from "./AffiliatesCommissionTab";
import { B2BQuotationBuilder } from "./B2BQuotationBuilder";
import { B2BSalesKanbanTab } from "./B2BSalesKanbanTab";
import { CogsPricingCalculator } from "./CogsPricingCalculator";
import { GoogleSheetsSyncModal } from "./GoogleSheetsSyncModal";
import { OrdersAndLabelsTab } from "./OrdersAndLabelsTab";
import { SupplyAndRecurringTab } from "./SupplyAndRecurringTab";
import { UnifiedInboxTab } from "./UnifiedInboxTab";

interface NetworkCrmViewProps {
  lang: Language;
  initialTab?: string;
  contacts: ContactLead[];
  fanpages: FanpageAccount[];
  posts: ScheduledPost[];
  persona: PersonaProfile;
  antiBan: AntiBanConfig;
  ownerId: string;
  onImportContacts: (newContacts: ContactLead[]) => void;
  onUpdateContact: (id: string, patch: Partial<ContactLead>) => void;
  onOpenSelfOrderPortal?: (params?: { refCode?: string; sku?: string }) => void;
}

const VALID_CRM_TABS = [
  "crm",
  "orders",
  "supply-recurring",
  "affiliates",
  "kanban",
  "inbox",
  "comment-crm",
  "drip-funnel",
  "catalog",
] as const;

const DISCOVERABLE_POOL = [
  {
    fullName: "Đỗ Quang Huy",
    phone: "0903771829",
    city: "TP. Hồ Chí Minh",
    interest: "Kinh doanh cà phê & F&B",
    sourceGroup: "Hội Chủ Shop & Sáng Tạo Nội Dung VN",
  },
  {
    fullName: "Ngô Minh Thư",
    phone: "0945112904",
    city: "Hà Nội",
    interest: "Thời trang thiết kế & Livestream",
    sourceGroup: "Cộng đồng Kinh doanh Online Thực chiến",
  },
  {
    fullName: "Trương Vĩnh Phát",
    phone: "0918445012",
    city: "Đà Nẵng",
    interest: "Bất động sản & Review nhà đẹp",
    sourceGroup: "Diễn đàn Xây Kênh Đa Nền Tảng",
  },
];

const INITIAL_INCOMING_COMMENTS: IncomingCommentItem[] = [
  {
    id: "cmt-1",
    authorName: "Lê Quốc Bảo",
    text: "Báo giá giúp mình gói quản lý 3 fanpage kéo view chéo nhé, gọi Zalo số 0908445123 nha shop!",
    postTitle: "Bí quyết kéo view chéo 3 Fanpage tăng 40% tự nhiên",
    timeAgo: "2 phút trước",
  },
  {
    id: "cmt-2",
    authorName: "Phạm Thúy Hằng",
    text: "Chị đang mở tiệm bánh ở Quận 3 muốn làm video ngắn mà không biết kịch bản, ib tư vấn chị với 0912889456",
    postTitle: "7 giờ sáng vỉa hè Sài Gòn & cách giữ chân 3 giây",
    timeAgo: "5 phút trước",
  },
  {
    id: "cmt-3",
    authorName: "Nguyễn Đức Mạnh",
    text: "Khung giờ 19:30 đăng Reels có hợp với ngành thời trang nam không bạn?",
    postTitle: "Khung giờ vàng đăng Reels/TikTok 2026",
    timeAgo: "11 phút trước",
  },
  {
    id: "cmt-4",
    authorName: "Trần Thanh Tú",
    text: "Chia sẻ thực tế quá, cảm ơn bạn nhiều!",
    postTitle: "7 giờ sáng vỉa hè Sài Gòn & cách giữ chân 3 giây",
    timeAgo: "18 phút trước",
  },
];

export function NetworkCrmView({
  lang,
  initialTab,
  contacts,
  fanpages,
  posts,
  persona,
  antiBan,
  ownerId,
  onImportContacts,
  onUpdateContact,
  onOpenSelfOrderPortal,
}: NetworkCrmViewProps) {
  const t = TRANSLATIONS[lang].networkCrm;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<(typeof VALID_CRM_TABS)[number]>(() =>
    initialTab && (VALID_CRM_TABS as readonly string[]).includes(initialTab)
      ? (initialTab as (typeof VALID_CRM_TABS)[number])
      : "crm",
  );

  useEffect(() => {
    if (initialTab && (VALID_CRM_TABS as readonly string[]).includes(initialTab)) {
      setActiveTab(initialTab as (typeof VALID_CRM_TABS)[number]);
    }
  }, [initialTab]);
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);

  // Tab 1: CRM & Natural Reply state
  const [searchQuery, setSearchQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("all");
  const [visibleContactLimit, setVisibleContactLimit] = useState<number>(20);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<string>(contacts[0]?.id || "");

  useEffect(() => {
    setVisibleContactLimit(20);
  }, [searchQuery, cityFilter]);
  const [contextMessage, setContextMessage] = useState(
    lang === "vi"
      ? "Bài chia sẻ sáng nay về cách giữ lịch đăng đều quá hay, bên quán mình đang bị bí ý tưởng quay video ngắn."
      : "Loved your post this morning about staying consistent — our cafe is running out of short video ideas.",
  );
  const [channel, setChannel] = useState<"comment" | "dm" | "friend_greeting">("comment");
  const [generating, setGenerating] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [aiReplies, setAiReplies] = useState<
    { style: string; text: string; suggestedDelaySeconds: number }[]
  >([]);
  const [updatedMemory, setUpdatedMemory] = useState<string>("");
  const [sentIndex, setSentIndex] = useState<number | null>(null);

  // Tab 2: Feature #1 Comment-to-CRM Auto Closing & Phone Hiding Shield
  const [incomingComments, setIncomingComments] = useState<IncomingCommentItem[]>(
    INITIAL_INCOMING_COMMENTS,
  );
  const [newCommentAuthor, setNewCommentAuthor] = useState("");
  const [newCommentText, setNewCommentText] = useState("");
  const [productContext, setProductContext] = useState(
    lang === "vi"
      ? "Cà phê rang mộc ROAR COFFEE® (roarcoffee.vn) — Lẻ, Sỉ HORECA & Hộp quà doanh nghiệp"
      : "ROAR COFFEE® Specialty & Craft Roasted Coffee (roarcoffee.vn)",
  );
  const [scanningComments, setScanningComments] = useState(false);
  const [commentScanError, setCommentScanError] = useState<string | null>(null);
  const [analyzedLeads, setAnalyzedLeads] = useState<AnalyzedCommentLead[]>([]);
  const [savedLeadIds, setSavedLeadIds] = useState<Record<string, boolean>>({});
  const [hiddenCommentIds, setHiddenCommentIds] = useState<Record<string, boolean>>({});
  const [quotePreviewById, setQuotePreviewById] = useState<Record<string, string>>({});
  const [copiedQuoteId, setCopiedQuoteId] = useState<string | null>(null);
  const [alertingLeadId, setAlertingLeadId] = useState<string | null>(null);
  const [alertStatusById, setAlertStatusById] = useState<
    Record<string, { ok: boolean; text: string }>
  >({});

  // Tab 3: Feature #5 Smart Drip Funnel (Day 1 -> Day 3 -> Day 7)
  const [dripContactId, setDripContactId] = useState<string>(contacts[0]?.id || "");
  const [valueOffer, setValueOffer] = useState(
    lang === "vi"
      ? "Bộ checklist 15 khung giờ vàng & kịch bản kéo view chéo đa Fanpage 2026"
      : "2026 Golden Hours & Cross-Fanpage Organic Growth Checklist",
  );
  const [autoStopOnReply, setAutoStopOnReply] = useState(true);
  const [dripStoppedByReply, setDripStoppedByReply] = useState(false);
  const [dripLoading, setDripLoading] = useState(false);
  const [dripError, setDripError] = useState<string | null>(null);
  const [dripPlan, setDripPlan] = useState<DripFunnelPlan | null>(null);

  // Tab 4: Product Catalog & Live Auto-Quote state
  const [catalog, setCatalog] = useState<CatalogProduct[]>(() => loadProductCatalog());
  const [syncUrl, setSyncUrl] = useState("https://www.roarcoffee.vn");
  const [syncingSite, setSyncingSite] = useState(false);
  const [syncSiteResult, setSyncSiteResult] = useState<{
    ok: boolean;
    title?: string;
    description?: string;
    detail: string;
  } | null>(null);
  const [newSkuCode, setNewSkuCode] = useState("");
  const [newSkuName, setNewSkuName] = useState("");
  const [newSkuCategory, setNewSkuCategory] =
    useState<CatalogProduct["category"]>("B2C Rang Mộc");
  const [newSkuRetail, setNewSkuRetail] = useState("195000");
  const [newSkuWholesale, setNewSkuWholesale] = useState("145000");
  const [newSkuUnit, setNewSkuUnit] = useState("Gói 500g");
  const [newSkuKeywords, setNewSkuKeywords] = useState("rang mộc, espresso, sỉ");
  const [newSkuNote, setNewSkuNote] = useState("");

  const selectedContact =
    contacts.find((c) => c.id === selectedContactId) ?? contacts[0] ?? null;
  const dripContact = contacts.find((c) => c.id === dripContactId) ?? contacts[0] ?? null;

  const filteredContacts = contacts.filter((c) => {
    const matchesSearch =
      !searchQuery.trim() ||
      c.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.phone.includes(searchQuery) ||
      c.interest.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCity = cityFilter === "all" || c.city === cityFilter;
    return matchesSearch && matchesCity;
  });

  const cities = Array.from(new Set(contacts.map((c) => c.city)));

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parsePhoneContactsFile(file, ownerId);
      if (parsed.length === 0) {
        setImportFeedback(
          lang === "vi"
            ? "Không tìm thấy cột họ tên hoặc số điện thoại hợp lệ trong tệp."
            : "No valid names or phone numbers found in file.",
        );
        return;
      }
      onImportContacts(parsed);
      setImportFeedback(
        lang === "vi"
          ? `Đã nhập thành công ${parsed.length} liên hệ từ tệp "${file.name}" và sẵn sàng dò tìm kết bạn.`
          : `Successfully imported ${parsed.length} phone contacts from "${file.name}".`,
      );
    } catch {
      setImportFeedback(
        lang === "vi"
          ? "Tệp không đúng định dạng Excel (.xlsx) hoặc CSV."
          : "Invalid Excel (.xlsx) or CSV format.",
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDiscoverCriteria = () => {
    const existingPhones = new Set(contacts.map((c) => c.phone));
    const discovered = DISCOVERABLE_POOL.filter((item) => !existingPhones.has(item.phone)).map(
      (item, idx): ContactLead => ({
        id: `disc-${Date.now()}-${idx}`,
        ownerId,
        ...item,
        friendStatus: "discovered",
        lastInteractionSummary:
          "Được dò tìm tự động theo tiêu chí hội nhóm & mức độ hoạt động cao.",
      }),
    );
    if (discovered.length === 0) {
      setImportFeedback(
        lang === "vi"
          ? "Tất cả thành viên phù hợp tiêu chí hiện tại đã có trong danh bạ."
          : "All matching members for the current criteria are already in your CRM.",
      );
      return;
    }
    onImportContacts(discovered);
    setImportFeedback(
      lang === "vi"
        ? `Đã dò tìm và thêm ${discovered.length} thành viên đúng tiêu chí ngành & khu vực.`
        : `Discovered and added ${discovered.length} matching target members.`,
    );
  };

  const handleBatchFriendQueue = () => {
    const discovered = contacts.filter((c) => c.friendStatus === "discovered");
    const limit = Math.min(discovered.length, antiBan.maxFriendRequestsPerDay);
    discovered.slice(0, limit).forEach((lead) => {
      onUpdateContact(lead.id, {
        friendStatus: "requested",
        lastInteractionSummary: `Đã đưa vào hàng đợi kết bạn tự động (giãn cách ${antiBan.minDelaySeconds}–${antiBan.maxDelaySeconds}s).`,
      });
    });
    setImportFeedback(
      limit > 0
        ? lang === "vi"
          ? `Đã đẩy ${limit} hồ sơ vào hàng đợi tăng tốc kết bạn an toàn (tuân thủ giới hạn ${antiBan.maxFriendRequestsPerDay}/ngày).`
          : `Queued ${limit} safe friend requests within your ${antiBan.maxFriendRequestsPerDay}/day anti-ban cap.`
        : lang === "vi"
          ? "Không còn hồ sơ mới ở trạng thái 'Mới tìm thấy' để gửi kết bạn."
          : "No newly discovered leads left to queue.",
    );
  };

  const handleGenerateReplies = async () => {
    if (!selectedContact || !contextMessage.trim()) return;
    setGenerating(true);
    setReplyError(null);
    setSentIndex(null);
    try {
      const response = await aiPost("/api/ai/natural-reply", {
        contactName: selectedContact.fullName,
        contextMessage,
        pastMemory: selectedContact.lastInteractionSummary,
        personaName: persona.name,
        personaTone: persona.tone,
        channel,
        language: lang,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể soạn phản hồi AI.");
      setAiReplies(data.replies || []);
      setUpdatedMemory(data.updatedMemorySummary || "");
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : "Lỗi kết nối AI.");
    } finally {
      setGenerating(false);
    }
  };

  const handleApplyReply = (idx: number, replyText: string) => {
    if (!selectedContact) return;
    setSentIndex(idx);
    onUpdateContact(selectedContact.id, {
      friendStatus: "nurturing",
      lastInteractionSummary:
        updatedMemory || `Đã phản hồi tự nhiên: "${replyText.slice(0, 120)}..."`,
    });
  };

  // Feature #1 Handlers: Comment-to-CRM
  const handleAddIncomingComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentAuthor.trim() || !newCommentText.trim()) return;
    setIncomingComments((prev) => [
      {
        id: `cmt-${Date.now()}`,
        authorName: newCommentAuthor.trim(),
        text: newCommentText.trim(),
        postTitle: posts[0]?.title || "Bài viết mới nhất",
        timeAgo: lang === "vi" ? "Vừa xong" : "Just now",
      },
      ...prev,
    ]);
    setNewCommentAuthor("");
    setNewCommentText("");
  };

  const handleScanCommentsToCrm = async () => {
    if (incomingComments.length === 0) return;
    setScanningComments(true);
    setCommentScanError(null);
    try {
      const response = await aiPost("/api/ai/comment-to-crm", {
        comments: incomingComments,
        productContext,
        personaName: persona.name,
        personaTone: persona.tone,
        language: lang,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể quét bình luận chốt đơn.");
      const list = (data.analyzed || []) as AnalyzedCommentLead[];
      setAnalyzedLeads(list);
      const autoHidden: Record<string, boolean> = {};
      list.forEach((item) => {
        if (item.shouldHideComment) autoHidden[item.id] = true;
      });
      setHiddenCommentIds(autoHidden);

      // Auto-dispatch real-time Telegram/Zalo alerts for HOT leads if enabled & configured
      const alertCfg = getHotAlertSettings();
      if (alertCfg.autoAlertOnHotLead) {
        const hotLeads = list.filter((item) => item.temperature.toLowerCase() === "hot");
        if (hotLeads.length > 0) {
          let deliveredCount = 0;
          for (const hotLead of hotLeads) {
            const sourceComment = incomingComments.find((c) => c.id === hotLead.id);
            const suggestedQuote = buildAutoQuoteSnippet(
              hotLead.authorName,
              `${sourceComment?.text || ""} ${hotLead.intentSummary} ${productContext}`,
              catalog,
              persona.name,
            );
            const alertRes = await sendHotLeadAlert({
              authorName: hotLead.authorName,
              phone: hotLead.detectedPhone,
              intentSummary: hotLead.intentSummary,
              postTitle: sourceComment?.postTitle,
              suggestedQuote,
            });
            if (alertRes.delivered) {
              deliveredCount += 1;
              setAlertStatusById((prev) => ({
                ...prev,
                [hotLead.id]: { ok: true, text: alertRes.detail },
              }));
            }
          }
          if (deliveredCount > 0) {
            setImportFeedback(
              lang === "vi"
                ? `Đã tự động bắn cảnh báo ${deliveredCount} khách NÓNG về Telegram/Zalo OA kèm báo giá chuẩn kho.`
                : `Automatically dispatched ${deliveredCount} HOT lead alert(s) to Telegram/Zalo.`,
            );
          }
        }
      }
    } catch (err) {
      setCommentScanError(err instanceof Error ? err.message : "Lỗi kết nối AI quét bình luận.");
    } finally {
      setScanningComments(false);
    }
  };

  const handleGenerateAndCopyQuote = async (lead: AnalyzedCommentLead) => {
    const sourceComment = incomingComments.find((c) => c.id === lead.id);
    const snippet = buildAutoQuoteSnippet(
      lead.authorName,
      `${sourceComment?.text || ""} ${lead.intentSummary} ${lead.interestTag || ""} ${productContext}`,
      catalog,
      persona.name,
    );
    setQuotePreviewById((prev) => ({ ...prev, [lead.id]: snippet }));
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedQuoteId(lead.id);
      window.setTimeout(() => {
        setCopiedQuoteId((curr) => (curr === lead.id ? null : curr));
      }, 2200);
    } catch {
      // Clipboard may be blocked in restricted iframes; preview box is shown below
    }
  };

  const handleSendManualAlert = async (lead: AnalyzedCommentLead) => {
    setAlertingLeadId(lead.id);
    try {
      const sourceComment = incomingComments.find((c) => c.id === lead.id);
      const suggestedQuote =
        quotePreviewById[lead.id] ||
        buildAutoQuoteSnippet(
          lead.authorName,
          `${sourceComment?.text || ""} ${lead.intentSummary} ${productContext}`,
          catalog,
          persona.name,
        );
      const res = await sendHotLeadAlert({
        authorName: lead.authorName,
        phone: lead.detectedPhone,
        intentSummary: lead.intentSummary,
        postTitle: sourceComment?.postTitle,
        suggestedQuote,
      });
      setAlertStatusById((prev) => ({
        ...prev,
        [lead.id]: { ok: res.delivered, text: res.detail },
      }));
    } finally {
      setAlertingLeadId(null);
    }
  };

  const updateCatalogState = (next: CatalogProduct[]) => {
    setCatalog(next);
    saveProductCatalog(next);
  };

  const handleToggleProductStock = (id: string) => {
    updateCatalogState(
      catalog.map((item) => (item.id === id ? { ...item, inStock: !item.inStock } : item)),
    );
  };

  const handleAdjustProductQty = (id: string, delta: number) => {
    updateCatalogState(
      catalog.map((item) => {
        if (item.id !== id) return item;
        const nextQty = Math.max(0, item.stockQty + delta);
        return { ...item, stockQty: nextQty, inStock: nextQty > 0 };
      }),
    );
  };

  const handleDeleteProduct = (id: string) => {
    updateCatalogState(catalog.filter((item) => item.id !== id));
  };

  const handleAddProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkuName.trim()) return;
    const retail = Math.max(1000, Number(newSkuRetail) || 0);
    const wholesale = Math.max(1000, Number(newSkuWholesale) || Math.round(retail * 0.75));
    const item: CatalogProduct = {
      id: `prod-${Date.now()}`,
      sku: newSkuCode.trim().toUpperCase() || `SKU-${Date.now().toString().slice(-4)}`,
      name: newSkuName.trim(),
      category: newSkuCategory,
      retailPriceVnd: retail,
      wholesalePriceVnd: wholesale,
      unit: newSkuUnit.trim() || "Gói 500g",
      inStock: true,
      stockQty: 100,
      keywords: newSkuKeywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean),
      productUrl: `${syncUrl.replace(/\/$/, "")}/?utm_source=crm&utm_medium=auto_quote`,
      shortNote:
        newSkuNote.trim() ||
        "Hàng rang mới trong tuần, giao toàn quốc & hỗ trợ gửi mẫu thử cho chủ quán.",
    };
    updateCatalogState([item, ...catalog]);
    setNewSkuCode("");
    setNewSkuName("");
    setNewSkuNote("");
    setImportFeedback(
      lang === "vi"
        ? `Đã thêm sản phẩm "${item.name}" vào Kho Giá Auto-Quote.`
        : `Added "${item.name}" to the Auto-Quote Catalog.`,
    );
  };

  const handleSyncWebsiteCatalog = async () => {
    if (!syncUrl.trim()) return;
    setSyncingSite(true);
    setSyncSiteResult(null);
    try {
      const response = await apiFetch("/api/catalog/sync-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: syncUrl.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        setSyncSiteResult({
          ok: false,
          detail: data.error || "Không thể kết nối website để đồng bộ.",
        });
        return;
      }
      const resolvedTitle = data.siteTitle || data.title || "";
      const resolvedDesc = data.siteDescription || data.description || "";
      setSyncSiteResult({
        ok: true,
        title: resolvedTitle,
        description: resolvedDesc,
        detail:
          lang === "vi"
            ? `Kết nối thành công tới ${data.url}. Toàn bộ link UTM báo giá đã đồng bộ theo tên miền này.`
            : `Connected to ${data.url}. UTM quote links are now synced.`,
      });
      if (resolvedTitle) {
        setProductContext(`${resolvedTitle} (${data.url})`);
      }
    } catch {
      setSyncSiteResult({
        ok: false,
        detail:
          lang === "vi"
            ? "Lỗi mạng khi kiểm tra website đồng bộ."
            : "Network error while syncing website.",
      });
    } finally {
      setSyncingSite(false);
    }
  };

  const handlePushCommentLeadToCrm = (lead: AnalyzedCommentLead) => {
    const newLead: ContactLead = {
      id: `cmt-lead-${Date.now()}`,
      ownerId,
      fullName: lead.authorName,
      phone: lead.detectedPhone || "Chưa có SĐT (Inbox)",
      city: "Từ bình luận Fanpage",
      interest: lead.interestTag || "Quan tâm dịch vụ",
      sourceGroup: `Comment-to-CRM (${lead.temperature.toUpperCase()})`,
      friendStatus: "nurturing",
      lastInteractionSummary: `[${lead.temperature.toUpperCase()}] ${lead.intentSummary} · Đã tự inbox: "${(quotePreviewById[lead.id] || lead.dmClosingMessage).slice(0, 140)}"`,
    };
    onImportContacts([newLead]);
    setSavedLeadIds((prev) => ({ ...prev, [lead.id]: true }));
    setImportFeedback(
      lang === "vi"
        ? `Đã đẩy khách hàng "${lead.authorName}" (${lead.temperature.toUpperCase()}) vào CRM & lưu tin nhắn chốt đơn.`
        : `Saved "${lead.authorName}" (${lead.temperature.toUpperCase()}) to CRM.`,
    );
  };

  // Feature #5 Handlers: Smart Drip Funnel
  const handleGenerateDripFunnel = async () => {
    if (!dripContact) return;
    setDripLoading(true);
    setDripError(null);
    setDripStoppedByReply(false);
    try {
      const response = await aiPost("/api/ai/drip-funnel", {
        contactName: dripContact.fullName,
        interest: dripContact.interest,
        city: dripContact.city,
        memory: dripContact.lastInteractionSummary,
        valueOffer,
        personaName: persona.name,
        personaTone: persona.tone,
        language: lang,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Không thể tạo phễu chăm sóc 7 ngày.");
      setDripPlan({
        sequenceName: data.sequenceName || "Phễu chăm sóc 7 ngày",
        autoStopOnReply,
        steps: (data.steps || []).map((st: DripFunnelPlan["steps"][number]) => ({
          ...st,
          sent: false,
        })),
      });
    } catch (err) {
      setDripError(err instanceof Error ? err.message : "Lỗi kết nối AI tạo phễu.");
    } finally {
      setDripLoading(false);
    }
  };

  const handleMarkDripStepSent = (dayIndex: number) => {
    if (!dripPlan || !dripContact || dripStoppedByReply) return;
    const step = dripPlan.steps[dayIndex];
    setDripPlan({
      ...dripPlan,
      steps: dripPlan.steps.map((s, idx) => (idx === dayIndex ? { ...s, sent: true } : s)),
    });
    onUpdateContact(dripContact.id, {
      friendStatus: "nurturing",
      lastInteractionSummary: `Phễu Ngày ${step.day} (${step.stageTitle}): Đã gửi tin chăm sóc tự động.`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.heading}</h1>
          <p className="mt-1 text-sm text-slate-600">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => setSheetsModalOpen(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>{lang === "vi" ? "Đồng bộ Sheets" : "Google Sheets"}</span>
          </button>
          <button
            type="button"
            onClick={downloadPhoneImportTemplate}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.downloadTemplate}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t.importExcel}</span>
          </button>
          <button
            type="button"
            onClick={handleDiscoverCriteria}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{t.discoverBtn}</span>
          </button>
        </div>
      </div>

      {sheetsModalOpen && (
        <GoogleSheetsSyncModal
          lang={lang}
          mode="crm"
          fanpages={fanpages}
          posts={posts}
          contacts={contacts}
          onClose={() => setSheetsModalOpen(false)}
        />
      )}

      {/* Segmented Navigation: CRM | B2B Kanban | Unified Inbox & /Macros | Comment-to-CRM | Smart 7-Day Drip | Catalog & PDF Quote */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
        {[
          {
            id: "crm",
            label: lang === "vi" ? `Danh bạ (${contacts.length})` : `CRM (${contacts.length})`,
          },
          {
            id: "orders",
            label: lang === "vi" ? "Đơn & VietQR" : "Orders & VietQR",
          },
          {
            id: "supply-recurring",
            label: lang === "vi" ? "Định Kỳ & Kho Nhân" : "Recurring & BOM",
          },
          {
            id: "affiliates",
            label: lang === "vi" ? "CTV & Hoa Hồng" : "Affiliates",
          },
          {
            id: "kanban",
            label: lang === "vi" ? "Pipeline Sỉ" : "B2B Kanban",
          },
          {
            id: "inbox",
            label: lang === "vi" ? "Hộp Thư /Macros" : "Inbox /Macros",
          },
          {
            id: "comment-crm",
            label: lang === "vi" ? "Quét Bình Luận" : "Comment Shield",
          },
          {
            id: "drip-funnel",
            label: lang === "vi" ? "Phễu 1→3→7" : "7-Day Drip",
          },
          {
            id: "catalog",
            label:
              lang === "vi"
                ? `Kho & PDF (${catalog.length})`
                : `Catalog & PDF (${catalog.length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`min-h-[40px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab.id
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {importFeedback && (
        <div className="p-3.5 text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg flex items-center justify-between gap-3">
          <span>{importFeedback}</span>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            className="text-blue-700 font-medium shrink-0"
          >
            {lang === "vi" ? "Đóng" : "Dismiss"}
          </button>
        </div>
      )}

      {/* TAB 1.5: Auto-Recurring B2B/B2C Coffee Subscriptions & Green Bean BOM Auto-PO */}
      {activeTab === "supply-recurring" && (
        <SupplyAndRecurringTab
          lang={lang}
          catalog={catalog}
          persona={persona}
          onFeedback={setImportFeedback}
        />
      )}

      {/* TAB 1: Friend Discovery, Phone CRM & Natural AI Reply */}
      {activeTab === "crm" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    lang === "vi"
                      ? "Tìm theo tên, số điện thoại, ngành..."
                      : "Search by name, phone, niche..."
                  }
                  className="w-full min-h-[40px] pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                  className="min-h-[40px] px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="all">{lang === "vi" ? "Tất cả tỉnh/thành" : "All cities"}</option>
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleBatchFriendQueue}
                  className="min-h-[40px] px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
                >
                  {t.sendDripBtn}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs text-slate-500">
                    <th className="py-2.5 px-4 font-medium">{lang === "vi" ? "Thành viên" : "Contact"}</th>
                    <th className="py-2.5 px-3 font-medium">SĐT</th>
                    <th className="py-2.5 px-3 font-medium">{lang === "vi" ? "Trạng thái" : "Status"}</th>
                    <th className="py-2.5 px-4 font-medium text-right">
                      {lang === "vi" ? "Thao tác" : "Action"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredContacts.slice(0, visibleContactLimit).map((lead) => {
                    const isSelected = selectedContact?.id === lead.id;
                    return (
                      <tr
                        key={lead.id}
                        onClick={() => setSelectedContactId(lead.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-blue-50/70" : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 text-sm">{lead.fullName}</div>
                          <div className="text-slate-500">
                            {lead.city} · {lead.interest}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {lead.phone}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`font-medium ${
                              lead.friendStatus === "nurturing"
                                ? "text-emerald-700"
                                : lead.friendStatus === "connected"
                                  ? "text-blue-700"
                                  : lead.friendStatus === "requested"
                                    ? "text-amber-700"
                                    : "text-slate-600"
                            }`}
                          >
                            {lead.friendStatus === "nurturing"
                              ? lang === "vi"
                                ? "Đang chăm sóc AI"
                                : "AI Nurturing"
                              : lead.friendStatus === "connected"
                                ? lang === "vi"
                                  ? "Đã kết bạn"
                                  : "Connected"
                                : lead.friendStatus === "requested"
                                  ? lang === "vi"
                                    ? "Đã gửi lời mời"
                                    : "Requested"
                                  : lang === "vi"
                                    ? "Mới tìm thấy"
                                    : "Discovered"}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {lead.friendStatus === "discovered" ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateContact(lead.id, { friendStatus: "requested" });
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md"
                            >
                              {lang === "vi" ? "Kết bạn" : "Connect"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedContactId(lead.id);
                              }}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                            >
                              {lang === "vi" ? "Trò chuyện" : "Engage"}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredContacts.length > 20 && (
              <div className="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60">
                <span className="text-xs text-slate-600 font-mono tabular-nums">
                  {lang === "vi"
                    ? `Đang hiển thị ${Math.min(visibleContactLimit, filteredContacts.length)}/${filteredContacts.length} khách hàng`
                    : `Showing ${Math.min(visibleContactLimit, filteredContacts.length)}/${filteredContacts.length} contacts`}
                </span>
                {visibleContactLimit < filteredContacts.length ? (
                  <button
                    type="button"
                    onClick={() => setVisibleContactLimit((prev) => prev + 20)}
                    className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                  >
                    {lang === "vi"
                      ? `Tải thêm ${Math.min(20, filteredContacts.length - visibleContactLimit)} khách`
                      : `Load ${Math.min(20, filteredContacts.length - visibleContactLimit)} more`}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setVisibleContactLimit(20)}
                    className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    {lang === "vi" ? "Thu gọn" : "Collapse"}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 self-start">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">{t.autoInteractTitle}</h2>
              <span className="text-xs text-slate-500">Persona: {persona.name}</span>
            </div>

            {selectedContact ? (
              <>
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                  <div className="text-sm font-semibold text-slate-900">
                    {selectedContact.fullName} ·{" "}
                    <span className="font-mono text-xs font-normal text-slate-600">
                      {selectedContact.phone}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    {lang === "vi" ? "Trí nhớ tương tác trước:" : "Interaction Memory:"}{" "}
                    {selectedContact.lastInteractionSummary}
                  </div>
                </div>

                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: "comment", label: lang === "vi" ? "Bình luận tự nhiên" : "Natural Comment" },
                      { id: "dm", label: lang === "vi" ? "Nhắn tin chăm sóc" : "Nurture DM" },
                      { id: "friend_greeting", label: lang === "vi" ? "Chào bạn mới" : "Welcome Note" },
                    ] as const
                  ).map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setChannel(ch.id)}
                      className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        channel === ch.id
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === "vi"
                      ? "Bình luận / tin nhắn gần nhất của người này"
                      : "Latest Comment or Context"}
                  </label>
                  <textarea
                    rows={3}
                    value={contextMessage}
                    onChange={(e) => setContextMessage(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {replyError && (
                  <div className="p-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                    {replyError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={generating}
                  onClick={handleGenerateReplies}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors"
                >
                  {generating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <MessageSquare className="w-4 h-4" />
                  )}
                  <span>{t.generateReplyBtn}</span>
                </button>

                {aiReplies.length > 0 && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-100">
                    {aiReplies.map((item, idx) => (
                      <div key={idx} className="p-3.5 border border-slate-200 rounded-lg space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-900">{item.style}</span>
                          <span className="font-mono tabular-nums text-slate-500">
                            Delay {item.suggestedDelaySeconds}s
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed">{item.text}</p>
                        <button
                          type="button"
                          onClick={() => handleApplyReply(idx, item.text)}
                          className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                            sentIndex === idx
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-900 hover:bg-slate-800 text-white"
                          }`}
                        >
                          {sentIndex === idx && <Check className="w-3.5 h-3.5" />}
                          <span>
                            {sentIndex === idx
                              ? lang === "vi"
                                ? "Đã gửi & cập nhật trí nhớ AI"
                                : "Sent & Memory Updated"
                              : lang === "vi"
                                ? "Gửi tự nhiên & lưu trí nhớ"
                                : "Send & Save Memory"}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="py-8 text-center text-sm text-slate-500">
                {lang === "vi" ? "Chọn một liên hệ bên trái để bắt đầu tương tác." : "Select a contact to engage."}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Feature #1 Comment-to-CRM Auto-Closing & Anti-Poaching Phone Shield */}
      {activeTab === "comment-crm" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 self-start">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-blue-600" />
                <span>
                  {lang === "vi"
                    ? "Luồng bình luận mới cần quét chốt đơn"
                    : "Incoming Post Comments Stream"}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {lang === "vi"
                  ? "AI tự phát hiện SĐT & ý định mua hàng, tự ẩn bình luận chống đối thủ cướp khách, phân loại Nóng/Ấm/Lạnh và đẩy về CRM."
                  : "AI detects phone numbers & buying intent, hides vulnerable comments, scores lead heat, and pushes to CRM."}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === "vi" ? "Sản phẩm / Dịch vụ đang bán" : "Product / Service Context"}
              </label>
              <input
                type="text"
                value={productContext}
                onChange={(e) => setProductContext(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
              />
            </div>

            <form onSubmit={handleAddIncomingComment} className="space-y-2 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-semibold text-slate-800">
                {lang === "vi" ? "Thêm bình luận mới để quét thử" : "Add Comment to Analyze"}
              </div>
              <input
                type="text"
                value={newCommentAuthor}
                onChange={(e) => setNewCommentAuthor(e.target.value)}
                placeholder={lang === "vi" ? "Tên người bình luận (VD: Anh Tuấn)" : "Commenter name"}
                className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <textarea
                rows={2}
                value={newCommentText}
                onChange={(e) => setNewCommentText(e.target.value)}
                placeholder={
                  lang === "vi"
                    ? "Nội dung bình luận (VD: Giá sao vậy shop, gọi 0987654321 giúp mình)"
                    : "Comment text..."
                }
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === "vi" ? "Thêm vào hàng đợi quét" : "Add to Queue"}</span>
              </button>
            </form>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {incomingComments.map((c) => (
                <div key={c.id} className="p-3 text-xs space-y-1 bg-white">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{c.authorName}</span>
                    <span className="text-[11px] text-slate-400">{c.timeAgo}</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{c.text}</p>
                  {hiddenCommentIds[c.id] && (
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                      <EyeOff className="w-3 h-3" />
                      <span>
                        {lang === "vi" ? "Đã ẩn tự động chống cướp khách" : "Auto-hidden anti-poach"}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {commentScanError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {commentScanError}
              </div>
            )}

            <button
              type="button"
              disabled={scanningComments}
              onClick={handleScanCommentsToCrm}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl"
            >
              {scanningComments ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {scanningComments
                  ? lang === "vi"
                    ? "AI đang quét SĐT & phân loại khách..."
                    : "Scanning comments..."
                  : lang === "vi"
                    ? `AI Quét ${incomingComments.length} bình luận & Ẩn SĐT`
                    : `AI Scan ${incomingComments.length} Comments`}
              </span>
            </button>
          </div>

          <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                {lang === "vi"
                  ? "Kết quả phân loại khách hàng & Kịch bản chốt Inbox"
                  : "Lead Qualification & Auto-DM Closing"}
              </h2>
              {analyzedLeads.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-emerald-700 font-semibold">
                  {analyzedLeads.filter((l) => l.temperature === "hot").length}{" "}
                  {lang === "vi" ? "khách NÓNG" : "HOT leads"}
                </span>
              )}
            </div>

            {analyzedLeads.length > 0 ? (
              <div className="space-y-3.5">
                {analyzedLeads.map((lead) => {
                  const isHot = lead.temperature.toLowerCase() === "hot";
                  const isWarm = lead.temperature.toLowerCase() === "warm";
                  const saved = Boolean(savedLeadIds[lead.id]);
                  return (
                    <div
                      key={lead.id}
                      className="p-4 border border-slate-200 rounded-xl space-y-3 bg-slate-50/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{lead.authorName}</span>
                          <span
                            className={`text-xs font-bold uppercase ${
                              isHot
                                ? "text-red-600"
                                : isWarm
                                  ? "text-amber-600"
                                  : "text-slate-500"
                            }`}
                          >
                            {isHot
                              ? lang === "vi"
                                ? "● NÓNG"
                                : "● HOT"
                              : isWarm
                                ? lang === "vi"
                                  ? "● ẤM"
                                  : "● WARM"
                                : lang === "vi"
                                  ? "● LẠNH"
                                  : "● COLD"}
                          </span>
                          {lead.detectedPhone && (
                            <span className="font-mono text-xs font-semibold text-blue-700">
                              {lead.detectedPhone}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {lead.shouldHideComment && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                              <EyeOff className="w-3.5 h-3.5" />
                              {lang === "vi" ? "Đã ẩn bình luận" : "Hidden"}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={saved}
                            onClick={() => handlePushCommentLeadToCrm(lead)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-emerald-600 rounded-lg whitespace-nowrap"
                          >
                            {saved ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                            <span>
                              {saved
                                ? lang === "vi"
                                  ? "Đã đẩy về CRM"
                                  : "Saved to CRM"
                                : lang === "vi"
                                  ? "Đẩy về CRM"
                                  : "Push to CRM"}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="text-xs text-slate-600">
                        <strong>{lang === "vi" ? "Nhu cầu:" : "Intent:"}</strong> {lead.intentSummary}
                        {lead.shouldHideComment && lead.hideReason ? ` · ${lead.hideReason}` : ""}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                        <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
                          <div className="font-semibold text-slate-700">
                            {lang === "vi" ? "Trả lời công khai an toàn:" : "Public Safe Reply:"}
                          </div>
                          <p className="text-slate-600 leading-relaxed">{lead.publicSafeReply}</p>
                        </div>
                        <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-200 space-y-1">
                          <div className="font-semibold text-blue-800">
                            {lang === "vi" ? "Tin nhắn Inbox chốt đơn tự động:" : "Auto-DM Closing Message:"}
                          </div>
                          <p className="text-slate-800 leading-relaxed">{lead.dmClosingMessage}</p>
                        </div>
                      </div>

                      {/* Stock-Aware Auto-Quote & Real-Time Telegram/Zalo Alert Bar */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleGenerateAndCopyQuote(lead)}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg"
                        >
                          {copiedQuoteId === lead.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copiedQuoteId === lead.id
                              ? lang === "vi"
                                ? "Đã chép báo giá chuẩn kho"
                                : "Copied Stock Quote"
                              : lang === "vi"
                                ? "Tạo & Chép Báo Giá Chuẩn Kho"
                                : "Generate & Copy Stock Quote"}
                          </span>
                        </button>

                        {(isHot || isWarm) && (
                          <button
                            type="button"
                            disabled={alertingLeadId === lead.id}
                            onClick={() => handleSendManualAlert(lead)}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-60 rounded-lg"
                          >
                            {alertingLeadId === lead.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <BellRing className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {lang === "vi" ? "Bắn Telegram / Zalo OA" : "Alert Telegram / Zalo"}
                            </span>
                          </button>
                        )}
                      </div>

                      {quotePreviewById[lead.id] && (
                        <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-xs space-y-1">
                          <div className="font-semibold text-amber-900">
                            {lang === "vi"
                              ? "Mẫu Báo Giá Tự Động (Khớp SKU & Giá Sỉ/Lẻ trong Kho):"
                              : "Auto-Matched Product Catalog Quote:"}
                          </div>
                          <p className="text-slate-800 whitespace-pre-line leading-relaxed">
                            {quotePreviewById[lead.id]}
                          </p>
                        </div>
                      )}

                      {alertStatusById[lead.id] && (
                        <div
                          className={`p-2.5 rounded-lg text-xs border ${
                            alertStatusById[lead.id].ok
                              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                              : "bg-amber-50 border-amber-200 text-amber-900"
                          }`}
                        >
                          {alertStatusById[lead.id].text}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                {lang === "vi"
                  ? "Bấm 'AI Quét bình luận & Ẩn SĐT' bên trái để tự động phân loại khách Nóng/Ấm/Lạnh, ẩn số điện thoại chống cướp khách và soạn sẵn tin nhắn chốt đơn."
                  : "Click 'AI Scan Comments' on the left to score leads, hide phone numbers, and draft closing DMs."}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Feature #5 Smart Drip Funnel (Day 1 -> Day 3 -> Day 7) */}
      {activeTab === "drip-funnel" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 self-start">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-600" />
                <span>
                  {lang === "vi"
                    ? "Cấu hình Phễu Chăm Sóc Bạn Bè Tự Động"
                    : "Smart 7-Day Friend Drip Funnel"}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {lang === "vi"
                  ? "Tự chạy chuỗi nuôi dưỡng Ngày 1 (Chào hỏi) → Ngày 3 (Tặng giá trị) → Ngày 7 (Gợi mở tương tác) và tự dừng ngay khi khách phản hồi."
                  : "Automate Day 1 (Welcome) → Day 3 (Value Gift) → Day 7 (Soft Engagement) and stop automatically when the lead replies."}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === "vi" ? "Chọn bạn bè trong CRM" : "Select CRM Contact"}
              </label>
              <select
                value={dripContact?.id || ""}
                onChange={(e) => setDripContactId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} — {c.interest} ({c.city})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {lang === "vi" ? "Tài liệu / Giá trị tặng kèm ở Ngày 3" : "Day 3 Value Gift / Offer"}
              </label>
              <textarea
                rows={2}
                value={valueOffer}
                onChange={(e) => setValueOffer(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
              />
            </div>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  {lang === "vi"
                    ? "Tự động dừng phễu khi khách trả lời"
                    : "Auto-stop funnel on reply"}
                </div>
                <div className="text-[11px] text-slate-500">
                  {lang === "vi"
                    ? "Tránh nhắn tự động chồng chéo khi bạn đã vào trò chuyện trực tiếp."
                    : "Prevents automated messages once the contact engages back."}
                </div>
              </div>
              <input
                type="checkbox"
                checked={autoStopOnReply}
                onChange={(e) => setAutoStopOnReply(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
            </label>

            {dripError && (
              <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">
                {dripError}
              </div>
            )}

            <button
              type="button"
              disabled={dripLoading || !dripContact}
              onClick={handleGenerateDripFunnel}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl"
            >
              {dripLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>
                {dripLoading
                  ? lang === "vi"
                    ? "AI đang thiết kế chuỗi 3 chặng..."
                    : "Generating 7-day sequence..."
                  : lang === "vi"
                    ? "AI Tạo phễu Ngày 1 → Ngày 3 → Ngày 7"
                    : "Generate Day 1 → 3 → 7 Funnel"}
              </span>
            </button>
          </div>

          <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {dripPlan?.sequenceName ||
                    (lang === "vi" ? "Lộ trình chăm sóc tự nhiên 7 ngày" : "7-Day Nurture Timeline")}
                </h2>
                {dripContact && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    {dripContact.fullName} · {dripContact.phone}
                  </p>
                )}
              </div>
              {dripPlan && autoStopOnReply && (
                <button
                  type="button"
                  onClick={() => setDripStoppedByReply((v) => !v)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    dripStoppedByReply
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {dripStoppedByReply
                    ? lang === "vi"
                      ? "Khách đã trả lời · Phễu đã tự dừng"
                      : "Replied · Funnel Auto-Stopped"
                    : lang === "vi"
                      ? "Đánh dấu khách đã trả lời (Dừng phễu)"
                      : "Mark Replied (Stop Funnel)"}
                </button>
              )}
            </div>

            {dripPlan ? (
              <div className="space-y-3">
                {dripPlan.steps.map((step, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-xl border space-y-2.5 ${
                      step.sent
                        ? "border-emerald-200 bg-emerald-50/40"
                        : dripStoppedByReply
                          ? "border-slate-200 bg-slate-50 opacity-60"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-bold text-slate-900">
                        <span className="font-mono text-blue-700 mr-1.5">
                          {lang === "vi" ? `Ngày ${step.day}` : `Day ${step.day}`}
                        </span>
                        {step.stageTitle}
                      </div>
                      <span className="font-mono tabular-nums text-slate-500">{step.sendWindow}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{step.objective}</div>
                    <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                      {step.messageText}
                    </p>
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        disabled={Boolean(step.sent) || dripStoppedByReply}
                        onClick={() => handleMarkDripStepSent(idx)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-emerald-600 rounded-lg"
                      >
                        {step.sent ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
                        <span>
                          {step.sent
                            ? lang === "vi"
                              ? "Đã gửi & ghi nhớ CRM"
                              : "Sent & Logged"
                            : dripStoppedByReply
                              ? lang === "vi"
                                ? "Đã dừng tự động"
                                : "Auto-Stopped"
                              : lang === "vi"
                                ? `Kích hoạt gửi Ngày ${step.day}`
                                : `Send Day ${step.day}`}
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                {lang === "vi"
                  ? "Chọn bạn bè bên trái và bấm 'AI Tạo phễu Ngày 1 → Ngày 3 → Ngày 7' để tự động cá nhân hóa chuỗi tin nhắn chăm sóc."
                  : "Pick a contact on the left and generate a personalized 7-day nurture sequence."}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1.2: B2B/HORECA Sales Kanban & 14-21 Day Reorder Reminder */}
      {activeTab === "kanban" && (
        <B2BSalesKanbanTab
          lang={lang}
          contacts={contacts}
          persona={persona}
          onUpdateContact={onUpdateContact}
          onFeedback={setImportFeedback}
        />
      )}

      {/* TAB 1.5: Unified Multi-Channel Inbox & Slash Quick-Reply Macros */}
      {activeTab === "inbox" && (
        <UnifiedInboxTab
          lang={lang}
          contacts={contacts}
          catalog={catalog}
          persona={persona}
          onUpdateContact={onUpdateContact}
          onFeedback={setImportFeedback}
        />
      )}

      {/* TAB 4: Product Catalog, Live Auto-Quote & 1-Click B2B PDF Quotation Builder */}
      {activeTab === "catalog" && (
        <div className="space-y-6">
          <B2BQuotationBuilder
            lang={lang}
            contacts={contacts}
            catalog={catalog}
            persona={persona}
            websiteUrl={syncUrl}
            onFeedback={setImportFeedback}
          />

          {/* Live Website Sync Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-700" />
                  <span>
                    {lang === "vi"
                      ? "Kho Sản Phẩm & Bảng Giá Sỉ/Lẻ Tự Động Báo Giá (Auto-Quote)"
                      : "Product Catalog & Stock-Aware Auto-Quote"}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {lang === "vi"
                    ? "Mỗi khi khách hỏi giá ở Comment-to-CRM, hệ thống tự đối chiếu từ khóa, giá sỉ/lẻ & tồn kho thực tế tại đây để xuất báo giá chuẩn kèm link UTM."
                    : "When leads ask for pricing in Comment-to-CRM, SocialFlow matches SKUs, wholesale/retail prices, and live stock here."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="url"
                  value={syncUrl}
                  onChange={(e) => setSyncUrl(e.target.value)}
                  placeholder="https://www.roarcoffee.vn"
                  className="min-h-[40px] w-60 px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
                <button
                  type="button"
                  disabled={syncingSite}
                  onClick={handleSyncWebsiteCatalog}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg whitespace-nowrap"
                >
                  {syncingSite ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {lang === "vi" ? "Đồng bộ Website thực tế" : "Sync Live Website"}
                  </span>
                </button>
              </div>
            </div>

            {syncSiteResult && (
              <div
                className={`p-3 rounded-lg text-xs border space-y-1 ${
                  syncSiteResult.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-red-50 border-red-200 text-red-800"
                }`}
              >
                <div className="font-semibold">{syncSiteResult.detail}</div>
                {syncSiteResult.title && (
                  <div className="text-slate-700">
                    <strong>Title:</strong> {syncSiteResult.title}
                  </div>
                )}
                {syncSiteResult.description && (
                  <div className="text-slate-600">
                    <strong>Meta:</strong> {syncSiteResult.description}
                  </div>
                )}
              </div>
            )}
          </div>

          <CogsPricingCalculator
            lang={lang}
            catalog={catalog}
            onApplyPricingToSku={(productId, pricing) => {
              updateCatalogState(
                catalog.map((item) =>
                  item.id === productId
                    ? {
                        ...item,
                        unitCostVnd: pricing.unitCostVnd,
                        retailPriceVnd: pricing.retailPriceVnd,
                        wholesalePriceVnd: pricing.wholesalePriceVnd,
                      }
                    : item,
                ),
              );
              setImportFeedback(
                lang === "vi"
                  ? "Đã áp dụng giá vốn COGS & giá sỉ/lẻ mới vào Kho SKU."
                  : "Applied updated COGS and retail/wholesale pricing to SKU.",
              );
            }}
          />

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Left: Quick Add SKU Form */}
            <form
              onSubmit={handleAddProduct}
              className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5 self-start"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                {lang === "vi" ? "Thêm Sản Phẩm / Gói Sỉ Mới" : "Add Product / Wholesale SKU"}
              </h3>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {lang === "vi" ? "Mã SKU" : "SKU Code"}
                  </label>
                  <input
                    type="text"
                    value={newSkuCode}
                    onChange={(e) => setNewSkuCode(e.target.value)}
                    placeholder="ROAR-CB-500"
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {lang === "vi" ? "Nhóm hàng" : "Category"}
                  </label>
                  <select
                    value={newSkuCategory}
                    onChange={(e) =>
                      setNewSkuCategory(e.target.value as CatalogProduct["category"])
                    }
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  >
                    <option value="B2C Rang Mộc">B2C Rang Mộc</option>
                    <option value="B2B HORECA / Sỉ">B2B HORECA / Sỉ</option>
                    <option value="Quà Tặng">Quà Tặng</option>
                    <option value="Tiện Lợi">Tiện Lợi</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {lang === "vi" ? "Tên sản phẩm" : "Product Name"}
                </label>
                <input
                  type="text"
                  required
                  value={newSkuName}
                  onChange={(e) => setNewSkuName(e.target.value)}
                  placeholder="VD: ROAR Cold Brew Túi Lọc 250g"
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {lang === "vi" ? "Giá lẻ (đ)" : "Retail"}
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={newSkuRetail}
                    onChange={(e) => setNewSkuRetail(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {lang === "vi" ? "Giá sỉ (đ)" : "Wholesale"}
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={newSkuWholesale}
                    onChange={(e) => setNewSkuWholesale(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {lang === "vi" ? "Đơn vị" : "Unit"}
                  </label>
                  <input
                    type="text"
                    value={newSkuUnit}
                    onChange={(e) => setNewSkuUnit(e.target.value)}
                    className="w-full min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {lang === "vi"
                    ? "Từ khóa nhận diện bình luận (cách nhau dấu phẩy)"
                    : "Auto-match keywords (comma-separated)"}
                </label>
                <input
                  type="text"
                  value={newSkuKeywords}
                  onChange={(e) => setNewSkuKeywords(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {lang === "vi" ? "Điểm nhấn bán hàng ngắn" : "Sales Highlight Note"}
                </label>
                <textarea
                  rows={2}
                  value={newSkuNote}
                  onChange={(e) => setNewSkuNote(e.target.value)}
                  placeholder="VD: Hỗ trợ mẫu thử 500g miễn phí cho chủ quán mới..."
                  className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === "vi" ? "Lưu SKU vào Kho Auto-Quote" : "Save SKU to Catalog"}</span>
              </button>
            </form>

            {/* Right: Active Catalog List */}
            <div className="xl:col-span-8 space-y-3">
              {catalog.map((item) => (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        {item.sku}
                      </span>
                      <span className="text-[11px] font-semibold text-amber-800">
                        {item.category}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleProductStock(item.id)}
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                          item.inStock
                            ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                            : "bg-red-50 border-red-200 text-red-700"
                        }`}
                      >
                        {item.inStock
                          ? lang === "vi"
                            ? `Còn hàng (${item.stockQty})`
                            : `In Stock (${item.stockQty})`
                          : lang === "vi"
                            ? "Tạm hết hàng"
                            : "Out of Stock"}
                      </button>
                    </div>

                    <div className="text-sm font-bold text-slate-900">{item.name}</div>
                    <p className="text-xs text-slate-600">{item.shortNote}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-0.5">
                      <span className="font-mono tabular-nums text-slate-800">
                        <strong>{lang === "vi" ? "Lẻ:" : "Retail:"}</strong>{" "}
                        {formatVnd(item.retailPriceVnd)}/{item.unit}
                      </span>
                      <span className="font-mono tabular-nums text-emerald-700">
                        <strong>{lang === "vi" ? "Sỉ B2B:" : "Wholesale:"}</strong>{" "}
                        {formatVnd(item.wholesalePriceVnd)}/{item.unit}
                      </span>
                      <a
                        href={item.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                      >
                        <span>UTM Link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="inline-flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                      <button
                        type="button"
                        onClick={() => handleAdjustProductQty(item.id, -10)}
                        className="min-h-[34px] px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                        title="-10"
                      >
                        -10
                      </button>
                      <span className="px-2.5 text-xs font-mono tabular-nums text-slate-900">
                        {item.stockQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdjustProductQty(item.id, 10)}
                        className="min-h-[34px] px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                        title="+10"
                      >
                        +10
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteProduct(item.id)}
                      className="min-h-[34px] p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title={lang === "vi" ? "Xóa sản phẩm" : "Delete product"}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: Orders Ledger, Delivery Note PDF & Roast-Date QR Labels */}
      {activeTab === "orders" && (
        <OrdersAndLabelsTab
          lang={lang}
          contacts={contacts}
          catalog={catalog}
          persona={persona}
          onUpdateContact={onUpdateContact}
          onFeedback={setImportFeedback}
          onOpenSelfOrderPortal={onOpenSelfOrderPortal}
        />
      )}

      {/* TAB: Affiliates / CTV & Referral Commission Program */}
      {activeTab === "affiliates" && (
        <AffiliatesCommissionTab
          lang={lang}
          onOpenSelfOrderPortal={(params) => onOpenSelfOrderPortal?.(params)}
          onFeedback={setImportFeedback}
        />
      )}
    </div>
  );
}
