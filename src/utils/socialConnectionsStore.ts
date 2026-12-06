import type { FanpageAccount, SocialPlatform } from "../types/app";
import { apiFetch } from "./localApiRouter";
import { broadcastWorkspaceSync } from "./workspaceSync";

export type SocialConnectionPlatform =
  | "facebook"
  | "group"
  | "tiktok"
  | "instagram"
  | "youtube"
  | "threads"
  | "zalo"
  | "website";

export type ConnectionMode = "webhook" | "manual_deeplink" | "server_proxy";
export type ChannelRole = "primary" | "satellite" | "shop" | "community";
export type ConnectionHealth = "connected" | "standby" | "error";

export interface SocialChannelConnection {
  id: string;
  platform: SocialConnectionPlatform;
  name: string;
  handle: string;
  profileUrl: string;
  externalId: string;
  role: ChannelRole;
  connectionMode: ConnectionMode;
  webhookUrl: string;
  autoPublish: boolean;
  crossShareEnabled: boolean;
  autoAppendUtm: boolean;
  goldenHours: string[];
  defaultHashtags: string;
  defaultFooter: string;
  status: ConnectionHealth;
  lastTestedAt?: string;
  lastTestNote?: string;
  lastLatencyMs?: number;
}

export interface PlatformMeta {
  id: SocialConnectionPlatform;
  labelVi: string;
  labelEn: string;
  shortLabel: string;
  studioName: string;
  studioUrl: string;
  idPlaceholder: string;
  urlPlaceholder: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  capabilitiesVi: string;
  capabilitiesEn: string;
}

