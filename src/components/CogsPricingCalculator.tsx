import React, { useMemo, useState } from "react";
import { Calculator, CheckCircle2, Sparkles } from "lucide-react";
import type { Language } from "../types/app";
import { formatVnd, type CatalogProduct } from "../utils/productCatalog";

interface CogsPricingCalculatorProps {
  lang: Language;
  catalog: CatalogProduct[];
  onApplyPricingToSku?: (
    productId: string,
    pricing: { unitCostVnd: number; retailPriceVnd: number; wholesalePriceVnd: number },
  ) => void;
}

export function CogsPricingCalculator({
  lang,
  catalog,
  onApplyPricingToSku,
}: CogsPricingCalculatorProps) {
  const [selectedProductId, setSelectedProductId] = useState<string>(catalog[0]?.id || "");
  const [greenBeanPerKg, setGreenBeanPerKg] = useState<number>(138000);
  const [roastLossPct, setRoastLossPct] = useState<number>(18);
  const [packWeightGrams, setPackWeightGrams] = useState<number>(500);
  const [packagingPerPack, setPackagingPerPack] = useState<number>(9500);
  const [roastGasLaborPerKg, setRoastGasLaborPerKg] = useState<number>(16000);
  const [shippingPerPack, setShippingPerPack] = useState<number>(8000);
  const [ctvCommissionPct, setCtvCommissionPct] = useState<number>(8);
  const [targetRetailMarginPct, setTargetRetailMarginPct] = useState<number>(42);
  const [targetWholesaleMarginPct, setTargetWholesaleMarginPct] = useState<number>(28);
  const [appliedFlash, setAppliedFlash] = useState(false);

  const calc = useMemo(() => {
    const safeLoss = Math.min(35, Math.max(5, roastLossPct));
    const yieldRatio = 1 - safeLoss / 100;
    const roastedCostPerKg = Math.round(greenBeanPerKg / yieldRatio + roastGasLaborPerKg);
    const beanCostPerPack = Math.round((roastedCostPerKg * packWeightGrams) / 1000);
    const unitCogsVnd = beanCostPerPack + packagingPerPack + shippingPerPack;

    const effectiveRetailDenom = Math.max(0.15, 1 - (targetRetailMarginPct + ctvCommissionPct) / 100);
    const effectiveWholesaleDenom = Math.max(
      0.15,
      1 - (targetWholesaleMarginPct + ctvCommissionPct / 2) / 100,
    );

    const round5k = (v: number) => Math.ceil(v / 5000) * 5000;
    const recommendedRetailVnd = round5k(unitCogsVnd / effectiveRetailDenom);
    const recommendedWholesaleVnd = round5k(unitCogsVnd / effectiveWholesaleDenom);

    const tiers = [
      {
        label: lang === "vi" ? "Bán lẻ (1–9 gói)" : "Retail (1–9)",
        price: recommendedRetailVnd,
        commission: Math.round((recommendedRetailVnd * ctvCommissionPct) / 100),
      },
      {
        label: lang === "vi" ? "Sỉ Quán 5–19kg" : "Cafe 5–19kg",
        price: recommendedWholesaleVnd,
        commission: Math.round((recommendedWholesaleVnd * (ctvCommissionPct / 2)) / 100),
      },
      {
        label: lang === "vi" ? "Sỉ Đại Lý 20–49kg (-5%)" : "Dealer 20–49kg (-5%)",
        price: round5k(recommendedWholesaleVnd * 0.95),
        commission: Math.round((recommendedWholesaleVnd * 0.95 * (ctvCommissionPct / 2)) / 100),
      },
      {
        label: lang === "vi" ? "Sỉ OEM / Chuỗi ≥50kg (-10%)" : "OEM Chain 50kg+ (-10%)",
        price: round5k(recommendedWholesaleVnd * 0.9),
        commission: Math.round((recommendedWholesaleVnd * 0.9 * (ctvCommissionPct / 2)) / 100),
      },
    ].map((t) => {
      const netProfit = t.price - unitCogsVnd - t.commission;
      const netMarginPct = t.price > 0 ? Math.round((netProfit / t.price) * 100) : 0;
      return { ...t, netProfit, netMarginPct };
    });

    return {
      roastedCostPerKg,
      beanCostPerPack,
      unitCogsVnd,
      recommendedRetailVnd,
      recommendedWholesaleVnd,
      tiers,
    };
  }, [
    greenBeanPerKg,
    roastLossPct,
    packWeightGrams,
    packagingPerPack,
    roastGasLaborPerKg,
    shippingPerPack,
    ctvCommissionPct,
    targetRetailMarginPct,
    targetWholesaleMarginPct,
    lang,
  ]);

  const handleApply = () => {
    if (!selectedProductId || !onApplyPricingToSku) return;
    onApplyPricingToSku(selectedProductId, {
      unitCostVnd: calc.unitCogsVnd,
      retailPriceVnd: calc.recommendedRetailVnd,
      wholesalePriceVnd: calc.recommendedWholesaleVnd,
    });
    setAppliedFlash(true);
    window.setTimeout(() => setAppliedFlash(false), 2600);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
            <Calculator className="w-4 h-4 text-blue-600" />
            <span>
              {lang === "vi"
                ? "Máy Tính Giá Vốn (COGS) & Định Giá Sỉ/Lẻ Theo Mẻ Rang"
                : "Roastery COGS & Margin Pricing Calculator"}
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === "vi"
              ? "Tự tính hao hụt rang 18%, bao bì, gas, ship & hoa hồng CTV để ra bảng giá sỉ không bao giờ lỗ."
              : "Accounts for roast weight loss, packaging, utilities, shipping & affiliate commission."}
          </p>
        </div>

        {onApplyPricingToSku && catalog.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="min-h-[38px] px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 max-w-[220px]"
            >
              {catalog.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} · {p.name.slice(0, 26)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleApply}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap"
            >
              {appliedFlash ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {appliedFlash
                  ? lang === "vi"
                    ? "Đã cập nhật SKU!"
                    : "Updated SKU!"
                  : lang === "vi"
                    ? "Áp dụng vào Kho SKU"
                    : "Apply to SKU"}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Inputs Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {lang === "vi" ? "Giá nhân xanh (đ/kg)" : "Green Bean (VND/kg)"}
          </label>
          <input
            type="number"
            min={50000}
            step={2000}
            value={greenBeanPerKg}
            onChange={(e) => setGreenBeanPerKg(Number(e.target.value) || 0)}
            className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {lang === "vi" ? "Hao hụt rang (%)" : "Roast Loss (%)"}
          </label>
          <input
            type="number"
            min={5}
            max={35}
            value={roastLossPct}
            onChange={(e) => setRoastLossPct(Number(e.target.value) || 18)}
            className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {lang === "vi" ? "Trọng lượng gói (g)" : "Pack Size (g)"}
          </label>
          <select
            value={packWeightGrams}
            onChange={(e) => setPackWeightGrams(Number(e.target.value))}
            className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-mono"
          >
            <option value={250}>250g</option>
            <option value={500}>500g</option>
            <option value={1000}>1.000g (1kg)</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {lang === "vi" ? "Túi + Van + Tem (đ)" : "Bag & Label (VND)"}
          </label>
          <input
            type="number"
            min={0}
            step={500}
            value={packagingPerPack}
            onChange={(e) => setPackagingPerPack(Number(e.target.value) || 0)}
            className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {lang === "vi" ? "Gas + Công rang (đ/kg)" : "Gas & Labor (VND/kg)"}
          </label>
          <input
            type="number"
            min={0}
            step={1000}
            value={roastGasLaborPerKg}
            onChange={(e) => setRoastGasLaborPerKg(Number(e.target.value) || 0)}
            className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {lang === "vi" ? "Phí đóng thùng/ship (đ)" : "Shipping/Box (VND)"}
          </label>
          <input
            type="number"
            min={0}
            step={1000}
            value={shippingPerPack}
            onChange={(e) => setShippingPerPack(Number(e.target.value) || 0)}
            className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {lang === "vi" ? "Hoa hồng CTV (%)" : "Affiliate Fee (%)"}
          </label>
          <input
            type="number"
            min={0}
            max={30}
            value={ctvCommissionPct}
            onChange={(e) => setCtvCommissionPct(Number(e.target.value) || 0)}
            className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {lang === "vi" ? "Biên lãi lẻ mục tiêu (%)" : "Retail Margin (%)"}
          </label>
          <input
            type="number"
            min={10}
            max={70}
            value={targetRetailMarginPct}
            onChange={(e) => setTargetRetailMarginPct(Number(e.target.value) || 40)}
            className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {lang === "vi" ? "Biên lãi sỉ mục tiêu (%)" : "Wholesale Margin (%)"}
          </label>
          <input
            type="number"
            min={8}
            max={55}
            value={targetWholesaleMarginPct}
            onChange={(e) => setTargetWholesaleMarginPct(Number(e.target.value) || 25)}
            className="w-full min-h-[38px] px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
          />
        </div>
        <div className="p-2.5 rounded-xl bg-slate-900 text-white flex flex-col justify-center">
          <div className="text-[10px] text-slate-300">
            {lang === "vi" ? `Giá vốn trọn gói (${packWeightGrams}g)` : `Total COGS (${packWeightGrams}g)`}
          </div>
          <div className="text-sm font-bold font-mono tabular-nums text-amber-400">
            {formatVnd(calc.unitCogsVnd)}
          </div>
          <div className="text-[10px] text-slate-400">
            {formatVnd(calc.roastedCostPerKg)}/kg {lang === "vi" ? "hạt rang" : "roasted"}
          </div>
        </div>
      </div>

      {/* Tier Results Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <th className="py-2.5 px-3 font-medium">{lang === "vi" ? "Bậc giá đề xuất" : "Tier"}</th>
              <th className="py-2.5 px-3 font-medium text-right">{lang === "vi" ? "Giá bán đề xuất" : "Suggested Price"}</th>
              <th className="py-2.5 px-3 font-medium text-right">{lang === "vi" ? "Giá vốn COGS" : "Unit COGS"}</th>
              <th className="py-2.5 px-3 font-medium text-right">{lang === "vi" ? "CTV" : "Aff."}</th>
              <th className="py-2.5 px-3 font-medium text-right">{lang === "vi" ? "Lãi ròng / gói" : "Net Profit"}</th>
              <th className="py-2.5 px-3 font-medium text-right">{lang === "vi" ? "Biên lãi %" : "Margin %"}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {calc.tiers.map((row) => (
              <tr key={row.label} className="hover:bg-slate-50">
                <td className="py-2.5 px-3 font-semibold text-slate-900">{row.label}</td>
                <td className="py-2.5 px-3 text-right font-mono font-bold text-blue-700 tabular-nums">
                  {formatVnd(row.price)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-600 tabular-nums">
                  {formatVnd(calc.unitCogsVnd)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-slate-500 tabular-nums">
                  {formatVnd(row.commission)}
                </td>
                <td
                  className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums ${
                    row.netProfit > 0 ? "text-emerald-700" : "text-red-600"
                  }`}
                >
                  {formatVnd(row.netProfit)}
                </td>
                <td className="py-2.5 px-3 text-right">
                  <span
                    className={`font-mono font-semibold px-2 py-0.5 rounded ${
                      row.netMarginPct >= 25
                        ? "bg-emerald-50 text-emerald-700"
                        : row.netMarginPct >= 15
                          ? "bg-amber-50 text-amber-800"
                          : "bg-red-50 text-red-700"
                    }`}
                  >
                    {row.netMarginPct}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
