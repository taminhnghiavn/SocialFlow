import type { Language, NavSection } from "../types/app";

export const TRANSLATIONS: Record<
  Language,
  {
    brand: string;
    nav: Record<NavSection, string>;
    actions: {
      newCampaign: string;
      signInGoogle: string;
      signOut: string;
      offlineMode: string;
      onlineSync: string;
      exportPdf: string;
      exportExcel: string;
      saveChanges: string;
      backupNow: string;
      aiAssistant: string;
      notifications: string;
    };
    overview: {
      heading: string;
      subtitle: string;
      kpiReach: string;
      kpiCrossViews: string;
      kpiInteractions: string;
      kpiSafety: string;
      quickLaunchTitle: string;
      quickLaunchDesc: string;
      quickLaunchPlaceholder: string;
      quickLaunchBtn: string;
      performanceTitle: string;
      daily: string;
      weekly: string;
      monthly: string;
      activeFanpagesTitle: string;
      upcomingQueueTitle: string;
    };
    aiStudio: {
      heading: string;
      subtitle: string;
      topicLabel: string;
      topicPlaceholder: string;
      goalLabel: string;
      generateBtn: string;
      generating: string;
      trendTab: string;
      postsTab: string;
      videoTab: string;
      seriesTab: string;
      schedulePostBtn: string;
      downloadSlideBtn: string;
      personaTitle: string;
    };
    scheduler: {
      heading: string;
      subtitle: string;
      fanpagesTab: string;
      scheduleTab: string;
      groupsTab: string;
      addFanpage: string;
      addSchedule: string;
      crossShareMatrix: string;
      spinForGroups: string;
    };
    networkCrm: {
      heading: string;
      subtitle: string;
      importExcel: string;
      downloadTemplate: string;
      discoverBtn: string;
      autoInteractTitle: string;
      generateReplyBtn: string;
      sendDripBtn: string;
    };
    analytics: {
      heading: string;
      subtitle: string;
      aiAdvisorTitle: string;
      runAdvisorBtn: string;
      platformBreakdown: string;
      hourlyBehavior: string;
    };
    security: {
      heading: string;
      subtitle: string;
      antiBanTitle: string;
      twoFactorTitle: string;
      cloudBackupTitle: string;
      webhooksTitle: string;
    };
    cms: {
      heading: string;
      subtitle: string;
      teamTab: string;
      approvalTab: string;
      auditTab: string;
      feedbackTab: string;
    };
  }