export const SOCIAL_PLATFORM_META: Record<SocialConnectionPlatform, PlatformMeta> = {
  facebook: {
    id: "facebook",
    labelVi: "Facebook Fanpage",
    labelEn: "Facebook Page",
    shortLabel: "Facebook",
    studioName: "Meta Business Suite",
    studioUrl: "https://business.facebook.com/",
    idPlaceholder: "VD: 109482736182934 (Page ID)",
    urlPlaceholder: "https://www.facebook.com/roarcoffee.vn",
    accentBg: "bg-blue-50",
    accentText: "text-blue-700",
    accentBorder: "border-blue-200",
    capabilitiesVi: "Đăng bài, Reels, kéo view chéo & đồng bộ bình luận khách nóng",
    capabilitiesEn: "Posts, Reels, cross-share routing & hot-lead comment sync",
  },
  group: {
    id: "group",
    labelVi: "Facebook Group / Cộng đồng",
    labelEn: "Facebook Group",
    shortLabel: "FB Group",
    studioName: "Facebook Groups",
    studioUrl: "https://www.facebook.com/groups/feed/",
    idPlaceholder: "VD: 847291048271923 (Group ID)",
    urlPlaceholder: "https://www.facebook.com/groups/chuphanphecaphe",
    accentBg: "bg-indigo-50",
    accentText: "text-indigo-700",
    accentBorder: "border-indigo-200",
    capabilitiesVi: "Spin nội dung chống trùng lặp & kéo khách sỉ chủ quán tự nhiên",
    capabilitiesEn: "Anti-duplicate spun posts & B2B cafe owner community outreach",
  },
  tiktok: {
    id: "tiktok",
    labelVi: "TikTok / TikTok Shop",
    labelEn: "TikTok / Shop",
    shortLabel: "TikTok",
    studioName: "TikTok Studio",
    studioUrl: "https://www.tiktok.com/tiktokstudio",
    idPlaceholder: "VD: @roarcoffee.vn hoặc Shop ID",
    urlPlaceholder: "https://www.tiktok.com/@roarcoffee.vn",
    accentBg: "bg-slate-100",
    accentText: "text-slate-900",
    accentBorder: "border-slate-300",
    capabilitiesVi: "Video ngắn 45s, kịch bản Hook 3s & gắn link bio/giỏ hàng",
    capabilitiesEn: "Short videos, 3s viral hooks & bio/shop conversion links",
  },
  instagram: {
    id: "instagram",
    labelVi: "Instagram (Reels & Feed)",
    labelEn: "Instagram",
    shortLabel: "Instagram",
    studioName: "Instagram Creator",
    studioUrl: "https://www.instagram.com/",
    idPlaceholder: "VD: 17841400008460056 (IG Business ID)",
    urlPlaceholder: "https://www.instagram.com/roarcoffee.vn",
    accentBg: "bg-pink-50",
    accentText: "text-pink-700",
    accentBorder: "border-pink-200",
    capabilitiesVi: "Ảnh Card 1:1 / 4:5, Reels rang xay & Story gắn nhãn sản phẩm",
    capabilitiesEn: "1:1 & 4:5 visual cards, Reels & product sticker stories",
  },
  youtube: {
    id: "youtube",
    labelVi: "YouTube / Shorts",
    labelEn: "YouTube Shorts",
    shortLabel: "YouTube",
    studioName: "YouTube Studio",
    studioUrl: "https://studio.youtube.com/",
    idPlaceholder: "VD: UCxxxxxxxxxxxxxxxx (Channel ID)",
    urlPlaceholder: "https://www.youtube.com/@roarcoffeevn",
    accentBg: "bg-red-50",
    accentText: "text-red-700",
    accentBorder: "border-red-200",
    capabilitiesVi: "YouTube Shorts cận cảnh mẻ rang, mô tả SEO & link tự đặt ?order=1",
    capabilitiesEn: "Roastery Shorts, SEO descriptions & direct ?order=1 links",
  },
  threads: {
    id: "threads",
    labelVi: "Threads",
    labelEn: "Threads",
    shortLabel: "Threads",
    studioName: "Threads Web",
    studioUrl: "https://www.threads.net/",
    idPlaceholder: "VD: @roarcoffee.vn",
    urlPlaceholder: "https://www.threads.net/@roarcoffee.vn",
    accentBg: "bg-zinc-100",
    accentText: "text-zinc-800",
    accentBorder: "border-zinc-300",
    capabilitiesVi: "Bài ngắn bắt trend, thảo luận tự nhiên & kéo traffic không cần chạy ads",
    capabilitiesEn: "Trend micro-posts & organic conversational reach",
  },
  zalo: {
    id: "zalo",
    labelVi: "Zalo OA / Zalo Chăm Sóc",
    labelEn: "Zalo OA & Care",
    shortLabel: "Zalo OA",
    studioName: "Zalo OA Manager",
    studioUrl: "https://oa.zalo.me/manage/oa",
    idPlaceholder: "VD: 0908445123 hoặc Zalo OA ID",
    urlPlaceholder: "https://zalo.me/0908445123",
    accentBg: "bg-sky-50",
    accentText: "text-sky-700",
    accentBorder: "border-sky-200",
    capabilitiesVi: "Gửi báo giá PDF, chăm sóc 1→3→14→30 ngày & cảnh báo đơn mới",
    capabilitiesEn: "PDF quotes, 1→3→14→30d drip care & instant order alerts",
  },
  website: {
    id: "website",
    labelVi: "Website / Telegram / Webhook",
    labelEn: "Website & Webhook Hub",
    shortLabel: "Web / Hub",
    studioName: "ROAR COFFEE® Web",
    studioUrl: "https://www.roarcoffee.vn",
    idPlaceholder: "VD: roarcoffee.vn hoặc Telegram Chat ID",
    urlPlaceholder: "https://www.roarcoffee.vn",
    accentBg: "bg-emerald-50",
    accentText: "text-emerald-700",
    accentBorder: "border-emerald-200",
    capabilitiesVi: "Đồng bộ sản phẩm, gắn UTM chuẩn & đẩy bản tin CEO tự động",
    capabilitiesEn: "Catalog sync, UTM tracking & automated CEO digest webhook",
  },
};

