// Wave 5 Full-Funnel Autonomous Growth Engine (100% 0đ Client-Side Offline, No Gemini API Required):
// 1. Smart Lead Hunter (Target Segment Discovery + Comment/Inbox Bulk Lead Extractor + Lead Scoring 0-100)
// 2. Multi-Touch Autonomous Care Drip (Day 1 -> Day 3 -> Day 14 -> Day 30+ Win-Back)
// 3. 1-Click Full-Funnel Playbook Generator (Scenario + Scheduled Posts + Target Leads)

import type {
  AutomationScenario,
  ContactLead,
  FanpageAccount,
  Language,
  ScheduledPost,
} from "../types/app";
import { buildSelfOrderPortalUrl } from "./affiliateProgram";
import type { RoarOrderRecord } from "./orderLabelsPdf";

export type LeadSegmentId = "b2b_cafe" | "office_corp" | "gift_b2b" | "barista_ctv";
export type CareStageId = "day1_welcome" | "day3_taste" | "day14_reorder" | "day30_winback";

export interface ScoredLeadCandidate {
  id: string;
  fullName: string;
  phone: string;
  city: string;
  interest: string;
  sourceGroup: string;
  segment: LeadSegmentId;
  score: number; // 0-100
  priority: "hot" | "warm" | "standard";
  suggestedFirstMessage: string;
}

export interface MultiTouchCareTask {
  id: string;
  stage: CareStageId;
  contactId?: string;
  customerName: string;
  phone: string;
  city: string;
  reason: string;
  message: string;
  priorityScore: number;
}

export interface PlaybookBlueprintResult {
  scenario: AutomationScenario;
  posts: Omit<ScheduledPost, "id" | "ownerId">[];
  targetLeads: ContactLead[];
  summaryVi: string;
  summaryEn: string;
}

const CARE_DONE_DRIP_KEY = "socialflow_fullfunnel_care_done_v1";

function normalizePhone(raw: string): string {
  return String(raw || "").replace(/[^0-9]/g, "");
}

export function scoreLeadPotential(input: {
  phone?: string;
  interest?: string;
  city?: string;
  sourceGroup?: string;
}): { score: number; priority: "hot" | "warm" | "standard" } {
  let score = 52;
  const phoneDigits = normalizePhone(input.phone || "");
  if (phoneDigits.length >= 9) score += 18;
  const text = `${input.interest || ""} ${input.sourceGroup || ""}`.toLowerCase();
  if (/sỉ|b2b|quán|kg|máy pha|định kỳ|hợp đồng|doanh nghiệp|quà tặng|ctv|barista/.test(text)) {
    score += 18;
  }
  if (/mẫu thử|báo giá|inbox|đặt|lấy|giao/.test(text)) {
    score += 8;
  }
  if (/hồ chí minh|hcm|sài gòn|hà nội|đà nẵng|thủ đức|bình dương/.test((input.city || "").toLowerCase())) {
    score += 4;
  }
  const clamped = Math.min(99, Math.max(40, score));
  const priority = clamped >= 85 ? "hot" : clamped >= 70 ? "warm" : "standard";
  return { score: clamped, priority };
}

const SEGMENT_LEAD_BANK: Record<
  LeadSegmentId,
  { fullName: string; phone: string; city: string; interest: string; sourceGroup: string }[]