> = {
  vi: {
    brand: "SocialFlow",
    nav: {
      overview: "Tổng quan",
      automation: "Kịch bản tự động",
      "ai-studio": "Studio Nội dung & Media",
      scheduler: "Lịch đăng & Fanpage",
      connections: "Kết nối MXH",
      "network-crm": "CRM, Chốt Đơn & Báo Giá",
      analytics: "Phân tích & ROI",
      "security-cloud": "Bảo mật & Tích hợp",
      "admin-cms": "Quản trị Team & CMS",
    },
    actions: {
      newCampaign: "Tạo chiến dịch AI",
      signInGoogle: "Đăng nhập Google",
      signOut: "Đăng xuất",
      offlineMode: "Chế độ ngoại tuyến",
      onlineSync: "Đồng bộ đám mây",
      exportPdf: "Xuất báo cáo PDF",
      exportExcel: "Xuất Excel (.xlsx)",
      saveChanges: "Lưu cấu hình",
      backupNow: "Sao lưu ngay",
      aiAssistant: "Trợ lý AI 24/7",
      notifications: "Thông báo",
    },
    overview: {
      heading: "Trung tâm điều hành đa mạng xã hội",
      subtitle: "Tự động hóa sáng tạo nội dung, kéo view chéo đa fanpage và chăm sóc tương tác bền vững.",
      kpiReach: "Tổng lượt tiếp cận (30 ngày)",
      kpiCrossViews: "Lượt xem kéo chéo Fanpage",
      kpiInteractions: "Tương tác tự nhiên / tuần",
      kpiSafety: "Chỉ số an toàn tài khoản",
      quickLaunchTitle: "Khởi tạo nhanh từ 1 chủ đề",
      quickLaunchDesc: "Nhập chủ đề muốn phát triển — AI tự phân tích xu hướng, viết bài đa nền tảng, kịch bản video ngắn và series ảnh đời thường.",
      quickLaunchPlaceholder: "Ví dụ: Cà phê sáng Sài Gòn & thói quen làm việc hiệu quả cho người trẻ...",
      quickLaunchBtn: "Mở AI Studio & Tạo ngay",
      performanceTitle: "Hiệu suất tăng trưởng lưu lượng & tương tác",
      daily: "Theo ngày",
      weekly: "Theo tuần",
      monthly: "Theo tháng",
      activeFanpagesTitle: "Hệ thống Fanpage & Kênh đang vận hành",
      upcomingQueueTitle: "Hàng đợi đăng bài & kéo view chéo sắp tới",
    },
    aiStudio: {
      heading: "AI Content Studio & Phân tích Thị trường",
      subtitle: "Phân tích xu hướng tức thì, duy trì tính cách nhân vật chủ chốt và sản xuất trọn bộ nội dung đa nền tảng.",
      topicLabel: "Chủ đề cần phát triển",
      topicPlaceholder: "Nhập chủ đề, sản phẩm hoặc câu chuyện bạn muốn kéo view và follow...",
      goalLabel: "Mục tiêu tối ưu",
      generateBtn: "Phân tích & Tạo trọn bộ nội dung",
      generating: "Đang phân tích xu hướng & sáng tạo...",
      trendTab: "Xu hướng thị trường",
      postsTab: "Bài viết đa nền tảng",
      videoTab: "Kịch bản Video ngắn",
      seriesTab: "Series ảnh đời thường",
      schedulePostBtn: "Đưa vào lịch đăng",
      downloadSlideBtn: "Tải ảnh PNG",
      personaTitle: "Tính cách & Trí nhớ Nhân vật Chủ chốt",
    },
    scheduler: {
      heading: "Quản lý Đa Fanpage, Lịch đăng & Hội nhóm",
      subtitle: "Lập lịch tự động theo khung giờ vàng, điều phối kéo view chéo giữa các fanpage và tự động biến thể bài đăng hội nhóm.",
      fanpagesTab: "Đa Fanpage & View chéo",
      scheduleTab: "Lịch đăng khung giờ",
      groupsTab: "Hội nhóm & Diễn đàn",
      addFanpage: "Thêm Fanpage / Kênh",
      addSchedule: "Lên lịch bài mới",
      crossShareMatrix: "Cấu hình kéo view chéo tự động",
      spinForGroups: "AI Biến thể bài hội nhóm",
    },
    networkCrm: {
      heading: "Tự động Kết bạn, Quét SĐT & Tương tác Người thật",
      subtitle: "Tìm kiếm thành viên theo tiêu chí, nhập tệp Excel/CSV số điện thoại và chăm sóc bình luận/tin nhắn tự nhiên bằng trí nhớ AI.",
      importExcel: "Nhập tệp Excel / CSV SĐT",
      downloadTemplate: "Tải mẫu Excel",
      discoverBtn: "Quét thành viên theo tiêu chí",
      autoInteractTitle: "Bình luận & Trò chuyện tự nhiên như người thật",
      generateReplyBtn: "AI Soạn phản hồi tự nhiên",
      sendDripBtn: "Đẩy vào hàng đợi kết bạn an toàn",
    },
    analytics: {
      heading: "Phân tích Dữ liệu Chuyên sâu & Xuất Báo cáo",
      subtitle: "Theo dõi hiệu suất theo ngày, tuần, tháng theo thời gian thực và nhận chiến lược tối ưu từ AI.",
      aiAdvisorTitle: "AI Phân tích Hành vi & Đề xuất Chiến lược",
      runAdvisorBtn: "Phân tích chiến lược bằng AI",
      platformBreakdown: "Phân bổ lượt xem & tỷ lệ chuyển đổi theo nền tảng",
      hourlyBehavior: "Mức độ hoạt động người xem theo khung giờ",
    },
    security: {
      heading: "Bảo mật Tài khoản, 2FA, Ngoại tuyến & Đám mây",
      subtitle: "Cơ chế giãn cách hành vi chống khóa tài khoản, xác thực 2 lớp, sao lưu đám mây định kỳ và tích hợp API bên thứ ba.",
      antiBanTitle: "Lá chắn Chống khóa Tài khoản (Anti-Ban)",
      twoFactorTitle: "Xác thực Đăng nhập 2 Lớp (2FA)",
      cloudBackupTitle: "Sao lưu Đám mây Định kỳ & Chế độ Ngoại tuyến",
      webhooksTitle: "Tích hợp API & Webhook bên thứ ba",
    },
    cms: {
      heading: "Admin CMS & Phân quyền Truy cập (RBAC)",
      subtitle: "Quản trị thành viên, phân quyền chi tiết, phê duyệt nội dung trước khi đăng và theo dõi phản hồi cải tiến.",
      teamTab: "Thành viên & Phân quyền",
      approvalTab: "Phê duyệt nội dung",
      auditTab: "Nhật ký hệ thống",
      feedbackTab: "Phản hồi cải tiến",
    },
  },
  en: {
    brand: "SocialFlow",
    nav: {
      overview: "Overview",
      automation: "Auto-Scenarios",
      "ai-studio": "Content & Media Studio",
      scheduler: "Scheduler & Pages",
      connections: "Social Connections",
      "network-crm": "CRM, Sales & Quotes",
      analytics: "Analytics & ROI",
      "security-cloud": "Security & Integrations",
      "admin-cms": "Team Admin & CMS",
    },
    actions: {
      newCampaign: "New AI Campaign",
      signInGoogle: "Sign in with Google",
      signOut: "Sign out",
      offlineMode: "Offline Mode",
      onlineSync: "Cloud Sync",
      exportPdf: "Export PDF",
      exportExcel: "Export Excel (.xlsx)",
      saveChanges: "Save Settings",
      backupNow: "Backup Now",
      aiAssistant: "24/7 AI Assistant",
      notifications: "Alerts",
    },
    overview: {
      heading: "Multi-Platform Growth Command Center",
      subtitle: "Automate content creation, cross-fanpage view routing, and natural human-like audience engagement.",
      kpiReach: "Total Reach (30 Days)",
      kpiCrossViews: "Cross-Fanpage Views",
      kpiInteractions: "Natural Interactions / Wk",
      kpiSafety: "Account Protection Score",
      quickLaunchTitle: "Instant Topic-to-Campaign Launcher",
      quickLaunchDesc: "Enter a topic to analyze live trends, generate multi-platform posts, short video scripts, and everyday story image series.",
      quickLaunchPlaceholder: "e.g., Saigon morning coffee rituals and deep work routines for young creators...",
      quickLaunchBtn: "Open AI Studio & Generate",
      performanceTitle: "Traffic & Engagement Growth Trajectory",
      daily: "Daily",
      weekly: "Weekly",
      monthly: "Monthly",
      activeFanpagesTitle: "Managed Fanpages & Active Channels",
      upcomingQueueTitle: "Upcoming Scheduled & Cross-Share Queue",
    },
    aiStudio: {
      heading: "AI Content Studio & Market Trends",
      subtitle: "Analyze market shifts, preserve core character persona memory, and produce complete multi-channel assets.",
      topicLabel: "Target Topic",
      topicPlaceholder: "Enter a topic, niche, or story to grow views and followers...",
      goalLabel: "Growth Objective",
      generateBtn: "Analyze & Generate Full Campaign",
      generating: "Analyzing trends & crafting assets...",
      trendTab: "Market Trends",
      postsTab: "Platform Posts",
      videoTab: "Short Video Script",
      seriesTab: "Everyday Image Series",
      schedulePostBtn: "Add to Schedule",
      downloadSlideBtn: "Download PNG",
      personaTitle: "Core Persona & Interaction Memory",
    },
    scheduler: {
      heading: "Multi-Fanpage Scheduler, Cross-Views & Groups",
      subtitle: "Schedule exact peak slots, orchestrate cross-fanpage view boosts, and auto-spin safe variations for groups & forums.",
      fanpagesTab: "Fanpages & Cross-Views",
      scheduleTab: "Custom Time Scheduler",
      groupsTab: "Groups & Forums",
      addFanpage: "Add Fanpage / Channel",
      addSchedule: "Schedule New Post",
      crossShareMatrix: "Automated Cross-View Routing",
      spinForGroups: "AI Spin for Groups",
    },
    networkCrm: {
      heading: "Friend Discovery, Phone Import & Natural AI Replies",
      subtitle: "Discover targeted members, import phone-number Excel/CSV sheets, and nurture authentic human-like conversations.",
      importExcel: "Import Phone Excel / CSV",
      downloadTemplate: "Download Template",
      discoverBtn: "Discover Matching Members",
      autoInteractTitle: "Human-Like Auto-Comment & DM Studio",
      generateReplyBtn: "Draft Natural AI Replies",
      sendDripBtn: "Queue Safe Friend Requests",
    },
    analytics: {
      heading: "Deep Analytics, AI Strategy & Report Exports",
      subtitle: "Track real-time daily, weekly, and monthly metrics and export structured PDF or Excel reports.",
      aiAdvisorTitle: "AI Audience Behavior & Strategy Advisor",
      runAdvisorBtn: "Generate AI Growth Strategy",
      platformBreakdown: "Views & Conversion Rate by Platform",
      hourlyBehavior: "Audience Active Behavior by Hour",
    },
    security: {
      heading: "Account Safety, 2FA, Offline Mode & Cloud Sync",
      subtitle: "Anti-ban human pacing limits, two-factor authentication, periodic cloud backups, and third-party API webhooks.",
      antiBanTitle: "Anti-Ban Protection Engine",
      twoFactorTitle: "Two-Factor Authentication (2FA)",
      cloudBackupTitle: "Periodic Cloud Backup & Offline Workspace",
      webhooksTitle: "Third-Party API & Webhooks",
    },
    cms: {
      heading: "Admin CMS & Role-Based Access Control",
      subtitle: "Manage user roles, enforce content approval workflows, review audit logs, and collect improvement feedback.",
      teamTab: "Team & Permissions",
      approvalTab: "Content Approval",
      auditTab: "Audit Trail",
      feedbackTab: "User Feedback",
    },
  },
};
