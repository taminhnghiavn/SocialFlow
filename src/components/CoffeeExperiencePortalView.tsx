import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coffee,
  Copy,
  Flame,
  Pause,
  Play,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { Language } from "../types/app";
import { formatVnd, loadProductCatalog, type CatalogProduct } from "../utils/productCatalog";

interface CoffeeExperiencePortalViewProps {
  lang: Language;
  initialMode?: "quiz" | "brew";
  onExitPortal?: () => void;
  onOrderSku: (sku: string) => void;
}

type StrengthPref = "bold" | "balanced" | "bright";
type MethodPref = "phin" | "espresso" | "v60" | "coldbrew";
type DrinkPref = "milk" | "black" | "both";
type PurposePref = "home" | "office" | "cafe_b2b" | "gift";

interface BrewStep {
  labelVi: string;
  labelEn: string;
  durationSec: number;
  waterRatio: number; // cumulative ratio of total water (0..1)
  tipVi: string;
  tipEn: string;
}

interface BrewMethodSpec {
  id: MethodPref;
  nameVi: string;
  nameEn: string;
  defaultGrams: number;
  ratio: number; // water ml per 1g coffee
  tempC: string;
  grindVi: string;
  grindEn: string;
  steps: BrewStep[];
}

const BREW_METHODS: BrewMethodSpec[] = [
  {
    id: "phin",
    nameVi: "Phin Truyền Thống Việt Nam",
    nameEn: "Vietnamese Phin Filter",
    defaultGrams: 25,
    ratio: 4,
    tempC: "92°C – 94°C",
    grindVi: "Xay vừa thô (cỡ đường cát lớn)",
    grindEn: "Medium-coarse (raw sugar size)",
    steps: [
      {
        labelVi: "Tráng phin & ủ nở (Blooming)",
        labelEn: "Rinse & Bloom",
        durationSec: 40,
        waterRatio: 0.3,
        tipVi: "Rót nước sôi từ tâm xoay đều để bột cà phê ngậm đủ nước và tỏa hương.",
        tipEn: "Pour evenly from center to saturate grounds and bloom.",
      },
      {
        labelVi: "Rót nước lần 2 & nén nhẹ nắp gài",
        labelEn: "Main Pour & Drip",
        durationSec: 120,
        waterRatio: 1,
        tipVi: "Đặt nắp gài nhẹ tay, đợi cà phê nhỏ từng giọt đậm sánh khoảng 2 phút.",
        tipEn: "Set press lightly and let steady rich drops extract.",
      },
      {
        labelVi: "Hoàn tất & thưởng thức",
        labelEn: "Serve & Enjoy",
        durationSec: 15,
        waterRatio: 1,
        tipVi: "Thêm 20–25ml sữa đặc nếu uống Nâu Đá hoặc đá viên lớn cho Đen Đá.",
        tipEn: "Add 20–25ml condensed milk for iced milk coffee or enjoy black over ice.",
      },
    ],
  },
  {
    id: "espresso",
    nameVi: "Espresso Máy 9-Bar",
    nameEn: "9-Bar Espresso Machine",
    defaultGrams: 18,
    ratio: 2,
    tempC: "93°C",
    grindVi: "Xay mịn chuẩn Espresso",
    grindEn: "Fine Espresso grind",
    steps: [
      {
        labelVi: "Pre-infusion (Ngấm áp suất thấp)",
        labelEn: "Pre-infusion",
        durationSec: 6,
        waterRatio: 0.15,
        tipVi: "Giọt đầu tiên xuất hiện ở giây thứ 5–7, màu hổ phách sánh mịn.",
        tipEn: "First drops appear around 5–7s in a rich amber stream.",
      },
      {
        labelVi: "Chiết xuất chính 9-Bar",
        labelEn: "9-Bar Main Extraction",
        durationSec: 22,
        waterRatio: 1,
        tipVi: "Dòng chảy đều như đuôi chuột, tắt máy khi đạt đúng tỷ lệ 1:2 để giữ ngọt hậu.",
        tipEn: "Stop shot right at 1:2 yield for thick crema and sweet finish.",
      },
    ],
  },
  {
    id: "v60",
    nameVi: "Pour-Over V60 (Specialty)",
    nameEn: "V60 Pour-Over",
    defaultGrams: 16,
    ratio: 15,
    tempC: "91°C – 93°C",
    grindVi: "Xay vừa mịn (cỡ muối biển)",
    grindEn: "Medium-fine (sea salt)",
    steps: [
      {
        labelVi: "Ủ nở Blooming (x2.5 lượng bột)",
        labelEn: "Blooming Pour",
        durationSec: 40,
        waterRatio: 0.18,
        tipVi: "Rót chậm theo vòng xoắn ốc để xả khí CO₂ từ hạt rang mới.",
        tipEn: "Spiral pour slowly to degas freshly roasted grounds.",
      },
      {
        labelVi: "Rót vòng 1 — Khai mở hương hoa quả",
        labelEn: "First Pour — Aroma & Sweetness",
        durationSec: 45,
        waterRatio: 0.6,
        tipVi: "Giữ mực nước ổn định ở giữa phễu, tránh rót trực tiếp lên giấy lọc.",
        tipEn: "Keep water level steady without pouring directly onto filter walls.",
      },
      {
        labelVi: "Rót vòng 2 — Cân bằng hậu vị",
        labelEn: "Final Pour & Drawdown",
        durationSec: 55,
        waterRatio: 1,
        tipVi: "Lắc nhẹ bình (swirl) khi nước rút hết để chiết xuất đồng đều, tổng thời gian ~2:20.",
        tipEn: "Gentle swirl for a flat coffee bed; finish around 2:20.",
      },
    ],
  },
  {
    id: "coldbrew",
    nameVi: "Cold Brew Ủ Lạnh Mượt Vị",
    nameEn: "Smooth Cold Brew",
    defaultGrams: 40,
    ratio: 10,
    tempC: "Nước lọc mát (15°C – 20°C)",
    grindVi: "Xay thô (French Press)",
    grindEn: "Coarse grind",
    steps: [
      {
        labelVi: "Khuấy ướt toàn bộ bột cà phê",
        labelEn: "Wet & Stir Grounds",
        durationSec: 30,
        waterRatio: 0.4,
        tipVi: "Rót 40% nước lọc mát và khuấy nhẹ 10 vòng để không vón cục.",
        tipEn: "Pour 40% cool filtered water and stir gently to eliminate dry pockets.",
      },
      {
        labelVi: "Châm đủ nước & đậy kín ủ lạnh 12–14 giờ",
        labelEn: "Top Off & Refrigerate 12–14h",
        durationSec: 30,
        waterRatio: 1,
        tipVi: "Cất ngăn mát tủ lạnh 12–14 giờ, lọc qua giấy V60 — bảo quản ngon suốt 5 ngày.",
        tipEn: "Steep in fridge 12–14 hours, filter clean — stays fresh up to 5 days.",
      },
    ],
  },
];

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // ignore audio restrictions
  }
}

