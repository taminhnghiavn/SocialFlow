import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Award,
  BarChart3,
  Building2,
  Calculator,
  CalendarDays,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Flame,
  FlaskConical,
  History,
  Inbox,
  Kanban,
  Landmark,
  Package,
  Palette,
  QrCode,
  Radio,
  Repeat,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  User,
  UserCog,
  X,
} from "lucide-react";
import type { ContactLead, FanpageAccount, Language, NavSection, ScheduledPost } from "../types/app";
import { formatVnd, loadProductCatalog } from "../utils/productCatalog";

interface CommandPaletteModalProps {
  open: boolean;
  lang: Language;
  contacts: ContactLead[];
  fanpages: FanpageAccount[];
  posts: ScheduledPost[];
  onClose: () => void;
  onJump: (section: NavSection, subTab?: string) => void;
  onOpenSelfOrderPortal?: (params?: { sku?: string; refCode?: string }) => void;
  onOpenMiniCatalog?: () => void;
  onOpenOrderTracker?: () => void;
  onOpenTasteQuiz?: () => void;
  onOpenBrewTimer?: () => void;
  onOpenB2bCalc?: () => void;
  onOpenWarRoom?: () => void;
  onOpenRoasterMode?: () => void;
  onOpenAccountModal?: () => void;
  onToggleDarkMode?: () => void;
  onExportCeoPdf?: () => void;
  onExportCeoExcel?: () => void;
  onRestoreDailySnapshot?: () => void;
}

interface CommandItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ElementType;
  action: () => void;
}

