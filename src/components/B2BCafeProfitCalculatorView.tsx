import React, { useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import {
  ArrowLeft,
  Calculator,
  Check,
  Coffee,
  Copy,
  FileDown,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import type { Language } from "../types/app";
import { formatVnd, loadProductCatalog } from "../utils/productCatalog";

interface B2BCafeProfitCalculatorViewProps {
  lang: Language;
  onExitPortal?: () => void;
  onOrderSku: (sku: string) => void;
}

function stripViDiacritics(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

export function B2BCafeProfitCalculatorView({
  lang,
  onExitPortal,
  onOrderSku,
}: B2BCafeProfitCalculatorViewProps) {
  const catalog = useMemo(() => loadProductCatalog(), []);
  const coffeeBeans = useMemo(
    () => catalog.filter((p) => p.category !== "Quà Tặng"),
    [catalog],
  );
  const [selectedSku, setSelectedSku] = useState<string>(
    coffeeBeans[0]?.sku || catalog[0]?.sku || "ROAR-ESP-G500",
  );
  const [cafeName, setCafeName] = useState("Quán Cà Phê Đối Tác");
  const [gramsPerCup, setGramsPerCup] = useState<number>(18);
  const [extraCostPerCup, setExtraCostPerCup] = useState<number>(5500); // sữa, đá, ly, nắp, ống hút
  const [sellingPricePerCup, setSellingPricePerCup] = useState<number>(38000);
  const [cupsPerDay, setCupsPerDay] = useState<number>(120);
  const [monthlyFixedCostVnd, setMonthlyFixedCostVnd] = useState<number>(28000000);
  const [copiedLink, setCopiedLink] = useState(false);

  const selectedProduct = useMemo(
    () => catalog.find((p) => p.sku === selectedSku) || catalog[0],
    [catalog, selectedSku],
  );

  const metrics = useMemo(() => {
    const unitGrams = selectedProduct?.unit.includes("250g") ? 250 : 500;
    const monthlyGrams = gramsPerCup * cupsPerDay * 30;
    const monthlyKg = monthlyGrams / 1000;
    const monthlyPacks = Math.ceil(monthlyGrams / unitGrams);

    // Automatic ROAR B2B wholesale tier discount
    const tierDiscountRate = monthlyKg >= 40 ? 0.1 : monthlyKg >= 20 ? 0.05 : 0;
    const basePackPrice = selectedProduct?.wholesalePriceVnd || 175000;
    const discountedPackPrice = Math.round(basePackPrice * (1 - tierDiscountRate));
    const pricePerKg = Math.round((discountedPackPrice / unitGrams) * 1000);

    const coffeeCostPerCup = Math.round((pricePerKg / 1000) * gramsPerCup);
    const totalCogsPerCup = coffeeCostPerCup + extraCostPerCup;
    const grossProfitPerCup = sellingPricePerCup - totalCogsPerCup;
    const grossMarginPct =
      sellingPricePerCup > 0 ? Math.round((grossProfitPerCup / sellingPricePerCup) * 100) : 0;

    const monthlyRevenue = sellingPricePerCup * cupsPerDay * 30;
    const monthlyCogs = totalCogsPerCup * cupsPerDay * 30;
    const monthlyGrossProfit = monthlyRevenue - monthlyCogs;
    const monthlyNetProfit = monthlyGrossProfit - monthlyFixedCostVnd;

    const retailEquivalentCost = Math.round(
      ((selectedProduct?.retailPriceVnd || 245000) / unitGrams) * monthlyGrams,
    );
    const actualWholesaleBeanCost = Math.round((pricePerKg / 1000) * monthlyGrams);
    const monthlyRoarSavings = Math.max(0, retailEquivalentCost - actualWholesaleBeanCost);
    const breakEvenCupsPerDay =
      grossProfitPerCup > 0 ? Math.ceil(monthlyFixedCostVnd / 30 / grossProfitPerCup) : 0;

    return {
      monthlyKg,
      monthlyPacks,
      tierDiscountRate,
      pricePerKg,
      coffeeCostPerCup,
      totalCogsPerCup,
      grossProfitPerCup,
      grossMarginPct,
      monthlyRevenue,
      monthlyGrossProfit,
      monthlyNetProfit,
      monthlyRoarSavings,
      breakEvenCupsPerDay,
    };
  }, [
    selectedProduct,
    gramsPerCup,
    extraCostPerCup,
    sellingPricePerCup,
    cupsPerDay,
    monthlyFixedCostVnd,
  ]);

  const handleExportPdf = () => {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 210, 32, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("ROAR COFFEE - PHAN TICH GIA VON LY & LOI NHUAN QUAN B2B", 14, 15);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(
      `Doi tac: ${stripViDiacritics(cafeName)} | Ngay lap: ${new Date().toLocaleDateString("vi-VN")} | Website: roarcoffee.vn`,
      14,
      23,
    );

    doc.setTextColor(15, 23, 42);
    let y = 44;
    const addRow = (label: string, value: string, bold = false) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(10.5);
      doc.text(stripViDiacritics(label), 14, y);
      doc.text(stripViDiacritics(value), 196, y, { align: "right" });
      doc.setDrawColor(226, 232, 240);
      doc.line(14, y + 2.5, 196, y + 2.5);
      y += 9.5;
    };

    addRow("Dong hat de xuat", `${selectedProduct?.name || selectedSku} (${selectedProduct?.sku})`);
    addRow("Don gia si / kg (sau chiet khau san luong)", `${formatVnd(metrics.pricePerKg)}/kg (Giam them ${Math.round(metrics.tierDiscountRate * 100)}%)`);
    addRow("Dinh luong / ly & San luong", `${gramsPerCup}g/ly | ${cupsPerDay} ly/ngay (~${metrics.monthlyKg.toFixed(1)} kg/thang)`);
    addRow("Gia von hat ca phe / 1 ly", formatVnd(metrics.coffeeCostPerCup), true);
    addRow("Chi phi sua, ly, da, nap / 1 ly", formatVnd(extraCostPerCup));
    addRow("Tong gia von (COGS) / 1 ly", formatVnd(metrics.totalCogsPerCup), true);
    addRow("Gia ban du kien / 1 ly", formatVnd(sellingPricePerCup));
    addRow("Lai gop / 1 ly (Bien loi nhuan)", `${formatVnd(metrics.grossProfitPerCup)} (${metrics.grossMarginPct}%)`, true);
    y += 4;
    addRow("Doanh thu du kien / thang (30 ngay)", formatVnd(metrics.monthlyRevenue), true);
    addRow("Loi nhuan gop / thang", formatVnd(metrics.monthlyGrossProfit));
    addRow("Chi phi co dinh (mat bang, nhan su)", formatVnd(monthlyFixedCostVnd));
    addRow("LOI NHUAN RONG DU KIEN / THANG", formatVnd(metrics.monthlyNetProfit), true);
    addRow("Diem hoa von moi ngay", `${metrics.breakEvenCupsPerDay} ly / ngay`);
    addRow("Tiet kiem khi nhap si truc tiep xuong ROAR", `${formatVnd(metrics.monthlyRoarSavings)} / thang`, true);

    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      "Ho tro goi mau thu 500g mien phi & tu van set-up may pha cho chu quan. Hotline/Zalo: 0908445123",
      14,
      y + 10,
    );

    doc.save(`ROAR-B2B-LoiNhuan-${Date.now().toString().slice(-6)}.pdf`);
  };

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?calc=1`);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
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
              <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                <Calculator className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight">
                  {lang === "vi" ? "Máy Tính Giá Vốn & Lợi Nhuận Mở Quán B2B" : "B2B Cafe Profit Calculator"}
                </div>
                <div className="text-[11px] text-slate-500">ROAR COFFEE® HORECA Partner Tool</div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyShareUrl()}
              className="min-h-[38px] px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? "Đã copy link" : "Copy link gửi chủ quán"}</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center gap-1.5"
            >
              <FileDown className="w-4 h-4" />
              <span>{lang === "vi" ? "Xuất PDF Báo Cáo" : "Export PDF"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Inputs */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
              <Coffee className="w-4 h-4 text-amber-700" />
              <span>{lang === "vi" ? "Thông Số Quán & Định Lượng Pha" : "Cafe Parameters"}</span>
            </h2>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {lang === "vi" ? "Tên quán / khách hàng (in trên PDF)" : "Cafe Name (for PDF)"}
                </label>
                <input
                  type="text"
                  value={cafeName}
                  onChange={(e) => setCafeName(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {lang === "vi" ? "Chọn dòng hạt ROAR COFFEE®" : "Select ROAR Bean"}
                </label>
                <select
                  value={selectedSku}
                  onChange={(e) => setSelectedSku(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                >
                  {coffeeBeans.map((p) => (
                    <option key={p.id} value={p.sku}>
                      {p.name} — Sỉ {formatVnd(p.wholesalePriceVnd)}/{p.unit}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Gram hạt / ly ({gramsPerCup}g)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={40}
                    value={gramsPerCup}
                    onChange={(e) => setGramsPerCup(Math.max(10, Number(e.target.value) || 18))}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Số ly bán / ngày
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={2000}
                    value={cupsPerDay}
                    onChange={(e) => setCupsPerDay(Math.max(1, Number(e.target.value) || 100))}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Giá bán trung bình / ly (VNĐ)
                  </label>
                  <input
                    type="number"
                    step={1000}
                    min={10000}
                    value={sellingPricePerCup}
                    onChange={(e) => setSellingPricePerCup(Math.max(10000, Number(e.target.value) || 35000))}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Sữa + Ly + Đá + Nắp / ly (VNĐ)
                  </label>
                  <input
                    type="number"
                    step={500}
                    min={0}
                    value={extraCostPerCup}
                    onChange={(e) => setExtraCostPerCup(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Chi phí cố định / tháng (Mặt bằng, nhân sự, điện nước — VNĐ)
                </label>
                <input
                  type="number"
                  step={1000000}
                  min={0}
                  value={monthlyFixedCostVnd}
                  onChange={(e) => setMonthlyFixedCostVnd(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>
            </div>
          </div>

          {/* Right Live Profit Breakdown */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-300 uppercase tracking-wide inline-flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" />
                  <span>Lợi Nhuận Ròng Dự Kiến / Tháng</span>
                </span>
                <span className="text-xs font-mono bg-white/10 px-2.5 py-1 rounded-lg">
                  Biên lãi gộp {metrics.grossMarginPct}%
                </span>
              </div>
              <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums">
                {formatVnd(metrics.monthlyNetProfit)}
              </div>
              <div className="grid grid-cols-3 gap-2.5 pt-3 border-t border-white/10 text-xs">
                <div>
                  <div className="text-slate-400">Giá vốn hạt / ly</div>
                  <div className="font-mono font-bold text-amber-300 text-sm mt-0.5">
                    {formatVnd(metrics.coffeeCostPerCup)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Lãi gộp / ly</div>
                  <div className="font-mono font-bold text-emerald-300 text-sm mt-0.5">
                    {formatVnd(metrics.grossProfitPerCup)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Điểm hòa vốn</div>
                  <div className="font-mono font-bold text-white text-sm mt-0.5">
                    {metrics.breakEvenCupsPerDay} ly/ngày
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Sản lượng hạt dự kiến mỗi tháng</span>
                <span className="font-mono font-bold text-slate-900">
                  {metrics.monthlyKg.toFixed(1)} kg ({metrics.monthlyPacks} gói)
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Đơn giá sỉ ưu đãi theo sản lượng</span>
                <span className="font-mono font-bold text-blue-700">
                  {formatVnd(metrics.pricePerKg)}/kg
                  {metrics.tierDiscountRate > 0 ? ` (-${Math.round(metrics.tierDiscountRate * 100)}%)` : ""}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                <span className="text-slate-600">Doanh thu dự kiến / tháng</span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatVnd(metrics.monthlyRevenue)}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-600">Tiết kiệm so với mua lẻ mỗi tháng</span>
                <span className="font-mono font-bold text-emerald-700">
                  +{formatVnd(metrics.monthlyRoarSavings)}
                </span>
              </div>

              <div className="pt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onOrderSku(selectedSku)}
                  className="flex-1 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-amber-900 hover:bg-amber-950 rounded-xl inline-flex items-center justify-center gap-1.5"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Đặt mẫu test 500g ngay</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-xl inline-flex items-center justify-center gap-1.5"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Xuất PDF chốt sỉ</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
