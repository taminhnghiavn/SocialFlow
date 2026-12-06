import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileSpreadsheet,
  FileText,
  Landmark,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { Language } from "../types/app";
import type { RoarOrderRecord } from "../utils/orderLabelsPdf";
import { formatVnd, type CatalogProduct } from "../utils/productCatalog";
import {
  applyBankMatchesToOrders,
  commitBulkOrderDrafts,
  computeB2BAgingStatements,
  exportB2BStatementPdf,
  formatStatementZaloReminder,
  parseBankSmsAndMatchOrders,
  parseBulkOrdersFromSpreadsheet,
  parseBulkZaloOrders,
  type BulkOrderDraft,
} from "../utils/wave4OpsEngine";

export type SmartOrderModalTab = "bank_sms" | "bulk_paste" | "b2b_statement";

interface SmartOrderAutomationModalsProps {
  openTab: SmartOrderModalTab | null;
  lang: Language;
  orders: RoarOrderRecord[];
  catalog: CatalogProduct[];
  brandName: string;
  onClose: () => void;
  onSwitchTab: (tab: SmartOrderModalTab) => void;
  onOrdersUpdated: (nextOrders: RoarOrderRecord[], feedbackMsg: string) => void;
}

export function SmartOrderAutomationModals({
  openTab,
  lang,
  orders,
  catalog,
  brandName,
  onClose,
  onSwitchTab,
  onOrdersUpdated,
}: SmartOrderAutomationModalsProps) {
  // Tab 1: Bank SMS Auto-Match
  const [bankText, setBankText] = useState("");
  // Tab 2: Bulk Zalo / Excel Import
  const [bulkText, setBulkText] = useState("");
  const [bulkDrafts, setBulkDrafts] = useState<BulkOrderDraft[]>([]);
  const [uploadingSheet, setUploadingSheet] = useState(false);
  // Tab 3: B2B Aging Statement
  const [exportingPhone, setExportingPhone] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

  const bankMatches = useMemo(
    () => (bankText.trim() ? parseBankSmsAndMatchOrders(bankText, orders) : []),
    [bankText, orders],
  );
  const actionableBankMatches = useMemo(
    () => bankMatches.filter((m) => !m.alreadyPaid),
    [bankMatches],
  );

  const b2bStatements = useMemo(() => computeB2BAgingStatements(orders), [orders]);
  const totalB2BDueVnd = useMemo(
    () => b2bStatements.reduce((s, st) => s + st.totalDueVnd, 0),
    [b2bStatements],
  );

  if (!openTab) return null;

  const handleLoadSampleBankSms = () => {
    const unpaid = orders.filter((o) => (o.paymentStatus ?? "unpaid") !== "paid").slice(0, 2);
    if (unpaid.length === 0) {
      setBankText(
        "TK 1903889912345 +3,500,000 VND luc 09:15 ND: ROAR DH-ROAR-1204-101 FT26120588912",
      );
      return;
    }
    const sampleLines = unpaid.map(
      (o, idx) =>
        `TK 1903889912345 +${o.totalVnd.toLocaleString("en-US")} VND luc 09:2${idx} ND: ROAR ${o.orderCode} ${o.customerName} FT26120599${idx + 1}`,
    );
    setBankText(sampleLines.join("\n"));
  };

  const handleCommitBankMatches = () => {
    if (actionableBankMatches.length === 0) return;
    const { updatedOrders, reconciledCount } = applyBankMatchesToOrders(
      orders,
      actionableBankMatches,
    );
    if (reconciledCount > 0) {
      setBankText("");
      onOrdersUpdated(
        updatedOrders,
        lang === "vi"
          ? `Đã tự động gạch nợ ${reconciledCount} đơn hàng khớp sao kê ngân hàng!`
          : `Auto-reconciled ${reconciledCount} orders from bank SMS/statement!`,
      );
      onClose();
    }
  };

  const handleParseBulkText = () => {
    const parsed = parseBulkZaloOrders(bulkText, catalog);
    setBulkDrafts(parsed);
  };

  const handleLoadSampleZaloPaste = () => {
    const sample = [
      "Anh Tuấn 0909881234 giao Quận 3 TP.HCM đặt 15 gói Espresso xay pha máy",
      "Chị Mai 0912776543 giao Bình Thạnh lấy 6 gói Arabica Cầu Đất xay V60",
      "Quán Góc Phố 0938445112 giao Thủ Đức đặt 25 gói Phin Truyền Thống nguyên hạt",
    ].join("\n");
    setBulkText(sample);
    setBulkDrafts(parseBulkZaloOrders(sample, catalog));
  };

  const handleExcelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSheet(true);
    try {
      const drafts = await parseBulkOrdersFromSpreadsheet(file, catalog);
      setBulkDrafts(drafts);
    } finally {
      setUploadingSheet(false);
      e.target.value = "";
    }
  };

  const handleCommitBulkDrafts = () => {
    if (bulkDrafts.length === 0) return;
    const nextOrders = commitBulkOrderDrafts(bulkDrafts, orders, catalog);
    const count = bulkDrafts.length;
    setBulkDrafts([]);
    setBulkText("");
    onOrdersUpdated(
      nextOrders,
      lang === "vi"
        ? `Đã tạo thành công ${count} đơn hàng hàng loạt & sinh sẵn mã Lô Rang!`
        : `Created ${count} bulk orders with auto-generated roast batches!`,
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 w-full max-w-3xl max-h-[88vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header & Tab Strip */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
          <div className="inline-flex items-center p-1 bg-slate-200/80 rounded-xl overflow-x-auto max-w-full">
            {(
              [
                {
                  id: "bank_sms" as const,
                  labelVi: "Gạch Nợ SMS Ngân Hàng",
                  labelEn: "Bank SMS Match",
                  Icon: Landmark,
                },
                {
                  id: "bulk_paste" as const,
                  labelVi: "Nhập Đơn Zalo / Excel",
                  labelEn: "Bulk Zalo / Excel",
                  Icon: ClipboardList,
                },
                {
                  id: "b2b_statement" as const,
                  labelVi: `Công Nợ Sỉ (${b2bStatements.length})`,
                  labelEn: `B2B Aging (${b2bStatements.length})`,
                  Icon: Building2,
                },
              ] as const
            ).map(({ id, labelVi, labelEn, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => onSwitchTab(id)}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                  openTab === id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{lang === "vi" ? labelVi : labelEn}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* TAB 1: SMART BANK SMS / STATEMENT AUTO-MATCH */}
          {openTab === "bank_sms" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {lang === "vi"
                      ? "Tự Động Đối Soát & Gạch Nợ Từ SMS / Sao Kê Ngân Hàng (0đ)"
                      : "Smart Bank SMS & CSV Statement Auto-Reconcile"}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === "vi"
                      ? "Dán nhiều dòng biến động số dư Vietcombank, Techcombank, MBBank... hệ thống tự bắt mã đơn, số tiền & chuyển Đã thu đủ tiền."
                      : "Paste bank credit SMS or CSV lines to auto-match order codes and mark orders Paid."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLoadSampleBankSms}
                  className="min-h-[34px] px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                >
                  {lang === "vi" ? "Nạp thử SMS mẫu" : "Load Sample SMS"}
                </button>
              </div>

              <textarea
                rows={4}
                value={bankText}
                onChange={(e) => setBankText(e.target.value)}
                placeholder={
                  lang === "vi"
                    ? "VD: TK 1903... +3,500,000 VND luc 09:15 ND: ROAR DH-ROAR-1204-101 FT261205..."
                    : "Paste bank credit SMS or CSV lines here..."
                }
                className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />

              {bankMatches.length > 0 ? (
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-slate-700">
                    {lang === "vi"
                      ? `Tìm thấy ${bankMatches.length} giao dịch khớp (${actionableBankMatches.length} đơn sẵn sàng gạch nợ):`
                      : `Matched ${bankMatches.length} transactions (${actionableBankMatches.length} ready to reconcile):`}
                  </div>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                    {bankMatches.map((m) => (
                      <div
                        key={`${m.orderId}-${m.lineIndex}`}
                        className="p-3 bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">{m.orderCode}</span>
                            <span className="font-semibold text-slate-700">{m.customerName}</span>
                            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              {m.txRef}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Cần thu: <strong className="font-mono">{formatVnd(m.expectedVnd)}</strong>{" "}
                            · Ngân hàng báo:{" "}
                            <strong className="font-mono text-emerald-700">
                              {m.detectedAmountVnd > 0 ? formatVnd(m.detectedAmountVnd) : "Theo mã đơn"}
                            </strong>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                            m.alreadyPaid
                              ? "bg-slate-100 text-slate-500 border-slate-200"
                              : m.confidence === "partial"
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-emerald-50 text-emerald-800 border-emerald-200"
                          }`}
                        >
                          {m.alreadyPaid
                            ? "Đã thu trước đó"
                            : m.confidence === "partial"
                              ? "Đặt cọc 1 phần"
                              : "Khớp đủ 100% → Đã thu"}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={actionableBankMatches.length === 0}
                      onClick={handleCommitBankMatches}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {lang === "vi"
                          ? `Xác nhận Gạch Nợ ${actionableBankMatches.length} Đơn Ngay`
                          : `Reconcile ${actionableBankMatches.length} Orders`}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                bankText.trim().length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    {lang === "vi"
                      ? "Chưa khớp được mã đơn, SĐT hoặc số tiền nào trong đoạn tin nhắn vừa dán. Hãy đảm bảo tin nhắn có mã DH-ROAR-... hoặc đúng số tiền đơn chưa thu."
                      : "No unpaid orders matched the pasted text yet."}
                  </div>
                )
              )}
            </div>
          )}

          {/* TAB 2: BULK ZALO PASTE & EXCEL IMPORTER */}
          {openTab === "bulk_paste" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {lang === "vi"
                      ? "Tạo Đơn Hàng Loạt Từ Tin Nhắn Zalo Hoặc File Excel (.XLSX/.CSV)"
                      : "Bulk Order Importer (Zalo Paste or Excel/CSV)"}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === "vi"
                      ? "Mỗi dòng 1 đơn (Tên + SĐT + Địa chỉ + Số lượng + Tên hạt + Cỡ xay) hoặc tải lên file Excel đơn CTV."
                      : "Paste one order per line or upload a spreadsheet to batch-create orders."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleLoadSampleZaloPaste}
                    className="min-h-[34px] px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                  >
                    {lang === "vi" ? "Nạp mẫu 3 đơn Zalo" : "Load 3 Samples"}
                  </button>
                  <label className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingSheet
                        ? "..."
                        : lang === "vi"
                          ? "Tải Excel / CSV"
                          : "Upload XLSX/CSV"}
                    </span>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => void handleExcelFileUpload(e)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <textarea
                  rows={4}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={
                    lang === "vi"
                      ? "VD:\nAnh Hùng 0909123456 giao Quận 1 đặt 10 gói Espresso xay pha máy\nChị Lan 0912345678 giao Tân Bình lấy 5 hộp Arabica nguyên hạt"
                      : "Paste one order per line..."
                  }
                  className="w-full p-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  disabled={!bulkText.trim()}
                  onClick={handleParseBulkText}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400" />
                  <span>{lang === "vi" ? "Phân tích danh sách đơn" : "Parse Orders"}</span>
                </button>
              </div>

              {bulkDrafts.length > 0 && (
                <div className="space-y-3">
                  <div className="text-xs font-semibold text-slate-700">
                    {lang === "vi"
                      ? `Xem trước ${bulkDrafts.length} đơn sẵn sàng lưu:`
                      : `Previewing ${bulkDrafts.length} parsed orders:`}
                  </div>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {bulkDrafts.map((d) => (
                      <div
                        key={d.tempId}
                        className="p-3 bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-bold text-slate-900">
                            {d.customerName} ·{" "}
                            <span className="font-mono font-normal text-slate-600">
                              {d.customerPhone}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            <span className="font-mono font-semibold text-blue-700">{d.sku}</span> ·{" "}
                            {d.qty} {d.unit} · {d.grindType} · {d.shippingAddress}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-slate-900">
                            {formatVnd(d.totalVnd)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setBulkDrafts((prev) => prev.filter((item) => item.tempId !== d.tempId))
                            }
                            aria-label="Remove draft"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleCommitBulkDrafts}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {lang === "vi"
                          ? `Lưu Hàng Loạt ${bulkDrafts.length} Đơn Vào Sổ`
                          : `Save ${bulkDrafts.length} Orders`}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: B2B RECEIVABLES AGING STATEMENT + UNIFIED VIETQR PDF */}
          {openTab === "b2b_statement" && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-300">
                    {lang === "vi"
                      ? "Tổng công nợ sỉ & đơn chưa thu toàn xưởng"
                      : "Total Unpaid & B2B Net-15 Receivables"}
                  </div>
                  <div className="text-xl font-bold font-mono text-amber-400">
                    {formatVnd(totalB2BDueVnd)}
                  </div>
                </div>
                <div className="text-xs text-slate-300">
                  {b2bStatements.length}{" "}
                  {lang === "vi"
                    ? "khách/quán đang có số dư cần đối soát"
                    : "accounts with open balances"}
                </div>
              </div>

              {b2bStatements.length > 0 ? (
                <div className="space-y-3">
                  {b2bStatements.map((st) => {
                    const digits = st.customerPhone.replace(/[^0-9]/g, "");
                    const zaloHref = digits.length >= 9 ? `https://zalo.me/${digits}` : "https://zalo.me/";
                    return (
                      <div
                        key={st.phoneKey}
                        className={`p-4 rounded-xl border space-y-3 ${
                          st.isOverdue
                            ? "bg-red-50/60 border-red-200"
                            : "bg-white border-slate-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">
                                {st.customerName}
                              </span>
                              <span className="font-mono text-xs text-slate-600">
                                {st.customerPhone}
                              </span>
                              {st.isOverdue ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold text-red-800 bg-red-100 border border-red-200 rounded">
                                  <AlertTriangle className="w-3 h-3" />
                                  Quá hạn {st.agingDays} ngày
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded">
                                  Tuổi nợ: {st.agingDays} ngày
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-600">
                              {st.orders.length} đơn chưa thu:{" "}
                              <span className="font-mono">
                                {st.orders.map((o) => o.orderCode).join(", ")}
                              </span>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-base font-bold font-mono text-blue-700">
                              {formatVnd(st.totalDueVnd)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Đơn cũ nhất: {st.oldestRoastDate}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <a
                            href={zaloHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              void navigator.clipboard?.writeText(formatStatementZaloReminder(st));
                              setCopiedPhone(st.phoneKey);
                              window.setTimeout(() => setCopiedPhone(null), 2400);
                            }}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>
                              {copiedPhone === st.phoneKey
                                ? "Đã chép tin · Mở Zalo!"
                                : "Chép nhắc & Mở Zalo"}
                            </span>
                          </a>
                          <button
                            type="button"
                            disabled={exportingPhone === st.phoneKey}
                            onClick={async () => {
                              setExportingPhone(st.phoneKey);
                              try {
                                await exportB2BStatementPdf(st, brandName);
                              } finally {
                                setExportingPhone(null);
                              }
                            }}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg"
                          >
                            <FileText className="w-3.5 h-3.5 text-amber-400" />
                            <span>
                              {exportingPhone === st.phoneKey
                                ? "Đang xuất PDF..."
                                : "Xuất PDF Đối Soát + VietQR Tổng"}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === "vi"
                      ? "Tuyệt vời! Toàn bộ đơn hàng trong sổ đã được thu đủ tiền, không còn công nợ."
                      : "All orders are paid in full with zero open receivables!"}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
