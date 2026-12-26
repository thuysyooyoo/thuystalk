import type {
  CompanyReportLink,
  HomepageConfig,
  KnowledgeItem,
  LegalArticle,
  ResourceCourse,
  ServicePillar,
  VaultDefinition,
  VideoCategoryCode,
  VideoEpisode,
} from "./types";

export const PROFILE_META = {
  careerStartYear: 2017,
  fullName: "Nguyễn Thị Ngọc Thúy",
  brandName: "ThuysTalk",
  zaloPhone: "0767.648.862",
  zaloHref: "https://zalo.me/84767648862",
  email: "tthuyn@erktransport.com",
  youtubeChannelUrl: "https://www.youtube.com/@thuystalk",
  facebookUrl: "https://www.facebook.com/Th.xuatnhapkhau",
};

export function computeExperienceYears(startYear = PROFILE_META.careerStartYear): number {
  const currentYear = new Date().getFullYear();
  return Math.max(9, currentYear - (Number(startYear) || PROFILE_META.careerStartYear));
}

export function getExperienceYears(): number {
  return computeExperienceYears(PROFILE_META.careerStartYear);
}

export const HERO_COPY = {
  eyebrow: "International Trade, End-to-End A–Z & Customs Advisor",
  fullName: "Nguyễn Thị Ngọc Thúy",
  role: "Bảo vệ dòng tiền doanh nghiệp bằng nghiệp vụ xuất nhập khẩu quốc tế, trọn gói A-Z và quy trình đối soát chuẩn hóa",
  bioSuffix:
    "năm trực tiếp xử lý đàm phán ngoại thương, phân loại mã HS, mở tờ khai và bảo vệ doanh nghiệp trong kiểm tra sau thông quan. Tra cứu miễn phí trên kho dữ liệu pháp lý và kiểm tra bộ chứng từ ngay bên dưới.",
};

export const HOME_HEADINGS = {
  expertiseEyebrow: "4 nhóm dịch vụ hỗ trợ",
  expertiseTitle: "Dịch vụ hỗ trợ doanh nghiệp",
  elearningEyebrow: "Tài liệu chuyên đề & Bộ Mini Test miễn phí",
  elearningTitle: "Tài liệu thực tế miễn phí",
  elearningDesc:
    "Chọn chuyên đề để xem hướng dẫn, tải biểu mẫu gốc và tự rà soát nhanh tình huống của doanh nghiệp.",
  videoEyebrow: "Kênh YouTube @thuystalk",
  videoTitle: "Video chia sẻ kinh nghiệm",
  videoDesc: "Giải thích quy định hải quan dễ hiểu từ tình huống thực tế.",
  articlesEyebrow: "Kho bài viết pháp lý chuyên sâu",
  articlesTitle: "Bài viết và tình huống",
  articlesDesc:
    "Phân tích toàn văn công văn hải quan, tình huống thực tế và hướng dẫn thực hành xuất nhập khẩu quốc tế trọn gói A–Z.",
  consultEyebrow: "Đồng hành & tư vấn chuyên sâu 1-1",
  consultTitle: "Kết nối tư vấn trực tiếp",
  consultDesc:
    "Trực tiếp rà soát mã HS, hồ sơ thông quan, tư vấn pháp luật xuất nhập khẩu – pháp luật kinh doanh – thuế hoặc chuẩn hóa quy trình đối soát chứng từ nội bộ.",
  consultFormTitle: "Gửi thông tin tư vấn",
};

export const SERVICE_PILLARS: ServicePillar[] = [
  {
    code: "01",
    tone: "jade",
    title: "Xuất Nhập Khẩu Quốc Tế, Trọn Gói A–Z",
    desc: "Quy trình đàm phán ngoại thương, mở tờ khai VNACCS, kiểm tra chuyên ngành và xử lý hàng chuyển cửa khẩu theo Quyết định 31/2026.",
    tag: "Kèm Checklist Hồ Sơ",
    consultTopic: "Xuất nhập khẩu quốc tế, trọn gói A–Z & Thông quan",
  },
  {
    code: "02",
    tone: "orange",
    title: "Phân Loại Mã HS & Thuế FTA",
    desc: "Áp mã chuẩn 6 quy tắc tổng quát GRI, rà soát C/O Form E và tối ưu giá vốn nhập khẩu đúng quy định.",
    tag: "Kèm Bảng Tra 6 Quy Tắc",
    consultTopic: "Tra cứu Mã HS Code, C/O & Tối ưu thuế quan FTA",
  },
  {
    code: "03",
    tone: "jade",
    title: "Tự Động Hóa & Kiểm Soát Chứng Từ",
    desc: "Tự động đối chiếu Invoice, Packing List, B/L và tra cứu nhanh văn bản pháp lý hải quan trong vài giây.",
    tag: "Kèm Workflow Mẫu",
    consultTopic: "Tự động hóa đối chiếu chứng từ & Quy trình XNK",
  },
  {
    code: "04",
    tone: "orange",
    title: "Tư Vấn Pháp Luật XNK & Pháp Luật Kinh Doanh – Thuế",
    desc: "Tư vấn pháp lý hợp đồng ngoại thương, quy định hải quan, pháp luật kinh doanh và nghĩa vụ thuế xuất nhập khẩu giúp doanh nghiệp vận hành an toàn.",
    tag: "Kèm Checklist Pháp Lý",
    consultTopic: "Tư vấn Pháp luật Xuất nhập khẩu & Pháp luật Kinh doanh – Thuế",
  },
];

export const CONSULT_TOPICS = [
  "Xuất nhập khẩu quốc tế, trọn gói A–Z & Thông quan",
  "Tra cứu Mã HS Code, C/O & Tối ưu thuế quan FTA",
  "Tư vấn Pháp luật Xuất nhập khẩu & Pháp luật Kinh doanh – Thuế",
  "Tự động hóa đối chiếu chứng từ & Quy trình XNK",
  "Thẩm định nhà cung cấp & Đàm phán hợp đồng ngoại thương",
];

export const DEFAULT_HOMEPAGE_CONFIG: HomepageConfig = {
  careerStartYear: PROFILE_META.careerStartYear,
  heroEyebrow: HERO_COPY.eyebrow,
  heroFullName: HERO_COPY.fullName,
  heroRole: HERO_COPY.role,
  heroBioSuffix: HERO_COPY.bioSuffix,
  headings: HOME_HEADINGS,
  servicePillars: SERVICE_PILLARS,
  contact: {
    zaloPhone: PROFILE_META.zaloPhone,
    zaloHref: PROFILE_META.zaloHref,
    email: PROFILE_META.email,
    youtubeChannelUrl: PROFILE_META.youtubeChannelUrl,
    facebookUrl: PROFILE_META.facebookUrl,
  },
};