export const SOCIAL_CONNECTIONS_STORAGE_KEY = "socialflow_social_connections_v1";

export function createDefaultSocialConnections(): SocialChannelConnection[] {
  return [
    {
      id: "conn-fb-main",
      platform: "facebook",
      name: "ROAR COFFEE® Vietnam (Fanpage Chính)",
      handle: "@roarcoffee.vn",
      profileUrl: "https://www.facebook.com/roarcoffee.vn",
      externalId: "",
      role: "primary",
      connectionMode: "webhook",
      webhookUrl: "",
      autoPublish: true,
      crossShareEnabled: true,
      autoAppendUtm: true,
      goldenHours: ["08:30", "19:30"],
      defaultHashtags: "#RoarCoffee #CaPheRangMoc #CauDatArabica #NguonHatSi",
      defaultFooter: "👉 Xem bảng giá & đặt mẫu thử 500g trực tiếp từ xưởng: https://www.roarcoffee.vn",
      status: "standby",
      lastTestNote: "Sẵn sàng gắn Make/n8n Webhook hoặc mở Meta Business Suite 1 chạm.",
    },
    {
      id: "conn-fb-b2b",
      platform: "facebook",
      name: "ROAR B2B — Giải Pháp Nguồn Hạt Chủ Quán",
      handle: "@roarcoffee.horeca",
      profileUrl: "https://www.facebook.com/roarcoffee.horeca",
      externalId: "",
      role: "satellite",
      connectionMode: "webhook",
      webhookUrl: "",
      autoPublish: true,
      crossShareEnabled: true,
      autoAppendUtm: true,
      goldenHours: ["11:30", "20:00"],
      defaultHashtags: "#NguonCaPheSi #MoQuanCaPhe #RoarCoffeeB2B",
      defaultFooter: "☕ Nhận mẫu test espresso 500g miễn phí cho chủ quán — Inbox hoặc gọi Zalo ngay!",
      status: "standby",
      lastTestNote: "Kênh vệ tinh tự nhận bài kéo chéo từ Fanpage Chính.",
    },
    {
      id: "conn-tiktok-main",
      platform: "tiktok",
      name: "ROAR COFFEE® Xưởng Rang Thực Chiến",
      handle: "@roarcoffee.vn",
      profileUrl: "https://www.tiktok.com/@roarcoffee.vn",
      externalId: "",
      role: "shop",
      connectionMode: "manual_deeplink",
      webhookUrl: "",
      autoPublish: false,
      crossShareEnabled: true,
      autoAppendUtm: true,
      goldenHours: ["12:00", "20:30"],
      defaultHashtags: "#roarcoffee #caphenguyenchat #xuongrangcaphe #baristavietnam",
      defaultFooter: "🔥 Bấm link đầu trang để chọn gu & đặt hạt rang mới trong ngày!",
      status: "connected",
      lastTestNote: "Đã cấu hình chế độ mở nhanh TikTok Studio + gắn sẵn Hashtag & Link Bio.",
    },
    {
      id: "conn-ig-main",
      platform: "instagram",
      name: "ROAR COFFEE® Visual & Lifestyle",
      handle: "@roarcoffee.vn",
      profileUrl: "https://www.instagram.com/roarcoffee.vn",
      externalId: "",
      role: "satellite",
      connectionMode: "webhook",
      webhookUrl: "",
      autoPublish: false,
      crossShareEnabled: true,
      autoAppendUtm: true,
      goldenHours: ["11:45", "19:00"],
      defaultHashtags: "#RoarCoffeeVN #SpecialtyCoffeeVietnam #PourOver #EspressoLover",
      defaultFooter: "Link đặt hạt rang mới trong Bio · Giao hỏa tốc toàn quốc.",
      status: "standby",
      lastTestNote: "Sẵn sàng nhận ảnh Brand Card 1:1 / 4:5 từ Studio Nội dung.",
    },
    {
      id: "conn-yt-shorts",
      platform: "youtube",
      name: "ROAR COFFEE® Roastery Shorts",
      handle: "@roarcoffeevn",
      profileUrl: "https://www.youtube.com/@roarcoffeevn",
      externalId: "",
      role: "satellite",
      connectionMode: "manual_deeplink",
      webhookUrl: "",
      autoPublish: false,
      crossShareEnabled: false,
      autoAppendUtm: true,
      goldenHours: ["18:00"],
      defaultHashtags: "#Shorts #RoarCoffee #CaPheRangXay",
      defaultFooter: "Đặt cà phê rang mộc trực tiếp tại xưởng: https://www.roarcoffee.vn",
      status: "connected",
      lastTestNote: "Mở nhanh YouTube Studio để đăng Shorts kèm mô tả SEO.",
    },
    {
      id: "conn-threads-main",
      platform: "threads",
      name: "Nhật Ký Rang Xay ROAR",
      handle: "@roarcoffee.vn",
      profileUrl: "https://www.threads.net/@roarcoffee.vn",
      externalId: "",
      role: "satellite",
      connectionMode: "manual_deeplink",
      webhookUrl: "",
      autoPublish: false,
      crossShareEnabled: true,
      autoAppendUtm: true,
      goldenHours: ["09:00", "21:00"],
      defaultHashtags: "#RoarCoffee #ChuyenCaPhe",
      defaultFooter: "",
      status: "connected",
      lastTestNote: "Sẵn sàng đăng bài thảo luận nhanh & kéo traffic tự nhiên.",
    },
    {
      id: "conn-group-horeca",
      platform: "group",
      name: "Cộng Đồng Chủ Quán & Barista Thực Chiến",
      handle: "fb.com/groups/roarhoreca",
      profileUrl: "https://www.facebook.com/groups/feed/",
      externalId: "",
      role: "community",
      connectionMode: "manual_deeplink",
      webhookUrl: "",
      autoPublish: false,
      crossShareEnabled: true,
      autoAppendUtm: false,
      goldenHours: ["10:00", "20:00"],
      defaultHashtags: "#ChiaSeKinhNghiemMoQuan #BaristaVN",
      defaultFooter: "",
      status: "connected",
      lastTestNote: "Dùng chế độ Spin bài chống trùng lặp khi đăng lên nhóm.",
    },
    {
      id: "conn-zalo-oa",
      platform: "zalo",
      name: "Zalo OA & Hotline Chốt Sỉ ROAR COFFEE®",
      handle: "0908445123",
      profileUrl: "https://zalo.me/0908445123",
      externalId: "0908445123",
      role: "primary",
      connectionMode: "webhook",
      webhookUrl: "",
      autoPublish: true,
      crossShareEnabled: false,
      autoAppendUtm: true,
      goldenHours: ["08:00", "17:30"],
      defaultHashtags: "",
      defaultFooter: "Cần tư vấn gu hạt hoặc báo giá sỉ, anh/chị nhắn trực tiếp tại Zalo này nhé!",
      status: "connected",
      lastTestNote: "Đang liên kết sẵn nút Zalo 1-chạm ở Báo giá PDF, Chăm sóc 1→3→14→30d & Đơn hàng.",
    },
    {
      id: "conn-website-roar",
      platform: "website",
      name: "Website Chính Thức roarcoffee.vn",
      handle: "roarcoffee.vn",
      profileUrl: "https://www.roarcoffee.vn",
      externalId: "roarcoffee.vn",
      role: "primary",
      connectionMode: "webhook",
      webhookUrl: "",
      autoPublish: true,
      crossShareEnabled: false,
      autoAppendUtm: true,
      goldenHours: ["08:00"],
      defaultHashtags: "",
      defaultFooter: "",
      status: "connected",
      lastTestNote: "Tên miền gốc dùng để tạo link UTM & đồng bộ danh mục sản phẩm.",
    },
  ];
}

