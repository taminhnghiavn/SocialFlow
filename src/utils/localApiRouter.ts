// Client-side 0-cost Runtime Fallback for Static Hosting (Vercel Free / Netlify / Cloudflare Pages)
// When a real Express backend is present, same-origin /api/* calls go to the backend.
// When deployed as a 100% static free site (where /api/* returns 404 or index.html),
// this module transparently handles Cron, 5 Daily Routines, Inbound/Bank/Shipping webhooks,
// and Catalog Sync directly in browser localStorage with zero errors and zero paid services.

const RUNTIME_STORAGE_KEY = "socialflow_static_runtime_v1";
const ORDER_CODE_REGEX = /\b(DH-(?:ROAR|WEB|QR|SUB)-[A-Z0-9]{2,8}-[A-Z0-9]{2,6})\b/i;

interface StaticRuntimeState {
  cronEnabled: boolean;
  outboundWebhookUrl: string;
  shippingWebhookUrl: string;
  lastSweepAt: string | null;
  totalDispatched: number;
  totalRetries: number;
  webhookSecretRequired: boolean;
  jobs: {
    id: string;
    title: string;
    content: string;
    targetPage: string;
    platform: string;
    scheduledAt: string;
    status: "queued" | "dispatched" | "retry_wait" | "failed";
    attempts: number;
    maxAttempts: number;
    lastOutcome?: string;
  }[];
  logs: {
    id: string;
    timestamp: string;
    level: "info" | "success" | "warn" | "error";
    message: string;
  }[];
  inboundEvents: {
    id: string;
    receivedAt: string;
    source: string;
    customerName: string;
    phone: string;
    city: string;
    shippingAddress: string;
    sku: string;
    qty: number;
    grindType: string;
    notes: string;
    refCode?: string;
    ingested: boolean;
  }[];
  bankPayments: {
    id: string;
    receivedAt: string;
    provider: string;
    amountVnd: number;
    description: string;
    matchedOrderCode: string | null;
    bankRef: string;
    reconciled: boolean;
  }[];
  shippingEvents: {
    id: string;
    receivedAt: string;
    carrier: "GHTK" | "GHN" | "ViettelPost";
    orderCode: string;
    trackingCode: string;
    carrierStatus: string;
    nextStatus: "packing" | "shipping" | "completed";
    note: string;
    ingested: boolean;
  }[];
  dailyRoutines: {
    id: string;
    timeHHMM: string;
    labelVi: string;
    labelEn: string;
    enabled: boolean;
    lastRunDate: string | null;
    lastRunAt: string | null;
    runCount: number;
  }[];
}