export const DEFAULT_COMPANY_LINKS: CompanyReportLink[] = [
  {
    id: "link-erk-website",
    title: "Website Công ty Eureka Logistics (erktransport.com)",
    category: "KenhTruyenThong",
    url: "https://erktransport.com",
    description: "Trang thông tin chính thức dịch vụ vận chuyển và logistics của Eureka.",
    owner: "Ban Giám Đốc & Marketing",
    pinned: true,
  },
  {
    id: "link-yt-studio",
    title: "Kênh YouTube @thuystalk",
    category: "KenhTruyenThong",
    url: "https://www.youtube.com/@thuystalk",
    description: "Kênh video chia sẻ kinh nghiệm XNK, hải quan và câu chuyện thương mại quốc tế.",
    owner: "Nguyễn Thị Ngọc Thúy",
    pinned: true,
  },
  {
    id: "link-fb-thuy",
    title: "Facebook cá nhân Nguyễn Thị Ngọc Thúy",
    category: "KenhTruyenThong",
    url: "https://www.facebook.com/Th.xuatnhapkhau",
    description: "Kênh kết nối cộng đồng XNK và cập nhật tình huống thực tế hàng ngày.",
    owner: "Nguyễn Thị Ngọc Thúy",
    pinned: false,
  },
  {
    id: "link-zalo-tuvan",
    title: "Zalo Tư vấn Trực tiếp (0767.648.862)",
    category: "BaoCaoKinhDoanh",
    url: "https://zalo.me/84767648862",
    description: "Kênh tiếp nhận hồ sơ tư vấn 1-1 và phản hồi khách hàng doanh nghiệp.",
    owner: "Nguyễn Thị Ngọc Thúy",
    pinned: true,
  },
  {
    id: "link-firebase-console",
    title: "Firebase Console Dự án ThuysTalk",
    category: "CongCuNoiBo",
    url: "https://console.firebase.google.com/project/thuystalk",
    description: "Quản trị tài khoản xác thực, cơ sở dữ liệu Firestore và phân quyền hệ thống.",
    owner: "Kỹ thuật & Admin",
    pinned: false,
  },
];

export const VIDEO_CATEGORIES: Array<{ id: "all" | VideoCategoryCode; label: string }> = [
  { id: "all", label: "Tất cả video" },
  { id: "CM1", label: "CM1: Văn bản nóng" },
  { id: "CM2", label: "CM2: XNK easy" },
  { id: "CM3", label: "CM3: Câu chuyện thương mại quốc tế" },
  { id: "CM4", label: "CM4: Chuyện nghề" },
];

export const MEDIA_SLOT_PATHS: Record<string, string> = {
  heroPortrait: "/assets/images/hero-portrait-cutout.webp",
  aboutSpeaker: "/assets/images/about-speaker.webp",
  customsAward: "/assets/images/customs-conference.webp",
  consultHost: "/assets/images/portrait-lifestyle.webp",
};

// SEC-26: Note that internal Notebook UUIDs are resolved solely via server env vars, never exposed here
export const VAULT_DEFINITIONS: VaultDefinition[] = [
  {
    key: "hs-code",
    branch: "CHUYÊN ĐỀ A | PHÂN LOẠI MÃ HS",
    titleVi: "Hướng Dẫn Tra Mã HS Code Theo Sáu Quy Tắc",
    descVi: "Tra mã HS, 6 quy tắc GRI, biểu thuế XNK, chú giải chương và chính sách nhập khẩu Việt Nam.",
  },
  {
    key: "china-export",
    branch: "CHUYÊN ĐỀ B | CHÍNH SÁCH QUỐC TẾ",
    titleVi: "Hàng Hóa Kiểm Soát Chặt Khi Xuất Khẩu Ở Trung Quốc 2026",
    descVi: "Kiểm soát hàng lưỡng dụng, khoáng sản, pin, nam châm, hóa chất và giấy phép MOFCOM Trung Quốc.",
  },
  {
    key: "specialized-inspection",
    branch: "CHUYÊN ĐỀ C | KIỂM TRA CHUYÊN NGÀNH",
    titleVi: "Thủ Tục Hồ Sơ Kiểm Soát Hàng Hóa Theo Chuyên Ngành",
    descVi: "Kiểm tra chất lượng, hợp quy, an toàn thực phẩm, thiết bị y tế, hóa chất và giấy phép bộ ngành.",
  },
  {
    key: "risk-icd",
    branch: "CHUYÊN ĐỀ D | QUẢN TRỊ RỦI RO",
    titleVi: "Cẩm Nang Hỏi Đáp Hàng Rủi Ro & Thủ Tục Cửa Khẩu",
    descVi: "Danh mục hàng rủi ro cao, tham vấn giá hải quan, kiểm hóa thực tế và kiểm tra sau thông quan.",
  },
];

export const DEFAULT_KB_ITEMS: KnowledgeItem[] = [
  {
    id: "kb-hs-may-giat-8450",
    notebookBranch: "Kho Tri Thức Pháp Lý ThuysTalk | Chuyên đề Phân loại Mã HS & Biểu thuế",
    topic: "Tra cứu Mã HS Code Máy giặt (Nhóm 84.50), Thuế ACFTA và Kiểm tra chuyên ngành",
    keywords: "máy giặt giặt sấy 8450 8450.11 8450.12 8450.20",
    answer:
      "Phân nhóm HS Code máy giặt (Nhóm 84.50): 8450.11.10 (tự động <= 6kg), 8450.11.90 (tự động > 6kg đến 10kg), 8450.20.00 (> 10kg). Thuế suất ACFTA (C/O Form E) phổ biến 5% (lưu ý kiểm tra cột loại trừ). Bắt buộc chứng nhận hợp quy an toàn điện / EMC (QCVN 4 & QCVN 9) và dán nhãn năng lượng MEPS.",
  },
  {
    id: "kb-gri-6-rules",
    notebookBranch: "Kho Tri Thức Pháp Lý ThuysTalk | Chuyên đề Phân loại Mã HS & Biểu thuế",
    topic: "6 Quy tắc tổng quát giải thích Hệ thống Hài hòa (GRI 1–6)",
    keywords: "6 quy tắc gri gir phân loại mã hs chú giải chương",
    answer:
      "Áp dụng tuần tự Quy tắc 1 đến Quy tắc 6 theo Thông tư 31/2022/TT-BTC: QT1 căn cứ nội dung Nhóm 4 số & Chú giải Phần/Chương; QT2(a) hàng chưa hoàn chỉnh/tháo rời SKD-CKD; QT3 ưu tiên mô tả cụ thể nhất (3a) -> đặc tính cơ bản (3b) -> thứ tự sau cùng (3c); QT6 phân loại ở cấp Phân nhóm 6/8 số.",
  },
  {
    id: "kb-qd31-2026-icd",
    notebookBranch: "Kho Tri Thức Pháp Lý ThuysTalk | Chuyên đề Quản trị Rủi ro & Thủ tục Cửa khẩu",
    topic: "Quyết định 31/2026/QĐ-TTg về chuyển cửa khẩu ICD nội địa",
    keywords: "quyết định 31 31/2026 chuyển cửa khẩu icd ola cảng đích",
    answer:
      "Hàng thuộc danh mục QĐ 31/2026/QĐ-TTg phải làm thủ tục tại cửa khẩu nhập đầu tiên (cảng biển loại 1 / sân bay quốc tế), không được mở OLA kéo về ICD trừ 3 ngoại lệ: Gia công/SXXK, Doanh nghiệp ưu tiên AEO, hoặc dự án đầu tư ưu đãi tạo tài sản cố định.",
  },
  {
    id: "kb-cv23913-dncx-chemical",
    notebookBranch: "Kho Tri Thức Pháp Lý ThuysTalk | Chuyên đề Kiểm tra Chuyên ngành",
    topic: "Công văn 23913/CHQ-GSQL về giấy phép nhập khẩu hóa chất DNCX",
    keywords: "23913 hóa chất tiền chất dncx msds",
    answer:
      "Công văn 23913/CHQ-GSQL cho phép DNCX nộp Bản cam kết sử dụng hóa chất đúng mục đích sản xuất nội bộ (không chuyển nhượng thương mại) kèm MSDS để thông quan nhanh, chuyển trọng tâm sang hậu kiểm kho bồn chứa và định mức tại nhà xưởng.",
  },
];