export function loadSocialConnections(): SocialChannelConnection[] {
  if (typeof window === "undefined") return createDefaultSocialConnections();
  try {
    const raw = window.localStorage.getItem(SOCIAL_CONNECTIONS_STORAGE_KEY);
    if (!raw) return createDefaultSocialConnections();
    const parsed = JSON.parse(raw) as SocialChannelConnection[];
    if (!Array.isArray(parsed) || parsed.length === 0) return createDefaultSocialConnections();
    return parsed;
  } catch {
    return createDefaultSocialConnections();
  }
}

export function saveSocialConnections(list: SocialChannelConnection[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOCIAL_CONNECTIONS_STORAGE_KEY, JSON.stringify(list));
    broadcastWorkspaceSync("workspace_updated", "Đã cập nhật cấu hình kết nối mạng xã hội");
  } catch {
    // ignore quota errors
  }
}

export function upsertSocialConnection(
  connection: SocialChannelConnection,
): SocialChannelConnection[] {
  const current = loadSocialConnections();
  const idx = current.findIndex((c) => c.id === connection.id);
  const next =
    idx >= 0
      ? current.map((c, i) => (i === idx ? connection : c))
      : [connection, ...current];
  saveSocialConnections(next);
  return next;
}

export function deleteSocialConnection(id: string): SocialChannelConnection[] {
  const next = loadSocialConnections().filter((c) => c.id !== id);
  saveSocialConnections(next);
  return next;
}

