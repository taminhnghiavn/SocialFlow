import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import {
  analyzeLocalCommentsToCrm,
  generateLocalAbHook,
  generateLocalAutoScenario,
  generateLocalCampaign,
  generateLocalChatReply,
  generateLocalCompetitorRadar,
  generateLocalDripFunnel,
  generateLocalGroupSpin,
  generateLocalNaturalReply,
  generateLocalSeedingPod,
  generateLocalStrategy,
  generateLocalWeeklyBatch,
  type EngineMode,
} from "./server/localEngine";
import {
  dispatchShippingOrder,
  getAutonomousRuntimeStatus,
  markBankPaymentsReconciled,
  markInboundEventsIngested,
  markShippingEventsIngested,
  recordBankPaymentEvent,
  recordInboundWebhookEvent,
  recordShippingStatusWebhook,
  registerSafeUrlValidator,
  runCronSweep,
  startAutonomousCronWorker,
  syncCronQueue,
  triggerDailyRoutineNow,
  updateDailyRoutine,
  verifyCronSecret,
  verifyInboundWebhookSecret,
} from "./server/autonomousRuntime";
import {
  adminCreateMember,
  adminDeleteMember,
  adminUpdateMember,
  claimInitialAdmin,
  getAuthSystemStatus,
  listAllMembers,
  loginMember,
  registerPublicMember,
  resolveGoogleEmailProfile,
  resolveSessionMember,
  revokeSession,
  type MemberRole,
} from "./server/memberAuth";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "2mb" }));

function resolveEngineMode(req: express.Request): EngineMode {
  const headerMode = String(req.headers["x-ai-engine"] || "").toLowerCase();
  const bodyMode =
    typeof req.body === "object" && req.body !== null
      ? String((req.body as Record<string, unknown>).engineMode || "").toLowerCase()
      : "";
  if (bodyMode === "gemini" || headerMode === "gemini") return "gemini";
  return "local";
}

class MissingApiKeyError extends Error {
  constructor() {
    super(
      "GEMINI_API_KEY chưa được cấu hình. Vui lòng mở Settings > Secrets trong AI Studio để thêm hoặc chọn GEMINI_API_KEY, sau đó tải lại ứng dụng.",
    );
    this.name = "MissingApiKeyError";
  }
}

function getGeminiClient(): GoogleGenAI {
  const rawKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
  if (!rawKey || rawKey === "MY_GEMINI_API_KEY") {
    throw new MissingApiKeyError();
  }
  return new GoogleGenAI({
    apiKey: rawKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function handleApiError(res: express.Response, error: unknown) {
  if (error instanceof MissingApiKeyError) {
    console.warn("Gemini API configuration notice:", error.message);
    res.status(503).json({
      error: error.message,
      code: "MISSING_GEMINI_API_KEY",
    });
    return;
  }

  const rawMessage =
    error instanceof Error ? error.message : "Đã xảy ra lỗi không xác định từ máy chủ AI.";

  if (
    rawMessage.includes("free tier is not available") ||
    rawMessage.includes("PERMISSION_DENIED") ||
    rawMessage.includes("403")
  ) {
    const friendly =
      "Dự án của khóa GEMINI_API_KEY hiện tại không hỗ trợ gói miễn phí (403 PERMISSION_DENIED). Vui lòng mở Settings > Secrets trong AI Studio để chọn một khóa API đã bật thanh toán (Billing), hoặc bật thanh toán tại aistudio.google.com/billing.";
    console.warn("Gemini API billing/permission notice:", friendly);
    res.status(403).json({ error: friendly, code: "GEMINI_BILLING_REQUIRED" });
    return;
  }

  if (rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("API key not valid")) {
    const friendly =
      "Khóa GEMINI_API_KEY không hợp lệ. Vui lòng kiểm tra hoặc chọn lại khóa trong mục Settings > Secrets của AI Studio.";
    console.warn("Gemini API key notice:", friendly);
    res.status(400).json({ error: friendly, code: "API_KEY_INVALID" });
    return;
  }

  if (rawMessage.includes("429") || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    const friendly =
      "Hạn mức gọi Gemini API tạm thời đã đạt giới hạn (429). Vui lòng đợi giây lát hoặc chọn khóa API đã bật thanh toán trong Settings > Secrets để tăng hạn mức.";
    console.warn("Gemini API quota notice:", friendly);
    res.status(429).json({ error: friendly, code: "RESOURCE_EXHAUSTED" });
    return;
  }

  console.error("Gemini API route error:", rawMessage);
  res.status(500).json({ error: rawMessage });
}

function isSafeExternalWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith(".internal") ||
      host.endsWith(".local")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    runtime: process.env.VERCEL ? "vercel-serverless" : "node-express",
    region: process.env.VERCEL_REGION || "local",
    cronReady: true,
    webhookProxyReady: true,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    hasWebhookSecret: Boolean(process.env.INBOUND_WEBHOOK_SECRET),
    hasCronSecret: Boolean(process.env.CRON_SECRET),
    timestamp: new Date().toISOString(),
  });
});