export const SEED_COURSES: ResourceCourse[] = [
  {
    id: "course-xnk-chinh-ngach",
    photoSlot: "aboutSpeaker",
    badge: { vi: "MIỄN PHÍ | KÈM BIỂU MẪU", en: "FREE | WITH TEMPLATES" },
    meta: { vi: "Tài liệu chuyên đề | Bộ Mini Test 3 câu | Thực hành", en: "Specialized Materials | 3-Question Mini Test" },
    title: {
      vi: "Lộ Trình Xuất Nhập Khẩu Quốc Tế Trọn Gói A–Z & Phòng Vệ Rủi Ro Tại Cửa Khẩu",
      en: "End-to-End A–Z International Trade Roadmap & Port Clearance Risk Defense",
    },
    desc: {
      vi: "Làm chủ quy trình kiểm tra bộ chứng từ (Invoice, Packing List, B/L), quy định chuyển cửa khẩu ICD theo Quyết định 31/2026/QĐ-TTg và vận hành lệnh giao hàng điện tử eDO.",
      en: "Master shipping document verification (Invoice, Packing List, B/L) and Decision 31/2026/QD-TTg rules.",
    },
    deliverable: {
      vi: "Tài liệu đính kèm: Checklist 6 bước rà soát bộ chứng từ + Bảng tra mặt hàng bắt buộc thông quan tại cửa khẩu (QĐ 31/2026).",
      en: "Attached Resource Kit: 6-Step Document Verification Checklist + Port-Mandatory Lookup Table.",
    },
    lessons: [
      {
        id: "c1-l1",
        title: {
          vi: "Tài liệu 1: 4 Điểm tử huyệt khi đối chiếu Hợp đồng, Invoice, Packing List và Vận đơn (B/L)",
          en: "Resource 1: 4 Critical Checkpoints Across Contract, Invoice, Packing List & B/L",
        },
        duration: "09:30",
        summary: {
          vi: "Hướng dẫn cách kiểm tra chéo tên hàng, điều kiện Incoterms 2020 (FOB, CIF, EXW), trọng lượng Gross/Net Weight và nhãn gốc.",
          en: "Cross-check goods description, Incoterms 2020, weights, and labeling before vessel departure.",
        },
        content: {
          vi: `<p><strong>1. Nguyên tắc Truyền tờ khai chuẩn ngay từ nháp:</strong> 80% các vụ phát sinh phí lưu bãi (Storage) và lưu cont (Demurrage) tại cảng Cát Lái hay Hải Phòng xuất phát từ sự bất nhất giữa 3 chứng từ: Commercial Invoice, Packing List và Bill of Lading (B/L).</p>
               <ul>
                 <li><strong>Điểm kiểm tra số 1 (Incoterms &amp; Cước phí):</strong> Nếu mua giá EXW hoặc FOB, bắt buộc kiểm tra khoản phụ phí Local Charges và cước quốc tế để khai trị giá tính thuế chuẩn xác.</li>
                 <li><strong>Điểm kiểm tra số 2 (Cảng đích trên B/L theo Quyết định 31/2026/QĐ-TTg):</strong> Không ghi ICD nội địa vào ô <em>Port of Discharge / Place of Delivery</em> nếu mã HS thuộc danh mục bắt buộc thông quan tại cửa khẩu nhập đầu tiên.</li>
                 <li><strong>Điểm kiểm tra số 3 (Nhãn gốc hàng hóa):</strong> Đảm bảo tên nhà sản xuất và xuất xứ trên kiện hàng thực tế khớp 100% với C/O và tờ khai.</li>
               </ul>`,
          en: `<p>Over 80% of port storage and demurrage penalties stem from discrepancies across Invoice, Packing List, and B/L.</p>`,
        },
        miniTest: [
          {
            q: {
              vi: "Câu 1: Theo Quyết định 31/2026/QĐ-TTg, nếu hàng hóa thuộc Danh mục bắt buộc làm thủ tục tại cửa khẩu nhập nhưng B/L ghi đích đến là ICD nội địa (không thuộc ngoại lệ DNCX/SXXK/AEO), điều gì xảy ra?",
              en: "Q1: Under Decision 31/2026/QD-TTg, what happens if restricted cargo B/L names an inland ICD?",
            },
            options: {
              vi: [
                "A. Vẫn kéo cont về ICD bình thường và nộp phạt nhẹ.",
                "B. Hệ thống VNACCS chặn tờ khai vận chuyển OLA về ICD; chủ hàng phải chỉnh manifest/B/L và mở tờ khai tại cảng biển cửa khẩu.",
                "C. Hải quan tự động miễn kiểm tra thực tế hàng hóa.",
              ],
              en: [
                "A. Container moves to ICD normally.",
                "B. VNACCS blocks OLA transit; the importer must amend the B/L and clear at the seaport.",
                "C. Physical inspection is waived.",
              ],
            },
            correctIndex: 1,
            explanation: {
              vi: "Chính xác! Hệ thống VNACCS chặn tờ khai vận chuyển độc lập OLA; doanh nghiệp phải chỉnh manifest/B/L và làm thủ tục ngay tại cảng biển đầu tiên.",
              en: "Correct! VNACCS blocks OLA transit and requires seaport clearance.",
            },
          },
          {
            q: {
              vi: "Câu 2: Khi nhập khẩu theo điều kiện FOB (Incoterms 2020), khoản chi phí nào bắt buộc cộng vào trị giá tính thuế hải quan?",
              en: "Q2: Under FOB (Incoterms 2020), which cost must be added to customs dutiable value?",
            },
            options: {
              vi: [
                "A. Phí vận chuyển nội địa từ cảng về kho người mua sau thông quan.",
                "B. Cước vận tải quốc tế (Ocean Freight) và phí bảo hiểm quốc tế (nếu có) đến cửa khẩu nhập đầu tiên.",
                "C. Phí lưu kho bãi phát sinh do làm thủ tục chậm.",
              ],
              en: [
                "A. Domestic trucking after clearance.",
                "B. International freight and insurance up to first port of entry.",
                "C. Port demurrage.",
              ],
            },
            correctIndex: 1,
            explanation: {
              vi: "Đúng! Trị giá hải quan hàng nhập khẩu tính đến cửa khẩu nhập đầu tiên (CIF/CIP), nên giá FOB phải cộng thêm cước quốc tế.",
              en: "Correct! Import customs valuation runs up to the first port of entry.",
            },
          },
        ],
        exercise: {
          vi: "Rà soát thực tế: Đối chiếu 3 trường trên bộ chứng từ gần nhất của doanh nghiệp bạn — Mã HS 8 số với Phụ lục QĐ 31/2026, Port of Discharge/Place of Delivery trên B/L, và tên nhà sản xuất trên C/O.",
          en: "Practical Check: Verify 8-digit HS code, B/L Place of Delivery, and manufacturer name on C/O.",
        },
      },
    ],
  },
  {
    id: "course-dncx-bcqt-hscode",
    photoSlot: "customsAward",
    badge: { vi: "CHUYÊN SÂU · PHÁP LÝ HẢI QUAN", en: "ADVANCED · CUSTOMS COMPLIANCE" },
    meta: { vi: "Tài liệu chuyên đề · Bộ Mini Test 2 câu · Thực hành", en: "Specialized Materials · 2-Question Mini Test" },
    title: {
      vi: "Áp Mã HS Chuẩn 6 Quy Tắc & Công Thức Tam Giác Vàng Báo Cáo Quyết Toán DNCX",
      en: "6-Rule HS Classification & Golden Triangle EPE Final Settlement (Form 15)",
    },
    desc: {
      vi: "Giải quyết triệt để bài toán lệch số liệu giữa Kho – Kế toán – XNK khi lập Báo cáo quyết toán Mẫu 15/BCQT-NVL và cập nhật Công văn 23913/CHQ-GSQL về hóa chất DNCX.",
      en: "Eliminate inventory discrepancies across Warehouse, Accounting, and Customs when filing Form 15/BCQT-NVL.",
    },
    deliverable: {
      vi: "Tài liệu đính kèm: File Excel đối soát Tam Giác Vàng Kho - Kế toán - XNK + Mẫu Bản cam kết hóa chất nội bộ DNCX.",
      en: "Attached Kit: Golden Triangle Reconciliation Excel Template + EPE Chemical Commitment Template.",
    },
    lessons: [
      {
        id: "c2-l1",
        title: {
          vi: "Tài liệu 1: Khử Tam Giác Quỷ lệch số liệu Kho – Kế toán – XNK trước kỳ Kiểm tra sau thông quan",
          en: "Resource 1: Eliminating Warehouse–Accounting–Customs Discrepancies Before PCA",
        },
        duration: "14:20",
        summary: {
          vi: "Phân tích 3 nguyên nhân cốt lõi khiến kho thực tế lệch hàng chục tấn nguyên liệu và quy trình đối soát 3 bên theo quý.",
          en: "Root causes of raw-material inventory drift and quarterly 3-way reconciliation SOP.",
        },
        content: {
          vi: `<p>Tại sao 10 doanh nghiệp gia công / DNCX thì có tới 8 doanh nghiệp lệch số liệu khi lập Báo cáo quyết toán Mẫu 15/BCQT-NVL?</p>
               <ul>
                 <li><strong>Đứt gãy Đơn vị tính (UOM):</strong> Hải quan khai theo kg/mét vuông, nhưng Kho xuất theo cuộn/thùng/chiếc.</li>
                 <li><strong>Bỏ quên phế liệu &amp; hao hụt kỹ thuật:</strong> Hàng hỏng bỏ đi không lập phiếu xuất hủy khiến tồn kho sổ sách vẫn treo cao.</li>
                 <li><strong>Giải pháp Tam Giác Vàng:</strong> Đối soát 3 bên (Kho – Kế toán – XNK) hàng quý kèm bảng quy đổi đơn vị tính khóa cứng.</li>
               </ul>`,
          en: `<p>Quarterly 3-way reconciliation across Warehouse, Accounting, and Customs protects your Form 15 settlement.</p>`,
        },
        miniTest: [
          {
            q: {
              vi: "Câu 1: Thời hạn chậm nhất phải nộp Báo cáo quyết toán Mẫu 15/BCQT-NVL đối với doanh nghiệp gia công, SXXK và DNCX là khi nào?",
              en: "Q1: What is the deadline to submit Form 15/BCQT-NVL?",
            },
            options: {
              vi: [
                "A. Ngày thứ 30 kể từ ngày kết thúc năm tài chính.",
                "B. Ngày thứ 90 kể từ ngày kết thúc năm tài chính.",
                "C. 5 năm một lần.",
              ],
              en: ["A. Within 30 days.", "B. Within 90 days.", "C. Every 5 years."],
            },
            correctIndex: 1,
            explanation: {
              vi: "Chính xác! Thời hạn nộp Báo cáo quyết toán là trong vòng 90 ngày kể từ ngày kết thúc năm tài chính.",
              en: "Correct! Within 90 days after fiscal year-end.",
            },
          },
        ],
        exercise: {
          vi: "Chọn 3 mã nguyên vật liệu giá trị cao nhất để đặt tồn Kho, TK 152 Kế toán và tờ khai XNK cạnh nhau kiểm tra sai lệch đơn vị tính.",
          en: "Compare physical stock, GL Account 152, and VNACCS balances for your top 3 raw material SKUs.",
        },
      },
    ],
  },
  {
    id: "course-ai-agent-xnk",
    photoSlot: "consultHost",
    badge: { vi: "TỰ ĐỘNG HÓA | QUY TRÌNH XNK", en: "AUTOMATION | TRADE OPS" },
    meta: { vi: "Tài liệu chuyên đề | Bộ Mini Test | Kèm Workflow", en: "Specialized Materials | Mini Test" },
    title: {
      vi: "Tự Động Hóa Quy Trình Rà Soát Chứng Từ Xuất Nhập Khẩu",
      en: "Automated Trade Document Verification & Workflow QC",
    },
    desc: {
      vi: "Cách thiết lập quy trình đối chiếu tự động sai số giữa Invoice, Packing List, B/L và tra cứu nhanh quy định hải quan giúp tiết kiệm 70% thời gian lặp lại.",
      en: "Cross-check Invoice, Packing List, and B/L fields automatically and save 70% verification time.",
    },
    deliverable: {
      vi: "Tài liệu đính kèm: Bộ tiêu chí chuẩn rà soát bộ chứng từ XNK + Sơ đồ quy trình đối soát tự động.",
      en: "Attached Kit: Trade Document QC Checklist + Verification Blueprint.",
    },
    lessons: [
      {
        id: "c3-l1",
        title: {
          vi: "Tài liệu 1: Thiết kế quy trình đối chiếu tự động B/L – Invoice – Packing List",
          en: "Resource 1: Automated Document QC Flow for B/L – Invoice – Packing List",
        },
        duration: "11:15",
        summary: {
          vi: "Quy trình đối soát 10 trường dữ liệu trọng yếu giúp phát hiện lệch số cont, số seal, mã HS và trọng lượng trước giờ cắt máng.",
          en: "10-field reconciliation flow flagging container, seal, HS code, and weight discrepancies before cutoff.",
        },
        content: {
          vi: `<p>Quy trình rà soát chứng từ chuẩn hóa 3 bước giúp giảm 70% sai sót thủ công:</p>
               <ul>
                 <li><strong>Bước 1:</strong> Chuẩn hóa dữ liệu đầu vào từ B/L, Invoice, Packing List.</li>
                 <li><strong>Bước 2:</strong> So khớp 10 trường bắt buộc: Shipper, Consignee, POL, POD, Container/Seal, Kiện, Gross/Net Weight, Mã HS, Trị giá.</li>
                 <li><strong>Bước 3:</strong> Cảnh báo điểm lệch để chỉnh sửa ngay trước giờ đóng manifest.</li>
               </ul>`,
          en: `<p>3-step automated QC flow across 10 mandatory shipping fields.</p>`,
        },
        miniTest: [
          {
            q: {
              vi: "Câu 1: Mục tiêu quan trọng nhất khi tự động hóa rà soát chứng từ xuất nhập khẩu là gì?",
              en: "Q1: Primary goal of automated shipping document verification?",
            },
            options: {
              vi: [
                "A. Thay thế hoàn toàn chữ ký số doanh nghiệp trên VNACCS.",
                "B. Phát hiện sớm sai lệch giữa B/L, Invoice, Packing List trước giờ cắt máng để chỉnh sửa kịp thời.",
                "C. Tự đổi mã HS sang 0%.",
              ],
              en: [
                "A. Replace legal corporate digital signatures.",
                "B. Catch discrepancies across documents before manifest cutoff.",
                "C. Arbitrarily change HS duties.",
              ],
            },
            correctIndex: 1,
            explanation: {
              vi: "Chính xác! Rà soát sớm trước giờ cắt máng giúp doanh nghiệp tránh phí chỉnh manifest và lưu cont/lưu bãi.",
              en: "Correct! Early verification prevents manifest amendment and demurrage fees.",
            },
          },
        ],
        exercise: {
          vi: "Liệt kê 10 trường dữ liệu bắt buộc khớp 100% giữa Commercial Invoice, Packing List và Bill of Lading trong quy trình của doanh nghiệp bạn.",
          en: "List the 10 mandatory fields that must match 100% across Invoice, Packing List, and B/L.",
        },
      },
    ],
  },
];