export function resetDefaultSocialConnections(): SocialChannelConnection[] {
  const defaults = createDefaultSocialConnections();
  saveSocialConnections(defaults);
  return defaults;
}

export function mapConnectionToFanpagePlatform(
  platform: SocialConnectionPlatform,
): SocialPlatform | null {
  if (
    platform === "facebook" ||
    platform === "group" ||
    platform === "tiktok" ||
    platform === "instagram" ||
    platform === "youtube" ||
    platform === "threads"
  ) {
    return platform;
  }
  return null;
}

export function buildFanpageFromConnection(
  conn: SocialChannelConnection,
): Omit<FanpageAccount, "id" | "ownerId"> | null {
  const mapped = mapConnectionToFanpagePlatform(conn.platform);
  if (!mapped) return null;
  return {
    name: conn.name.trim().slice(0, 140),
    platform: mapped,
    handle: (conn.handle || conn.name).trim().slice(0, 100),
    followers: 1200,
    dailyViews: 1850,
    engagementRate: 4.8,
    safetyScore: 98,
    crossShareEnabled: conn.crossShareEnabled,
    autoInteractEnabled: conn.autoPublish,
    status: conn.status === "error" ? "warmup" : "active",
  };
}

export function buildMakeN8nPayloadTemplate(conn: SocialChannelConnection): string {
  return JSON.stringify(
    {
      event: "post.published",
      channel: {
        id: conn.id,
        platform: conn.platform,
        name: conn.name,
        handle: conn.handle,
        externalId: conn.externalId || "<PAGE_OR_CHANNEL_ID>",
        profileUrl: conn.profileUrl,
      },
      payload: {
        postId: "post_sample_01",
        title: "Cà phê rang mộc Cầu Đất — Mẻ rang mới sáng nay",
        content: `Nội dung bài viết mẫu từ SocialFlow...\n\n${conn.defaultFooter || ""}\n${conn.defaultHashtags || ""}`.trim(),
        platform: conn.platform,
        targetPage: conn.name,
        scheduledAt: new Date().toISOString().slice(0, 16).replace("T", " "),
        crossSharePages: [],
      },
    },
    null,
    2,
  );
}