// 1. Topic -> Market Trend Analysis + Multi-Platform Campaign + Video Script + Everyday Image Series
app.post("/api/ai/campaign", async (req, res) => {
  try {
    const {
      topic,
      goal,
      platforms,
      personaName,
      personaTone,
      language = "vi",
    } = req.body as {
      topic?: string;
      goal?: string;
      platforms?: string[];
      personaName?: string;
      personaTone?: string;
      language?: "vi" | "en";
    };

    if (!topic || typeof topic !== "string" || topic.trim().length < 2) {
      res.status(400).json({ error: "Vui lòng nhập chủ đề cần phát triển." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalCampaign({
          topic,
          goal,
          platforms,
          personaName,
          personaTone,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const targetPlatforms = Array.isArray(platforms) && platforms.length > 0
      ? platforms.slice(0, 5).join(", ")
      : "Facebook, TikTok, Instagram, YouTube Shorts";
    const langInstruction = language === "en"
      ? "Respond completely in natural, sharp English."
      : "Trả lời hoàn toàn bằng tiếng Việt tự nhiên, sắc bén, gần gũi như người sáng tạo nội dung thực thụ tại Việt Nam.";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Chủ đề phát triển: "${topic.trim().slice(0, 300)}"
Mục tiêu tăng trưởng: "${(goal || "Kéo view tự nhiên, tăng follow bền vững và giữ chân người xem").slice(0, 200)}"
Nền tảng mục tiêu: ${targetPlatforms}
Tính cách nhân vật chủ chốt (Persona): ${personaName || "Minh Anh"} — ${personaTone || "Chân thực, sâu sắc, thực chiến, nói chuyện gần gũi như bạn bè"}

Hãy phân tích xu hướng thị trường hiện tại cho chủ đề này và tạo trọn bộ chiến dịch tự động gồm:
1. Phân tích xu hướng thị trường (3 xu hướng nổi bật, khung giờ vàng đăng bài, từ khóa/hashtag tăng trưởng).
2. Bài viết tối ưu cho từng nền tảng (Facebook Fanpage, TikTok/Reels Caption, Instagram Carousel, Bài chia sẻ Hội nhóm).
3. Kịch bản video ngắn chuyên nghiệp 45-60 giây (từng cảnh với mốc thời gian, góc quay, lời thoại và chữ hiển thị trên màn hình).
4. Series 4 hình ảnh đời thường chân thực kể chuyện từ mô tả văn bản (mỗi slide có tiêu đề ngắn, phụ đề sâu sắc, mô tả bối cảnh đời thường và tông màu).`,
      config: {
        systemInstruction: `Bạn là Giám đốc Chiến lược Nội dung Đa Nền Tảng chuyên xây dựng thương hiệu cá nhân và hệ thống đa fanpage kéo view tự nhiên bền vững. ${langInstruction}`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            marketTrend: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                trendingAngles: { type: Type.ARRAY, items: { type: Type.STRING } },
                bestTimeSlots: { type: Type.ARRAY, items: { type: Type.STRING } },
                hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                audienceInsight: { type: Type.STRING },
              },
              required: ["summary", "trendingAngles", "bestTimeSlots", "hashtags", "audienceInsight"],
            },
            platformPosts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  platform: { type: Type.STRING },
                  title: { type: Type.STRING },
                  body: { type: Type.STRING },
                  cta: { type: Type.STRING },
                  recommendedTime: { type: Type.STRING },
                },
                required: ["platform", "title", "body", "cta", "recommendedTime"],
              },
            },
            shortVideoScript: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                hook: { type: Type.STRING },
                duration: { type: Type.STRING },
                musicMood: { type: Type.STRING },
                scenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      timecode: { type: Type.STRING },
                      visual: { type: Type.STRING },
                      voiceover: { type: Type.STRING },
                      onScreenText: { type: Type.STRING },
                    },
                    required: ["timecode", "visual", "voiceover", "onScreenText"],
                  },
                },
              },
              required: ["title", "hook", "duration", "musicMood", "scenes"],
            },
            imageSeries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  slideNumber: { type: Type.INTEGER },
                  headline: { type: Type.STRING },
                  caption: { type: Type.STRING },
                  sceneMood: { type: Type.STRING },
                  visualSlot: { type: Type.STRING },
                },
                required: ["slideNumber", "headline", "caption", "sceneMood", "visualSlot"],
              },
            },
          },
          required: ["marketTrend", "platformPosts", "shortVideoScript", "imageSeries"],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? "{}").trim());
    res.json(parsed);
  } catch (error) {
    handleApiError(res, error);
  }
});

// 2. Natural human-like auto-comment / DM reply with Persona & interaction memory
app.post("/api/ai/natural-reply", async (req, res) => {
  try {
    const {
      contactName,
      contextMessage,
      pastMemory,
      personaName,
      personaTone,
      channel = "comment",
      language = "vi",
    } = req.body as {
      contactName?: string;
      contextMessage?: string;
      pastMemory?: string;
      personaName?: string;
      personaTone?: string;
      channel?: "comment" | "dm" | "friend_greeting";
      language?: "vi" | "en";
    };

    if (!contextMessage || typeof contextMessage !== "string") {
      res.status(400).json({ error: "Vui lòng cung cấp ngữ cảnh bình luận hoặc tin nhắn." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalNaturalReply({
          contactName,
          contextMessage,
          pastMemory,
          personaName,
          personaTone,
          channel,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const langInstruction = language === "en"
      ? "Write natural, warm, human English replies without sounding robotic or salesy."
      : "Viết tiếng Việt tự nhiên 100% như người thật nhắn tin hoặc bình luận với bạn bè, không văn mẫu AI, không bán hàng lộ liễu.";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Người tương tác: ${contactName || "Bạn mới"}
Kênh: ${channel}
Lịch sử tương tác trước đây (Memory): ${pastMemory || "Chưa có lịch sử trước đó"}
Nội dung cần phản hồi / hoàn cảnh: "${contextMessage.slice(0, 600)}"
Tính cách nhân vật chủ chốt: ${personaName || "Minh Anh"} — ${personaTone || "Chân thành, dí dỏm nhẹ, lắng nghe"}

Hãy đề xuất 3 phương án phản hồi tự nhiên khác nhau (Ngắn gọn thân thiện, Sâu sắc mở rộng câu chuyện, Gợi mở tương tác tiếp theo) và cập nhật 1 câu tóm tắt trí nhớ tương tác mới.`,
      config: {
        systemInstruction: `Bạn đóng vai nhân vật thật đang duy trì mối quan hệ và tương tác tự nhiên trên mạng xã hội. ${langInstruction}`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            replies: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  style: { type: Type.STRING },
                  text: { type: Type.STRING },
                  suggestedDelaySeconds: { type: Type.INTEGER },
                },
                required: ["style", "text", "suggestedDelaySeconds"],
              },
            },
            updatedMemorySummary: { type: Type.STRING },
          },
          required: ["replies", "updatedMemorySummary"],
        },
      },
    });

    res.json(JSON.parse((response.text ?? "{}").trim()));
  } catch (error) {
    handleApiError(res, error);
  }
});

// 3. Spin natural variations for Groups & Forums auto-posting (Anti-spam)
app.post("/api/ai/spin-group-post", async (req, res) => {
  try {
    const { baseContent, groupNames, personaTone, language = "vi" } = req.body as {
      baseContent?: string;
      groupNames?: string[];
      personaTone?: string;
      language?: "vi" | "en";
    };

    if (!baseContent || typeof baseContent !== "string") {
      res.status(400).json({ error: "Vui lòng nhập nội dung gốc cần biến thể cho hội nhóm." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalGroupSpin({
          baseContent,
          groupNames,
          personaTone,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const groups = Array.isArray(groupNames) && groupNames.length > 0
      ? groupNames.slice(0, 4)
      : ["Cộng đồng Kinh doanh Online", "Hội Sáng tạo Nội dung Việt Nam", "Diễn đàn Marketing Thực chiến"];

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Nội dung gốc: "${baseContent.slice(0, 1500)}"
Danh sách hội nhóm mục tiêu: ${groups.join(" | ")}
Giọng văn nhân vật: ${personaTone || "Chia sẻ giá trị thật, tự nhiên, không spam"}
Ngôn ngữ: ${language === "en" ? "English" : "Tiếng Việt"}

Hãy viết lại mỗi hội nhóm 1 phiên bản riêng biệt (khác mở đầu, khác cấu trúc câu, phù hợp văn hóa từng nhóm, tránh bị đánh dấu trùng lặp spam).`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            variants: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  groupName: { type: Type.STRING },
                  variationText: { type: Type.STRING },
                  recommendedIntervalMinutes: { type: Type.INTEGER },
                },
                required: ["groupName", "variationText", "recommendedIntervalMinutes"],
              },
            },
          },
          required: ["variants"],
        },
      },
    });

    res.json(JSON.parse((response.text ?? "{}").trim()));
  } catch (error) {
    handleApiError(res, error);
  }
});

// 4. Deep Analytics & Sustainable Growth Strategy Advisor
app.post("/api/ai/strategy", async (req, res) => {
  try {
    const { metricsSummary, timeframe = "weekly", language = "vi" } = req.body as {
      metricsSummary?: Record<string, unknown>;
      timeframe?: string;
      language?: "vi" | "en";
    };

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalStrategy({
          metricsSummary,
          timeframe,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const langInstruction = language === "en"
      ? "Respond in concise executive English."
      : "Trả lời bằng tiếng Việt chuyên sâu, ngắn gọn, hành động được ngay.";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Dữ liệu hiệu suất mạng xã hội (chu kỳ: ${timeframe}):
${JSON.stringify(metricsSummary || {}, null, 2)}

Hãy phân tích hành vi người xem, hiệu quả kéo view chéo đa fanpage và đề xuất:
1. Nhận định cốt lõi về hành vi người dùng hiện tại.
2. 4 chiến lược tối ưu tăng trưởng bền vững & tăng tỷ lệ chuyển đổi.
3. Gợi ý phân bổ khung giờ kéo view chéo giữa các fanpage an toàn.`,
      config: {
        systemInstruction: `Bạn là chuyên gia phân tích dữ liệu tăng trưởng mạng xã hội (Social Growth Data Scientist). ${langInstruction}`,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveInsight: { type: Type.STRING },
            behaviorPattern: { type: Type.STRING },
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  impact: { type: Type.STRING },
                  actionStep: { type: Type.STRING },
                },
                required: ["title", "impact", "actionStep"],
              },
            },
            crossSharePlan: { type: Type.STRING },
          },
          required: ["executiveInsight", "behaviorPattern", "recommendations", "crossSharePlan"],
        },
      },
    });

    res.json(JSON.parse((response.text ?? "{}").trim()));
  } catch (error) {
    handleApiError(res, error);
  }
});