export const SEED_VIDEOS: VideoEpisode[] = [
  {
    id: "vid-cm3-lich-su-duong-sat",
    slug: "lich-su-duong-sat-the-gioi",
    cm: "CM3",
    cmLabel: { vi: "CM3: Câu chuyện thương mại quốc tế", en: "CM3: International Trade Stories" },
    duration: "10:15",
    date: "11/2026",
    thumbSlot: "aboutSpeaker",
    coverAlt: { vi: "Lịch sử đường sắt thế giới và vận tải liên vận quốc tế", en: "World railway history" },
    seoTitle: "Lịch Sử Đường Sắt Thế Giới & Vận Tải Liên Vận Quốc Tế | ThuysTalk",
    metaDescription:
      "Khám phá lịch sử đường sắt thế giới, khổ ray tiêu chuẩn 1.435 mm và bài học tối ưu vận tải đa phương thức liên vận quốc tế Á – Âu cùng Nguyễn Thị Ngọc Thúy.",
    focusKeyword: "lịch sử đường sắt thế giới",
    youtubeUrl: "https://www.youtube.com/watch?v=89D3QY2Cjs8",
    youtubeEmbedId: "89D3QY2Cjs8",
    title: {
      vi: "Lịch Sử Đường Sắt Thế Giới — Huyết Mạch Giao Thương Xuyên Lục Địa (ThuyTalk)",
      en: "World Railway History — The Transcontinental Artery of Global Trade (ThuyTalk)",
    },
    desc: {
      vi: "Khám phá hành trình lịch sử đường sắt thế giới từ những đầu máy hơi nước đầu tiên đến tuyến vận tải đường sắt liên vận quốc tế kết nối chuỗi cung ứng Á – Âu.",
      en: "Explore the history of world railways from early steam locomotives to modern transcontinental freight corridors.",
    },
    summaryHtml: {
      vi: `<h2>1. Sự ra đời của Đường sắt và Cuộc cách mạng Logistics trên bộ</h2>
           <p>Trước khi có đường sắt, việc vận chuyển hàng hóa nặng sâu trong lục địa tốn kém gấp nhiều lần đường biển. Sự xuất hiện của đầu máy hơi nước và hệ thống khổ đường ray tiêu chuẩn (1.435 mm) đã mở ra kỷ nguyên vận tải khối lượng lớn xuyên lục địa với chi phí và thời gian định trước chính xác.</p>
           <h2>2. Đúc kết kinh nghiệm cho Vận tải Đa phương thức &amp; Liên vận Quốc tế hiện đại</h2>
           <p>Ngày nay, kết hợp vận tải đường sắt liên vận quốc tế với đường biển và đường bộ giúp doanh nghiệp xuất nhập khẩu tối ưu thời gian giao hàng và giảm thiểu rủi ro đứt gãy chuỗi cung ứng.</p>`,
      en: `<h2>1. Birth of Railways</h2><p>Standardizing 1,435 mm gauges unlocked transcontinental freight logistics.</p>`,
    },
  },
  {
    id: "vid-cm4-scam-ep1",
    slug: "bay-nha-may-ao-container-gach-vun-lc",
    cm: "CM4",
    cmLabel: { vi: "CM4: Chuyện nghề", en: "CM4: Trade Career Stories" },
    duration: "09:45",
    date: "11/2026",
    thumbSlot: "aboutSpeaker",
    coverAlt: { vi: "Cảnh báo bẫy nhà máy ảo và rủi ro thanh toán L/C", en: "Fake factory L/C trap warning" },
    seoTitle: "Cẩn Trọng Bẫy Nhà Máy Ảo & Rủi Ro Thanh Toán L/C Theo UCP 600 | ThuysTalk",
    metaDescription:
      "Phân tích tình huống thực tế doanh nghiệp chuyển 3,5 tỷ đồng mở cont gạch vụn tại Cát Lái, lỗ hổng L/C At Sight UCP 600 và 4 nguyên tắc giám định bảo vệ dòng tiền.",
    focusKeyword: "rủi ro thanh toán L/C xuất nhập khẩu",
    youtubeUrl: "https://www.youtube.com/@thuystalk",
    youtubeEmbedId: "",
    title: {
      vi: "[Tập 1] Người Bán Nước Ngoài Lừa: Vở Kịch Nhà Máy Ảo, Cú Sốc Container Gạch Vụn Cát Lái & Bẫy Thanh Toán L/C",
      en: "[Ep 1] Foreign Supplier Scams: Fake Factory Tours & L/C Traps",
    },
    desc: {
      vi: "Bóc tách vụ án có thật: Chủ xưởng chuyển 3,5 tỷ đồng nhập hạt nhựa nhưng mở cont tại Cát Lái chỉ thấy gạch vụn, cùng lỗ hổng chết người khi quá tin vào L/C At Sight theo UCP 600.",
      en: "Dissecting a real case and the UCP 600 Article 5 documentary-only reality.",
    },
    summaryHtml: {
      vi: `<h2>1. Mở đầu: Cú sốc mở container tại cảng Cát Lái</h2>
           <p>Trong hoạt động mua bán quốc tế, chỉ một cái tặc lưỡi ham lô hàng giá rẻ hơn thị trường 15%, một anh chủ xưởng ở Bình Dương đã chuyển đi hơn 3,5 tỷ đồng. Đến ngày ra cảng Cát Lái mở container kiểm hóa thì phía ngoài xếp đúng 2 hàng bao hạt nhựa mẫu, còn bên trong toàn bộ là đất cát và gạch vỡ công trình.</p>
           <h2>2. Tại sao kiểm tra Video nhà máy và mở L/C ngân hàng vẫn sập bẫy?</h2>
           <ul>
             <li><strong>Chiêu trò thuê bối cảnh nhà máy:</strong> Kẻ gian quay video call ngay trong một nhà máy thật nhưng ký hợp đồng bằng pháp nhân công ty ma ở thiên đường thuế.</li>
             <li><strong>Ngộ nhận về L/C At Sight (Điều 5 UCP 600):</strong> Ngân hàng chỉ kiểm tra bề mặt bộ chứng từ (On their face), không kiểm tra hàng vật lý trong container.</li>
           </ul>
           <h2>3. Bốn nguyên tắc bảo vệ dòng tiền</h2>
           <p>Luôn yêu cầu giám định độc lập (SGS / Bureau Veritas / Intertek) giám sát <strong>ngay lúc đóng hàng vào container và kẹp chì (Loading Supervision)</strong> và xác minh chéo pháp nhân nhà cung cấp.</p>`,
      en: `<h2>1. Cat Lai Container Case</h2><p>Always require third-party Loading Supervision alongside L/C terms.</p>`,
    },
  },
  {
    id: "vid-cm1-dpp-eu",
    slug: "ho-chieu-san-pham-so-dpp-eu-2026",
    cm: "CM1",
    cmLabel: { vi: "CM1: Văn bản nóng", en: "CM1: Hot Regulations" },
    duration: "05:30",
    date: "11/2026",
    thumbSlot: "customsAward",
    coverAlt: { vi: "Hộ chiếu sản phẩm số EU DPP Registry lộ trình 2026-2029", en: "EU DPP roadmap" },
    seoTitle: "Hộ Chiếu Sản Phẩm Số (EU DPP) & Lộ Trình Kiểm Soát Xuất Khẩu 2026–2029",
    metaDescription:
      "Giải mã cơ chế EU DPP Registry theo Quy định EU 2024/1781, các ngành hàng bắt buộc và bước chuẩn bị dữ liệu cho doanh nghiệp xuất khẩu Việt Nam.",
    focusKeyword: "hộ chiếu sản phẩm số DPP EU",
    youtubeUrl: "https://www.youtube.com/@thuystalk",
    youtubeEmbedId: "",
    title: {
      vi: "Hàng Xuất Khẩu Vào EU Sẽ Bị Kiểm Soát Thế Nào? Hộ Chiếu Sản Phẩm Số (DPP) & Lộ Trình 2026–2029",
      en: "Exporting to the EU: Digital Product Passport (DPP) Registry Roadmap",
    },
    desc: {
      vi: "Giải mã cơ chế EU DPP Registry, lộ trình bắt buộc với pin, sắt thép, dệt may, nội thất và các bước chuẩn bị dữ liệu cho nhà xuất khẩu Việt Nam.",
      en: "Decoding the EU DPP Registry compliance roadmap for Vietnamese exporters.",
    },
    summaryHtml: {
      vi: `<h2>1. DPP thực chất là gì?</h2>
           <p>DPP (Digital Product Passport) là hồ sơ dữ liệu số có cấu trúc gắn với sản phẩm/lô hàng được đăng ký định danh trên <strong>EU DPP Registry</strong> (vận hành từ 20/07/2026 theo Quy định EU 2024/1781).</p>
           <h2>2. Doanh nghiệp Việt Nam cần chuẩn bị gì?</h2>
           <ul>
             <li>Xác định đúng mã HS và nhóm sản phẩm chịu quy định (Pin công nghiệp, Sắt thép, Dệt may, Nội thất theo lộ trình 2026–2029).</li>
             <li>Chuẩn hóa BOM, chứng nhận vật liệu, hóa đơn nguồn gốc và đưa điều khoản cung cấp dữ liệu vào hợp đồng mua nguyên liệu.</li>
           </ul>`,
      en: `<h2>1. EU DPP</h2><p>Structured compliance passport registered in the EU DPP Registry.</p>`,
    },
  },
  {
    id: "vid-cm2-qd31-icd",
    slug: "video-quyet-dinh-31-2026-chuyen-cua-khau-icd",
    cm: "CM2",
    cmLabel: { vi: "CM2: XNK easy", en: "CM2: Easy Import-Export" },
    duration: "07:20",
    date: "11/2026",
    thumbSlot: "heroPortrait",
    coverAlt: { vi: "Giải thích Quyết định 31/2026/QĐ-TTg chuyển cửa khẩu ICD", en: "Decision 31/2026 breakdown" },
    seoTitle: "Quyết Định 31/2026/QĐ-TTg: Hàng Nào Bị Cấm Chuyển Cửa Khẩu Về ICD? | ThuysTalk",
    metaDescription:
      "Tóm tắt dễ hiểu Quyết định 31/2026/QĐ-TTg thay thế Quyết định 23/2019 về danh mục hàng phải làm thủ tục tại cửa khẩu nhập và 3 trường hợp ngoại lệ về ICD.",
    focusKeyword: "Quyết định 31/2026 chuyển cửa khẩu ICD",
    youtubeUrl: "https://www.youtube.com/@thuystalk",
    youtubeEmbedId: "",
    title: {
      vi: "Quyết Định 31/2026/QĐ-TTg: Hàng Nào Bị Cấm Cửa Chuyển Cửa Khẩu Về ICD Nội Địa?",
      en: "Decision 31/2026/QD-TTg Explained: Inland ICD Transfer Rules",
    },
    desc: {
      vi: "Phân tích dễ hiểu sự thay đổi từ Quyết định 23/2019 sang Quyết định 31/2026 và 3 trường hợp ngoại lệ (Gia công/SXXK, Doanh nghiệp ưu tiên AEO, Dự án ưu đãi đầu tư).",
      en: "Plain-language breakdown of Decision 31/2026 and its 3 legal exemptions.",
    },
    summaryHtml: {
      vi: `<h2>1. Điểm thay đổi lớn từ Quyết định 31/2026/QĐ-TTg</h2>
           <p>Nhiều chủ hàng có thói quen yêu cầu Shipper ghi Cảng đích trên B/L là ICD nội địa để kéo hàng về gần kho mới mở tờ khai. Với Quyết định 31/2026/QĐ-TTg, nếu mã HS thuộc danh mục kiểm soát tại cửa khẩu đầu tiên mà không thuộc 3 nhóm ngoại lệ (SXXK/Gia công, AEO, Dự án đầu tư ưu đãi), tờ khai vận chuyển OLA sẽ bị chặn ngay lập tức.</p>`,
      en: `<h2>1. Core Changes</h2><p>Restricted HS codes must clear at the first seaport of entry unless exempted.</p>`,
    },
  },
  {
    id: "vid-cm3-container-1956",
    slug: "ky-su-container-1956-malcolm-mclean",
    cm: "CM3",
    cmLabel: { vi: "CM3: Câu chuyện thương mại quốc tế", en: "CM3: International Trade Stories" },
    duration: "08:15",
    date: "10/2026",
    thumbSlot: "consultHost",
    coverAlt: { vi: "Câu chuyện container 1956 của Malcolm McLean", en: "1956 SS Ideal X container history" },
    seoTitle: "Ký Sự Container 1956: Cuộc Cách Mạng Giảm 90% Chi Phí Vận Tải | ThuysTalk",
    metaDescription:
      "Câu chuyện lịch sử thương mại về chuyến tàu Ideal X năm 1956 của Malcolm McLean đã chuẩn hóa container và giảm chi phí bốc dỡ từ 5,86 USD xuống 0,16 USD/tấn.",
    focusKeyword: "ký sự container 1956 Malcolm McLean",
    youtubeUrl: "https://www.youtube.com/@thuystalk",
    youtubeEmbedId: "",
    title: {
      vi: "Ký Sự Container 1956: Chiếc Thùng Sắt Của Malcolm McLean Đã Cắt Giảm 90% Chi Phí Vận Tải Toàn Cầu Thế Nào?",
      en: "The 1956 Container Chronicle: How Malcolm McLean Slashed Global Shipping Costs by 90%",
    },
    desc: {
      vi: "Câu chuyện lịch sử thương mại đầy cảm hứng về chuyến tàu Ideal X năm 1956 — từ mức phí bốc dỡ 5,86 USD/tấn xuống chỉ còn 0,16 USD/tấn (giảm 36 lần).",
      en: "The trade history of SS Ideal X in 1956—slashing stevedoring costs 36-fold.",
    },
    summaryHtml: {
      vi: `<h2>1. Cuộc cách mạng từ chuyến tàu Ideal X năm 1956</h2>
           <p>Trước ngày 26/04/1956, bốc dỡ một con tàu hàng rời tại cảng mất cả tuần lễ với chi phí 5,86 USD/tấn. Xuất phát từ góc nhìn của một tài xế xe tải phải ngồi chờ cả ngày ở bến cảng, Malcolm McLean đã tạo ra chuẩn hóa container liên vận, đưa chi phí bốc dỡ xuống 0,16 USD/tấn — giảm 36 lần và mở ra kỷ nguyên toàn cầu hóa.</p>`,
      en: `<h2>1. Ideal X 1956</h2><p>Containerization reduced port handling cost from $5.86/ton to $0.16/ton.</p>`,
    },
  },
];