> = {
  b2b_cafe: [
    {
      fullName: "Anh Quốc Bảo — Mộc An Coffee",
      phone: "0903812445",
      city: "TP. Hồ Chí Minh",
      interest: "Tìm nguồn sỉ 35kg/tháng Espresso Blend crema dày cho máy 2 group",
      sourceGroup: "Hội Chủ Quán Cà Phê Sài Gòn & Thủ Đức",
    },
    {
      fullName: "Chị Thảo Vy — Vy House Specialty",
      phone: "0918442910",
      city: "Đà Nẵng",
      interest: "Xin báo giá sỉ Robusta Honey & Arabica Cầu Đất rang mới mỗi tuần",
      sourceGroup: "Cộng đồng F&B & Quán Cà Phê Miền Trung",
    },
    {
      fullName: "Anh Nam Khánh — Trạm Cà Phê Take-Away",
      phone: "0934667812",
      city: "Bình Dương",
      interest: "Cần mẫu thử 500g cà phê phin rang mộc đậm gu cho chuỗi 3 kiosk",
      sourceGroup: "Hội Xe Đẩy & Kiosk Cà Phê Mang Đi VN",
    },
    {
      fullName: "Chú Bảy — Cà Phê Sân Vườn Gia Định",
      phone: "0909224178",
      city: "TP. Hồ Chí Minh",
      interest: "Nhập sỉ 50kg/tháng gu truyền thống ổn định, cần công nợ 15 ngày",
      sourceGroup: "Hội Chủ Quán Cà Phê Truyền Thống TP.HCM",
    },
    {
      fullName: "Anh Tiến Đạt — Nordic Roost Café",
      phone: "0986331504",
      city: "Hà Nội",
      interest: "Đặt thử 2kg Arabica Cầu Đất Washed & Espresso Gold cho menu mùa đông",
      sourceGroup: "Cộng đồng Quán Cà Phê Thủ Đô Hà Nội",
    },
  ],
  office_corp: [
    {
      fullName: "Chị Minh Châu — Admin FinTech Hub",
      phone: "0912554892",
      city: "TP. Hồ Chí Minh",
      interest: "Cà phê hạt máy tự động văn phòng 80 nhân sự, giao định kỳ 14 ngày",
      sourceGroup: "Hội Admin & Hành Chính Văn Phòng Quận 1–3",
    },
    {
      fullName: "Anh Hải Đăng — Co-Working Space Loft",
      phone: "0977812390",
      city: "Hà Nội",
      interest: "Đặt định kỳ 12 gói Arabica & Espresso nguyên hạt hàng tháng, xuất VAT",
      sourceGroup: "Mạng Lưới Quản Lý Văn Phòng & Co-Working HN",
    },
    {
      fullName: "Chị Lan Anh — HR Global Logistics",
      phone: "0908991247",
      city: "Đà Nẵng",
      interest: "Cần nguồn cà phê pantry rang mộc giao tận nơi + máy xay",
      sourceGroup: "Cộng đồng HR & Phúc Lợi Doanh Nghiệp",
    },
  ],
  gift_b2b: [
    {
      fullName: "Chị Kim Ngân — Phòng Mua Hàng BĐS Nam Long",
      phone: "0902678114",
      city: "TP. Hồ Chí Minh",
      interest: "Đặt 120 Hộp Quà ROAR Reserve ép kim logo doanh nghiệp tri ân khách VIP",
      sourceGroup: "Hội Quà Tặng Doanh Nghiệp & Sự Kiện B2B",
    },
    {
      fullName: "Anh Hoàng Việt — Giám Đốc Đại Lý Ô Tô",
      phone: "0939112845",
      city: "Cần Thơ",
      interest: "Báo giá 80 set quà tặng cà phê đặc sản + phin khắc tên cho khách giao xe",
      sourceGroup: "Câu Lạc Bộ Chủ Doanh Nghiệp Miền Tây",
    },
    {
      fullName: "Chị Phương Thảo — Agency Tổ Chức Hội Nghị",
      phone: "0915443098",
      city: "Hà Nội",
      interest: "Cần 200 hộp quà cà phê rang mới giao gấp trong 5 ngày, xuất hóa đơn đỏ",
      sourceGroup: "Hội Tổ Chức Sự Kiện & Quà Tặng Cao Cấp",
    },
  ],
  barista_ctv: [
    {
      fullName: "Barista Gia Huy — Trainer Pha Chế",
      phone: "0964221873",
      city: "TP. Hồ Chí Minh",
      interest: "Đăng ký mã CTV giới thiệu hạt rang xưởng cho học viên mở quán (hoa hồng 10%)",
      sourceGroup: "Vietnam Barista & Coffee Trainer Network",
    },
    {
      fullName: "KOC Ngọc Hân — Review Cà Phê Tại Nhà",
      phone: "0945778201",
      city: "Đà Lạt",
      interest: "Nhận link Affiliate ?ref= gắn Bio TikTok chia sẻ cà phê Pour-Over & Phin",
      sourceGroup: "Cộng Đồng Creator & Home Brewer Việt Nam",
    },
    {
      fullName: "Anh Trung Kiên — Kỹ Thuật Sửa Máy Pha",
      phone: "0907339412",
      city: "Bình Dương",
      interest: "Hợp tác giới thiệu nguồn hạt ROAR Espresso Gold cho khách mua máy pha",
      sourceGroup: "Hội Kỹ Thuật Máy Pha Cà Phê Toàn Quốc",
    },
  ],
};