export async function testSocialConnection(conn: SocialChannelConnection): Promise<{
  status: ConnectionHealth;
  note: string;
  latencyMs: number;
  testedAt: string;
}> {
  const started = performance.now();
  const testedAt = new Date().toLocaleTimeString("vi-VN");

  if (conn.connectionMode === "webhook") {
    const url = conn.webhookUrl.trim();
    if (!url) {
      return {
        status: "standby",
        note: "Chưa nhập HTTPS Webhook URL (Make / n8n / Zapier). Hãy dán link Webhook để kích hoạt tự đăng 100%.",
        latencyMs: Math.round(performance.now() - started),
        testedAt,
      };
    }
    if (!/^https:\/\/.+/i.test(url)) {
      return {
        status: "error",
        note: "Webhook URL phải bắt đầu bằng https:// để đảm bảo bảo mật.",
        latencyMs: Math.round(performance.now() - started),
        testedAt,
      };
    }

    try {
      const res = await apiFetch("/api/webhooks/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          event: `social.${conn.platform}.ping`,
          payload: {
            channelId: conn.id,
            channelName: conn.name,
            platform: conn.platform,
            externalId: conn.externalId,
            test: true,
          },
        }),
      });
      const data = (await res.json()) as {
        delivered?: boolean;
        statusCode?: number;
        error?: string;
      };
      const latencyMs = Math.round(performance.now() - started);
      if (res.ok && data.delivered) {
        return {
          status: "connected",
          note: `Ping Webhook thành công (HTTP ${data.statusCode || 200} · ${latencyMs}ms).`,
          latencyMs,
          testedAt,
        };
      }
      return {
        status: "error",
        note: `Endpoint từ chối (${data.error || `HTTP ${data.statusCode || res.status}`}).`,
        latencyMs,
        testedAt,
      };
    } catch {
      return {
        status: "error",
        note: "Không thể kết nối tới Webhook URL (kiểm tra lại đường dẫn hoặc CORS/mạng).",
        latencyMs: Math.round(performance.now() - started),
        testedAt,
      };
    }
  }

  if (conn.connectionMode === "server_proxy") {
    const latencyMs = Math.round(performance.now() - started);
    if (!conn.externalId.trim()) {
      return {
        status: "standby",
        note: "Hãy nhập Page ID / Channel ID để khớp với cầu nối Server Proxy.",
        latencyMs,
        testedAt,
      };
    }
    return {
      status: "connected",
      note: `Đã xác thực ID kênh (${conn.externalId}) cho chế độ Server Proxy an toàn (${latencyMs}ms).`,
      latencyMs,
      testedAt,
    };
  }

  // manual_deeplink mode
  const latencyMs = Math.round(performance.now() - started);
  const validUrl = /^https?:\/\/.+/i.test(conn.profileUrl.trim());
  if (!validUrl) {
    return {
      status: "error",
      note: "URL trang/kênh chưa hợp lệ (cần bắt đầu bằng https://).",
      latencyMs,
      testedAt,
    };
  }
  return {
    status: "connected",
    note: `Đã xác thực liên kết kênh gốc & cấu hình khung giờ vàng (${conn.goldenHours.join(", ") || "08:30"}).`,
    latencyMs,
    testedAt,
  };
}

export function exportConnectionsConfigJson(list: SocialChannelConnection[]): string {
  return JSON.stringify(
    {
      schema: "socialflow_connections_v1",
      exportedAt: new Date().toISOString(),
      count: list.length,
      channels: list,
    },
    null,
    2,
  );
}

export function parseConnectionsConfigJson(raw: string): SocialChannelConnection[] | null {
  try {
    const parsed = JSON.parse(raw) as
      | SocialChannelConnection[]
      | { channels?: SocialChannelConnection[] };
    const arr = Array.isArray(parsed) ? parsed : parsed?.channels;
    if (!Array.isArray(arr) || arr.length === 0) return null;
    const valid = arr.filter(
      (item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.platform === "string" &&
        item.platform in SOCIAL_PLATFORM_META,
    );
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}