export const SEED_ARTICLES: LegalArticle[] = [
  {
    id: "art-qd31-2026-icd",
    slug: "quyet-dinh-31-2026-icd",
    pillar: "TN",
    pillarLabel: { vi: "Tin Ngành | Cửa Khẩu", en: "Regulatory News | Ports" },
    date: "11/11/2026",
    readTime: { vi: "6 phút đọc", en: "6 min read" },
    photoSlot: "customsAward",
    coverAlt: { vi: "Quyết định 31/2026/QĐ-TTg chuyển cửa khẩu ICD", en: "Decision 31/2026 ICD rules" },
    seoTitle: "Quyết Định 31/2026/QĐ-TTg: Hàng Nào Cấm Chuyển Cửa Khẩu Về ICD Nội Địa?",
    metaDescription:
      "Phân tích chi tiết Quyết định 31/2026/QĐ-TTg thay thế QĐ 23/2019: danh mục hàng bắt buộc thông quan tại cảng biển, 3 ngoại lệ về ICD và 4 nguyên tắc tránh kẹt cont.",
    focusKeyword: "Quyết định 31/2026 chuyển cửa khẩu ICD",
    tags: ["Quyết định 31/2026/QĐ-TTg", "Chuyển cửa khẩu ICD", "Thủ tục hải quan", "Vận đơn B/L"],
    title: {
      vi: "Quyết định 31/2026/QĐ-TTg thay thế Quyết định 23/2019: Hàng nào bị cấm cửa chuyển cửa khẩu về ICD nội địa?",
      en: "Decision 31/2026/QD-TTg Replaces Decision 23/2019: Inland ICD Restrictions",
    },
    excerpt: {
      vi: "Thói quen ghi tên ICD nội địa trên vận đơn (B/L) có thể khiến lô hàng bị chặn tờ khai vận chuyển OLA và phơi bãi cảng biển 5–7 ngày. Xem ngay 4 nguyên tắc phòng vệ.",
      en: "Listing an inland ICD on restricted cargo B/Ls triggers VNACCS OLA blocks.",
    },
    body: {
      vi: `<p>Trong giới làm xuất nhập khẩu, rất nhiều chủ hàng có thói quen khi đặt booking tàu luôn yêu cầu Shipper điền Cảng đích (<em>Port of Discharge / Place of Delivery</em>) là các Cảng cạn ICD nội địa gần nhà máy để kéo container về gần kho mới làm thủ tục hải quan.</p>
           <p>Thế nhưng, nếu doanh nghiệp không cập nhật ngay <strong>Quyết định số 31/2026/QĐ-TTg</strong> của Thủ tướng Chính phủ (thay thế Quyết định 23/2019/QĐ-TTg), thói quen này rất dễ biến thành một chiếc bẫy chi phí đắt đỏ.</p>
           <h2>1. Chuyện gì xảy ra khi ghi sai cảng đích trên B/L?</h2>
           <ul>
             <li>Hệ thống hải quan điện tử VNACCS/VCIS sẽ <strong>tự động chặn</strong>, không chấp nhận tờ khai vận chuyển độc lập OLA để kéo hàng về ICD nội địa.</li>
             <li>Hãng tàu không thể cấp lệnh giao hàng chuyển cảng vì manifest đã truyền về ICD bị nghẽn.</li>
             <li>Chủ hàng buộc phải xin điều chỉnh manifest, sửa B/L và quay đầu mở tờ khai trực tiếp tại Chi cục Hải quan cảng biển cửa khẩu — mất từ 5 đến 7 ngày lưu bãi và lưu cont.</li>
           </ul>
           <h2>2. Ba trường hợp ngoại lệ vẫn được đưa hàng về ICD nội địa</h2>
           <ul>
             <li>Hàng hóa là máy móc, thiết bị, nguyên vật liệu nhập khẩu phục vụ trực tiếp cho hoạt động <strong>Gia công, Sản xuất xuất khẩu</strong> của chính nhà máy.</li>
             <li>Hàng hóa nhập khẩu của <strong>Doanh nghiệp ưu tiên (AEO)</strong> theo quy định của Luật Hải quan.</li>
             <li>Hàng hóa tạo tài sản cố định của các dự án đầu tư được ưu đãi đầu tư.</li>
           </ul>
           <h2>3. Bốn nguyên tắc phòng vệ sống còn cho chủ hàng</h2>
           <p><strong>Nguyên tắc 1 — Tra cứu chéo mã HS trước khi ký hợp đồng:</strong> Kiểm tra mã HS 8 chữ số có thuộc Phụ lục Quyết định 31/2026/QĐ-TTg hay không.<br>
           <strong>Nguyên tắc 2 — Hướng dẫn Shipper phát hành B/L chuẩn:</strong> Mục Port of Discharge và Place of Delivery phải ghi rõ cảng biển thực tế (Cat Lai Port / Hai Phong Port) nếu thuộc diện bắt buộc thông quan tại cửa khẩu.<br>
           <strong>Nguyên tắc 3 — Chuẩn bị sẵn hồ sơ kiểm tra chuyên ngành</strong> trước khi tàu cập cảng 3 ngày.<br>
           <strong>Nguyên tắc 4 — Lên phương án vận tải đường bộ nội địa</strong> ngay sau khi tờ khai thông quan tại cảng biển.</p>`,
      en: `<p>Under Decision 31/2026/QD-TTg, restricted HS codes must clear at the first seaport of entry.</p>`,
    },
  },
  {
    id: "art-smart-port-edo-2026",
    slug: "smart-port-edo-eeir-vasscm-2026",
    pillar: "TN",
    pillarLabel: { vi: "Tin Ngành | Công Nghệ Cảng", en: "Regulatory News | Smart Port" },
    date: "10/11/2026",
    readTime: { vi: "5 phút đọc", en: "5 min read" },
    photoSlot: "aboutSpeaker",
    coverAlt: { vi: "Quy trình cảng biển số Smart Port eDO eEIR", en: "Smart Port ecosystem" },
    seoTitle: "Hệ Sinh Thái Cảng Biển Số (Smart Port) 2026: eDO, eEIR & VASSCM 30 Giây",
    metaDescription:
      "Hướng dẫn quy trình nhận container qua Cảng biển số 2026 với lệnh giao hàng điện tử eDO, phiếu eEIR mã QR và cổng Smart Gate VASSCM chỉ trong 30 giây.",
    focusKeyword: "Cảng biển số Smart Port eDO eEIR",
    tags: ["Smart Port 2026", "eDO điện tử", "eEIR", "VASSCM"],
    title: {
      vi: "Hệ sinh thái Cảng biển số (Smart Port) 2026: Lệnh giao hàng điện tử eDO, eEIR & Giám sát VASSCM 30 giây",
      en: "Smart Port Ecosystem 2026: eDO, Mobile eEIR & VASSCM Gate Release",
    },
    excerpt: {
      vi: "Từ cảnh nhân viên hiện trường cầm xấp tiền mặt chạy qua 4 cửa ải mất 8 tiếng đồng hồ đến quy trình kích hoạt eDO & quét QR qua cổng Smart Gate chỉ trong 30 giây.",
      en: "API-connected eDO and OCR gates cut container pickup time down to 30 seconds.",
    },
    body: {
      vi: `<p>Trước đây, để lấy một container hàng nhập tại cảng, nhân viên hiện trường (Ops) phải cầm hồ sơ giấy và tiền mặt chạy qua 4 cửa ải mất từ 4 đến 8 tiếng đồng hồ.</p>
           <h2>1. Ba bước ngoặt của Hệ sinh thái Cảng biển số 2026</h2>
           <ul>
             <li><strong>100% Lệnh giao hàng điện tử (eDO) liên thông API:</strong> Dữ liệu lệnh giao hàng truyền thẳng từ hãng tàu sang Cổng thông tin một cửa quốc gia và ePort.</li>
             <li><strong>Thanh toán 24/7 &amp; Phiếu eEIR mã QR trên di động:</strong> Phí nâng hạ, lưu bãi được gạch nợ tức thì; tài xế nhận mã QR eEIR ngay trên điện thoại.</li>
             <li><strong>Hệ thống VASSCM &amp; Camera OCR:</strong> Khi xe cont qua cổng Smart Gate, camera tự động quét biển số xe và số container, mở barrier tức thì.</li>
           </ul>
           <h2>2. Ba bước chuẩn hóa cho doanh nghiệp</h2>
           <p>Đăng ký tài khoản định danh doanh nghiệp trên ePort kèm phân quyền chữ ký số, liên kết ngân hàng nộp thuế hải quan 24/7 và lưu trữ hồ sơ điện tử đồng bộ để phục vụ hậu kiểm.</p>`,
      en: `<p>API-connected eDO, 24/7 ePort payment, and VASSCM OCR gates streamline port release.</p>`,
    },
  },
  {
    id: "art-cv23913-hoa-chat-dncx",
    slug: "cong-van-23913-hoa-chat-dncx",
    pillar: "CS",
    pillarLabel: { vi: "Case Study | Pháp Lý DNCX", en: "Case Study | EPE Compliance" },
    date: "08/11/2026",
    readTime: { vi: "7 phút đọc", en: "7 min read" },
    photoSlot: "customsAward",
    coverAlt: { vi: "Công văn 23913/CHQ-GSQL nhập khẩu hóa chất DNCX", en: "Official Letter 23913/CHQ-GSQL" },
    seoTitle: "Công Văn 23913/CHQ-GSQL: Gỡ Vướng Giấy Phép Nhập Khẩu Hóa Chất Vào DNCX",
    metaDescription:
      "Phân tích Công văn 23913/CHQ-GSQL giải quyết xung đột giữa Luật Quản lý ngoại thương 2017 và Nghị định 113/2017 khi nhập khẩu hóa chất dung môi sản xuất.",
    focusKeyword: "Công văn 23913 hóa chất DNCX",
    tags: ["Công văn 23913/CHQ-GSQL", "Luật Hóa chất", "Pháp luật XNK", "DNCX"],
    title: {
      vi: "Công văn 23913/CHQ-GSQL: Gỡ nút thắt vênh luật giấy phép nhập khẩu hóa chất vào Doanh nghiệp chế xuất (DNCX)",
      en: "Official Letter 23913/CHQ-GSQL: Resolving Chemical Import Permits for EPEs",
    },
    excerpt: {
      vi: "Giải quyết điểm nghẽn giữa Luật Quản lý ngoại thương (khu phi thuế quan) và Nghị định 113/2017/NĐ-CP bằng cơ chế Bản cam kết sử dụng nội bộ và hậu kiểm tại xưởng.",
      en: "Bridging Foreign Trade Law and Decree 113/2017 via Internal Usage Commitments.",
    },
    body: {
      vi: `<p>Nhiều nhà máy sản xuất linh kiện điện tử, bán dẫn trong khu chế xuất (DNCX) từng gặp vướng mắc giữa Khoản 1 Điều 59 <strong>Luật Quản lý ngoại thương 2017</strong> và <strong>Nghị định 113/2017/NĐ-CP</strong> về giấy phép hóa chất tiền chất.</p>
           <h2>1. Giải pháp tháo gỡ từ Công văn 23913/CHQ-GSQL</h2>
           <ul>
             <li><strong>Ưu tiên nguyên tắc khu phi thuế quan:</strong> Hóa chất đưa từ nước ngoài vào DNCX chỉ phục vụ sản xuất nội bộ, không bán ra thị trường nội địa.</li>
             <li><strong>Cơ chế Bản cam kết sử dụng nội bộ kèm MSDS:</strong> Cho phép DNCX nộp Bản cam kết sử dụng hóa chất đúng mục đích sản xuất nội bộ để giải phóng hàng nhanh tại cửa khẩu.</li>
             <li><strong>Chuyển từ tiền kiểm sang hậu kiểm tại nhà xưởng:</strong> Kiểm tra điều kiện bồn chứa, kho an toàn và sổ định mức thực tế tại nhà máy.</li>
           </ul>`,
      en: `<p>Internal Usage Commitments + MSDS enable fast port release for EPE chemical imports.</p>`,
    },
  },
  {
    id: "art-tam-giac-vang-bcqt-m15",
    slug: "tam-giac-vang-kiem-tra-sau-thong-quan",
    pillar: "HT",
    pillarLabel: { vi: "Hướng Dẫn Thực Hành | Pháp Lý & Thuế", en: "Practical Guide | Legal & Tax" },
    date: "05/11/2026",
    readTime: { vi: "8 phút đọc", en: "8 min read" },
    photoSlot: "consultHost",
    coverAlt: { vi: "Đối soát Kho Kế toán XNK phòng ngừa rủi ro thuế", en: "Warehouse Accounting Customs reconciliation" },
    seoTitle: "Kiểm Tra Sau Thông Quan & Công Thức Tam Giác Vàng Kho – Kế Toán – XNK",
    metaDescription:
      "Hướng dẫn phòng ngừa ấn định thuế khi kiểm tra sau thông quan nhờ quy trình đối soát 3 bên Kho – Kế toán – XNK định kỳ theo quý.",
    focusKeyword: "kiểm tra sau thông quan thuế XNK",
    tags: ["Kiểm tra sau thông quan", "Pháp luật thuế", "Đối soát Kho Kế toán XNK", "Quản trị rủi ro"],
    title: {
      vi: "Kiểm tra sau thông quan DNCX cuối năm: Công thức Tam Giác Vàng bảo vệ Báo cáo quyết toán Mẫu 15/BCQT-NVL",
      en: "Year-End EPE Post-Clearance Audit: The Golden Triangle Formula",
    },
    excerpt: {
      vi: "Tránh kịch bản âm 80 tấn hạt nhựa trên kho thực tế dẫn tới ấn định thuế tiền tỷ. Hướng dẫn quy trình đối soát 3 bên Kho – Kế toán – XNK định kỳ hàng quý.",
      en: "Prevent multi-billion VND tax assessments with quarterly 3-way reconciliation.",
    },
    body: {
      vi: `<p>Trong vòng 90 ngày kể từ khi kết thúc năm tài chính, doanh nghiệp gia công, SXXK và DNCX phải nộp Báo cáo quyết toán theo <strong>Mẫu số 15/BCQT-NVL</strong>.</p>
           <h2>1. Quy trình Tam Giác Vàng 3 bước bảo vệ doanh nghiệp</h2>
           <ul>
             <li><strong>Bước 1 — Đối soát chéo 3 bên theo Quý:</strong> Đặt bảng Nhập - Xuất - Tồn thực tế của Kho cạnh sổ tài khoản 152/155 của Kế toán và tờ khai E11/E15 - E42/E52 của XNK mỗi 3 tháng/lần.</li>
             <li><strong>Bước 2 — Bảng quy đổi Đơn vị tính (UOM) thống nhất:</strong> Khóa chặt tỷ lệ quy đổi từ đơn vị sản xuất sang đơn vị khai báo hải quan.</li>
             <li><strong>Bước 3 — Hồ sơ xuất hủy phế liệu, phế phẩm hợp lệ:</strong> Lập biên bản kiểm kê, phiếu cân và giám sát hủy phế phẩm định kỳ.</li>
           </ul>`,
      en: `<p>Quarterly 3-way reconciliation, locked UOM tables, and scrap destruction certificates protect Form 15/BCQT-NVL filings.</p>`,
    },
  },
];
