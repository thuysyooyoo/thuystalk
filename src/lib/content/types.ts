export type CmsRole = "admin" | "assistant";

export type ContentPublishStatus =
  | "draft"
  | "pending_review"
  | "revision_requested"
  | "approved"
  | "scheduled"
  | "published";

export interface LocalizedString {
  vi: string;
  en: string;
}

export interface ServicePillar {
  code: string;
  tone: "jade" | "orange";
  title: string;
  desc: string;
  tag: string;
  consultTopic: string;
}

export interface HomepageHeadings {
  expertiseEyebrow: string;
  expertiseTitle: string;
  elearningEyebrow: string;
  elearningTitle: string;
  elearningDesc: string;
  videoEyebrow: string;
  videoTitle: string;
  videoDesc: string;
  articlesEyebrow: string;
  articlesTitle: string;
  articlesDesc: string;
  consultEyebrow: string;
  consultTitle: string;
  consultDesc: string;
  consultFormTitle: string;
}

export interface ContactConfig {
  zaloPhone: string;
  zaloHref: string;
  email: string;
  youtubeChannelUrl: string;
  facebookUrl: string;
}

export interface HomepageConfig {
  careerStartYear: number;
  heroEyebrow: string;
  heroFullName: string;
  heroRole: string;
  heroBioSuffix: string;
  headings: HomepageHeadings;
  servicePillars: ServicePillar[];
  contact: ContactConfig;
  updatedAt?: string;
}

export interface MiniTestQuestion {
  q: LocalizedString;
  options: { vi: string[]; en: string[] };
  correctIndex: number;
  explanation: LocalizedString;
}

export interface ResourceLesson {
  id: string;
  title: LocalizedString;
  duration: string;
  summary: LocalizedString;
  content: LocalizedString;
  miniTest: MiniTestQuestion[];
  exercise: LocalizedString;
}

export interface ResourceCourse {
  id: string;
  photoSlot: string;
  badge: LocalizedString;
  meta: LocalizedString;
  title: LocalizedString;
  desc: LocalizedString;
  deliverable: LocalizedString;
  lessons: ResourceLesson[];
}

export type VideoCategoryCode = "CM1" | "CM2" | "CM3" | "CM4";

export interface VideoEpisode {
  id: string;
  slug: string;
  cm: VideoCategoryCode;
  cmLabel: LocalizedString;
  duration: string;
  date: string;
  thumbSlot: string;
  customCover?: string;
  coverAlt: LocalizedString;
  seoTitle: string;
  metaDescription: string;
  focusKeyword: string;
  youtubeUrl: string;
  youtubeEmbedId: string;
  title: LocalizedString;
  desc: LocalizedString;
  summaryHtml: LocalizedString;
  publishStatus?: ContentPublishStatus;
  scheduledAt?: string;
  sourceOrderCode?: string;
  revisionNote?: string;
  updatedByRole?: CmsRole;
  deleted?: boolean;
}

export type ArticlePillarCode = "CS" | "TN" | "HT";

export interface LegalArticle {
  id: string;
  slug: string;
  pillar: ArticlePillarCode;
  pillarLabel: LocalizedString;
  date: string;
  readTime: LocalizedString;
  photoSlot: string;
  customCover?: string;
  coverAlt: LocalizedString;
  seoTitle: string;
  metaDescription: string;
  focusKeyword: string;
  tags: string[];
  title: LocalizedString;
  excerpt: LocalizedString;
  body: LocalizedString;
  publishStatus?: ContentPublishStatus;
  scheduledAt?: string;
  sourceOrderCode?: string;
  revisionNote?: string;
  updatedByRole?: CmsRole;
  deleted?: boolean;
}

export interface VaultDefinition {
  key: "hs-code" | "china-export" | "specialized-inspection" | "risk-icd";
  branch: string;
  titleVi: string;
  descVi: string;
}

export interface KnowledgeItem {
  id: string;
  notebookBranch: string;
  topic: string;
  keywords: string;
  answer: string;
}

export type CompanyLinkCategory =
  | "BaoCaoKinhDoanh"
  | "KenhTruyenThong"
  | "CongCuNoiBo"
  | "TaiLieuChienLuoc";

export interface CompanyReportLink {
  id: string;
  title: string;
  category: CompanyLinkCategory;
  url: string;
  description: string;
  owner: string;
  pinned: boolean;
  updatedAt?: string;
}

export type LeadStatus = "new" | "contacted" | "done";

export interface LeadRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  topic: string;
  message: string;
  status: LeadStatus;
  source: string;
  createdAt: string;
}

export type ThuysTalkChannelId = "facebook" | "youtube" | "website" | "zalo";

export type Gate1Status =
  | "draft"
  | "pending_gate1"
  | "approved"
  | "revision_requested";

export type Gate2Status =
  | "not_ready"
  | "pending_gate2"
  | "approved"
  | "revision_requested";

export interface ThuysTalkChannelInfo {
  channelId: ThuysTalkChannelId;
  channelName: string;
  officialUrl: string;
  purpose: string;
}

export interface ChannelPermissionRow {
  channelId: ThuysTalkChannelId;
  channelName: string;
  officialUrl: string;
  primaryOwner: string;
  assistantScope: string;
  authMethod: string;
  securityNote: string;
  updatedAt?: string;
}

export interface ChannelKpiTarget {
  channelId: ThuysTalkChannelId;
  label: string;
  weeklyMin: number;
  weeklyMax: number | null;
  unit: string;
  measureSlaMinutes?: number;
  trackLeads?: boolean;
}