// 5. 24/7 AI Support & Operations Chatbot
app.post("/api/ai/chat", async (req, res) => {
  try {
    const { message, history = [], personaName, language = "vi" } = req.body as {
      message?: string;
      history?: { role: "user" | "assistant"; text: string }[];
      personaName?: string;
      language?: "vi" | "en";
    };

    if (!message || typeof message !== "string") {
      res.status(400).json({ error: "Tin nhắn không được để trống." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalChatReply({
          message,
          personaName,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const transcript = history
      .slice(-8)
      .map((item) => `${item.role === "user" ? "Người dùng" : "Trợ lý"}: ${item.text}`)
      .join("\n");

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `${transcript ? `Lịch sử hội thoại gần nhất:\n${transcript}\n\n` : ""}Người dùng hỏi: ${message.slice(0, 1200)}`,
      config: {
        systemInstruction:
          language === "en"
            ? `You are the 24/7 SocialFlow Operations Assistant. Help the user manage multi-fanpage growth, AI content creation, anti-ban pacing, cross-view scheduling, and friend CRM. Keep answers concise, clear, and practical. Active brand persona: ${personaName || "Default"}.`
            : `Bạn là Trợ lý Vận hành SocialFlow trực tuyến 24/7. Hỗ trợ người dùng về chiến lược kéo view đa fanpage, tạo nội dung AI, chống khóa tài khoản (Anti-Ban), lập lịch khung giờ vàng và chăm sóc tệp bạn bè. Trả lời ngắn gọn, dễ hiểu, thực tế. Nhân vật thương hiệu đang dùng: ${personaName || "Mặc định"}.`,
      },
    });

    res.json({ reply: response.text ?? "" });
  } catch (error) {
    handleApiError(res, error);
  }
});

// 6. Third-party API / Webhook real test dispatch
app.post("/api/webhooks/test", async (req, res) => {
  try {
    const { url, event = "post.published", payload = {} } = req.body as {
      url?: string;
      event?: string;
      payload?: Record<string, unknown>;
    };

    if (!url || !isSafeExternalWebhookUrl(url)) {
      res.status(400).json({
        error: "URL Webhook không hợp lệ. Chỉ chấp nhận endpoint HTTPS công khai.",
      });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const upstream = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-SocialFlow-Event": event,
        },
        body: JSON.stringify({
          event,
          timestamp: new Date().toISOString(),
          data: payload,
        }),
        signal: controller.signal,
      });
      res.json({
        delivered: upstream.ok,
        statusCode: upstream.status,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    res.status(502).json({
      delivered: false,
      error: error instanceof Error ? error.message : "Không thể kết nối tới Webhook đích.",
    });
  }
});

// 7. AI Auto-Scenario Builder (Generates multi-step automated workflow + scheduled posts)
app.post("/api/ai/auto-scenario", async (req, res) => {
  try {
    const { topic, goal, personaName, personaTone, targetPages = [], language = "vi" } = req.body as {
      topic?: string;
      goal?: string;
      personaName?: string;
      personaTone?: string;
      targetPages?: string[];
      language?: "vi" | "en";
    };

    if (!topic || typeof topic !== "string" || topic.trim().length < 2) {
      res.status(400).json({ error: "Vui lòng nhập chủ đề cho kịch bản tự động." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalAutoScenario({
          topic,
          goal,
          personaName,
          personaTone,
          targetPages,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const pagesList =
      Array.isArray(targetPages) && targetPages.length > 0
        ? targetPages.slice(0, 5).join(", ")
        : "Nhật Ký Sáng Tạo Sài Gòn, Kinh Doanh Thực Chiến 24h, Minh Anh Daily Story";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Chủ đề kịch bản tự động: "${topic.trim().slice(0, 260)}"
Mục tiêu: "${(goal || "Kéo view chéo đa fanpage, tăng follow bền vững và chăm sóc tương tác tự nhiên").slice(0, 200)}"
Các kênh hiện có: ${pagesList}
Nhân vật chủ chốt: ${personaName || "Minh Anh"} — ${personaTone || "Chân thực, gần gũi"}
Ngôn ngữ: ${language === "en" ? "English" : "Tiếng Việt"}

Hãy thiết kế 1 kịch bản tự động hóa khép kín chạy trong ngày gồm:
- Tên kịch bản ngắn gọn, sắc nét.
- Tóm tắt mục tiêu và tần suất lặp (VD: Hàng ngày 07:30 – 21:30).
- 5 bước hành động tự động liên hoàn theo mốc giờ cụ thể (quét trend / đăng bài chính / kéo view chéo trễ 45p / AI tương tác bình luận / thả video ngắn hoặc kết bạn chăm sóc), kèm khoảng giãn cách chống khóa (giây).
- 2 bài viết sẵn sàng tự động đẩy vào Lịch đăng ngay lập tức.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            description: { type: Type.STRING },
            cadence: { type: Type.STRING },
            nextRunSlot: { type: Type.STRING },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timeSlot: { type: Type.STRING },
                  actionTitle: { type: Type.STRING },
                  channel: { type: Type.STRING },
                  detail: { type: Type.STRING },
                  delaySeconds: { type: Type.INTEGER },
                },
                required: ["timeSlot", "actionTitle", "channel", "detail", "delaySeconds"],
              },
            },
            autoScheduledPosts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  content: { type: Type.STRING },
                  platform: { type: Type.STRING },
                  scheduledTime: { type: Type.STRING },
                },
                required: ["title", "content", "platform", "scheduledTime"],
              },
            },
          },
          required: ["name", "description", "cadence", "nextRunSlot", "steps", "autoScheduledPosts"],
        },
      },
    });

    res.json(JSON.parse((response.text ?? "{}").trim()));
  } catch (error) {
    handleApiError(res, error);
  }
});