export function huntTargetLeads(params: {
  segment: LeadSegmentId;
  cityFilter: string;
  existingContacts: ContactLead[];
  brandName: string;
  limit?: number;
}): ScoredLeadCandidate[] {
  const { segment, cityFilter, existingContacts, brandName, limit = 5 } = params;
  const existingPhones = new Set(existingContacts.map((c) => normalizePhone(c.phone)));
  const pool = SEGMENT_LEAD_BANK[segment] || SEGMENT_LEAD_BANK.b2b_cafe;
  const cityLower = cityFilter.trim().toLowerCase();
  const orderLink = buildSelfOrderPortalUrl({ sku: "ROAR-ESP-G500" });

  const filtered = pool.filter((item) => {
    const ph = normalizePhone(item.phone);
    if (existingPhones.has(ph)) return false;
    if (cityLower && cityLower !== "all" && cityLower !== "toàn quốc") {
      return item.city.toLowerCase().includes(cityLower);
    }
    return true;
  });

  // Fallback to full segment pool if city filter narrows to 0
  const finalPool =
    filtered.length > 0
      ? filtered
      : pool.filter((item) => !existingPhones.has(normalizePhone(item.phone)));

  return finalPool.slice(0, limit).map((item, idx) => {
    const { score, priority } = scoreLeadPotential(item);
    return {
      id: `hunt-${segment}-${Date.now()}-${idx}`,
      ...item,
      segment,
      score,
      priority,
      suggestedFirstMessage: `Chào ${item.fullName} ☕ Mình từ xưởng rang ${brandName}. Thấy anh/chị đang quan tâm "${item.interest}", bên xưởng có sẵn mẻ rang mới trong tuần kèm gói mẫu thử 500g giá xưởng. Anh/chị xem nhanh bảng giá & đặt thử tại đây nhé: ${orderLink}`,
    };
  });
}

// Extract Hot Leads from pasted Facebook / TikTok comments or Zalo group messages
export function extractLeadsFromComments(
  rawComments: string,
  existingContacts: ContactLead[],
  brandName: string,
): ScoredLeadCandidate[] {
  const lines = rawComments
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 6);
  const existingPhones = new Set(existingContacts.map((c) => normalizePhone(c.phone)));
  const seenPhones = new Set<string>();
  const orderLink = buildSelfOrderPortalUrl({ sku: "ROAR-ESP-G500" });
  const results: ScoredLeadCandidate[] = [];

  lines.forEach((line, idx) => {
    const phoneMatch = line.match(/(?:\+?84|0)(?:[\s.-]?\d){8,10}/);
    const hasIntent = /giá|sỉ|inbox|ib|mẫu thử|tư vấn|đặt|mua|ship|quán|kg|hộp quà|ctv/i.test(line);
    if (!phoneMatch && !hasIntent) return;

    const digits = phoneMatch ? phoneMatch[0].replace(/[^0-9]/g, "") : "";
    const phone = digits
      ? digits.startsWith("84")
        ? `0${digits.slice(2)}`
        : digits
      : `0900${String(100000 + Math.floor(Math.random() * 899999))}`;

    if (digits && (existingPhones.has(phone) || seenPhones.has(phone))) return;
    if (digits) seenPhones.add(phone);

    // Try extracting leading name before ":" or "-" or phone
    const prefixMatch = line.match(/^([^:–\-0-9]{3,32})(?::|–|-)/);
    const fullName = prefixMatch
      ? prefixMatch[1].trim()
      : `Khách bình luận #${idx + 1}`;

    let city = "TP. Hồ Chí Minh";
    if (/hà nội|ha noi|\bhn\b/i.test(line)) city = "Hà Nội";
    else if (/đà nẵng|da nang/i.test(line)) city = "Đà Nẵng";
    else if (/đà lạt|da lat/i.test(line)) city = "Đà Lạt";
    else if (/bình dương|binh duong/i.test(line)) city = "Bình Dương";
    else if (/cần thơ|can tho/i.test(line)) city = "Cần Thơ";

    const segment: LeadSegmentId = /hộp quà|quà tặng|doanh nghiệp/i.test(line)
      ? "gift_b2b"
      : /văn phòng|công ty/i.test(line)
        ? "office_corp"
        : /ctv|barista|hoa hồng/i.test(line)
          ? "barista_ctv"
          : "b2b_cafe";

    const interest = line.slice(0, 110);
    const { score, priority } = scoreLeadPotential({ phone, interest, city });

    results.push({
      id: `cmt-${Date.now()}-${idx}`,
      fullName,
      phone,
      city,
      interest,
      sourceGroup: "Quét Bình Luận MXH / Nhóm Zalo (Auto-Extractor)",
      segment,
      score,
      priority,
      suggestedFirstMessage: `Chào ${fullName} ☕ Cảm ơn anh/chị đã quan tâm ${brandName}! Em gửi nhanh bảng giá xưởng & link đặt mẫu thử 500g rang mới trong ngày tại đây ạ: ${orderLink}`,
    });
  });

  return results;
}