export interface ChannelHubItem {
  id: string;
  weekCode: string;
  channelId: ThuysTalkChannelId;
  title: string;
  format: string;
  pillarOrCm: string;
  sourceRef: string;
  contentPreview: string;
  scheduledPublishAt: string;
  gate1Status: Gate1Status;
  gate1Note: string;
  gate1ReviewedAt?: string;
  gate2Status: Gate2Status;
  gate2Note: string;
  gate2SubmittedAt?: string;
  gate2ReviewedAt?: string;
  publishedUrl?: string;
  publishedAt?: string;
  createdByRole: CmsRole;
  updatedAt: string;
}

export interface ChannelWeeklyKpiSummary {
  channelId: ThuysTalkChannelId;
  label: string;
  publishedCount: number;
  approvedCount: number;
  scheduledCount: number;
  weeklyMin: number;
  weeklyMax: number | null;
  unit: string;
  measureSlaMinutes?: number;
  trackLeads?: boolean;
  leadsCount?: number;
  metTarget: boolean;
}

export interface ChannelHubState {
  activeWeekCode: string;
  channels: ThuysTalkChannelInfo[];
  items: ChannelHubItem[];
  permissions: ChannelPermissionRow[];
  kpiTargets: ChannelKpiTarget[];
  weeklyKpis: ChannelWeeklyKpiSummary[];
  pendingApprovalCount: number;
}

export type LocalSourceAvailability =
  | "local"
  | "cloud_placeholder"
  | "missing"
  | "error";

export type LocalAiSourceKind =
  | "weekly_calendar"
  | "facebook_sheet"
  | "youtube_sheet"
  | "youtube_series_excel"
  | "production_order"
  | "pending_draft"
  | "daily_note"
  | "reports_excel"
  | "reports_markdown";

export interface LocalSourceStatus {
  key: string;
  label: string;
  availability: LocalSourceAvailability;
  itemCount: number;
  message?: string;
}

export interface LocalMediaFile {
  refId: string;
  folder: string;
  fileName: string;
  relativePath: string;
  sizeBytes: number;
  availability: "local" | "cloud_placeholder";
  matchedCode?: string;
}

export type LocalAiReviewStatus =
  | "unreviewed"
  | "approved"
  | "revision_requested";

export interface LocalAiItemSummary {
  id: string;
  source: LocalAiSourceKind;
  code: string;
  channel: ThuysTalkChannelId;
  repurposeTag?: string;
  weekCode?: string;
  scheduledDate?: string;
  title: string;
  pillarOrCm: string;
  seoKeywords: string[];
  hashtags: string[];
  excerpt: string;
  factCheckStatus?: string;
  sourceFileRef: string;
  linkedMediaFiles: LocalMediaFile[];
  reviewStatus: LocalAiReviewStatus;
  revisionNote?: string;
}

export interface LocalAiItem extends LocalAiItemSummary {
  fullContentMarkdown: string;
  firstComment?: string;
  visualBrief?: string;
}

export interface LocalBridgeScanResult {
  available: boolean;
  scannedAt: string;
  total: number;
  page: number;
  limit: number;
  sources: LocalSourceStatus[];
  items: LocalAiItemSummary[];
  mediaFiles: LocalMediaFile[];
}

export type PublishQueueWebsiteSyncStatus =
  | "not_synced"
  | "draft"
  | "scheduled"
  | "published";

export interface PublishQueueItem {
  id: string;
  sourceItemId: string;
  sourceCode: string;
  title: string;
  primaryChannel: ThuysTalkChannelId;
  targetChannels: ThuysTalkChannelId[];
  pillarOrCm: string;
  weekCode?: string;
  copyReadyPostText: string;
  hashtags: string[];
  firstComment: string;
  seoKeywords: string[];
  visualBrief: string;
  localMediaRef?: string;
  sourceFileRef?: string;
  websiteContentKind?: "article" | "video";
  websiteContentId?: string;
  websiteSlug?: string;
  websiteSyncStatus: PublishQueueWebsiteSyncStatus;
  scheduledAt?: string;
  publishedUrls: Partial<Record<ThuysTalkChannelId, string>>;
  approvedByUid: string;
  approvedAt: string;
  updatedAt: string;
}

export type InboxStatus =
  | "new"
  | "in_progress"
  | "waiting_customer"
  | "resolved";

export type InboxMessageDeliveryMode =
  | "website_lead"
  | "email_sent"
  | "zalo_bridge_sent"
  | "manual_logged"
  | "internal_note";

export interface InboxMessage {
  id: string;
  direction: "inbound" | "outbound" | "internal_note";
  senderName: string;
  senderRole?: CmsRole | "customer";
  text: string;
  createdAt: string;
  deliveryMode: InboxMessageDeliveryMode;
}

export interface OmnichannelThread {
  id: string;
  channel: ThuysTalkChannelId;
  externalThreadId?: string;
  customerName: string;
  customerContact: string;
  customerEmail?: string;
  subject: string;
  channelUrl: string;
  status: InboxStatus;
  assignee: CmsRole;
  lastInboundAt: string;
  firstRespondedAt?: string;
  lastOutboundAt?: string;
  slaTargetMinutes: number;
  linkedLeadId?: string;
  messages: InboxMessage[];
  updatedAt: string;
}

export interface ThreadSlaStatus {
  awaitingResponse: boolean;
  elapsedMinutes: number;
  remainingMinutes: number;
  isSlaBreached: boolean;
  isSlaWarning: boolean;
}

export interface OmnichannelThreadWithSla extends OmnichannelThread {
  sla: ThreadSlaStatus;
}

export interface ChannelResultSummary {
  channel: ThuysTalkChannelId;
  channelName: string;
  publishedCount: number;
  targetLabel: string;
  totalThreads: number;
  openThreads: number;
  slaCompliantRate: number;
  slaBreachedCount: number;
  avgResponseMinutes: number;
  leadsConverted: number;
}
