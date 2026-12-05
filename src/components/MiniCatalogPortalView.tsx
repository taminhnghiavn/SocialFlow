import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Coffee,
  Copy,
  ExternalLink,
  MessageCircle,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
} from "lucide-react";
import type { Language } from "../types/app";
import { formatVnd, loadProductCatalog, type CatalogProduct } from "../utils/productCatalog";

interface MiniCatalogPortalViewProps {
  lang: Language;
  initialRefCode?: string;
  onExitPortal: () => void;
  onOrderSku: (sku: string, refCode?: string) => void;
}

const CATEGORIES: Array<"ALL" | CatalogProduct["category"]> = [
  "ALL",
  "B2C Rang Mộc",
  "B2B HORECA / Sỉ",
  "Quà Tặng",
  "Tiện Lợi",
];

export function MiniCatalogPortalView({
  lang,
  initialRefCode,
  onExitPortal,
  onOrderSku,
}: MiniCatalogPortalViewProps) {
  const catalog = useMemo(() => loadProductCatalog(), []);
  const [selectedCategory, setSelectedCategory] = useState<"ALL" | CatalogProduct["category"]>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.filter((item) => {
      if (selectedCategory !== "ALL" && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        item.shortNote.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [catalog, selectedCategory, searchQuery]);

  const shareUrl = useMemo(() => {
    if (typeof window === "undefined") return "https://www.roarcoffee.vn/?catalog=1";
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("catalog", "1");
    if (initialRefCode) url.searchParams.set("ref", initialRefCode);
    return url.toString();
  }, [initialRefCode]);

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Hero Header */}
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
              <Coffee className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight truncate">
                ROAR COFFEE® · Mini-Catalog
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {lang === "vi"
                  ? "Rang mộc mới mỗi ngày · Giá sỉ tận xưởng · Quét VietQR đặt ngay"
                  : "Freshly roasted daily · Direct roastery wholesale · Instant VietQR order"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-lg"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {copiedLink
                  ? lang === "vi"
                    ? "Đã chép link Bio"
                    : "Copied Bio Link"
                  : lang === "vi"
                    ? "Chép Link gắn Bio"
                    : "Copy Bio Link"}
              </span>
            </button>
            <button
              type="button"
              onClick={onExitPortal}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-slate-900 hover:bg-slate-100 rounded-lg"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === "vi" ? "Về quản trị" : "Dashboard"}</span>
            </button>
          </div>
        </div>

        {/* Storefront Banner */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-7 pt-3">
          <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {lang === "vi"
                    ? "Bảng giá bán lẻ & sỉ quán trực tiếp từ Xưởng Rang ROAR COFFEE®"
                    : "Direct Retail & HORECA Wholesale Menu from ROAR COFFEE® Roastery"}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                {lang === "vi"
                  ? "Chọn vị cà phê chuẩn gu — Đặt hàng trong 30 giây"
                  : "Pick Your Fresh Roast — Order in 30 Seconds"}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {lang === "vi"
                  ? "Tự động áp dụng giá sỉ từ 10 gói/kg · Chiết khấu thêm 5% từ 20 gói và 10% từ 50 gói. Hỗ trợ mẫu thử 500g cho chủ quán."
                  : "Automatic wholesale pricing from 10+ packs · Extra 5% off 20+ and 10% off 50+ packs."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <a
                href="https://zalo.me/0908445123"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{lang === "vi" ? "Chat Zalo Tư Vấn Sỉ" : "Chat Zalo Wholesale"}</span>
              </a>
              <a
                href="https://www.roarcoffee.vn"
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-200 bg-slate-700 hover:bg-slate-600 rounded-xl"
              >
                <span>roarcoffee.vn</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* Main Catalog Grid */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Search & Category Filter */}
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === "vi"
                  ? "Tìm Espresso, Phin, Arabica, Quà Tết, OEM..."
                  : "Search Espresso, Phin, Arabica, Gift Box..."
              }
              className="w-full min-h-[42px] pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  selectedCategory === cat
                    ? "bg-slate-900 text-white"
                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {cat === "ALL" ? (lang === "vi" ? "Tất cả sản phẩm" : "All Products") : cat}
              </button>
            ))}
          </div>
        </div>

        {/* Product Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((product) => (
            <article
              key={product.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:shadow-md transition-shadow"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono font-semibold text-slate-500">{product.sku}</span>
                  <span
                    className={`font-semibold px-2 py-0.5 rounded border ${
                      product.inStock
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-red-50 text-red-700 border-red-200"
                    }`}
                  >
                    {product.inStock
                      ? lang === "vi"
                        ? "Sẵn hàng rang mới"
                        : "Fresh in stock"
                      : lang === "vi"
                        ? "Tạm hết"
                        : "Out of stock"}
                  </span>
                </div>

                <div>
                  <span className="text-[11px] font-semibold text-amber-800">{product.category}</span>
                  <h2 className="text-base font-bold text-slate-900 leading-snug mt-0.5">
                    {product.name}
                  </h2>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{product.shortNote}</p>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-[10px] text-slate-500">
                      {lang === "vi" ? `Giá lẻ / ${product.unit}` : `Retail / ${product.unit}`}
                    </div>
                    <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                      {formatVnd(product.retailPriceVnd)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                    <div className="text-[10px] text-emerald-700 font-medium inline-flex items-center gap-1">
                      <Tag className="w-2.5 h-2.5" />
                      <span>{lang === "vi" ? "Giá sỉ (≥10)" : "Wholesale (10+)"}</span>
                    </div>
                    <div className="font-mono font-bold text-emerald-800 tabular-nums mt-0.5">
                      {formatVnd(product.wholesalePriceVnd)}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!product.inStock}
                  onClick={() => onOrderSku(product.sku, initialRefCode)}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 rounded-xl transition-colors"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{lang === "vi" ? "Đặt ngay · Quét VietQR" : "Order Now · VietQR"}</span>
                </button>
              </div>
            </article>
          ))}
        </div>

        {filteredProducts.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            {lang === "vi"
              ? "Không tìm thấy sản phẩm phù hợp. Thử xóa bộ lọc để xem toàn bộ thực đơn ROAR COFFEE®."
              : "No matching products found."}
          </div>
        )}
      </main>
    </div>
  );
}