// 8. Standout Pro Feature: A/B Hook Split-Tester & Auto-Winner Selector
app.post("/api/ai/ab-hook", async (req, res) => {
  try {
    const { topic, platform = "facebook", personaTone, language = "vi" } = req.body as {
      topic?: string;
      platform?: string;
      personaTone?: string;
      language?: "vi" | "en";
    };

    if (!topic || typeof topic !== "string") {
      res.status(400).json({ error: "Vui lòng nhập chủ đề cần thử nghiệm Hook A/B." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalAbHook({
          topic,
          platform,
          personaTone,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Chủ đề: "${topic.trim().slice(0, 260)}"
Nền tảng: ${platform}
Giọng văn: ${personaTone || "Gần gũi, thực chiến"}
Ngôn ngữ: ${language === "en" ? "English" : "Tiếng Việt"}

Hãy tạo 2 phương án mở bài / Hook 3 giây (Bản A: Kể chuyện đời thường vs Bản B: Đánh thẳng nỗi đau/sự tò mò), dự đoán tỷ lệ giữ chân 3 giây (%), lý do bản thắng cuộc vượt trội hơn, và soạn sẵn bài hoàn chỉnh của bản thắng để tự động lên lịch.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            variantA: {
              type: Type.OBJECT,
              properties: {
                angle: { type: Type.STRING },
                hookText: { type: Type.STRING },
                predictedRetentionPct: { type: Type.NUMBER },
              },
              required: ["angle", "hookText", "predictedRetentionPct"],
            },
            variantB: {
              type: Type.OBJECT,
              properties: {
                angle: { type: Type.STRING },
                hookText: { type: Type.STRING },
                predictedRetentionPct: { type: Type.NUMBER },
              },
              required: ["angle", "hookText", "predictedRetentionPct"],
            },
            winner: { type: Type.STRING },
            reason: { type: Type.STRING },
            winningFullPost: { type: Type.STRING },
          },
          required: ["variantA", "variantB", "winner", "reason", "winningFullPost"],
        },
      },
    });

    res.json(JSON.parse((response.text ?? "{}").trim()));
  } catch (error) {
    handleApiError(res, error);
  }
});

// 9. AI TTS Auto-Dubbing for Short Videos (gemini-3.8-flash-lite-tts on v1beta)
let cachedTtsClientKey = "";
let cachedTtsAi: GoogleGenAI | null = null;

