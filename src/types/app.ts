export type Language = "vi" | "en";

export type NavSection =
  | "overview"
  | "automation"
  | "ai-studio"
  | "scheduler"
  | "connections"
  | "network-crm"
  | "analytics"
  | "security-cloud"
  | "admin-cms";

export type SocialPlatform = "facebook" | "tiktok" | "instagram" | "youtube" | "threads" | "group";

export type UserRole = "admin" | "manager" | "editor" | "roaster" | "viewer";

export interface FanpageAccount {
  id: string;
  ownerId: string;
  name: string;
  platform: SocialPlatform;
  handle: string;
  followers: number;
  dailyViews: number;
  engagementRate: number;
  safetyScore: number;
  crossShareEnabled: boolean;
  autoInteractEnabled: boolean;
  status: "active" | "warmup" | "paused";
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScheduledPost {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  contentType: "post" | "short_video" | "image_series" | "group_post";
  platform: SocialPlatform;
  targetPage: string;
  scheduledAt: string;
  crossSharePages: string[];
  status: "draft" | "pending_approval" | "scheduled" | "published";
  estimatedReach: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContactLead {
  id: string;
  ownerId: string;
  fullName: string;
  phone: string;
  city: string;
  interest: string;
  sourceGroup: string;
  friendStatus: "discovered" | "requested" | "connected" | "nurturing";
  lastInteractionSummary: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CloudBackupSnapshot {
  id: string;
  ownerId: string;
  label: string;
  pagesCount: number;
  postsCount: number;
  contactsCount: number;
  mode: "auto" | "manual";
  createdAtLabel: string;
}

export interface CmsAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  category: "cms" | "security" | "automation" | "feedback";
  details: string;
  timestamp: string;
}

export interface TeamMember {
  id: string;
  displayName: string;
  username?: string;
  email?: string;
  authType?: "google" | "member";
  role: UserRole;
  status?: "active" | "suspended";
  twoFactorEnabled: boolean;
  assignedPages: number;
  lastActive: string;
  createdAt?: string;
}

export interface PersonaProfile {
  name: string;
  roleTitle: string;
  tone: string;
  writingPrinciples: string;
  memoryNotes: string[];
}

export interface AntiBanConfig {
  maxFriendRequestsPerDay: number;
  maxCommentsPerHour: number;
  minDelaySeconds: number;
  maxDelaySeconds: number;
  activeHoursStart: string;
  activeHoursEnd: string;
  humanTypingSimulation: boolean;
  proxyRotationEnabled: boolean;
  autoWarmupMode: boolean;
}

export interface PushAlert {
  id: string;
  title: string;
  message: string;
  severity: "info" | "success" | "warning";
  time: string;
  read: boolean;
}

export interface AiCampaignResult {
  marketTrend: {
    summary: string;
    trendingAngles: string[];
    bestTimeSlots: string[];
    hashtags: string[];
    audienceInsight: string;
  };
  platformPosts: {
    platform: string;
    title: string;
    body: string;
    cta: string;
    recommendedTime: string;
  }[];
  shortVideoScript: {
    title: string;
    hook: string;
    duration: string;
    musicMood: string;
    scenes: {
      timecode: string;
      visual: string;
      voiceover: string;
      onScreenText: string;
    }[];
  };
  imageSeries: {
    slideNumber: number;
    headline: string;
    caption: string;
    sceneMood: string;
    visualSlot: string;
  }[];
}

export interface AiStrategyResult {
  executiveInsight: string;
  behaviorPattern: string;
  recommendations: {
    title: string;
    impact: string;
    actionStep: string;
  }[];
  crossSharePlan: string;
}

export interface AutomationStep {
  id: string;
  timeSlot: string;
  actionTitle: string;
  channel: string;
  detail: string;
  delaySeconds: number;
  status: "pending" | "running" | "done";
}

export interface AutomationScenario {
  id: string;
  name: string;
  description: string;
  category: "cross_view" | "friend_crm" | "group_spin" | "viral_rescue";
  cadence: string;
  nextRunSlot: string;
  enabled: boolean;
  runsCompleted: number;
  lastRunAt: string;
  steps: AutomationStep[];
}

export interface ExecutionLogEntry {
  id: string;
  scenarioName: string;
  stepTitle: string;
  channel: string;
  timestamp: string;
  outcome: string;
}

export interface TrendRadarItem {
  id: string;
  topic: string;
  platform: SocialPlatform;
  velocity: string;
  peakWindow: string;
  suggestedFormat: string;
}

export interface AbHookResult {
  variantA: {
    angle: string;
    hookText: string;
    predictedRetentionPct: number;
  };
  variantB: {
    angle: string;
    hookText: string;
    predictedRetentionPct: number;
  };
  winner: string;
  reason: string;
  winningFullPost: string;
}

export interface IncomingCommentItem {
  id: string;
  authorName: string;
  text: string;
  postTitle: string;
  timeAgo: string;
}

export interface AnalyzedCommentLead {
  id: string;
  authorName: string;
  detectedPhone: string;
  shouldHideComment: boolean;
  hideReason: string;
  temperature: "hot" | "warm" | "cold" | string;
  intentSummary: string;
  interestTag: string;
  publicSafeReply: string;
  dmClosingMessage: string;
}

export interface CompetitorRadarResult {
  marketOverview: string;
  viralPatterns: {
    hookFormula: string;
    whyItWorks: string;
    goldenWindow: string;
  }[];
  competitorWeaknesses: string[];
  recycledPost: {
    title: string;
    content: string;
    recommendedTime: string;
  };
  sources: { title: string; uri: string }[];
}

export interface SeedingPodResult {
  algorithmTip: string;
  comments: {
    minuteOffset: number;
    personaRole: string;
    displayName: string;
    commentText: string;
    jitterSeconds: number;
  }[];
}

export interface DripFunnelStep {
  day: number;
  stageTitle: string;
  objective: string;
  messageText: string;
  sendWindow: string;
  sent?: boolean;
}

export interface DripFunnelPlan {
  sequenceName: string;
  autoStopOnReply: boolean;
  steps: DripFunnelStep[];
}