export function CommandPaletteModal({
  open,
  lang,
  contacts,
  fanpages,
  posts,
  onClose,
  onJump,
  onOpenSelfOrderPortal,
  onOpenMiniCatalog,
  onOpenOrderTracker,
  onOpenTasteQuiz,
  onOpenBrewTimer,
  onOpenB2bCalc,
  onOpenWarRoom,
  onOpenRoasterMode,
  onOpenAccountModal,
  onToggleDarkMode,
  onExportCeoPdf,
  onExportCeoExcel,
  onRestoreDailySnapshot,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const go = (section: NavSection, subTab?: string) => {
      onJump(section, subTab);
      onClose();
    };

    const tools: CommandItem[] = [
      {
        id: "tool-social-connections",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Cấu Hình Kết Nối Các Trang Mạng Xã Hội (FB, TikTok, IG, YouTube, Zalo OA)"
            : "Social Network Connections Hub (FB, TikTok, IG, YouTube, Zalo OA)",
        subtitle: "Kết nối MXH · Gắn Webhook Make/n8n/Zapier, khung giờ vàng, Hashtag, UTM & Ping kiểm thử",
        keywords: "ket noi mxh mang xa hoi facebook tiktok instagram youtube threads zalo oa webhook make n8n zapier cau hinh trang vercel",
        icon: Radio,
        action: () => go("connections"),
      },
      ...(onOpenTasteQuiz
        ? [
            {
              id: "tool-taste-quiz",
              group: lang === "vi" ? "Tiện ích WOW (0đ)" : "WOW Utilities",
              title: lang === "vi" ? "Trắc Nghiệm Tìm Gu Cà Phê 30 Giây (?quiz=1)" : "30s Coffee Taste Quiz (?quiz=1)",
              subtitle: "Phân tích hồ sơ vị giác 5 trục & gợi ý mẻ rang ROAR hợp gu kèm nút đặt 1 chạm",
              keywords: "tim gu ca phe quiz trac nghiem vi giac goi y hat qr",
              icon: Sparkles,
              action: () => {
                onClose();
                onOpenTasteQuiz();
              },
            },
          ]
        : []),
      ...(onOpenBrewTimer
        ? [
            {
              id: "tool-brew-timer",
              group: lang === "vi" ? "Tiện ích WOW (0đ)" : "WOW Utilities",
              title: lang === "vi" ? "Đồng Hồ Hướng Dẫn Pha Chế Tương Tác (?brew=1)" : "Interactive Brew Timer (?brew=1)",
              subtitle: "Tự tính lượng nước theo gram & đếm ngược từng nhịp rót (Phin, Espresso, V60, Cold Brew)",
              keywords: "dong ho pha che brew timer phin espresso v60 cold brew cong thuc",
              icon: FlaskConical,
              action: () => {
                onClose();
                onOpenBrewTimer();
              },
            },
          ]
        : []),
      ...(onOpenB2bCalc
        ? [
            {
              id: "tool-b2b-calc",
              group: lang === "vi" ? "Tiện ích WOW (0đ)" : "WOW Utilities",
              title: lang === "vi" ? "Máy Tính Giá Vốn Ly & Lợi Nhuận Mở Quán B2B (?calc=1)" : "B2B Cafe Profit Calculator (?calc=1)",
              subtitle: "Tính COGS từng ly, điểm hòa vốn, chiết khấu sỉ 5–10% & xuất PDF gửi Zalo chốt quán",
              keywords: "may tinh gia von ly loi nhuan mo quan b2b cogs pdf chiet khau si",
              icon: Calculator,
              action: () => {
                onClose();
                onOpenB2bCalc();
              },
            },
          ]
        : []),
      ...(onOpenWarRoom
        ? [
            {
              id: "tool-war-room",
              group: lang === "vi" ? "Tiện ích WOW (0đ)" : "WOW Utilities",
              title: lang === "vi" ? "Màn Hình TV Xưởng Rang & CEO War-Room (Toàn màn hình)" : "Live Roastery & CEO TV War-Room",
              subtitle: "Hiển thị đồng hồ lớn, tiến độ doanh thu tháng, hàng đợi xưởng rang & lịch đăng live",
              keywords: "tv mode war room man hinh lon xuong rang ceo dashboard truc quan",
              icon: BarChart3,
              action: () => {
                onClose();
                onOpenWarRoom();
              },
            },
          ]
        : []),
      {
        id: "tool-full-funnel-orchestrator",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Chạy Toàn Trình 1-Chạm: Tự Tìm Khách, Chăm Sóc & Lên Kịch Bản"
            : "1-Click Full-Funnel: Lead Hunt, Drip Care & Playbook",
        subtitle: "Tự động hóa · 6 pha tự vận hành: Săn Lead, Trích Comment, Chăm 1→3→14→30 ngày & Chạy toàn bộ",
        keywords: "toan trinh 1 cham chay toan bo tu tim khach san lead comment cham soc 1 3 14 30 ngay len kich ban playbook full funnel",
        icon: Flame,
        action: () => go("automation", "full-funnel"),
      },
      {
        id: "tool-growth-autopilot",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Tự Động Phát Triển MXH, Khách Hàng & Đồng Hồ 24/7"
            : "Social Growth, Lead Acquisition & 24/7 Daily Clock",
        subtitle: "Tự động hóa · Tự lấp lịch 7 ngày đa Fanpage, tìm khách mới & chăm +3 ngày 5 sao",
        keywords: "tang truong mxh phat trien khach hang fanpage dong ho 24/7 cham soc 5 sao review",
        icon: Sparkles,
        action: () => go("automation", "growth"),
      },
      {
        id: "tool-autonomous-247",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Cron 24/7, Auto-Bank VietQR & Cổng Vận Đơn GHTK/GHN"
            : "24/7 Cron, Auto-Bank VietQR & Carrier Sync",
        subtitle: "Tự động hóa · Đối soát SePay/Casso, đẩy vận đơn GHTK/GHN & Bản tin CEO",
        keywords: "cron webhook 24/7 tu van hanh luat neu thi ban tin ceo digest telegram bank sepay casso ghtk ghn van don",
        icon: Sparkles,
        action: () => go("automation", "autonomous"),
      },
      {
        id: "tool-supply-recurring",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Lịch Giao Định Kỳ Quán Sỉ & Kho Nhân Xanh (BOM + Auto-PO)"
            : "Recurring B2B/B2C Subscriptions & Green Bean BOM",
        subtitle: "CRM & Báo Giá · Tự sinh đơn định kỳ 7–30 ngày, tự trừ nhân xanh 18% & xuất PO PDF",
        keywords: "dinh ky subscription quan si kho nhan xanh bom bao bi po pdf nhap hang",
        icon: Repeat,
        action: () => go("network-crm", "supply-recurring"),
      },
      {
        id: "tool-brand-card",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Tạo Ảnh Card & Mã QR (.PNG 1:1 / 4:5)" : "Brand Visual Card & QR",
        subtitle: "Studio Nội dung & Media · Không cần Canva",
        keywords: "canva anh card qr png thiet ke roar",
        icon: Palette,
        action: () => go("ai-studio", "brand-card"),
      },
      {
        id: "tool-teleprompter",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Livestream & Màn Hình Chạy Chữ Teleprompter" : "Live & Teleprompter",
        subtitle: "Studio Nội dung & Media · Kịch bản 30–45 phút",
        keywords: "livestream live teleprompter chay chu kich ban",
        icon: Radio,
        action: () => go("ai-studio", "teleprompter"),
      },
      {
        id: "tool-pdf-quote",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Xuất Bảng Báo Giá B2B / Hộp Quà PDF" : "B2B Quotation PDF Builder",
        subtitle: "CRM & Báo Giá · Tự tính chiết khấu 5–15% & VAT",
        keywords: "bao gia pdf b2b hop qua chiet khau vat zalo",
        icon: FileText,
        action: () => go("network-crm", "catalog"),
      },
      {
        id: "tool-orders-labels",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Sổ Đơn, Lãi Ròng, Công Nợ, VietQR & Lệnh Rang Xưởng PDF"
            : "Orders, Net Margin, Receivables, VietQR & Roast Sheet",
        subtitle: "CRM & Báo Giá · Lãi ròng COGS, thu tiền VietQR, gộp mẻ rang & tem QR",
        keywords: "don hang phieu giao tem ngay rang vietqr lai rong cong no cogs lenh rang xuong k80",
        icon: Package,
        action: () => go("network-crm", "orders"),
      },
      {
        id: "tool-bank-sms-match",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Gạch Nợ Tự Động Từ Tin Nhắn SMS / Sao Kê Ngân Hàng"
            : "Smart Bank SMS & Statement Auto-Reconcile",
        subtitle: "Dán biến động số dư VCB/TCB/MB → tự bắt mã đơn & đánh dấu Đã thu tiền",
        keywords: "gach no bank sms sao ke ngan hang doi soat chuyen khoan vietqr",
        icon: Landmark,
        action: () => {
          window.sessionStorage?.setItem("sf_pending_order_modal", "bank_sms");
          window.dispatchEvent(new CustomEvent("socialflow_open_order_modal", { detail: "bank_sms" }));
          go("network-crm", "orders");
        },
      },
      {
        id: "tool-bulk-zalo-orders",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Nhập Đơn Hàng Loạt Từ Tin Nhắn Zalo Hoặc File Excel (.XLSX)"
            : "Bulk Order Importer (Zalo Paste / Excel)",
        subtitle: "Dán nhiều dòng chốt đơn cùng lúc hoặc tải Excel CTV để tạo hàng loạt đơn",
        keywords: "nhap don hang loat zalo excel xlsx csv bulk paste ctv",
        icon: ClipboardList,
        action: () => {
          window.sessionStorage?.setItem("sf_pending_order_modal", "bulk_paste");
          window.dispatchEvent(new CustomEvent("socialflow_open_order_modal", { detail: "bulk_paste" }));
          go("network-crm", "orders");
        },
      },
      {
        id: "tool-b2b-aging-statement",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Bảng Đối Soát Công Nợ Sỉ Theo Quán & 1 Mã VietQR Tổng (.PDF)"
            : "B2B Receivables Aging Statement & Unified VietQR PDF",
        subtitle: "Gom đơn công nợ 15 ngày từng quán, cảnh báo quá hạn & xuất PDF gửi Zalo",
        keywords: "cong no si b2b aging doi soat vietqr tong qua han pdf",
        icon: Building2,
        action: () => {
          window.sessionStorage?.setItem("sf_pending_order_modal", "b2b_statement");
          window.dispatchEvent(
            new CustomEvent("socialflow_open_order_modal", { detail: "b2b_statement" }),
          );
          go("network-crm", "orders");
        },
      },
      {
        id: "tool-affiliates",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "CTV, Barista & Hoa Hồng Giới Thiệu (Affiliate Link & QR)"
            : "Affiliates, Referral Links & Commission CSV",
        subtitle: "CRM & Báo Giá · Tự tạo link ?ref=, QR đối tác & xuất CSV đối soát tháng",
        keywords: "ctv affiliate hoa hong gioi thieu barista ref qr csv doi soat",
        icon: Award,
        action: () => go("network-crm", "affiliates"),
      },
      ...(onOpenMiniCatalog
        ? [
            {
              id: "tool-mini-catalog",
              group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
              title:
                lang === "vi"
                  ? "Mở Trang Mini-Catalog Bio Link Công Khai (?catalog=1)"
                  : "Open Public Bio Link Mini-Catalog (?catalog=1)",
              subtitle: "Gắn Bio TikTok/Facebook/Zalo · Hiện đủ SKU, giá sỉ/lẻ & 1 chạm đặt ngay",
              keywords: "mini catalog bio link storefront menu san pham ban hang tiktok zalo",
              icon: Store,
              action: () => {
                onClose();
                onOpenMiniCatalog();
              },
            },
          ]
        : []),
      ...(onOpenRoasterMode
        ? [
            {
              id: "tool-roaster-mobile",
              group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
              title:
                lang === "vi"
                  ? "Mở Giao Diện Xưởng Rang & Đóng Gói (Mobile Staff Mode)"
                  : "Open Roastery & Packing Mobile Mode",
              subtitle: "Màn hình tối giản cho thợ rang: mẻ rang kg, in Tem QR, đẩy GHTK (ẩn doanh thu)",
              keywords: "xuong rang dong goi roaster mobile nhan vien staff an doanh thu",
              icon: Flame,
              action: () => {
                onClose();
                onOpenRoasterMode();
              },
            },
          ]
        : []),
      ...(onOpenOrderTracker
        ? [
            {
              id: "tool-order-tracker",
              group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
              title:
                lang === "vi"
                  ? "Mở Cổng Tra Cứu Đơn Hàng & Lô Rang (?track=1)"
                  : "Open Public Order & Roast Tracker (?track=1)",
              subtitle: "Khách tự nhập SĐT/mã đơn xem tiến độ rang, mã vận đơn & hướng dẫn pha chế",
              keywords: "tra cuu don hang track van don lo rang ghtk ghn huong dan pha",
              icon: Truck,
              action: () => {
                onClose();
                onOpenOrderTracker();
              },
            },
          ]
        : []),
      ...(onExportCeoPdf
        ? [
            {
              id: "tool-ceo-pdf",
              group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
              title:
                lang === "vi"
                  ? "Xuất Báo Cáo Điều Hành Tháng CEO (.PDF)"
                  : "Export CEO Monthly Executive Report (.PDF)",
              subtitle: "Tổng hợp Doanh thu, Lãi ròng COGS, Công nợ, Top SKU, Khách VIP & Hoa hồng CTV",
              keywords: "bao cao ceo thang pdf doanh thu lai rong cong no cogs",
              icon: FileText,
              action: () => {
                onClose();
                onExportCeoPdf();
              },
            },
          ]
        : []),
      ...(onExportCeoExcel
        ? [
            {
              id: "tool-ceo-excel",
              group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
              title:
                lang === "vi"
                  ? "Xuất Sổ Kế Toán & Công Nợ Đa Sheet (.XLSX)"
                  : "Export Multi-Sheet Accounting Ledger (.XLSX)",
              subtitle: "File Excel gồm TongQuan_CEO, SoDonHang, KhachVIP & HoaHong_CTV (0đ offline)",
              keywords: "excel xlsx ke toan so don hang cong no ctv bao cao",
              icon: FileSpreadsheet,
              action: () => {
                onClose();
                onExportCeoExcel();
              },
            },
          ]
        : []),
      ...(onRestoreDailySnapshot
        ? [
            {
              id: "tool-restore-snapshot",
              group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
              title:
                lang === "vi"
                  ? "Khôi Phục Bản Chụp Tự Động Hôm Nay (Daily Snapshot)"
                  : "Restore Latest Daily Auto-Snapshot",
              subtitle: "Hoàn nguyên an toàn dữ liệu đơn hàng, lịch đăng & CRM nếu lỡ thao tác nhầm",
              keywords: "khoi phuc snapshot ban chup tu dong sao luu backup hoan tac",
              icon: History,
              action: () => {
                onClose();
                onRestoreDailySnapshot();
              },
            },
          ]
        : []),
      ...(onToggleDarkMode
        ? [
            {
              id: "tool-dark-mode",
              group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
              title:
                lang === "vi"
                  ? "Bật / Tắt Chế Độ Giao Diện Tối (Dark Mode)"
                  : "Toggle Dark / Light Theme",
              subtitle: "Giao diện dịu mắt cho nhân sự trực page & xưởng rang buổi tối",
              keywords: "dark mode toi sang giao dien theme ban dem",
              icon: Sparkles,
              action: () => {
                onClose();
                onToggleDarkMode();
              },
            },
          ]
        : []),
      ...(onOpenAccountModal
        ? [
            {
              id: "tool-account-rbac",
              group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
              title:
                lang === "vi"
                  ? "Chuyển Tài Khoản (Google ID / Thành viên) & Phân Quyền"
                  : "Switch Account (Google ID / Member) & RBAC",
              subtitle: "Đăng nhập Google ID, tài khoản Thành viên hoặc khởi tạo Quản trị viên",
              keywords: "tai khoan dang nhap google id thanh vien phan quyen rbac admin",
              icon: UserCog,
              action: () => {
                onClose();
                onOpenAccountModal();
              },
            },
          ]
        : []),
      {
        id: "tool-cogs-calc",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title:
          lang === "vi"
            ? "Máy Tính Giá Vốn COGS & Định Giá Sỉ/Lẻ Theo Mẻ Rang"
            : "COGS & Margin Pricing Calculator",
        subtitle: "CRM & Báo Giá → Kho & PDF · Hao hụt rang 18%, bao bì, CTV & áp dụng 1 chạm",
        keywords: "cogs gia von dinh gia si le bien lai hao hut rang 18%",
        icon: Calculator,
        action: () => go("network-crm", "catalog"),
      },
      ...(onOpenSelfOrderPortal
        ? [
            {
              id: "tool-self-order-portal",
              group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
              title:
                lang === "vi"
                  ? "Mở Cổng Khách Tự Đặt Hàng & Quét VietQR (?order=1)"
                  : "Open Customer Self-Order & QR Reorder Portal",
              subtitle: "Storefront công khai · Khách quét QR trên túi cà phê đặt lại trong 1 chạm",
              keywords: "self order tu dat hang portal storefront qr tai don vietqr",
              icon: QrCode,
              action: () => {
                onClose();
                onOpenSelfOrderPortal();
              },
            },
          ]
        : []),
      {
        id: "tool-kanban",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Pipeline Sỉ B2B Kanban & Nhắc Tái Đặt 14–21 Ngày" : "B2B Sales Kanban",
        subtitle: "CRM & Báo Giá · 5 chặng chốt sỉ chủ quán",
        keywords: "kanban pipeline si chu quan tai dat mau thu 500g",
        icon: Kanban,
        action: () => go("network-crm", "kanban"),
      },
      {
        id: "tool-inbox",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Hộp Thư Đa Kênh & Phím Tắt /Macros" : "Unified Inbox & /Macros",
        subtitle: "CRM & Báo Giá · Gõ /gia-si, /mau-thu, /qua-tet",
        keywords: "hop thu inbox macro phim tat gia si mau thu oem",
        icon: Inbox,
        action: () => go("network-crm", "inbox"),
      },
      {
        id: "tool-seasonal",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Chiến Dịch Mùa Vụ & Lễ Tết (Tết, 8/3, Trung Thu, 20/10)" : "Seasonal Campaigns",
        subtitle: "Lịch đăng & Fanpage · Sinh chuỗi 4 bài tự động",
        keywords: "mua vu le tet trung thu 8/3 20/10 giang sinh black friday",
        icon: CalendarDays,
        action: () => go("scheduler", "seasonal"),
      },
      {
        id: "tool-ab-lab",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Phòng Thử Nghiệm Tiêu Đề A/B & Khung Giờ Vàng" : "A/B Headline Lab",
        subtitle: "Lịch đăng & Fanpage · 3 biến thể UTM riêng biệt",
        keywords: "ab test tieu de khung gio vang utm",
        icon: FlaskConical,
        action: () => go("scheduler", "ab-lab"),
      },
      {
        id: "tool-evergreen",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Tái Chế Bài Thắng (Evergreen Auto-Recycle)" : "Evergreen Recycle",
        subtitle: "Lịch đăng & Fanpage · Đổi góc nhìn & xếp lịch +30 ngày",
        keywords: "tai che evergreen bai thang lap lich",
        icon: Repeat,
        action: () => go("scheduler", "evergreen"),
      },
      {
        id: "tool-roi",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Bảng Tính ROI & Tiền Quảng Cáo Tiết Kiệm" : "ROI & Ad-Spend Calculator",
        subtitle: "Phân tích & ROI · Biểu đồ doanh thu từng Fanpage",
        keywords: "roi doanh thu quang cao cpm phan tich bao cao",
        icon: BarChart3,
        action: () => go("analytics"),
      },
      {
        id: "tool-security",
        group: lang === "vi" ? "Công cụ nhanh" : "Quick Tools",
        title: lang === "vi" ? "Cảnh Báo Telegram/Zalo, Facebook Graph & Sao Lưu JSON" : "Alerts & JSON Backup",
        subtitle: "Bảo mật & Tích hợp · Kết nối trực tiếp & Backup toàn bộ",
        keywords: "telegram zalo webhook facebook token backup json sao luu",
        icon: ShieldCheck,
        action: () => go("security-cloud"),
      },
    ];

    const catalogItems: CommandItem[] = loadProductCatalog().map((p) => ({
      id: `sku-${p.id}`,
      group: lang === "vi" ? "Kho Sản Phẩm (SKU)" : "Product Catalog",
      title: `${p.sku} · ${p.name}`,
      subtitle: `Sỉ: ${formatVnd(p.wholesalePriceVnd)} · Lẻ: ${formatVnd(p.retailPriceVnd)} / ${p.unit}`,
      keywords: `${p.sku} ${p.name} ${p.category} ${p.keywords.join(" ")}`,
      icon: Package,
      action: () => go("network-crm", "catalog"),
    }));

    const contactItems: CommandItem[] = contacts.slice(0, 12).map((c) => ({
      id: `lead-${c.id}`,
      group: lang === "vi" ? "Khách hàng CRM" : "CRM Contacts",
      title: `${c.fullName} · ${c.phone}`,
      subtitle: `${c.city} · ${c.interest}`,
      keywords: `${c.fullName} ${c.phone} ${c.city} ${c.interest}`,
      icon: User,
      action: () => go("network-crm", "crm"),
    }));

    const pageItems: CommandItem[] = fanpages.slice(0, 8).map((p) => ({
      id: `page-${p.id}`,
      group: lang === "vi" ? "Fanpage & Kênh" : "Channels",
      title: p.name,
      subtitle: `${p.platform} · ${p.dailyViews.toLocaleString("vi-VN")} view/ngày`,
      keywords: `${p.name} ${p.platform} ${p.handle}`,
      icon: Sparkles,
      action: () => go("scheduler", "fanpages"),
    }));

    const postItems: CommandItem[] = posts.slice(0, 6).map((p) => ({
      id: `post-${p.id}`,
      group: lang === "vi" ? "Lịch bài đăng" : "Scheduled Posts",
      title: p.title,
      subtitle: `${p.targetPage} · ${p.scheduledAt}`,
      keywords: `${p.title} ${p.targetPage}`,
      icon: CalendarDays,
      action: () => go("scheduler", "schedule"),
    }));

    return [...tools, ...catalogItems, ...contactItems, ...pageItems, ...postItems];
  }, [
    lang,
    contacts,
    fanpages,
    posts,
    onClose,
    onJump,
    onOpenSelfOrderPortal,
    onOpenMiniCatalog,
    onOpenOrderTracker,
    onOpenRoasterMode,
    onOpenAccountModal,
    onToggleDarkMode,
    onExportCeoPdf,
    onExportCeoExcel,
    onRestoreDailySnapshot,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 14);
    return items
      .filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q) ||
          it.keywords.toLowerCase().includes(q),
      )
      .slice(0, 14);
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4">
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) =>
                  filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0,
                );
              } else if (e.key === "Enter" && filtered[activeIndex]) {
                e.preventDefault();
                filtered[activeIndex].action();
              } else if (e.key === "Escape") {
                onClose();
              }
            }}
            placeholder={
              lang === "vi"
                ? "Tìm công cụ, tên khách, SĐT, mã SKU (VD: Báo giá, Espresso, Tết, Tem)..."
                : "Jump to tool, customer, phone, or SKU..."
            }
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto divide-y divide-slate-100">
          {filtered.length > 0 ? (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.action}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                    selected ? "bg-blue-50" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-lg shrink-0 ${
                        selected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] font-medium text-slate-400 hidden sm:inline">
                      {item.group}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </button>
              );
            })
          ) : (
            <div className="py-10 text-center text-xs text-slate-500">
              {lang === "vi"
                ? `Không tìm thấy kết quả cho "${query}". Thử gõ "PDF", "QR", "Espresso" hoặc "Tết".`
                : `No results for "${query}".`}
            </div>
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            {lang === "vi"
              ? "Phím tắt: N (Tạo đơn) · G+O/S/C/A/R (Nhảy mục) · ? (Tìm nhanh)"
              : "Shortcuts: N (New Order) · G+O/S/C/A/R (Jump) · ? (Search)"}
          </span>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}