function getTtsGeminiClient(): GoogleGenAI {
  const rawKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
  if (!rawKey || rawKey === "MY_GEMINI_API_KEY") {
    throw new MissingApiKeyError();
  }
  if (!cachedTtsAi || cachedTtsClientKey !== rawKey) {
    cachedTtsClientKey = rawKey;
    cachedTtsAi = new GoogleGenAI({
      apiKey: rawKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return cachedTtsAi;
}

const ALLOWED_TTS_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

app.post("/api/ai/tts-dub", async (req, res) => {
  try {
    const {
      scriptText,
      voiceName = "Kore",
      style = "Tự nhiên, truyền cảm, rõ chữ, nhịp điệu cuốn hút cho video ngắn",
      ttsLanguage = "auto",
    } = req.body as {
      scriptText?: string;
      voiceName?: string;
      style?: string;
      ttsLanguage?: string;
    };

    if (!scriptText || typeof scriptText !== "string" || scriptText.trim().length < 5) {
      res.status(400).json({ error: "Vui lòng nhập lời thoại kịch bản để tạo giọng đọc AI." });
      return;
    }

    const safeVoice = ALLOWED_TTS_VOICES.has(voiceName) ? voiceName : "Kore";

    if (resolveEngineMode(req) === "local") {
      res.json({
        mode: "browser_tts",
        engineUsed: "local",
        voiceName: safeVoice,
        message: "Đang sử dụng giọng đọc trình duyệt (Web Speech API) miễn phí 0đ — tự khớp giọng Việt/Anh.",
      });
      return;
    }

    const hasViChars =
      /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(scriptText);
    const resolvedLangDirective =
      ttsLanguage === "vi-VN" || (ttsLanguage === "auto" && hasViChars)
        ? "Speak strictly in native Vietnamese (vi-VN) with natural pronunciation."
        : "Speak strictly in native English (en-US) with natural pronunciation.";

    const ttsAi = getTtsGeminiClient();

    const response = await ttsAi.models.generateContent({
      model: "gemini-3.8-flash-lite-tts",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: scriptText.trim().slice(0, 2400),
              speechMetadata: {
                style: `${resolvedLangDirective} ${style.slice(0, 140)}`,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: safeVoice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: "Không nhận được dữ liệu âm thanh từ mô hình TTS." });
      return;
    }

    res.json({
      audioBase64: base64Audio,
      mimeType: "audio/wav",
      voiceName: safeVoice,
    });
  } catch (error) {
    handleApiError(res, error);
  }
});

// 10. Comment-to-CRM Auto Closing & Anti-Poaching Comment Shield
app.post("/api/ai/comment-to-crm", async (req, res) => {
  try {
    const { comments, productContext, personaName, personaTone, language = "vi" } = req.body as {
      comments?: { id: string; authorName: string; text: string; postTitle?: string }[];
      productContext?: string;
      personaName?: string;
      personaTone?: string;
      language?: "vi" | "en";
    };

    if (!Array.isArray(comments) || comments.length === 0) {
      res.status(400).json({ error: "Vui lòng cung cấp danh sách bình luận cần quét." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        analyzeLocalCommentsToCrm({
          comments,
          productContext,
          personaName,
          personaTone,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const cleanedComments = comments.slice(0, 10).map((c) => ({
      id: String(c.id || "").slice(0, 40),
      authorName: String(c.authorName || "Khách").slice(0, 80),
      text: String(c.text || "").slice(0, 500),
      postTitle: String(c.postTitle || "").slice(0, 120),
    }));

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Ngữ cảnh sản phẩm/dịch vụ: "${(productContext || "Dịch vụ xây dựng nội dung & tăng trưởng đa kênh").slice(0, 300)}"
Nhân vật thương hiệu: ${personaName || "Minh Anh"} — ${personaTone || "Chân thành, gần gũi, tư vấn tự nhiên"}
Ngôn ngữ: ${language === "en" ? "English" : "Tiếng Việt"}

Danh sách bình luận mới trên bài đăng:
${JSON.stringify(cleanedComments, null, 2)}

Với TỪNG bình luận, hãy phân tích:
1. Có chứa số điện thoại hoặc hỏi giá/mua hàng dễ bị đối thủ cướp khách không -> shouldHideComment (true/false) và hideReason.
2. Trích xuất số điện thoại (nếu có, để chuỗi rỗng nếu không có).
3. Phân loại độ nóng lead: "hot" (muốn mua/để SĐT/hỏi giá), "warm" (quan tâm/hỏi thêm), hoặc "cold" (bình luận dạo/khen chung).
4. Nhu cầu tóm tắt (intentSummary) và sở thích (interestTag).
5. Soạn publicSafeReply (câu trả lời công khai lịch sự trên bài) và dmClosingMessage (tin nhắn inbox riêng tự nhiên theo nhân cách để chốt/chăm sóc).`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            analyzed: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  authorName: { type: Type.STRING },
                  detectedPhone: { type: Type.STRING },
                  shouldHideComment: { type: Type.BOOLEAN },
                  hideReason: { type: Type.STRING },
                  temperature: { type: Type.STRING },
                  intentSummary: { type: Type.STRING },
                  interestTag: { type: Type.STRING },
                  publicSafeReply: { type: Type.STRING },
                  dmClosingMessage: { type: Type.STRING },
                },
                required: [
                  "id",
                  "authorName",
                  "detectedPhone",
                  "shouldHideComment",
                  "hideReason",
                  "temperature",
                  "intentSummary",
                  "interestTag",
                  "publicSafeReply",
                  "dmClosingMessage",
                ],
              },
            },
          },
          required: ["analyzed"],
        },
      },
    });

    res.json(JSON.parse((response.text ?? "{\"analyzed\":[]}").trim()));
  } catch (error) {
    handleApiError(res, error);
  }
});

// 11. Real-Time Competitor Intelligence Radar (Google Search Grounding)
app.post("/api/ai/competitor-radar", async (req, res) => {
  try {
    const { nicheOrCompetitor, platform = "facebook", personaTone, language = "vi" } = req.body as {
      nicheOrCompetitor?: string;
      platform?: string;
      personaTone?: string;
      language?: "vi" | "en";
    };

    if (!nicheOrCompetitor || typeof nicheOrCompetitor !== "string" || nicheOrCompetitor.trim().length < 2) {
      res.status(400).json({ error: "Vui lòng nhập ngành hàng hoặc tên đối thủ cần phân tích." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalCompetitorRadar({
          nicheOrCompetitor,
          platform,
          personaTone,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Hãy tìm kiếm thông tin thực tế mới nhất trên web về xu hướng nội dung, chiến lược truyền thông và các chủ đề viral nổi bật của ngành/đối thủ: "${nicheOrCompetitor.trim().slice(0, 220)}" trên nền tảng ${platform}.
Giọng văn kênh của tôi: ${personaTone || "Thực chiến, gần gũi, tạo khác biệt rõ rệt"}
Ngôn ngữ đầu ra: ${language === "en" ? "English" : "Tiếng Việt"}

Trả về DUY NHẤT một khối JSON hợp lệ (không thêm giải thích ngoài JSON) theo cấu trúc sau:
{
  "marketOverview": "Tóm tắt ngắn bức tranh đối thủ & xu hướng mới nhất",
  "viralPatterns": [
    { "hookFormula": "Công thức mở đầu 3 giây", "whyItWorks": "Lý do giữ chân người xem", "goldenWindow": "Khung giờ vàng gợi ý" }
  ],
  "competitorWeaknesses": ["Điểm yếu đối thủ đang bỏ ngỏ 1", "Điểm yếu 2", "Điểm yếu 3"],
  "recycledPost": {
    "title": "Tiêu đề bài tái chế vượt trội hơn đối thủ",
    "content": "Nội dung hoàn chỉnh sắc bén, khác biệt, sẵn sàng đăng",
    "recommendedTime": "19:30"
  }
}`,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const rawText = (response.text ?? "").trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    let parsed: Record<string, unknown>;
    if (jsonMatch) {
      try {
        parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
      } catch {
        parsed = {
          marketOverview: rawText,
          viralPatterns: [],
          competitorWeaknesses: [],
          recycledPost: {
            title: `Góc nhìn mới về ${nicheOrCompetitor.trim()}`,
            content: rawText,
            recommendedTime: "19:30",
          },
        };
      }
    } else {
      parsed = {
        marketOverview: rawText,
        viralPatterns: [],
        competitorWeaknesses: [],
        recycledPost: {
          title: `Góc nhìn mới về ${nicheOrCompetitor.trim()}`,
          content: rawText,
          recommendedTime: "19:30",
        },
      };
    }

    const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const sources = rawChunks
      .map((chunk) => ({
        title: chunk.web?.title || "",
        uri: chunk.web?.uri || "",
      }))
      .filter((s) => Boolean(s.uri))
      .slice(0, 6);

    res.json({ ...parsed, sources });
  } catch (error) {
    handleApiError(res, error);
  }
});

// 12. Multi-Persona 15-Minute Golden Window Seeding Pod
app.post("/api/ai/seeding-pod", async (req, res) => {
  try {
    const { postTitle, postContent, personaName, language = "vi" } = req.body as {
      postTitle?: string;
      postContent?: string;
      personaName?: string;
      language?: "vi" | "en";
    };

    if (!postTitle || typeof postTitle !== "string") {
      res.status(400).json({ error: "Vui lòng chọn bài viết hoặc nhập chủ đề để tạo chuỗi Seeding." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalSeedingPod({
          postTitle,
          postContent,
          personaName,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Tiêu đề bài mới đăng: "${postTitle.slice(0, 200)}"
Tóm tắt nội dung: "${(postContent || postTitle).slice(0, 800)}"
Chủ kênh: ${personaName || "Minh Anh"}
Ngôn ngữ: ${language === "en" ? "English" : "Tiếng Việt"}

Hãy thiết kế chuỗi 4 bình luận mồi đa nhân cách tự nhiên trong 15 phút vàng đầu tiên sau khi đăng bài để kích hoạt thuật toán đề xuất (tuyệt đối không giả tạo, không lộ seeding):
1. Phút +2: Vai "Người trải nghiệm thực tế" chia sẻ đồng cảm ngắn gọn.
2. Phút +5: Vai "Người tò mò hỏi sâu" đặt câu hỏi cụ thể đánh trúng điều người đọc khác cũng thắc mắc.
3. Phút +9: Vai "Chủ kênh (${personaName || "Minh Anh"})" trả lời chi tiết, chân thành và khéo gợi mở thảo luận.
4. Phút +13: Vai "Góc nhìn phản biện nhẹ văn minh" bổ sung một góc nhìn thú vị để kéo người xem thật vào bình luận theo.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            algorithmTip: { type: Type.STRING },
            comments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  minuteOffset: { type: Type.INTEGER },
                  personaRole: { type: Type.STRING },
                  displayName: { type: Type.STRING },
                  commentText: { type: Type.STRING },
                  jitterSeconds: { type: Type.INTEGER },
                },
                required: ["minuteOffset", "personaRole", "displayName", "commentText", "jitterSeconds"],
              },
            },
          },
          required: ["algorithmTip", "comments"],
        },
      },
    });

    res.json(JSON.parse((response.text ?? "{}").trim()));
  } catch (error) {
    handleApiError(res, error);
  }
});

// 13. Smart Drip Funnel (Day 1 -> Day 3 -> Day 7 Friend Nurture Sequence)
app.post("/api/ai/drip-funnel", async (req, res) => {
  try {
    const { contactName, interest, city, memory, valueOffer, personaName, personaTone, language = "vi" } =
      req.body as {
        contactName?: string;
        interest?: string;
        city?: string;
        memory?: string;
        valueOffer?: string;
        personaName?: string;
        personaTone?: string;
        language?: "vi" | "en";
      };

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalDripFunnel({
          contactName,
          interest,
          city,
          memory,
          valueOffer,
          personaName,
          personaTone,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Bạn bè mục tiêu: ${contactName || "Bạn mới"} (${city || "Việt Nam"})
Quan tâm: ${interest || "Kinh doanh & tăng trưởng mạng xã hội"}
Lịch sử/Ghi chú: ${memory || "Vừa chấp nhận kết bạn"}
Món quà giá trị / Tài liệu tặng kèm: ${valueOffer || "Bộ checklist khung giờ vàng kéo view tự nhiên 2026"}
Nhân vật: ${personaName || "Minh Anh"} — ${personaTone || "Chân thành, lịch sự, không ép mua"}
Ngôn ngữ: ${language === "en" ? "English" : "Tiếng Việt"}

Hãy tạo phễu nhắn tin chăm sóc 3 chặng tự động (dừng ngay khi khách trả lời):
- Ngày 1: Chào hỏi tự nhiên, nhắc điểm chung, tuyệt đối không bán hàng.
- Ngày 3: Gửi giá trị/tài liệu hữu ích đúng chủ đề họ quan tâm.
- Ngày 7: Gợi mở tương tác nhẹ nhàng hoặc mời trao đổi sâu hơn.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sequenceName: { type: Type.STRING },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  day: { type: Type.INTEGER },
                  stageTitle: { type: Type.STRING },
                  objective: { type: Type.STRING },
                  messageText: { type: Type.STRING },
                  sendWindow: { type: Type.STRING },
                },
                required: ["day", "stageTitle", "objective", "messageText", "sendWindow"],
              },
            },
          },
          required: ["sequenceName", "steps"],
        },
      },
    });

    res.json(JSON.parse((response.text ?? "{}").trim()));
  } catch (error) {
    handleApiError(res, error);
  }
});