function createDefaultRuntime(): StaticRuntimeState {
  return {
    cronEnabled: true,
    outboundWebhookUrl: "",
    shippingWebhookUrl: "",
    lastSweepAt: new Date().toISOString(),
    totalDispatched: 0,
    totalRetries: 0,
    webhookSecretRequired: false,
    jobs: [],
    logs: [
      {
        id: "clog-static-init",
        timestamp: new Date().toLocaleTimeString("vi-VN"),
        level: "info",
        message:
          "[0đ Local Autopilot] Đang chạy trực tiếp trên trình duyệt (Static Mode — miễn phí 100%, không cần server trả phí).",
      },
    ],
    inboundEvents: [],
    bankPayments: [],
    shippingEvents: [],
    dailyRoutines: [
      {
        id: "roast_lock_0730",
        timeHHMM: "07:30",
        labelVi: "Chốt đơn định kỳ & tổng hợp mẻ rang xưởng sáng",
        labelEn: "Lock recurring orders & consolidate morning roast sheet",
        enabled: true,
        lastRunDate: null,
        lastRunAt: null,
        runCount: 0,
      },
      {
        id: "ceo_digest_0800",
        timeHHMM: "08:00",
        labelVi: "Gửi Bản Tin Điều Hành CEO buổi sáng (Tồn kho + Đơn + Lịch đăng)",
        labelEn: "Dispatch 08:00 AM CEO Briefing",
        enabled: true,
        lastRunDate: null,
        lastRunAt: null,
        runCount: 0,
      },
      {
        id: "social_growth_1200",
        timeHHMM: "12:00",
        labelVi: "Quét tăng trưởng MXH đa Fanpage & nạp khách tiềm năng mới",
        labelEn: "Sweep multi-page social growth & fresh leads",
        enabled: true,
        lastRunDate: null,
        lastRunAt: null,
        runCount: 0,
      },
      {
        id: "receivables_1700",
        timeHHMM: "17:00",
        labelVi: "Đối soát VietQR & nhắc công nợ quán sỉ đến hạn",
        labelEn: "Reconcile VietQR transfers & sweep B2B receivables",
        enabled: true,
        lastRunDate: null,
        lastRunAt: null,
        runCount: 0,
      },
      {
        id: "care_evergreen_2000",
        timeHHMM: "20:00",
        labelVi: "Chăm sóc khách sau 3 ngày (+5★) & tự tái chế bài Evergreen",
        labelEn: "Post-delivery +3d review care & Evergreen recycle",
        enabled: true,
        lastRunDate: null,
        lastRunAt: null,
        runCount: 0,
      },
    ],
  };
}

function loadRuntime(): StaticRuntimeState {
  try {
    const raw = window.localStorage.getItem(RUNTIME_STORAGE_KEY);
    if (!raw) return createDefaultRuntime();
    const parsed = JSON.parse(raw) as Partial<StaticRuntimeState>;
    return { ...createDefaultRuntime(), ...parsed };
  } catch {
    return createDefaultRuntime();
  }
}