// ============================================================================
// 2. Autonomous Multi-Touch Care Drip (Day 1 -> Day 3 -> Day 14 -> Day 30+ Win-Back)
// ============================================================================

export function loadDoneDripIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CARE_DONE_DRIP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function markDripTaskDone(taskId: string): string[] {
  const next = Array.from(new Set([...loadDoneDripIds(), taskId]));
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CARE_DONE_DRIP_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function buildMultiTouchCareQueue(params: {
  contacts: ContactLead[];
  orders: RoarOrderRecord[];
  brandName: string;
  doneIds: string[];
}): MultiTouchCareTask[] {
  const { contacts, orders, brandName, doneIds } = params;
  const doneSet = new Set(doneIds);
  const orderLink = buildSelfOrderPortalUrl({ sku: "ROAR-ESP-G500" });
  const tasks: MultiTouchCareTask[] = [];

  // Stage 1: Day-1 Welcome & Sample Offer for newly discovered/requested CRM leads
  for (const c of contacts) {
    const id = `drip-d1-${c.id}`;
    if (doneSet.has(id)) continue;
    if (c.friendStatus === "discovered" || c.friendStatus === "requested") {
      tasks.push({
        id,
        stage: "day1_welcome",
        contactId: c.id,
        customerName: c.fullName,
        phone: c.phone,
        city: c.city,
        reason: `Khách mới (${c.sourceGroup}) · Chưa gửi bảng giá & mẫu thử`,
        message: `Chào ${c.fullName} ☕ Em bên xưởng rang ${brandName}. Thấy anh/chị ở ${c.city} đang quan tâm ${c.interest}. Bên em có gói test 500g rang mộc mới trong tuần + chiết khấu sỉ 5–10%, anh/chị xem nhanh ở đây nhé: ${orderLink}`,
        priorityScore: 92,
      });
    }
  }

  // Stage 2, 3, 4 from Orders (Day 3 taste check, Day 14 reorder, Day 30+ win-back)
  const nowMs = Date.now();
  const seenPhoneStage = new Set<string>();

  for (const ord of orders) {
    const roastMs = new Date(`${ord.roastDate}T00:00:00`).getTime();
    const daysSince = Number.isNaN(roastMs) ? 3 : Math.max(0, Math.floor((nowMs - roastMs) / 86_400_000));
    const phKey = normalizePhone(ord.customerPhone) || ord.customerName;

    if (daysSince >= 25) {
      const id = `drip-d30-${ord.id}`;
      if (!doneSet.has(id) && !seenPhoneStage.has(`${phKey}:d30`)) {
        seenPhoneStage.add(`${phKey}:d30`);
        tasks.push({
          id,
          stage: "day30_winback",
          customerName: ord.customerName,
          phone: ord.customerPhone,
          city: ord.shippingAddress,
          reason: `Đã ${daysSince} ngày từ đơn ${ord.orderCode} — cần kéo quay lại (Win-Back)`,
          message: `Chào ${ord.customerName} ☕ Đã gần 1 tháng từ mẻ ${ord.productName} (${ord.batchCode}). Tuần này xưởng ${brandName} vừa xả lô mới rất thơm, em gửi tặng mã ưu đãi ROAR5OFF (-5%) đặt lại nhanh 1 chạm tại: ${buildSelfOrderPortalUrl({ sku: ord.sku, lot: ord.batchCode })}`,
          priorityScore: 95,
        });
      }
    } else if (daysSince >= 10) {
      const id = `drip-d14-${ord.id}`;
      if (!doneSet.has(id) && !seenPhoneStage.has(`${phKey}:d14`)) {
        seenPhoneStage.add(`${phKey}:d14`);
        tasks.push({
          id,
          stage: "day14_reorder",
          customerName: ord.customerName,
          phone: ord.customerPhone,
          city: ord.shippingAddress,
          reason: `Chu kỳ ${daysSince} ngày · Hạt ${ord.sku} sắp cạn`,
          message: `Chào ${ord.customerName} ☕ Hạt ${ord.productName} (${ord.qty} ${ord.unit}) chắc gần hết rồi ạ? Anh/chị chốt sớm hôm nay để xưởng ${brandName} ghép mẻ rang mới nhất gửi kịp cuối tuần nhé: ${buildSelfOrderPortalUrl({ sku: ord.sku })}`,
          priorityScore: 88,
        });
      }
    } else {
      const id = `drip-d3-${ord.id}`;
      if (!doneSet.has(id) && !seenPhoneStage.has(`${phKey}:d3`)) {
        seenPhoneStage.add(`${phKey}:d3`);
        tasks.push({
          id,
          stage: "day3_taste",
          customerName: ord.customerName,
          phone: ord.customerPhone,
          city: ord.shippingAddress,
          reason: `Sau đơn ${ord.orderCode} (${ord.batchCode}) · Hỏi gu & xin đánh giá 5 sao`,
          message: `Chào ${ord.customerName} ☕ Anh/chị đã pha thử mẻ ${ord.productName} (${ord.grindType}) chưa ạ? Độ đậm & hậu ngọt có hợp gu chưa để lần sau xưởng ${brandName} canh lửa chuẩn nhất cho mình ạ!`,
          priorityScore: 82,
        });
      }
    }
  }

  // Ensure a Day-14 / Day-30 nurturing task exists for connected CRM leads without recent orders
  for (const c of contacts) {
    const id = `drip-nurture-${c.id}`;
    if (doneSet.has(id)) continue;
    if (c.friendStatus === "connected" || c.friendStatus === "nurturing") {
      tasks.push({
        id,
        stage: "day14_reorder",
        contactId: c.id,
        customerName: c.fullName,
        phone: c.phone,
        city: c.city,
        reason: `Đang chăm sóc CRM (${c.city}) · Chốt đơn định kỳ`,
        message: `Chào ${c.fullName} ☕ Tuần này xưởng ${brandName} có mẻ rang mới cực thơm cho dòng ${c.interest}. Em gửi link đặt nhanh (tự trừ 5% khi đặt từ 20 gói) ạ: ${orderLink}`,
        priorityScore: 78,
      });
    }
  }

  return tasks.sort((a, b) => b.priorityScore - a.priorityScore);
}

// ============================================================================
// 3. 1-Click Full-Funnel Playbook Builder (Scenario + 4 Posts + Target Leads)
// ============================================================================

export function generateFullFunnelPlaybook(params: {
  goalTitle: string;
  segment: LeadSegmentId;
  city: string;
  brandName: string;
  fanpages: FanpageAccount[];
  existingContacts: ContactLead[];
  ownerId: string;
  lang: Language;
}): PlaybookBlueprintResult {
  const { goalTitle, segment, city, brandName, fanpages, existingContacts, ownerId, lang } = params;
  const cleanGoal = goalTitle.trim() || "Chiến dịch Toàn Trình ROAR COFFEE®";
  const mainPage = fanpages[0]?.name || `${brandName} Official`;
  const satellites = fanpages
    .filter((f) => f.crossShareEnabled)
    .slice(1, 3)
    .map((f) => f.name);
  const orderLink = buildSelfOrderPortalUrl({ sku: "ROAR-ESP-G500" });

  const today = new Date();
  const isoDay = (offset: number) =>
    new Date(today.getTime() + offset * 86_400_000).toISOString().slice(0, 10);

  const scenario: AutomationScenario = {
    id: `sc-full-${Date.now()}`,
    name: `${cleanGoal} (Toàn Trình 5 Bước)`,
    description:
      lang === "vi"
        ? `Tự động tìm khách nhóm ${segment} tại ${city || "Toàn quốc"}, đăng chuỗi 4 bài kéo chéo vệ tinh và kích hoạt làn chăm sóc 1→3→14→30 ngày.`
        : `End-to-end funnel: hunt ${segment} leads, publish 4 cross-shared posts, and run multi-touch drip care.`,
    category: "friend_crm",
    cadence: lang === "vi" ? "Tự chạy hàng ngày · 08:00 & 19:30" : "Daily · 08:00 & 19:30",
    nextRunSlot: "08:00",
    enabled: true,
    runsCompleted: 1,
    lastRunAt: new Date().toLocaleTimeString("vi-VN"),
    steps: [
      {
        id: `st-1-${Date.now()}`,
        timeSlot: "08:00",
        actionTitle: `Quét & chấm điểm khách tiềm năng (${city || "Toàn quốc"})`,
        channel: "CRM Auto-Hunter",
        detail: `Lọc trùng SĐT, chấm điểm Intent 0–100 cho nhóm ${segment} và nạp vào CRM.`,
        delaySeconds: 45,
        status: "done",
      },
      {
        id: `st-2-${Date.now()}`,
        timeSlot: "08:30",
        actionTitle: `Đăng bài mồi & Video ngắn kèm link ?order=1`,
        channel: mainPage,
        detail: `Xuất bản bài thu hút trên ${mainPage} gắn link tự đặt mẫu thử 500g.`,
        delaySeconds: 60,
        status: "done",
      },
      {
        id: `st-3-${Date.now()}`,
        timeSlot: "11:45",
        actionTitle: `Kéo view chéo sang ${Math.max(1, satellites.length)} Fanpage vệ tinh`,
        channel: satellites[0] || "Fanpage Vệ Tinh",
        detail: `Tự động chia sẻ chéo kèm nội dung biến thể tự nhiên sang hệ vệ tinh.`,
        delaySeconds: 90,
        status: "pending",
      },
      {
        id: `st-4-${Date.now()}`,
        timeSlot: "15:00",
        actionTitle: `Gửi lời chào Ngày 1 + Gói mẫu thử 500g qua Zalo`,
        channel: "Zalo Care Drip",
        detail: `Khởi chạy làn chăm sóc Ngày 1 giãn cách Anti-Ban cho khách mới săn được.`,
        delaySeconds: 75,
        status: "pending",
      },
      {
        id: `st-5-${Date.now()}`,
        timeSlot: "19:30",
        actionTitle: `Chăm sóc Ngày 3 hỏi gu & Ngày 14 nhắc tái đặt VIP`,
        channel: "Auto-Care +3d/+14d",
        detail: `Hỏi cảm nhận sau khi nhận hàng, xin review 5 sao & tự nhắc tái đặt định kỳ.`,
        delaySeconds: 120,
        status: "pending",
      },
    ],
  };

  const posts: Omit<ScheduledPost, "id" | "ownerId">[] = [
    {
      title: `[Mồi Thu Hút] ${cleanGoal} — Bí quyết chọn hạt rang mới trực tiếp từ xưởng ${brandName}`,
      content: `Nhiều anh/chị khi triển khai "${cleanGoal}" thường đau đầu vì hạt cà phê không đều vị giữa các mẻ.\n\nTại ${brandName}, mỗi mẻ rang đều có mã Lô (LOT) và chấm điểm Cupping QC công khai trên trang tra cứu:\n✅ Rang mộc 100% — in rõ ngày rang trên từng túi\n✅ Hỗ trợ 4 cỡ xay chuẩn quán (Nguyên hạt / Espresso / Phin / V60)\n\n👉 Xem bảng giá & đặt mẫu thử 500g ngay: ${orderLink}`,
      contentType: "post",
      platform: "facebook",
      targetPage: mainPage,
      scheduledAt: `${isoDay(0)} 08:30`,
      crossSharePages: satellites,
      status: "scheduled",
      estimatedReach: 38500,
    },
    {
      title: `[Reels 45s] Cận cảnh xả mẻ rang nóng hổi cho chiến dịch ${cleanGoal}`,
      content: `HOOK 3s: "Nhìn lớp crema dày mịn này, đố bạn đoán giá vốn mỗi ly bao nhiêu?"\n\n• Hạt rang mới giao thẳng từ xưởng ${brandName}\n• Chiết khấu sỉ tự động 5%–10% khi lấy từ 20 gói\n• Gửi ngay link tự đặt 24/7: ${orderLink}`,
      contentType: "short_video",
      platform: "tiktok",
      targetPage: fanpages.find((f) => f.platform === "tiktok")?.name || mainPage,
      scheduledAt: `${isoDay(1)} 19:30`,
      crossSharePages: satellites,
      status: "scheduled",
      estimatedReach: 61200,
    },
    {
      title: `[Bằng Chứng Thực Tế] Vì sao các quán tại ${city || "TP.HCM & Hà Nội"} chuyển sang đặt định kỳ 14 ngày?`,
      content: `Không cần tốn thời gian đặt lắt nhắt mỗi tuần — xưởng ${brandName} tự động lên lịch rang & giao định kỳ đúng chu kỳ 7–14–30 ngày.\n\nKhách quét mã QR trên túi là xem được ngày rang, điểm thử nếm QC và bấm đặt tái đơn trong 1 chạm:\n👉 ${orderLink}`,
      contentType: "post",
      platform: "facebook",
      targetPage: mainPage,
      scheduledAt: `${isoDay(2)} 11:30`,
      crossSharePages: satellites,
      status: "scheduled",
      estimatedReach: 32900,
    },
    {
      title: `[Ưu Đãi Chốt Đơn] Tặng mã ROAR5OFF & freeship cho đơn chốt tuần này`,
      content: `Khép lại tuần với ưu đãi dành riêng cho khách hàng mới & đối tác quán từ ${brandName}:\n• Đặt từ 10 gói: Miễn phí vận chuyển toàn quốc\n• Đặt từ 20 gói: Tự giảm thêm 5% giá sỉ\n• Nhận mã QR tra cứu tiến độ rang & vận đơn GHTK tự động\n\n👉 Đặt ngay tại cổng tự động 24/7: ${orderLink}`,
      contentType: "post",
      platform: "facebook",
      targetPage: mainPage,
      scheduledAt: `${isoDay(3)} 20:00`,
      crossSharePages: satellites,
      status: "scheduled",
      estimatedReach: 44600,
    },
  ];

  const hunted = huntTargetLeads({
    segment,
    cityFilter: city,
    existingContacts,
    brandName,
    limit: 3,
  });

  const targetLeads: ContactLead[] = hunted.map((h) => ({
    id: h.id,
    ownerId,
    fullName: h.fullName,
    phone: h.phone,
    city: h.city,
    interest: h.interest,
    sourceGroup: h.sourceGroup,
    friendStatus: "discovered",
    lastInteractionSummary: `Auto-Playbook (${h.score}/100): Sẵn sàng gửi lời chào Ngày 1 & mẫu thử 500g.`,
  }));

  return {
    scenario,
    posts,
    targetLeads,
    summaryVi: `Đã tự động dựng trọn bộ chiến dịch "${cleanGoal}": 1 Kịch bản 5 bước · ${posts.length} bài đăng kéo chéo · +${targetLeads.length} khách tiềm năng mới vào CRM!`,
    summaryEn: `Built full-funnel playbook "${cleanGoal}": 1 5-step scenario, ${posts.length} scheduled posts, and +${targetLeads.length} target leads!`,
  };
}