export function CoffeeExperiencePortalView({
  lang,
  initialMode = "quiz",
  onExitPortal,
  onOrderSku,
}: CoffeeExperiencePortalViewProps) {
  const [mode, setMode] = useState<"quiz" | "brew">(initialMode);
  const catalog = useMemo(() => loadProductCatalog(), []);

  // Quiz state
  const [strength, setStrength] = useState<StrengthPref>("balanced");
  const [method, setMethod] = useState<MethodPref>("espresso");
  const [drink, setDrink] = useState<DrinkPref>("milk");
  const [purpose, setPurpose] = useState<PurposePref>("home");
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Brew Timer state
  const [brewMethodId, setBrewMethodId] = useState<MethodPref>("phin");
  const activeSpec = useMemo(
    () => BREW_METHODS.find((m) => m.id === brewMethodId) || BREW_METHODS[0],
    [brewMethodId],
  );
  const [coffeeGrams, setCoffeeGrams] = useState<number>(activeSpec.defaultGrams);
  const [stepIdx, setStepIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(activeSpec.steps[0].durationSec);
  const [running, setRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [brewFinished, setBrewFinished] = useState(false);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const handleSelectBrewMethod = (id: MethodPref) => {
    const spec = BREW_METHODS.find((m) => m.id === id) || BREW_METHODS[0];
    setBrewMethodId(id);
    setCoffeeGrams(spec.defaultGrams);
    setStepIdx(0);
    setSecondsLeft(spec.steps[0].durationSec);
    setRunning(false);
    setBrewFinished(false);
  };

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        if (soundOnRef.current) playSoftChime();
        if (stepIdx < activeSpec.steps.length - 1) {
          const nextIndex = stepIdx + 1;
          setStepIdx(nextIndex);
          return activeSpec.steps[nextIndex].durationSec;
        }
        setRunning(false);
        setBrewFinished(true);
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, stepIdx, activeSpec]);

  // Compute 5-axis taste profile & ranked ROAR products
  const quizAnalysis = useMemo(() => {
    const profile = {
      boldness: strength === "bold" ? 92 : strength === "balanced" ? 72 : 42,
      acidity: strength === "bright" ? 86 : strength === "balanced" ? 48 : 22,
      sweetness: drink === "milk" ? 88 : strength === "balanced" ? 82 : 76,
      body: method === "phin" || method === "espresso" ? 90 : method === "coldbrew" ? 74 : 58,
      aroma: strength === "bright" ? 94 : 84,
    };

    const scored = catalog.map((prod: CatalogProduct) => {
      const hay = `${prod.name} ${prod.shortNote} ${prod.keywords.join(" ")} ${prod.category}`.toLowerCase();
      let score = 68;
      if (method === "phin" && (hay.includes("phin") || hay.includes("robusta"))) score += 22;
      if (method === "espresso" && (hay.includes("espresso") || hay.includes("máy") || hay.includes("crema"))) score += 22;
      if ((method === "v60" || method === "coldbrew") && (hay.includes("arabica") || hay.includes("v60") || hay.includes("cầu đất"))) score += 24;
      if (strength === "bold" && (hay.includes("đậm") || hay.includes("robusta"))) score += 10;
      if (strength === "bright" && (hay.includes("chua thanh") || hay.includes("arabica"))) score += 12;
      if (strength === "balanced" && (hay.includes("blend") || hay.includes("gold") || hay.includes("honey"))) score += 10;
      if (purpose === "cafe_b2b" && prod.category === "B2B HORECA / Sỉ") score += 12;
      if (purpose === "gift" && prod.category === "Quà Tặng") score += 26;
      return { product: prod, matchPct: Math.min(99, score) };
    });

    scored.sort((a, b) => b.matchPct - a.matchPct);

    const archetypeVi =
      strength === "bold"
        ? "Gu Đậm Đà Cổ Điển (Bold & Creamy)"
        : strength === "bright"
          ? "Gu Tinh Tế Hương Hoa Quả (Bright Specialty)"
          : "Gu Cân Bằng Hậu Ngọt Sâu (Sweet & Balanced)";

    return {
      profile,
      archetypeVi,
      topMatches: scored.slice(0, 3),
    };
  }, [catalog, strength, method, drink, purpose]);

  const totalWaterMl = Math.round(coffeeGrams * activeSpec.ratio);
  const currentStep = activeSpec.steps[stepIdx] || activeSpec.steps[0];
  const stepTargetWater = Math.round(totalWaterMl * currentStep.waterRatio);

  const handleCopyShareUrl = async () => {
    try {
      const url = `${window.location.origin}/?${mode === "quiz" ? "quiz=1" : "brew=1"}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onExitPortal && (
              <button
                type="button"
                onClick={onExitPortal}
                className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{lang === "vi" ? "Về quản trị" : "Dashboard"}</span>
              </button>
            )}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-900 text-amber-50 flex items-center justify-center">
                <Coffee className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight">ROAR COFFEE® Experience</div>
                <div className="text-[11px] text-slate-500">
                  {lang === "vi" ? "Tìm Gu 30 Giây & Đồng Hồ Pha Chế" : "30s Taste Finder & Brew Timer"}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setMode("quiz")}
                className={`min-h-[34px] px-3 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 ${
                  mode === "quiz" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>{lang === "vi" ? "Tìm Gu 30s" : "Taste Quiz"}</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("brew")}
                className={`min-h-[34px] px-3 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 ${
                  mode === "brew" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                }`}
              >
                <Timer className="w-3.5 h-3.5 text-blue-600" />
                <span>{lang === "vi" ? "Đồng Hồ Pha" : "Brew Timer"}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyShareUrl()}
              className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl inline-flex items-center gap-1.5"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? "Đã copy link" : "Copy link QR"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-6">
        {mode === "quiz" ? (
          <>
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                  {lang === "vi"
                    ? "Tìm Đúng Gu Cà Phê Của Bạn Trong 30 Giây"
                    : "Find Your Perfect ROAR Coffee in 30 Seconds"}
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  {lang === "vi"
                    ? "Chọn 4 sở thích dưới đây — hệ thống tự phân tích hồ sơ vị giác và đề xuất mẻ rang phù hợp nhất từ xưởng ROAR COFFEE®."
                    : "Pick 4 quick preferences to discover your flavor profile and best-matched fresh roast."}
                </p>
              </div>

              {/* Q1 */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                  1. {lang === "vi" ? "Bạn thích độ đậm & vị chua như thế nào?" : "Strength & Acidity"}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { id: "bold", title: "Đậm gu, mạnh mẽ", desc: "Đắng êm, ít chua, tỉnh táo sâu" },
                    { id: "balanced", title: "Cân bằng, ngọt hậu", desc: "Thơm socola, hạt dẻ, dễ uống" },
                    { id: "bright", title: "Thanh nhẹ, hương hoa quả", desc: "Chua thanh mượt kiểu Specialty" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStrength(opt.id as StrengthPref)}
                      className={`p-3.5 text-left rounded-xl border transition-all ${
                        strength === opt.id
                          ? "border-amber-700 bg-amber-50/70 ring-1 ring-amber-700/20"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900">{opt.title}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Q2 */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                  2. {lang === "vi" ? "Bạn thường pha bằng dụng cụ nào?" : "Brewing Method"}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { id: "phin", label: "Phin Việt Nam" },
                    { id: "espresso", label: "Máy Espresso" },
                    { id: "v60", label: "Pour-Over V60" },
                    { id: "coldbrew", label: "Cold Brew" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setMethod(opt.id as MethodPref)}
                      className={`min-h-[44px] px-3 py-2 text-xs font-semibold rounded-xl border transition-all ${
                        method === opt.id
                          ? "border-blue-600 bg-blue-50 text-blue-800"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Q3 & Q4 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                    3. {lang === "vi" ? "Cách uống yêu thích" : "Drink Style"}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "milk", label: "Sữa đá / Latte" },
                      { id: "black", label: "Đen đá / Americano" },
                      { id: "both", label: "Cả hai" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDrink(opt.id as DrinkPref)}
                        className={`min-h-[40px] px-2 py-1.5 text-xs font-medium rounded-xl border ${
                          drink === opt.id
                            ? "border-blue-600 bg-blue-50 text-blue-800 font-semibold"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                    4. {lang === "vi" ? "Nhu cầu đặt hạt" : "Use Case"}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: "home", label: "Uống tại nhà" },
                      { id: "office", label: "Văn phòng" },
                      { id: "cafe_b2b", label: "Quán cà phê (Sỉ)" },
                      { id: "gift", label: "Hộp quà tặng" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPurpose(opt.id as PurposePref)}
                        className={`min-h-[40px] px-2.5 py-1.5 text-xs font-medium rounded-xl border ${
                          purpose === opt.id
                            ? "border-blue-600 bg-blue-50 text-blue-800 font-semibold"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setQuizSubmitted(true)}
                className="w-full min-h-[46px] px-5 py-2.5 text-sm font-semibold text-white bg-amber-900 hover:bg-amber-950 rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Flame className="w-4 h-4 text-amber-300" />
                <span>
                  {lang === "vi"
                    ? "Phân Tích Hồ Sơ Vị Giác & Gợi Ý Hạt Chuẩn Gu"
                    : "Reveal My Flavor Profile & Best Roast"}
                </span>
              </button>
            </div>

            {/* Results Section */}
            <div
              className={`bg-white border rounded-2xl p-5 sm:p-6 space-y-5 transition-all ${
                quizSubmitted ? "border-amber-300 ring-2 ring-amber-500/15" : "border-slate-200"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-amber-800 uppercase tracking-wide">
                    {lang === "vi" ? "Hồ Sơ Vị Giác Của Bạn" : "Your Flavor Profile"}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    {quizAnalysis.archetypeVi}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleSelectBrewMethod(method);
                    setMode("brew");
                  }}
                  className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl inline-flex items-center gap-1.5 self-start sm:self-auto"
                >
                  <Timer className="w-4 h-4" />
                  <span>{lang === "vi" ? "Mở Đồng Hồ Pha Chuẩn Gu Này" : "Open Matching Brew Timer"}</span>
                </button>
              </div>

              {/* 5-Axis Flavor Bars */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                {[
                  { label: "Độ đậm", val: quizAnalysis.profile.boldness },
                  { label: "Chua thanh", val: quizAnalysis.profile.acidity },
                  { label: "Ngọt hậu", val: quizAnalysis.profile.sweetness },
                  { label: "Độ sánh Body", val: quizAnalysis.profile.body },
                  { label: "Hương thơm", val: quizAnalysis.profile.aroma },
                ].map((axis) => (
                  <div key={axis.label} className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{axis.label}</span>
                      <span className="font-mono font-bold text-amber-900">{axis.val}%</span>
                    </div>
                    <div className="mt-2 h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-700 rounded-full transition-all duration-300"
                        style={{ width: `${axis.val}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Top 3 Matched ROAR Products */}
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                  {lang === "vi"
                    ? "Top 3 Mẻ Rang ROAR COFFEE® Hợp Gu Nhất"
                    : "Top 3 Best-Matched ROAR Roasts"}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {quizAnalysis.topMatches.map(({ product, matchPct }, idx) => (
                    <div
                      key={product.id}
                      className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                        idx === 0
                          ? "border-amber-400 bg-amber-50/40"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold font-mono text-amber-900 bg-amber-100 px-2 py-0.5 rounded-md">
                            Hợp gu {matchPct}%
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">{product.unit}</span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">
                          {product.name}
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">{product.shortNote}</p>
                      </div>

                      <div className="pt-2 border-t border-slate-100 space-y-2.5">
                        <div className="flex items-baseline justify-between">
                          <span className="text-base font-bold font-mono tabular-nums text-slate-900">
                            {formatVnd(
                              purpose === "cafe_b2b"
                                ? product.wholesalePriceVnd
                                : product.retailPriceVnd,
                            )}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {purpose === "cafe_b2b" ? "Giá sỉ quán" : "Giá lẻ xưởng"}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOrderSku(product.sku)}
                          className="w-full min-h-[40px] px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center justify-center gap-1.5"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>{lang === "vi" ? "Đặt ngay 1 chạm" : "Order Now"}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        ) : (
          /* Interactive Brew Guide & Step-by-Step Timer (?brew=1) */
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
                    {lang === "vi"
                      ? "Đồng Hồ Hướng Dẫn Pha Chế Tương Tác"
                      : "Interactive Barista Brew Guide & Timer"}
                  </h1>
                  <p className="mt-1 text-sm text-slate-600">
                    {lang === "vi"
                      ? "Tự tính lượng nước chuẩn theo số gram bột cà phê và đếm ngược từng nhịp rót có chuông báo."
                      : "Auto-scales water ml from your coffee dose and counts down each pour step."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSoundOn((v) => !v)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 self-start"
                >
                  {soundOn ? <Volume2 className="w-4 h-4 text-blue-600" /> : <VolumeX className="w-4 h-4" />}
                  <span>{soundOn ? "Chuông bật" : "Tắt chuông"}</span>
                </button>
              </div>

              {/* Method Picker */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {BREW_METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectBrewMethod(m.id)}
                    className={`min-h-[46px] p-3 text-left rounded-xl border transition-all ${
                      brewMethodId === m.id
                        ? "border-blue-600 bg-blue-50 text-blue-900"
                        : "border-slate-200 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <div className="text-xs font-bold">{lang === "vi" ? m.nameVi : m.nameEn}</div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Tỷ lệ 1:{m.ratio} · {m.tempC}
                    </div>
                  </button>
                ))}
              </div>

              {/* Dose Slider + Recipe Specs */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>{lang === "vi" ? "Lượng cà phê (gram)" : "Coffee Dose (g)"}</span>
                    <span className="font-mono text-base text-blue-700">{coffeeGrams}g</span>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={60}
                    step={1}
                    value={coffeeGrams}
                    onChange={(e) => setCoffeeGrams(Number(e.target.value))}
                    className="w-full mt-2 accent-blue-600"
                  />
                </div>
                <div className="flex flex-col justify-center">
                  <span className="text-[11px] text-slate-500">
                    {lang === "vi" ? "Tổng lượng nước chuẩn" : "Total Target Water"}
                  </span>
                  <span className="text-xl font-bold font-mono tabular-nums text-slate-900">
                    {totalWaterMl} ml <span className="text-xs font-normal text-slate-500">({activeSpec.tempC})</span>
                  </span>
                </div>
                <div className="flex flex-col justify-center">
                  <span className="text-[11px] text-slate-500">
                    {lang === "vi" ? "Cỡ xay khuyên dùng" : "Recommended Grind"}
                  </span>
                  <span className="text-xs font-semibold text-slate-900 mt-0.5">
                    {lang === "vi" ? activeSpec.grindVi : activeSpec.grindEn}
                  </span>
                </div>
              </div>

              {/* Live Countdown Card */}
              <div className="bg-slate-900 text-white rounded-2xl p-6 text-center space-y-4">
                <div className="text-xs font-semibold text-amber-300 uppercase tracking-wider">
                  {brewFinished
                    ? lang === "vi"
                      ? "Hoàn tất chiết xuất — Chúc bạn ngon miệng!"
                      : "Extraction Complete — Enjoy!"
                    : `Bước ${stepIdx + 1}/${activeSpec.steps.length}: ${
                        lang === "vi" ? currentStep.labelVi : currentStep.labelEn
                      }`}
                </div>
                <div className="text-5xl sm:text-6xl font-bold font-mono tabular-nums tracking-tight">
                  {String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:
                  {String(secondsLeft % 60).padStart(2, "0")}
                </div>
                <div className="text-sm text-slate-300 max-w-lg mx-auto">
                  {lang === "vi" ? currentStep.tipVi : currentStep.tipEn}
                </div>
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/10 text-xs font-mono text-amber-200">
                  <span>
                    {lang === "vi" ? "Mốc nước bước này:" : "Target water:"} {stepTargetWater} ml / {totalWaterMl} ml
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (brewFinished) {
                        setStepIdx(0);
                        setSecondsLeft(activeSpec.steps[0].durationSec);
                        setBrewFinished(false);
                        setRunning(true);
                      } else {
                        setRunning((r) => !r);
                      }
                    }}
                    className="min-h-[44px] px-6 py-2.5 text-sm font-semibold text-slate-900 bg-amber-400 hover:bg-amber-300 rounded-xl inline-flex items-center gap-2"
                  >
                    {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>
                      {running
                        ? lang === "vi"
                          ? "Tạm dừng"
                          : "Pause"
                        : brewFinished
                          ? lang === "vi"
                            ? "Pha lại từ đầu"
                            : "Brew Again"
                          : lang === "vi"
                            ? "Bắt đầu đếm giờ"
                            : "Start Timer"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRunning(false);
                      setBrewFinished(false);
                      setStepIdx(0);
                      setSecondsLeft(activeSpec.steps[0].durationSec);
                    }}
                    className="min-h-[44px] px-4 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-xl inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{lang === "vi" ? "Đặt lại" : "Reset"}</span>
                  </button>
                </div>
              </div>

              {/* Steps Roadmap */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {activeSpec.steps.map((st, idx) => (
                  <button
                    key={st.labelVi}
                    type="button"
                    onClick={() => {
                      setRunning(false);
                      setBrewFinished(false);
                      setStepIdx(idx);
                      setSecondsLeft(st.durationSec);
                    }}
                    className={`p-3.5 text-left rounded-xl border transition-all ${
                      idx === stepIdx && !brewFinished
                        ? "border-blue-600 bg-blue-50/70"
                        : idx < stepIdx || brewFinished
                          ? "border-emerald-200 bg-emerald-50/50"
                          : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-900">Bước {idx + 1}</span>
                      <span className="font-mono text-slate-600">
                        {st.durationSec}s · {Math.round(totalWaterMl * st.waterRatio)}ml
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 mt-1">
                      {lang === "vi" ? st.labelVi : st.labelEn}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