// 14. 7-Day Balanced Content Calendar Batch Generator (40% Value / 30% Story / 20% Community / 10% Conversion)
app.post("/api/ai/weekly-batch", async (req, res) => {
  try {
    const {
      brandTopic,
      websiteUrl,
      personaName,
      targetPages = [],
      language = "vi",
    } = req.body as {
      brandTopic?: string;
      websiteUrl?: string;
      personaName?: string;
      targetPages?: string[];
      language?: "vi" | "en";
    };

    if (!brandTopic || typeof brandTopic !== "string" || brandTopic.trim().length < 2) {
      res.status(400).json({ error: "Vui lòng nhập chủ đề thương hiệu để sinh lịch đăng 7 ngày." });
      return;
    }

    if (resolveEngineMode(req) === "local") {
      res.json(
        generateLocalWeeklyBatch({
          brandTopic,
          websiteUrl,
          personaName,
          targetPages,
          language,
        }),
      );
      return;
    }

    const ai = getGeminiClient();
    const pagesList =
      Array.isArray(targetPages) && targetPages.length > 0
        ? targetPages.slice(0, 5).join(", ")
        : "Fanpage Chính, Fanpage Vệ Tinh B2C, Fanpage B2B";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Chủ đề thương hiệu: "${brandTopic.trim().slice(0, 220)}"
Website gắn UTM: ${(websiteUrl || "https://www.roarcoffee.vn").slice(0, 140)}
Nhân vật thương hiệu: ${personaName || "ROAR COFFEE®"}
Các kênh hiện có: ${pagesList}
Ngôn ngữ: ${language === "en" ? "English" : "Tiếng Việt"}

Hãy tạo trọn bộ lịch đăng 7 ngày (7 bài chủ lực) theo tỷ lệ chuẩn 40% Giá trị · 30% Hậu trường/Kể chuyện · 20% Cộng đồng · 10% Chuyển đổi, có sẵn mốc ngày giờ vàng và link UTM về website.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            posts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  content: { type: Type.STRING },
                  contentType: { type: Type.STRING },
                  platform: { type: Type.STRING },
                  targetPage: { type: Type.STRING },
                  scheduledAt: { type: Type.STRING },
                  crossSharePages: { type: Type.ARRAY, items: { type: Type.STRING } },
                  pillar: { type: Type.STRING },
                  estimatedReach: { type: Type.INTEGER },
                },
                required: [
                  "title",
                  "content",
                  "contentType",
                  "platform",
                  "targetPage",
                  "scheduledAt",
                  "crossSharePages",
                  "pillar",
                  "estimatedReach",
                ],
              },
            },
          },
          required: ["summary", "posts"],
        },
      },
    });

    res.json(JSON.parse((response.text ?? "{}").trim()));
  } catch (error) {
    handleApiError(res, error);
  }
});