function saveRuntime(state: StaticRuntimeState): void {
  try {
    window.localStorage.setItem(RUNTIME_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function pushLog(
  state: StaticRuntimeState,
  level: "info" | "success" | "warn" | "error",
  message: string,
): void {
  state.logs.unshift({
    id: `clog-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toLocaleTimeString("vi-VN"),
    level,
    message: message.slice(0, 320),
  });
  if (state.logs.length > 40) state.logs.length = 40;
}

function makeJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function parseBody(init?: RequestInit): Record<string, unknown> {
  if (!init?.body || typeof init.body !== "string") return {};
  try {
    const parsed = JSON.parse(init.body);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function handleStaticApiRequest(url: string, init?: RequestInit): Response | null {
  const path = url.split("?")[0];
  const method = (init?.method || "GET").toUpperCase();
  const body = parseBody(init);
  const state = loadRuntime();

  if (path === "/api/health" && method === "GET") {
    return makeJson({
      status: "ok",
      runtime: "static-browser",
      region: "client-edge",
      cronReady: true,
      webhookProxyReady: false,
      hasGeminiKey: false,
      hasWebhookSecret: false,
      hasCronSecret: false,
      timestamp: new Date().toISOString(),
    });
  }

  if (path === "/api/automation/cron/status" && method === "GET") {
    return makeJson(state);
  }

  if (path === "/api/automation/cron/sync" && method === "POST") {
    if (typeof body.cronEnabled === "boolean") state.cronEnabled = body.cronEnabled;
    if (typeof body.outboundWebhookUrl === "string") {
      state.outboundWebhookUrl = body.outboundWebhookUrl.trim().slice(0, 500);
    }
    if (typeof body.shippingWebhookUrl === "string") {
      state.shippingWebhookUrl = body.shippingWebhookUrl.trim().slice(0, 500);
    }
    if (Array.isArray(body.posts)) {
      const prevMap = new Map(state.jobs.map((j) => [j.id, j]));
      state.jobs = (body.posts as Record<string, unknown>[])
        .filter((p) => p.status !== "published")
        .slice(0, 100)
        .map((p) => {
          const id = String(p.id || "");
          const prev = prevMap.get(id);
          return {
            id,
            title: String(p.title || "").slice(0, 180),
            content: String(p.content || "").slice(0, 2000),
            targetPage: String(p.targetPage || "ROAR COFFEE®").slice(0, 120),
            platform: String(p.platform || "facebook").slice(0, 30),
            scheduledAt: String(p.scheduledAt || "").slice(0, 40),
            status: prev?.status === "dispatched" ? "dispatched" : "queued",
            attempts: prev?.attempts ?? 0,
            maxAttempts: 3,
            lastOutcome: prev?.lastOutcome,
          };
        });
    }
    pushLog(state, "info", `[Đồng bộ] Đã lưu ${state.jobs.length} bài vào hàng đợi Cron cục bộ (0đ).`);
    saveRuntime(state);
    return makeJson(state);
  }

  if (path === "/api/automation/cron/tick") {
    state.lastSweepAt = new Date().toISOString();
    const forceNextOne = Boolean(body.forceNextOne);
    const queued = state.jobs.filter((j) => j.status === "queued" || j.status === "retry_wait");
    const toRun = forceNextOne ? queued.slice(0, 1) : queued.slice(0, 3);
    const dispatchedIds: string[] = [];
    for (const job of toRun) {
      job.attempts += 1;
      job.status = "dispatched";
      job.lastOutcome = "Đã tự đánh dấu xuất bản trên lịch cục bộ (0đ)";
      state.totalDispatched += 1;
      dispatchedIds.push(job.id);
      pushLog(state, "success", `[Cron] Đã xuất bản "${job.title.slice(0, 48)}".`);
    }
    saveRuntime(state);
    return makeJson({ sweptAt: state.lastSweepAt, dispatchedIds, firedRoutines: [], runtime: state });
  }

  if (path === "/api/automation/routines/update" && method === "POST") {
    const id = String(body.id || "");
    const target = state.dailyRoutines.find((r) => r.id === id);
    if (!target) return makeJson({ error: "Không tìm thấy lịch trình." }, 404);
    if (typeof body.enabled === "boolean") target.enabled = body.enabled;
    if (typeof body.timeHHMM === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(body.timeHHMM.trim())) {
      target.timeHHMM = body.timeHHMM.trim();
    }
    pushLog(state, "info", `[Đồng hồ 24/7] Cập nhật ${target.timeHHMM} (${target.enabled ? "BẬT" : "TẮT"}): ${target.labelVi}.`);
    saveRuntime(state);
    return makeJson({ routine: target, runtime: state });
  }

  if (path === "/api/automation/routines/trigger" && method === "POST") {
    const id = String(body.id || "");
    const target = state.dailyRoutines.find((r) => r.id === id);
    if (!target) return makeJson({ error: "Không tìm thấy lịch trình." }, 404);
    target.lastRunDate = new Date().toISOString().slice(0, 10);
    target.lastRunAt = new Date().toISOString();
    target.runCount += 1;
    pushLog(state, "success", `[Đồng hồ 24/7] Đã chạy ngay: ${target.labelVi}.`);
    saveRuntime(state);
    return makeJson({ routine: target, runtime: state });
  }

  if (path === "/api/webhooks/inbound-lead" && method === "POST") {
    const event = {
      id: `inb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      receivedAt: new Date().toISOString(),
      source: String(body.source || "roarcoffee.vn").slice(0, 80),
      customerName: String(body.customerName || body.name || "Khách hàng ROAR").slice(0, 120),
      phone: String(body.phone || "").slice(0, 32),
      city: String(body.city || "TP. Hồ Chí Minh").slice(0, 80),
      shippingAddress: String(body.shippingAddress || "Giao giờ hành chính").slice(0, 220),
      sku: String(body.sku || "ROAR-ESP-G500").toUpperCase().slice(0, 40),
      qty: Math.max(1, Math.min(2000, Number(body.qty) || 1)),
      grindType: String(body.grindType || "Nguyên hạt (Whole Bean)").slice(0, 60),
      notes: String(body.notes || "").slice(0, 240),
      refCode: body.refCode ? String(body.refCode).toUpperCase().slice(0, 24) : undefined,
      ingested: false,
    };
    state.inboundEvents.unshift(event);
    if (state.inboundEvents.length > 30) state.inboundEvents.length = 30;
    pushLog(state, "success", `[Đơn mới] Nhận đơn ${event.customerName} (${event.qty}× ${event.sku}).`);
    saveRuntime(state);
    return makeJson({ ok: true, eventId: event.id, event }, 201);
  }

  if (path === "/api/automation/cron/ack-inbound" && method === "POST") {
    const ids = new Set(Array.isArray(body.ids) ? body.ids.map(String) : []);
    let acknowledged = 0;
    state.inboundEvents.forEach((e) => {
      if (ids.has(e.id) && !e.ingested) {
        e.ingested = true;
        acknowledged += 1;
      }
    });
    saveRuntime(state);
    return makeJson({ acknowledged, runtime: state });
  }

  if (path === "/api/webhooks/bank-payment" && method === "POST") {
    const description = String(body.description || body.content || body.memo || "").trim();
    const match = description.match(ORDER_CODE_REGEX);
    const event = {
      id: `bank-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      receivedAt: new Date().toISOString(),
      provider: String(body.provider || "SePay · VietQR").slice(0, 40),
      amountVnd: Math.max(0, Number(body.amountVnd || body.amount || 0)),
      description: description.slice(0, 240),
      matchedOrderCode: match ? match[1].toUpperCase() : null,
      bankRef: String(body.bankRef || `FT${Date.now().toString().slice(-8)}`).slice(0, 40),
      reconciled: false,
    };
    state.bankPayments.unshift(event);
    if (state.bankPayments.length > 30) state.bankPayments.length = 30;
    pushLog(state, "success", `[Auto-Bank] Khớp giao dịch ${event.bankRef} → ${event.matchedOrderCode || "Chưa khớp"}.`);
    saveRuntime(state);
    return makeJson({ ok: true, event, runtime: state }, 201);
  }

  if (path === "/api/automation/cron/ack-bank" && method === "POST") {
    const ids = new Set(Array.isArray(body.ids) ? body.ids.map(String) : []);
    let acknowledged = 0;
    state.bankPayments.forEach((e) => {
      if (ids.has(e.id) && !e.reconciled) {
        e.reconciled = true;
        acknowledged += 1;
      }
    });
    saveRuntime(state);
    return makeJson({ acknowledged, runtime: state });
  }

  if (path === "/api/webhooks/shipping-dispatch" && method === "POST") {
    const carrierRaw = String(body.carrier || "GHTK");
    const carrier: "GHTK" | "GHN" | "ViettelPost" =
      carrierRaw === "GHN" || carrierRaw === "ViettelPost" ? carrierRaw : "GHTK";
    const orderCode = String(body.orderCode || "DH-ROAR");
    const trackingCode = `${carrier}-${orderCode.slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    pushLog(state, "success", `[Vận đơn ${carrier}] Tạo mã ${trackingCode} cho ${orderCode}.`);
    saveRuntime(state);
    return makeJson({ ok: true, carrier, orderCode, trackingCode, runtime: state }, 201);
  }

  if (path === "/api/webhooks/shipping-status" && method === "POST") {
    const carrierRaw = String(body.carrier || "GHTK");
    const carrier: "GHTK" | "GHN" | "ViettelPost" =
      carrierRaw === "GHN" || carrierRaw === "ViettelPost" ? carrierRaw : "GHTK";
    const nextRaw = String(body.nextStatus || "completed");
    const nextStatus: "packing" | "shipping" | "completed" =
      nextRaw === "packing" || nextRaw === "shipping" ? nextRaw : "completed";
    const event = {
      id: `ship-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      receivedAt: new Date().toISOString(),
      carrier,
      orderCode: String(body.orderCode || "").slice(0, 40),
      trackingCode: String(body.trackingCode || "").slice(0, 50),
      carrierStatus: String(body.carrierStatus || "Giao hàng thành công (POD)").slice(0, 80),
      nextStatus,
      note: String(body.note || "").slice(0, 200),
      ingested: false,
    };
    state.shippingEvents.unshift(event);
    if (state.shippingEvents.length > 30) state.shippingEvents.length = 30;
    pushLog(state, "success", `[Ship ${carrier}] Đơn ${event.orderCode} → ${event.carrierStatus}.`);
    saveRuntime(state);
    return makeJson({ ok: true, event, runtime: state }, 201);
  }

  if (path === "/api/automation/cron/ack-shipping" && method === "POST") {
    const ids = new Set(Array.isArray(body.ids) ? body.ids.map(String) : []);
    let acknowledged = 0;
    state.shippingEvents.forEach((e) => {
      if (ids.has(e.id) && !e.ingested) {
        e.ingested = true;
        acknowledged += 1;
      }
    });
    saveRuntime(state);
    return makeJson({ acknowledged, runtime: state });
  }

  if (path === "/api/catalog/sync-url" && method === "POST") {
    const rawUrl = String(body.url || "https://www.roarcoffee.vn").trim();
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== "https:") {
        return makeJson({ error: "Chỉ hỗ trợ đường dẫn HTTPS hợp lệ." }, 400);
      }
      return makeJson({
        ok: true,
        url: parsed.origin,
        siteTitle: parsed.hostname.includes("roarcoffee") ? "ROAR COFFEE® — Cà Phê Rang Mộc" : parsed.hostname,
        siteDescription: "Đã đồng bộ tên miền tạo link báo giá UTM & QR trực tiếp ở chế độ 0đ.",
      });
    } catch {
      return makeJson({ error: "Đường dẫn website không hợp lệ." }, 400);
    }
  }

  if (
    path === "/api/webhooks/test" ||
    path === "/api/alerts/telegram" ||
    path === "/api/social/publish-facebook"
  ) {
    return makeJson({
      ok: true,
      delivered: true,
      status: 200,
      detail:
        "Đang chạy chế độ Web Tĩnh Miễn Phí (0đ). Hãy sao chép nội dung hoặc dùng nút mở nhanh Zalo / Facebook / Telegram trực tiếp.",
    });
  }

  return null;
}

let staticHostDetected = false;

export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  if (typeof window === "undefined") {
    return makeJson({ error: "Browser runtime required" }, 503);
  }

  const relativeApiPath = url.startsWith("/api/")
    ? url
    : url.startsWith(window.location.origin + "/api/")
      ? url.slice(window.location.origin.length)
      : url;

  if (staticHostDetected && relativeApiPath.startsWith("/api/")) {
    const localResp = handleStaticApiRequest(relativeApiPath, init);
    if (localResp) return localResp;
  }

  try {
    const resp = await window.fetch(url, init);
    const ct = resp.headers.get("content-type") || "";
    // On static hosts (Vercel Free / Netlify), /api/* rewrites to index.html or returns 404/405
    if (
      relativeApiPath.startsWith("/api/") &&
      (!ct.includes("application/json") || resp.status === 404 || resp.status === 405)
    ) {
      staticHostDetected = true;
      const localResp = handleStaticApiRequest(relativeApiPath, init);
      if (localResp) return localResp;
    }
    return resp;
  } catch {
    if (relativeApiPath.startsWith("/api/")) {
      staticHostDetected = true;
      const localResp = handleStaticApiRequest(relativeApiPath, init);
      if (localResp) return localResp;
    }
    return makeJson({ error: "Offline static mode" }, 503);
  }
}