// 15. Real Facebook Fanpage Direct Publisher via Meta Graph API v21.0
app.post("/api/social/publish-facebook", async (req, res) => {
  try {
    const { pageId, pageAccessToken, message, link } = req.body as {
      pageId?: string;
      pageAccessToken?: string;
      message?: string;
      link?: string;
    };

    const cleanPageId = String(pageId || "").trim();
    const cleanToken = String(pageAccessToken || "").trim();
    const cleanMessage = String(message || "").trim();

    if (!/^\d{5,32}$/.test(cleanPageId)) {
      res.status(400).json({ error: "Facebook Page ID không hợp lệ (chỉ gồm các chữ số)." });
      return;
    }
    if (!cleanToken || cleanToken.length < 20) {
      res.status(400).json({ error: "Page Access Token không hợp lệ." });
      return;
    }
    if (!cleanMessage) {
      res.status(400).json({ error: "Nội dung bài đăng không được để trống." });
      return;
    }

    const params = new URLSearchParams();
    params.set("message", cleanMessage.slice(0, 5000));
    params.set("access_token", cleanToken);
    if (link && typeof link === "string" && /^https:\/\/[^\s]+$/i.test(link.trim())) {
      params.set("link", link.trim().slice(0, 500));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const fbRes = await fetch(`https://graph.facebook.com/v21.0/${cleanPageId}/feed`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
        signal: controller.signal,
      });
      const fbData = (await fbRes.json()) as {
        id?: string;
        error?: { message?: string; code?: number };
      };
      if (!fbRes.ok || !fbData.id) {
        res.status(fbRes.status >= 400 ? fbRes.status : 502).json({
          published: false,
          error: fbData.error?.message || "Facebook Graph API từ chối đăng bài. Kiểm tra lại quyền pages_manage_posts của token.",
        });
        return;
      }
      res.json({
        published: true,
        postId: fbData.id,
        permalink: `https://www.facebook.com/${fbData.id}`,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    res.status(502).json({
      published: false,
      error: error instanceof Error ? error.message : "Không thể kết nối Facebook Graph API.",
    });
  }
});

// 16. Real-Time Hot-Lead Alert Dispatcher to Telegram Bot API
app.post("/api/alerts/telegram", async (req, res) => {
  try {
    const { botToken, chatId, message } = req.body as {
      botToken?: string;
      chatId?: string;
      message?: string;
    };

    const cleanToken = String(botToken || "").trim();
    const cleanChatId = String(chatId || "").trim();
    const cleanMsg = String(message || "").trim();

    if (!/^\d{6,15}:[A-Za-z0-9_-]{20,64}$/.test(cleanToken)) {
      res.status(400).json({ error: "Telegram Bot Token không đúng định dạng (VD: 123456:ABC-DEF...)." });
      return;
    }
    if (!/^-?\d{5,20}$/.test(cleanChatId)) {
      res.status(400).json({ error: "Telegram Chat ID không hợp lệ (chỉ gồm chữ số, có thể bắt đầu bằng dấu -)." });
      return;
    }
    if (!cleanMsg) {
      res.status(400).json({ error: "Nội dung cảnh báo không được để trống." });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const tgRes = await fetch(`https://api.telegram.org/bot${cleanToken}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: cleanChatId,
          text: cleanMsg.slice(0, 3800),
        }),
        signal: controller.signal,
      });
      const tgData = (await tgRes.json()) as {
        ok?: boolean;
        description?: string;
        result?: { message_id?: number };
      };
      if (!tgRes.ok || !tgData.ok) {
        res.status(tgRes.status >= 400 ? tgRes.status : 502).json({
          delivered: false,
          error: tgData.description || "Telegram từ chối tin nhắn. Hãy kiểm tra Bot Token và Chat ID.",
        });
        return;
      }
      res.json({
        delivered: true,
        messageId: tgData.result?.message_id,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    res.status(502).json({
      delivered: false,
      error: error instanceof Error ? error.message : "Không thể kết nối Telegram API.",
    });
  }
});

// 17. Live Website Catalog & Brand Metadata Sync (SSRF-safe HTTPS fetch)
app.post("/api/catalog/sync-url", async (req, res) => {
  try {
    const { url } = req.body as { url?: string };
    const cleanUrl = String(url || "").trim();
    if (!cleanUrl || !isSafeExternalWebhookUrl(cleanUrl)) {
      res.status(400).json({ error: "URL không hợp lệ. Chỉ chấp nhận địa chỉ website HTTPS công khai." });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const pageRes = await fetch(cleanUrl, {
        method: "GET",
        headers: {
          "User-Agent": "SocialFlow-CatalogSync/1.0",
          Accept: "text/html,application/xhtml+xml",
        },
        signal: controller.signal,
      });
      if (!pageRes.ok) {
        res.status(502).json({ error: `Website phản hồi mã HTTP ${pageRes.status}.` });
        return;
      }
      const html = (await pageRes.text()).slice(0, 120000);
      const titleMatch = html.match(/<title[^>]*>([^<]{1,200})<\/title>/i);
      const descMatch = html.match(
        /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{1,320})["']/i,
      );
      const cleanTitle = (titleMatch?.[1] || cleanUrl).replace(/\s+/g, " ").trim();
      const cleanDesc = (descMatch?.[1] || "").replace(/\s+/g, " ").trim();

      res.json({
        synced: true,
        url: cleanUrl,
        siteTitle: cleanTitle,
        siteDescription: cleanDesc,
        syncedAt: new Date().toISOString(),
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    res.status(502).json({
      synced: false,
      error: error instanceof Error ? error.message : "Không thể tải dữ liệu từ website.",
    });
  }
});

// 18. Backend 24/7 Autonomous Cron Worker Status, Sync & Manual Sweep
app.get("/api/automation/cron/status", (_req, res) => {
  res.json({
    ...getAutonomousRuntimeStatus(),
    webhookSecretRequired: Boolean((process.env.INBOUND_WEBHOOK_SECRET || "").trim()),
  });
});

app.post("/api/automation/cron/sync", (req, res) => {
  const { cronEnabled, outboundWebhookUrl, shippingWebhookUrl, posts } = req.body as {
    cronEnabled?: boolean;
    outboundWebhookUrl?: string;
    shippingWebhookUrl?: string;
    posts?: {
      id: string;
      title: string;
      content: string;
      targetPage: string;
      platform: string;
      scheduledAt: string;
      status: string;
    }[];
  };

  if (outboundWebhookUrl && outboundWebhookUrl.trim() && !isSafeExternalWebhookUrl(outboundWebhookUrl.trim())) {
    res.status(400).json({
      error: "URL Webhook đăng bài không hợp lệ. Chỉ chấp nhận endpoint HTTPS công khai.",
    });
    return;
  }

  if (shippingWebhookUrl && shippingWebhookUrl.trim() && !isSafeExternalWebhookUrl(shippingWebhookUrl.trim())) {
    res.status(400).json({
      error: "URL Webhook vận chuyển không hợp lệ. Chỉ chấp nhận endpoint HTTPS công khai.",
    });
    return;
  }

  const updated = syncCronQueue({ cronEnabled, outboundWebhookUrl, shippingWebhookUrl, posts });
  res.json(updated);
});

app.get("/api/automation/cron/tick", async (req, res) => {
  if (!verifyCronSecret(req.header("authorization"))) {
    res.status(401).json({ error: "Unauthorized cron invocation." });
    return;
  }
  const result = await runCronSweep({ forceNextOne: false });
  res.json({
    ...result,
    runtime: getAutonomousRuntimeStatus(),
  });
});

app.post("/api/automation/cron/tick", async (req, res) => {
  const { forceNextOne = false } = (req.body || {}) as { forceNextOne?: boolean };
  const result = await runCronSweep({ forceNextOne: Boolean(forceNextOne) });
  res.json({
    ...result,
    runtime: getAutonomousRuntimeStatus(),
  });
});

// 18b. Daily Biological Clock Routines (07:30 Roast, 08:00 CEO Digest, 12:00 Social Growth, 17:00 Receivables, 20:00 Care)
app.post("/api/automation/routines/update", (req, res) => {
  const { id, enabled, timeHHMM } = (req.body || {}) as {
    id?: string;
    enabled?: boolean;
    timeHHMM?: string;
  };
  if (!id || typeof id !== "string") {
    res.status(400).json({ error: "Thiếu mã lịch trình định kỳ." });
    return;
  }
  const updated = updateDailyRoutine({ id, enabled, timeHHMM });
  if (!updated) {
    res.status(404).json({ error: "Không tìm thấy lịch trình định kỳ." });
    return;
  }
  res.json({ routine: updated, runtime: getAutonomousRuntimeStatus() });
});

app.post("/api/automation/routines/trigger", async (req, res) => {
  const { id } = (req.body || {}) as { id?: string };
  if (!id || typeof id !== "string") {
    res.status(400).json({ error: "Thiếu mã lịch trình cần chạy ngay." });
    return;
  }
  const triggered = await triggerDailyRoutineNow(id);
  if (!triggered) {
    res.status(404).json({ error: "Không tìm thấy lịch trình định kỳ." });
    return;
  }
  res.json({ routine: triggered, runtime: getAutonomousRuntimeStatus() });
});

// 19. Inbound Lead & Order Webhook (roarcoffee.vn / Facebook Lead Ads / Make / n8n)
app.post("/api/webhooks/inbound-lead", (req, res) => {
  const providedSecret = req.header("x-webhook-secret");
  if (!verifyInboundWebhookSecret(providedSecret)) {
    res.status(401).json({
      error: "Unauthorized webhook request. Missing or invalid x-webhook-secret header.",
    });
    return;
  }

  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  const rawName = String(body.customerName || body.name || "").trim();
  if (rawName.length < 2) {
    res.status(400).json({
      error: "Thiếu tên khách hàng (customerName) tối thiểu 2 ký tự.",
    });
    return;
  }

  const event = recordInboundWebhookEvent(body);
  res.status(201).json({
    ok: true,
    eventId: event.id,
    event,
    status: "queued_for_crm_and_roast",
  });
});

app.post("/api/automation/cron/ack-inbound", (req, res) => {
  const { ids } = (req.body || {}) as { ids?: string[] };
  if (!Array.isArray(ids)) {
    res.status(400).json({ error: "Danh sách ids không hợp lệ." });
    return;
  }
  const acknowledged = markInboundEventsIngested(ids.slice(0, 100));
  res.json({ acknowledged, runtime: getAutonomousRuntimeStatus() });
});

// 20. Auto Bank-Transfer Reconciliation Webhook (SePay / Casso / Bank Email Forwarder)
app.post("/api/webhooks/bank-payment", (req, res) => {
  const providedSecret = req.header("x-webhook-secret");
  if (!verifyInboundWebhookSecret(providedSecret)) {
    res.status(401).json({
      error: "Unauthorized bank webhook. Missing or invalid x-webhook-secret header.",
    });
    return;
  }
  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  const memo = String(body.content || body.description || body.memo || "").trim();
  if (memo.length < 3) {
    res.status(400).json({ error: "Thiếu nội dung chuyển khoản (content / description)." });
    return;
  }
  const event = recordBankPaymentEvent(body);
  res.status(201).json({
    ok: true,
    event,
    runtime: getAutonomousRuntimeStatus(),
  });
});

app.post("/api/automation/cron/ack-bank", (req, res) => {
  const { ids } = (req.body || {}) as { ids?: string[] };
  if (!Array.isArray(ids)) {
    res.status(400).json({ error: "Danh sách ids không hợp lệ." });
    return;
  }
  const acknowledged = markBankPaymentsReconciled(ids.slice(0, 100));
  res.json({ acknowledged, runtime: getAutonomousRuntimeStatus() });
});

// 21. Shipping Carrier Auto-Dispatch & Status Sync (GHTK / GHN / ViettelPost)
app.post("/api/webhooks/shipping-dispatch", async (req, res) => {
  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  const orderCode = String(body.orderCode || "").trim();
  if (!orderCode) {
    res.status(400).json({ error: "Thiếu mã đơn hàng (orderCode) để tạo vận đơn." });
    return;
  }
  const result = await dispatchShippingOrder({
    orderCode,
    carrier: String(body.carrier || "GHTK"),
    customerName: String(body.customerName || "Khách hàng ROAR COFFEE"),
    phone: String(body.phone || ""),
    shippingAddress: String(body.shippingAddress || ""),
    codAmountVnd: Number(body.codAmountVnd || 0),
    weightGrams: Number(body.weightGrams || 500),
  });
  res.status(201).json({
    ok: true,
    ...result,
    runtime: getAutonomousRuntimeStatus(),
  });
});

app.post("/api/webhooks/shipping-status", (req, res) => {
  const providedSecret = req.header("x-webhook-secret");
  if (!verifyInboundWebhookSecret(providedSecret)) {
    res.status(401).json({
      error: "Unauthorized shipping webhook. Missing or invalid x-webhook-secret header.",
    });
    return;
  }
  const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
  if (!body.orderCode && !body.trackingCode) {
    res.status(400).json({ error: "Thiếu orderCode hoặc trackingCode." });
    return;
  }
  const event = recordShippingStatusWebhook(body);
  res.status(201).json({
    ok: true,
    event,
    runtime: getAutonomousRuntimeStatus(),
  });
});

app.post("/api/automation/cron/ack-shipping", (req, res) => {
  const { ids } = (req.body || {}) as { ids?: string[] };
  if (!Array.isArray(ids)) {
    res.status(400).json({ error: "Danh sách ids không hợp lệ." });
    return;
  }
  const acknowledged = markShippingEventsIngested(ids.slice(0, 100));
  res.json({ acknowledged, runtime: getAutonomousRuntimeStatus() });
});

// 22. Dual Account Auth (Google ID Role Mapping + Salted Scrypt Member Auth & Admin RBAC)
app.get("/api/auth/status", (_req, res) => {
  res.json(getAuthSystemStatus());
});

app.post("/api/auth/claim-admin", (req, res) => {
  const { displayName, username, email, password } = (req.body || {}) as Record<string, string>;
  const result = claimInitialAdmin({ displayName, username, email, password });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

app.post("/api/auth/login", (req, res) => {
  const { identifier, password } = (req.body || {}) as Record<string, string>;
  const result = loginMember({ identifier, password });
  if (!result.ok) {
    res.status(401).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post("/api/auth/register", (req, res) => {
  const { displayName, username, email, password } = (req.body || {}) as Record<string, string>;
  const result = registerPublicMember({ displayName, username, email, password });
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.status(201).json(result);
});

app.get("/api/auth/me", (req, res) => {
  const member = resolveSessionMember(req.header("authorization"));
  if (!member) {
    res.status(401).json({ error: "Phiên đăng nhập chưa hợp lệ hoặc đã hết hạn." });
    return;
  }
  res.json({ member });
});

app.post("/api/auth/logout", (req, res) => {
  revokeSession(req.header("authorization"));
  res.json({ ok: true });
});

app.post("/api/auth/google-role", (req, res) => {
  const { email, displayName } = (req.body || {}) as { email?: string; displayName?: string };
  if (!email || !email.includes("@")) {
    res.status(400).json({ error: "Thiếu email Google ID hợp lệ." });
    return;
  }
  const member = resolveGoogleEmailProfile(email, displayName);
  res.json({ member });
});

app.get("/api/auth/members", (req, res) => {
  const caller = resolveSessionMember(req.header("authorization"));
  if (!caller || caller.role !== "admin") {
    res.status(403).json({ error: "Chỉ Quản trị viên (Admin) mới có quyền xem danh sách tài khoản." });
    return;
  }
  res.json({ members: listAllMembers() });
});

app.post("/api/auth/members", (req, res) => {
  const caller = resolveSessionMember(req.header("authorization"));
  if (!caller || caller.role !== "admin") {
    res.status(403).json({ error: "Chỉ Quản trị viên (Admin) mới có quyền tạo thành viên." });
    return;
  }
  const body = (req.body || {}) as {
    displayName: string;
    username?: string;
    email: string;
    authType: "google" | "member";
    role: MemberRole;
    password?: string;
    assignedPages?: number;
  };
  const created = adminCreateMember(body);
  if (!created.ok) {
    res.status(400).json({ error: created.error });
    return;
  }
  res.status(201).json({ member: created.member, members: listAllMembers() });
});

app.patch("/api/auth/members/:id", (req, res) => {
  const caller = resolveSessionMember(req.header("authorization"));
  if (!caller || caller.role !== "admin") {
    res.status(403).json({ error: "Chỉ Quản trị viên (Admin) mới có quyền phân quyền thành viên." });
    return;
  }
  const updated = adminUpdateMember(req.params.id, req.body || {});
  if (!updated.ok) {
    res.status(400).json({ error: updated.error });
    return;
  }
  res.json({ member: updated.member, members: listAllMembers() });
});

app.delete("/api/auth/members/:id", (req, res) => {
  const caller = resolveSessionMember(req.header("authorization"));
  if (!caller || caller.role !== "admin") {
    res.status(403).json({ error: "Chỉ Quản trị viên (Admin) mới có quyền xóa thành viên." });
    return;
  }
  const deleted = adminDeleteMember(req.params.id);
  if (!deleted.ok) {
    res.status(400).json({ error: deleted.error });
    return;
  }
  res.json({ ok: true, members: listAllMembers() });
});

// Always register outbound URL safety validator (active in both Node server & Vercel Serverless)
registerSafeUrlValidator(isSafeExternalWebhookUrl);

async function startServer() {
  startAutonomousCronWorker(isSafeExternalWebhookUrl);
  if (!process.env.VERCEL && process.env.NODE_ENV !== "production") {
    // Serve a clean no-WebSocket @vite/client shim so HMR WebSocket errors never occur behind HTTPS proxies
    app.get("/@vite/client", (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay {}
`);
    });

    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SocialFlow server listening on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  void startServer();
}

export { app };
export default app;
