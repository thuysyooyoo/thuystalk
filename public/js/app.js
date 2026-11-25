// ============================================================================
// THUYSTALK FULL CMS, E-LEARNING AUTO MINI-TEST & /NOTEBOOK AI ENGINE
// Rule: 100% Plus Jakarta Sans Typography — ZERO Icons / ZERO Emojis
// ============================================================================

(function () {
  "use strict";

  const SITE_URL = "https://thuystalk.web.app";

  const STORAGE_KEYS = {
    LANG: "thuystalk_lang_v3",
    MEDIA: "thuystalk_custom_media_v3",
    LEARNER_EMAIL: "thuystalk_learner_email_v3",
    LEARNER_NAME: "thuystalk_learner_name_v4",
    LEARNER_PHONE: "thuystalk_learner_phone_v4",
    DEVICE_ID: "thuystalk_device_id_v1",
    DEVICE_TRUST_MAP: "thuystalk_device_trust_v1",
    GOOGLE_TRUST_UIDS: "thuystalk_google_auth_uids_v1",
    PENDING_REG_MAP: "thuystalk_pending_reg_map_v1",
    PENDING_AUTH_CHALLENGE_UID: "thuystalk_pending_challenge_uid_v1",
    PENDING_GOOGLE_PROFILE_UID: "thuystalk_pending_google_profile_uid_v1",
    NEW_GOOGLE_AUTH_UID: "thuystalk_new_google_uid_v1",
    PENDING_REDIRECT_REASON: "thuystalk_pending_redirect_reason_v1",
    PENDING_ACTION: "thuystalk_pending_action_v1",
    DOWNLOAD_DEDUP: "thuystalk_download_dedup_v1",
    REG_TRUST_UIDS: "thuystalk_reg_verified_uids_v1",
    GUEST_QUERY_COUNT: "thuystalk_guest_query_count_v4",
    GUEST_DOCCHECK_COUNT: "thuystalk_guest_doccheck_count_v1",
    PROGRESS: "thuystalk_lesson_progress_v3",
    LEADS: "thuystalk_leads_ledger_v3",
    RATE_LIMIT: "thuystalk_rate_limit_v3",
    ARTICLES: "thuystalk_cms_articles_v3",
    VIDEOS: "thuystalk_cms_videos_v3",
    COURSES: "thuystalk_cms_courses_v3",
    AI_KB: "thuystalk_cms_ai_kb_v3",
    AI_USER_CACHE: "thuystalk_ai_user_cache_v1",
    SOCIALS: "thuystalk_cms_social_links_v1",
    VIDEO_CATS: "thuystalk_cms_video_categories_v1",
    LAST_LESSON_MAP: "thuystalk_last_lesson_by_course_v1",
    BRIDGE_URL: "thuystalk_notebook_bridge_url_v3",
    PENDING_CONSULT_QUERY: "thuystalk_pending_consult_q_v1"
  };

  function readStorageJson(storageObj, key, fallback = {}) {
    try {
      const raw = storageObj.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeStorageJson(storageObj, key, value) {
    try {
      storageObj.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  function getOrCreateDeviceId() {
    try {
      const existing = localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
      if (existing && /^[A-Za-z0-9_-]{16,128}$/.test(existing)) return existing;
    } catch (e) {}
    let hex = "";
    try {
      if (window.crypto && typeof window.crypto.getRandomValues === "function") {
        const bytes = new Uint8Array(16);
        window.crypto.getRandomValues(bytes);
        hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      }
    } catch (e) {}
    if (!hex) {
      hex =
        Date.now().toString(16).padStart(12, "0") +
        Math.random().toString(16).slice(2).padEnd(20, "0").slice(0, 20);
    }
    try {
      localStorage.setItem(STORAGE_KEYS.DEVICE_ID, hex);
    } catch (e) {}
    return hex;
  }

  function getDeviceTrust(uid) {
    if (!uid) return null;
    const deviceId = getOrCreateDeviceId();
    const map = readStorageJson(localStorage, STORAGE_KEYS.DEVICE_TRUST_MAP, {});
    const rec = map[uid];
    if (
      rec &&
      typeof rec.trust === "string" &&
      rec.trust.length >= 16 &&
      typeof rec.issuedAt === "string" &&
      rec.issuedAt.length > 0 &&
      rec.deviceId === deviceId
    ) {
      return rec;
    }
    return null;
  }

  function saveDeviceTrust(uid, trust, issuedAt) {
    if (!uid || !trust || !issuedAt) return;
    const deviceId = getOrCreateDeviceId();
    const map = readStorageJson(localStorage, STORAGE_KEYS.DEVICE_TRUST_MAP, {});
    map[uid] = { deviceId, trust: String(trust), issuedAt: String(issuedAt) };
    writeStorageJson(localStorage, STORAGE_KEYS.DEVICE_TRUST_MAP, map);
  }

  function hasTrustedGoogleBrowser(uid) {
    if (!uid) return false;
    const map = readStorageJson(localStorage, STORAGE_KEYS.GOOGLE_TRUST_UIDS, {});
    return map[uid] === true;
  }

  function markTrustedGoogleBrowser(uid) {
    if (!uid) return;
    const map = readStorageJson(localStorage, STORAGE_KEYS.GOOGLE_TRUST_UIDS, {});
    map[uid] = true;
    writeStorageJson(localStorage, STORAGE_KEYS.GOOGLE_TRUST_UIDS, map);
  }

  function hasRegVerifiedBrowser(uid) {
    if (!uid) return false;
    const map = readStorageJson(localStorage, STORAGE_KEYS.REG_TRUST_UIDS, {});
    return map[uid] === true;
  }

  function markRegVerifiedBrowser(uid) {
    if (!uid) return;
    const map = readStorageJson(localStorage, STORAGE_KEYS.REG_TRUST_UIDS, {});
    map[uid] = true;
    writeStorageJson(localStorage, STORAGE_KEYS.REG_TRUST_UIDS, map);
  }

  function normalizeEmailKey(email) {
    return String(email || "").trim().toLowerCase();
  }

  const PENDING_REG_TTL_MS = 7 * 24 * 60 * 60 * 1000;

  function prunePendingRegMap(rawMap, nowMs = Date.now()) {
    const cleaned = {};
    let changed = false;
    if (!rawMap || typeof rawMap !== "object" || Array.isArray(rawMap)) {
      return { map: cleaned, changed: !!rawMap };
    }
    Object.keys(rawMap).forEach((k) => {
      const rec = rawMap[k];
      if (!rec || typeof rec !== "object") {
        changed = true;
        return;
      }
      const savedAt = Number(rec.savedAt);
      if (!Number.isFinite(savedAt) || nowMs - savedAt > PENDING_REG_TTL_MS) {
        changed = true;
        return;
      }
      cleaned[k] = rec;
    });
    return { map: cleaned, changed };
  }

  function readCleanedPendingRegMap() {
    const rawMap = readStorageJson(localStorage, STORAGE_KEYS.PENDING_REG_MAP, {});
    const { map, changed } = prunePendingRegMap(rawMap, Date.now());
    if (changed) {
      writeStorageJson(localStorage, STORAGE_KEYS.PENDING_REG_MAP, map);
    }
    return map;
  }

  function savePendingRegProfile(entry) {
    if (!entry || typeof entry !== "object") return;
    const uid = String(entry.uid || "").trim();
    const emailKey = normalizeEmailKey(entry.email);
    if (!uid && !emailKey) return;
    const map = readCleanedPendingRegMap();
    const record = {
      uid,
      email: emailKey,
      name: String(entry.name || "").trim(),
      phone: entry.phone !== undefined ? String(entry.phone || "").trim() : "",
      consent: !!entry.consent,
      savedAt: Date.now()
    };
    if (uid) map[`uid:${uid}`] = record;
    if (emailKey) map[`email:${emailKey}`] = record;
    writeStorageJson(localStorage, STORAGE_KEYS.PENDING_REG_MAP, map);
  }

  function getPendingRegProfile(user) {
    if (!user) return null;
    const map = readCleanedPendingRegMap();
    if (user.uid && map[`uid:${user.uid}`]) {
      return map[`uid:${user.uid}`];
    }
    const emailKey = normalizeEmailKey(user.email);
    if (emailKey && map[`email:${emailKey}`]) {
      return map[`email:${emailKey}`];
    }
    const legacy = readStorageJson(sessionStorage, "thuystalk_pending_reg_profile_v1", null);
    if (
      legacy &&
      (!legacy.savedAt || Date.now() - Number(legacy.savedAt) <= PENDING_REG_TTL_MS) &&
      ((user.uid && legacy.uid === user.uid) || (emailKey && normalizeEmailKey(legacy.email) === emailKey))
    ) {
      return legacy;
    }
    return null;
  }

  function removePendingRegProfile(user) {
    if (!user) return;
    const map = readCleanedPendingRegMap();
    const uid = String(user.uid || "").trim();
    const emailKey = normalizeEmailKey(user.email);
    let changed = false;
    Object.keys(map).forEach((k) => {
      const rec = map[k];
      if (
        k === `uid:${uid}` ||
        k === `email:${emailKey}` ||
        (rec && ((uid && rec.uid === uid) || (emailKey && normalizeEmailKey(rec.email) === emailKey)))
      ) {
        delete map[k];
        changed = true;
      }
    });
    if (changed) {
      writeStorageJson(localStorage, STORAGE_KEYS.PENDING_REG_MAP, map);
    }
    try {
      sessionStorage.removeItem("thuystalk_pending_reg_profile_v1");
    } catch (e) {}
  }

  function setSessionFlag(key, value) {
    try {
      if (value) sessionStorage.setItem(key, String(value));
      else sessionStorage.removeItem(key);
    } catch (e) {}
  }

  function getSessionFlag(key) {
    try {
      return sessionStorage.getItem(key) || "";
    } catch (e) {
      return "";
    }
  }

  function normalizeBridgeBaseUrl(rawUrl) {
    const clean = String(rawUrl || "").trim();
    if (!clean) return "";
    return clean.replace(/\/api\/(?:notebook-query|notebook-status|notebook-job).*$/i, "").replace(/\/+$/, "");
  }

  function isHttpsUrl(url) {
    return /^https:\/\/[a-z0-9.-]+(?::\d+)?(?:\/.*)?$/i.test(String(url || "").trim());
  }

  function isLocalOriginUrl(url) {
    return /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(String(url || "").trim());
  }

  function getApiBase() {
    const localDefault = "http://localhost:8099";
    if (typeof window === "undefined" || !window.location) return "";
    const proto = String(window.location.protocol || "").toLowerCase();
    const host = String(window.location.hostname || "").toLowerCase();
    const port = String(window.location.port || "");
    const isLocalHost = host === "localhost" || host === "127.0.0.1";

    if (isLocalHost && port === "8099") {
      return window.location.origin;
    }

    const configured = normalizeBridgeBaseUrl(state && state.notebookBridgeUrl);
    if (proto === "file:" || isLocalHost) {
      if (isHttpsUrl(configured) || isLocalOriginUrl(configured)) {
        return configured;
      }
      return localDefault;
    }

    if (isHttpsUrl(configured)) {
      return configured;
    }
    return "";
  }

  function getApiUrl(apiPath) {
    const base = getApiBase();
    if (!base) return "";
    const path = String(apiPath || "").startsWith("/") ? String(apiPath || "") : `/${apiPath || ""}`;
    return `${base}${path}`;
  }

  async function postDeviceApi(apiPath, bodyPayload) {
    const apiUrl = getApiUrl(apiPath);
    if (!apiUrl) {
      return {
        ok: false,
        status: 503,
        networkError: true,
        data: { error: "Chưa gửi được mã xác nhận lúc này. Bạn có thể đăng nhập bằng Google hoặc thử lại sau." }
      };
    }
    const token =
      window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getIdToken === "function"
        ? await window.ThuysTalkFirebase.getIdToken(false)
        : null;
    if (!token) {
      return { ok: false, status: 401, data: { error: "Phiên đăng nhập chưa sẵn sàng." } };
    }
    try {
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token
        },
        body: JSON.stringify(bodyPayload || {})
      });
      let data = {};
      try {
        data = await res.json();
      } catch (e) {}
      return { ok: res.ok, status: res.status, data };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        networkError: true,
        data: { error: "Chưa gửi được mã xác nhận lúc này. Bạn có thể đăng nhập bằng Google hoặc thử lại sau." }
      };
    }
  }

  function isHomePage() {
    return document.body && document.body.dataset.page === "home";
  }

  function getDefaultMiniTestDraft() {
    return [
      {
        q: {
          vi: "Câu 1: Theo quy định và tài liệu đối chiếu, nguyên tắc quan trọng nhất khi kiểm tra bộ chứng từ hải quan là gì?",
          en: "Q1: According to this lesson, what is the primary rule when verifying customs documents?"
        },
        options: {
          vi: [
            "A. Đối chiếu khớp 100% giữa Commercial Invoice, Packing List, B/L và mã HS 8 chữ số trước khi truyền tờ khai.",
            "B. Chỉ cần kiểm tra tổng số tiền trên hóa đơn thương mại.",
            "C. Đợi hàng về đến cảng mới bắt đầu xin giấy phép kiểm tra chuyên ngành."
          ],
          en: [
            "A. Reconcile 100% across Invoice, Packing List, B/L, and 8-digit HS code before filing.",
            "B. Only check the invoice total amount.",
            "C. Wait until cargo arrives at port before applying for permits."
          ]
        },
        correctIndex: 0,
        explanation: {
          vi: "Chính xác! Việc đối soát chéo bộ chứng từ trước khi truyền tờ khai giúp ngăn chặn rủi ro sai lệch manifest và phát sinh phí lưu công lưu bãi.",
          en: "Correct! Pre-filing cross-verification prevents manifest discrepancies and demurrage."
        }
      },
      {
        q: {
          vi: "Câu 2: Để được hưởng thuế suất ưu đãi đặc biệt theo C/O (Form E, Form D...), doanh nghiệp cần lưu ý điều gì?",
          en: "Q2: To claim preferential FTA tariff rates with a C/O, what must importers verify?"
        },
        options: {
          vi: [
            "A. Bất kỳ mặt hàng nào có C/O đều mặc định thuế 0%.",
            "B. Kiểm tra mã HS 8 số tại Biểu thuế ưu đãi đặc biệt (gồm cả cột loại trừ xuất xứ) và tính hợp lệ của tiêu chí xuất xứ trên C/O.",
            "C. Không cần lưu giữ chứng từ vận tải suốt tuyến nếu hàng chuyển tải."
          ],
          en: [
            "A. Any item with a C/O is automatically 0% duty.",
            "B. Verify the 8-digit HS code in the FTA schedule (including country exclusions) and origin criteria on the C/O.",
            "C. Through Bill of Lading is not required for transshipment."
          ]
        },
        correctIndex: 1,
        explanation: {
          vi: "Đúng vậy! Phải đối chiếu cả cột thuế suất và cột nước bị loại trừ ưu đãi trong Nghị định biểu thuế FTA tương ứng.",
          en: "Spot on! Always check both the tariff rate and country exclusion column."
        }
      },
      {
        q: {
          vi: "Câu 3 (Tình huống thực tế): Bước kiểm soát nào giúp doanh nghiệp an toàn khi Kiểm tra sau thông quan?",
          en: "Q3 (Practical Scenario): Which control protects your company during Post-Clearance Audit?"
        },
        options: {
          vi: [
            "A. Chỉ lưu bản ảnh chụp màn hình qua tin nhắn.",
            "B. Giao khoán toàn bộ cho đại lý mà không lưu hồ sơ gốc.",
            "C. Lưu trữ đầy đủ hồ sơ hải quan, chứng từ thanh toán ngân hàng, phiếu nhập xuất kho và biên bản đối soát định kỳ."
          ],
          en: [
            "A. Keep only chat screenshots.",
            "B. Delegate everything to brokers without archiving records.",
            "C. Archive complete customs dossiers, bank payment swift, warehouse tally sheets, and quarterly reconciliation logs."
          ]
        },
        correctIndex: 2,
        explanation: {
          vi: "Hoàn toàn chính xác! Hồ sơ đồng bộ giữa XNK - Kế toán - Kho là lá chắn pháp lý vững chắc nhất.",
          en: "Correct! Synchronized records across Customs, Accounting, and Warehouse ensure full compliance."
        }
      }
    ];
  }

  const state = {
    lang: localStorage.getItem(STORAGE_KEYS.LANG) || "vi",
    adminMode: false,
    activeCmsTab: "photos",
    media: loadMediaState(),
    articles: loadCollection(STORAGE_KEYS.ARTICLES, window.THUYSTALK_ARTICLES),
    videos: loadCollection(STORAGE_KEYS.VIDEOS, window.THUYSTALK_VIDEOS),
    courses: loadCollection(STORAGE_KEYS.COURSES, window.THUYSTALK_COURSES),
    aiKb: loadCollection(STORAGE_KEYS.AI_KB, window.THUYSTALK_DEFAULT_KB),
    socialLinks: loadCollection(STORAGE_KEYS.SOCIALS, window.THUYSTALK_DEFAULT_SOCIALS || []),
    videoCategories: loadCollection(STORAGE_KEYS.VIDEO_CATS, window.THUYSTALK_DEFAULT_VIDEO_CATEGORIES || []),
    notebookBridgeUrl: localStorage.getItem(STORAGE_KEYS.BRIDGE_URL) || "",
    learnerEmail: "",
    learnerUid: "",
    learnerName: localStorage.getItem(STORAGE_KEYS.LEARNER_NAME) || "",
    learnerPhone: localStorage.getItem(STORAGE_KEYS.LEARNER_PHONE) || "",
    completedLessons: JSON.parse(localStorage.getItem(STORAGE_KEYS.PROGRESS) || "{}"),
    lastLessonMap: JSON.parse(localStorage.getItem(STORAGE_KEYS.LAST_LESSON_MAP) || "{}"),
    activeVideoCat: "all",
    activeVideoId: null,
    activeArticleCat: "all",
    activeCourseId: null,
    activeLessonIndex: 0,
    activeNotebookBranch: "auto",
    generatedMiniTestDraft: getDefaultMiniTestDraft()
  };

  state.activeVideoId = state.videos[0] ? state.videos[0].id : "";

  function loadMediaState() {
    const base = JSON.parse(JSON.stringify(window.THUYSTALK_DEFAULT_MEDIA));
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.MEDIA) || "{}");
      Object.keys(saved).forEach((k) => {
        if (base[k]) base[k] = Object.assign({}, base[k], saved[k]);
      });
    } catch (e) {
      console.warn("Media state reset:", e);
    }
    return base;
  }

  function isLocalDemoEnvironment() {
    const proto = String(window.location.protocol || "").toLowerCase();
    const host = String(window.location.hostname || "").toLowerCase();
    return proto === "file:" || host === "localhost" || host === "127.0.0.1";
  }

  const DEMO_ID_SETS = {
    articles: new Set((window.THUYSTALK_ARTICLES || []).map((x) => x.id)),
    videos: new Set((window.THUYSTALK_VIDEOS || []).map((x) => x.id)),
    courses: new Set((window.THUYSTALK_COURSES || []).map((x) => x.id)),
    ai_kb: new Set((window.THUYSTALK_DEFAULT_KB || []).map((x) => x.id))
  };

  function isDemoItem(type, item) {
    if (!item || item.isDemo === false) return false;
    return Boolean(item.isDemo === true || (DEMO_ID_SETS[type] && DEMO_ID_SETS[type].has(item.id)));
  }

  function countDemoItems(type, arr) {
    return Array.isArray(arr) ? arr.filter((item) => isDemoItem(type, item)).length : 0;
  }

  function renderDemoCounterBadge(type, arr) {
    const count = countDemoItems(type, arr);
    if (!count) return "";
    return `<span class="cms-demo-counter" style="display:inline-flex; align-items:center; gap:6px; background:#fef3c7; color:#92400e; border:1px solid #f59e0b; font-size:0.78rem; font-weight:800; padding:4px 10px; border-radius:999px;">Còn ${count} bài mẫu</span>`;
  }

  function getDemoItemTagHtml(type, item) {
    if (!isDemoItem(type, item)) return "";
    return ' <span class="badge-demo-item" style="display:inline-block; background:#fef3c7; color:#92400e; border:1px solid #f59e0b; font-size:0.7rem; font-weight:800; padding:2px 7px; border-radius:999px; vertical-align:middle; margin-left:4px;">Bài mẫu</span>';
  }

  function loadCollection(key, defaultArr) {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.warn("Collection reset:", key, e);
    }
    if (isLocalDemoEnvironment()) {
      return JSON.parse(JSON.stringify(defaultArr || []));
    }
    return [];
  }

  function saveCollection(key, arr) {
    try {
      localStorage.setItem(key, JSON.stringify(arr));
    } catch (e) {
      showToast("Lưu ý: Dung lượng bộ nhớ trình duyệt gần đầy, đã áp dụng trên phiên hiện tại.");
    }
  }

  async function persistCmsDoc(collName, docId, data) {
    if (!window.ThuysTalkFirebase || !window.ThuysTalkFirebase.isReady()) {
      return true;
    }
    const ok = await window.ThuysTalkFirebase.saveDoc(collName, docId, data);
    if (!ok) {
      const errDetail =
        typeof window.ThuysTalkFirebase.getLastError === "function"
          ? window.ThuysTalkFirebase.getLastError()
          : "";
      showToast(
        "Lỗi lưu Cloud Firestore: " +
          (errDetail || "Vui lòng kiểm tra kết nối và quyền Quản trị viên.")
      );
      return false;
    }
    return true;
  }

  async function removeCmsDoc(collName, docId) {
    if (!window.ThuysTalkFirebase || !window.ThuysTalkFirebase.isReady()) {
      return true;
    }
    const ok = await window.ThuysTalkFirebase.deleteDoc(collName, docId);
    if (!ok) {
      const errDetail =
        typeof window.ThuysTalkFirebase.getLastError === "function"
          ? window.ThuysTalkFirebase.getLastError()
          : "";
      showToast(
        "Lỗi xóa trên Cloud Firestore: " +
          (errDetail || "Vui lòng kiểm tra kết nối và quyền Quản trị viên.")
      );
      return false;
    }
    return true;
  }

  async function saveCustomMedia() {
    const cleanPayload = {};
    Object.keys(state.media || {}).forEach((k) => {
      const m = Object.assign({}, state.media[k]);
      if (m.mediaId && typeof m.url === "string" && m.url.startsWith("data:")) {
        m.url = (window.THUYSTALK_DEFAULT_MEDIA && window.THUYSTALK_DEFAULT_MEDIA[k] && window.THUYSTALK_DEFAULT_MEDIA[k].url) || "";
      }
      cleanPayload[k] = m;
    });

    try {
      localStorage.setItem(STORAGE_KEYS.MEDIA, JSON.stringify(cleanPayload));
    } catch (e) {}

    // Auto-sync Profile Photos & Settings to Cloud Firestore
    if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady()) {
      const ok = await window.ThuysTalkFirebase.saveSiteSettings("media_profile", cleanPayload);
      if (!ok) {
        const errDetail =
          typeof window.ThuysTalkFirebase.getLastError === "function"
            ? window.ThuysTalkFirebase.getLastError()
            : "";
        showToast("Lỗi lưu cấu hình ảnh lên Cloud Firestore: " + (errDetail || "Vui lòng kiểm tra đăng nhập Admin."));
        return false;
      }
    }
    return true;
  }

  function saveSocialLinks() {
    try {
      localStorage.setItem(STORAGE_KEYS.SOCIALS, JSON.stringify(state.socialLinks));
    } catch (e) {}

    // Auto-sync Social Links to Cloud Firestore
    if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady()) {
      window.ThuysTalkFirebase.saveSiteSettings("social_links", { items: state.socialLinks }).catch((err) => {
        console.warn("Cloud Firestore auto-sync error for social_links:", err);
      });
    }
  }

  function saveVideoCategories() {
    try {
      localStorage.setItem(STORAGE_KEYS.VIDEO_CATS, JSON.stringify(state.videoCategories));
    } catch (e) {}

    if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady()) {
      window.ThuysTalkFirebase.saveSiteSettings("video_categories", { items: state.videoCategories }).catch((err) => {
        console.warn("Cloud Firestore auto-sync error for video_categories:", err);
      });
    }
  }

  let isHydratedFromFirestore = false;
  let isRealtimeListening = false;
  let hydrateRetryCount = 0;

  async function hydrateAllFromFirestore(forceRerender = false) {
    if (!window.ThuysTalkFirebase || !window.ThuysTalkFirebase.isReady()) {
      if (hydrateRetryCount < 10) {
        hydrateRetryCount++;
        setTimeout(() => hydrateAllFromFirestore(forceRerender), 400);
      }
      return;
    }
    try {
      const [mediaRes, socialRes, videoCatsRes, bridgeRes, articlesRes, videosRes, coursesRes, aiKbRes] = await Promise.all([
        window.ThuysTalkFirebase.fetchSiteSettings("media_profile"),
        window.ThuysTalkFirebase.fetchSiteSettings("social_links"),
        window.ThuysTalkFirebase.fetchSiteSettings("video_categories"),
        window.ThuysTalkFirebase.fetchSiteSettings("ai_bridge"),
        window.ThuysTalkFirebase.fetchCollection("articles"),
        window.ThuysTalkFirebase.fetchCollection("videos"),
        window.ThuysTalkFirebase.fetchCollection("courses"),
        window.ThuysTalkFirebase.fetchCollection("ai_kb")
      ]);

      let hasUpdates = false;

      if (mediaRes && typeof mediaRes === "object" && Object.keys(mediaRes).length > 0) {
        state.media = { ...state.media, ...mediaRes };
        localStorage.setItem(STORAGE_KEYS.MEDIA, JSON.stringify(state.media));
        hasUpdates = true;
      }

      if (socialRes && Array.isArray(socialRes.items) && socialRes.items.length > 0) {
        state.socialLinks = socialRes.items;
        localStorage.setItem(STORAGE_KEYS.SOCIALS, JSON.stringify(state.socialLinks));
        hasUpdates = true;
      }

      if (videoCatsRes && Array.isArray(videoCatsRes.items) && videoCatsRes.items.length > 0) {
        state.videoCategories = videoCatsRes.items;
        localStorage.setItem(STORAGE_KEYS.VIDEO_CATS, JSON.stringify(state.videoCategories));
        hasUpdates = true;
      }

      if (bridgeRes && bridgeRes.url && typeof bridgeRes.url === "string") {
        const cleanBridgeUrl = bridgeRes.url.trim();
        const isLocalOrigin = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
        if (isHttpsUrl(cleanBridgeUrl) || (isLocalOrigin && isLocalOriginUrl(normalizeBridgeBaseUrl(cleanBridgeUrl)))) {
          state.notebookBridgeUrl = cleanBridgeUrl;
          localStorage.setItem(STORAGE_KEYS.BRIDGE_URL, state.notebookBridgeUrl);
        }
      }

      if (Array.isArray(articlesRes)) {
        state.articles = articlesRes;
        localStorage.setItem(STORAGE_KEYS.ARTICLES, JSON.stringify(state.articles));
        hasUpdates = true;
      }

      if (Array.isArray(videosRes)) {
        state.videos = videosRes;
        if (!state.videos.some((v) => v.id === state.activeVideoId)) {
          state.activeVideoId = state.videos[0] ? state.videos[0].id : "";
        }
        localStorage.setItem(STORAGE_KEYS.VIDEOS, JSON.stringify(state.videos));
        hasUpdates = true;
      }

      if (Array.isArray(coursesRes)) {
        state.courses = coursesRes;
        localStorage.setItem(STORAGE_KEYS.COURSES, JSON.stringify(state.courses));
        hasUpdates = true;
      }

      if (Array.isArray(aiKbRes)) {
        state.aiKb = aiKbRes;
        localStorage.setItem(STORAGE_KEYS.AI_KB, JSON.stringify(state.aiKb));
        hasUpdates = true;
      }

      isHydratedFromFirestore = true;

      if (hasUpdates || forceRerender) {
        console.log("ThuysTalk: Hydrated 5/5 domains from Cloud Firestore SSoT successfully!");
        if (document.getElementById("adminSidebarNav")) {
          renderAdminStudioModal();
        } else {
          renderAll();
        }
      }

      const firestoreStatusPill = document.getElementById("adminSidebarFirestoreStatus");
      if (firestoreStatusPill) {
        firestoreStatusPill.textContent = "Cloud Firestore SSoT: Đã kết nối trực tiếp (5/5 phân hệ)";
        firestoreStatusPill.style.background = "rgba(255, 255, 255, 0.12)";
        firestoreStatusPill.style.color = "#A7F3D0";
        firestoreStatusPill.style.borderColor = "rgba(167, 243, 208, 0.45)";
      }

      // Kích hoạt Real-Time bi-directional synchronization trên Firestore onSnapshot
      initFirestoreRealtimeSync();
      if (state.adminMode && document.getElementById("adminSidebarNav")) {
        initAdminProtectedListeners();
      }
    } catch (err) {
      console.warn("hydrateAllFromFirestore notice:", err);
    }
  }

  function initFirestoreRealtimeSync() {
    if (isRealtimeListening || !window.ThuysTalkFirebase || !window.ThuysTalkFirebase.isReady()) return;
    isRealtimeListening = true;

    // 1. Articles Real-time Sync
    window.ThuysTalkFirebase.listenCollection("articles", (articles) => {
      if (Array.isArray(articles)) {
        const currentJson = JSON.stringify(state.articles);
        const newJson = JSON.stringify(articles);
        if (currentJson !== newJson) {
          state.articles = articles;
          localStorage.setItem(STORAGE_KEYS.ARTICLES, newJson);
          if (document.getElementById("adminSidebarNav")) {
            if (state.activeCmsTab === "articles") renderAdminArticlesTab(document.getElementById("adminStudioBody"));
          } else {
            renderArticlesSection(window.THUYSTALK_I18N[state.lang]);
          }
          console.log("[REALTIME SYNC] Articles updated across browsers via Firestore onSnapshot");
        }
      }
    });

    // 2. Videos Real-time Sync
    window.ThuysTalkFirebase.listenCollection("videos", (videos) => {
      if (Array.isArray(videos)) {
        const currentJson = JSON.stringify(state.videos);
        const newJson = JSON.stringify(videos);
        if (currentJson !== newJson) {
          state.videos = videos;
          if (!state.videos.some((v) => v.id === state.activeVideoId)) {
            state.activeVideoId = state.videos[0] ? state.videos[0].id : "";
          }
          localStorage.setItem(STORAGE_KEYS.VIDEOS, newJson);
          if (document.getElementById("adminSidebarNav")) {
            if (state.activeCmsTab === "videos") renderAdminVideosTab(document.getElementById("adminStudioBody"));
          } else {
            renderVideoSection(window.THUYSTALK_I18N[state.lang]);
          }
          console.log("[REALTIME SYNC] Videos updated across browsers via Firestore onSnapshot");
        }
      }
    });

    // 3. Courses Real-time Sync
    window.ThuysTalkFirebase.listenCollection("courses", (courses) => {
      if (Array.isArray(courses)) {
        const currentJson = JSON.stringify(state.courses);
        const newJson = JSON.stringify(courses);
        if (currentJson !== newJson) {
          state.courses = courses;
          localStorage.setItem(STORAGE_KEYS.COURSES, newJson);
          if (document.getElementById("adminSidebarNav")) {
            if (state.activeCmsTab === "elearning") renderAdminElearningTab(document.getElementById("adminStudioBody"));
          } else {
            renderElearningSection(window.THUYSTALK_I18N[state.lang]);
          }
          console.log("[REALTIME SYNC] Courses updated across browsers via Firestore onSnapshot");
        }
      }
    });

    // 3b. AI KB Real-time Sync
    window.ThuysTalkFirebase.listenCollection("ai_kb", (kbList) => {
      if (Array.isArray(kbList)) {
        const currentJson = JSON.stringify(state.aiKb);
        const newJson = JSON.stringify(kbList);
        if (currentJson !== newJson) {
          state.aiKb = kbList;
          localStorage.setItem(STORAGE_KEYS.AI_KB, newJson);
          if (document.getElementById("adminSidebarNav") && state.activeCmsTab === "ai_kb") {
            renderAdminAiKbTab(document.getElementById("adminStudioBody"));
          }
        }
      }
    });

    // 4. Media Profile Settings Real-time Sync
    window.ThuysTalkFirebase.listenSiteSettings("media_profile", (mediaRes) => {
      if (mediaRes && typeof mediaRes === "object") {
        const currentJson = JSON.stringify(state.media);
        const newJson = JSON.stringify({ ...state.media, ...mediaRes });
        if (currentJson !== newJson) {
          state.media = { ...state.media, ...mediaRes };
          localStorage.setItem(STORAGE_KEYS.MEDIA, JSON.stringify(state.media));
          if (document.getElementById("adminSidebarNav")) {
            if (state.activeCmsTab === "photos") renderAdminPhotosTab(document.getElementById("adminStudioBody"));
          } else {
            renderAll();
          }
          console.log("[REALTIME SYNC] Media profile updated across browsers via Firestore onSnapshot");
        }
      }
    });

    // 4b. Social Links Real-time Sync
    window.ThuysTalkFirebase.listenSiteSettings("social_links", (socialRes) => {
      if (socialRes && Array.isArray(socialRes.items)) {
        const currentJson = JSON.stringify(state.socialLinks);
        const newJson = JSON.stringify(socialRes.items);
        if (currentJson !== newJson) {
          state.socialLinks = socialRes.items;
          localStorage.setItem(STORAGE_KEYS.SOCIALS, newJson);
          if (document.getElementById("adminSidebarNav")) {
            if (state.activeCmsTab === "photos") renderAdminPhotosTab(document.getElementById("adminStudioBody"));
          } else {
            renderSocialLinks();
          }
          console.log("[REALTIME SYNC] Social links updated across browsers via Firestore onSnapshot");
        }
      }
    });

    // 4c. Video Categories (CM1..CMn) Real-time Sync
    window.ThuysTalkFirebase.listenSiteSettings("video_categories", (videoCatsRes) => {
      if (videoCatsRes && Array.isArray(videoCatsRes.items)) {
        const currentJson = JSON.stringify(state.videoCategories);
        const newJson = JSON.stringify(videoCatsRes.items);
        if (currentJson !== newJson) {
          state.videoCategories = videoCatsRes.items;
          localStorage.setItem(STORAGE_KEYS.VIDEO_CATS, newJson);
          if (document.getElementById("adminSidebarNav")) {
            if (state.activeCmsTab === "videos") renderAdminVideosTab(document.getElementById("adminStudioBody"));
          } else {
            renderVideoSection(window.THUYSTALK_I18N[state.lang]);
          }
          console.log("[REALTIME SYNC] Video categories updated across browsers via Firestore onSnapshot");
        }
      }
    });

    // 4d. AI Bridge Endpoint Real-time Sync
    window.ThuysTalkFirebase.listenSiteSettings("ai_bridge", (bridgeRes) => {
      if (bridgeRes && bridgeRes.url && typeof bridgeRes.url === "string") {
        const cleanUrl = bridgeRes.url.trim();
        const isLocalOrigin = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
        if (isHttpsUrl(cleanUrl) || (isLocalOrigin && isLocalOriginUrl(normalizeBridgeBaseUrl(cleanUrl)))) {
          state.notebookBridgeUrl = cleanUrl;
          localStorage.setItem(STORAGE_KEYS.BRIDGE_URL, cleanUrl);
        }
      }
    });

    // 5. Cross-tab synchronization via local StorageEvent fallback
    // (Protected learners & leads listeners are registered ONLY in initAdminProtectedListeners after Google Admin verification)
    window.addEventListener("storage", (e) => {
      if ([STORAGE_KEYS.ARTICLES, STORAGE_KEYS.VIDEOS, STORAGE_KEYS.COURSES, STORAGE_KEYS.MEDIA, STORAGE_KEYS.AI_KB].includes(e.key)) {
        console.log("[STORAGE EVENT] Cross-tab update detected:", e.key);
        state.articles = loadCollection(STORAGE_KEYS.ARTICLES, window.THUYSTALK_ARTICLES);
        state.videos = loadCollection(STORAGE_KEYS.VIDEOS, window.THUYSTALK_VIDEOS);
        state.courses = loadCollection(STORAGE_KEYS.COURSES, window.THUYSTALK_COURSES);
        state.aiKb = loadCollection(STORAGE_KEYS.AI_KB, window.THUYSTALK_DEFAULT_KB);
        state.media = loadMediaState();
        if (document.getElementById("adminSidebarNav")) {
          renderAdminStudioModal();
        } else {
          renderAll();
        }
      }
    });
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function normalizeUrlForCheck(raw) {
    return String(raw || "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim();
  }

  function isAllowedMediaSrc(raw) {
    const val = normalizeUrlForCheck(raw);
    if (!val) return false;
    if (/^https:\/\//i.test(val)) return true;
    if (/^\/?assets\/[a-zA-Z0-9._\-\/]+$/.test(val) && !val.includes("..")) return true;
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) return true;
    return false;
  }

  function sanitizeSafeMediaUrl(raw, fallback = "") {
    const val = normalizeUrlForCheck(raw);
    return isAllowedMediaSrc(val) ? val : fallback;
  }

  function sanitizeSafeHref(raw, allowMailto = true) {
    const val = normalizeUrlForCheck(raw);
    if (!val) return "";
    const noWs = val.replace(/\s+/g, "");
    if (noWs.startsWith("#")) return val;
    if (/^https?:\/\//i.test(noWs)) return val;
    if (allowMailto && /^mailto:/i.test(noWs)) return val;
    if (!noWs.startsWith("//") && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(noWs)) {
      return val;
    }
    return "";
  }

  let __domPurifyHooksBound = false;

  function ensureDomPurifyHooks() {
    if (__domPurifyHooksBound || typeof window === "undefined" || !window.DOMPurify) return;
    window.DOMPurify.addHook("afterSanitizeAttributes", (node) => {
      if (!node || !node.tagName) return;
      const tag = node.tagName.toUpperCase();

      if (node.attributes) {
        for (let i = node.attributes.length - 1; i >= 0; i--) {
          const attrName = node.attributes[i].name;
          if (/^on/i.test(attrName)) {
            node.removeAttribute(attrName);
          }
        }
      }

      if (node.hasAttribute("href")) {
        const safeHref = sanitizeSafeHref(node.getAttribute("href"), true);
        if (safeHref) {
          node.setAttribute("href", safeHref);
        } else {
          node.removeAttribute("href");
        }
      }

      if (node.hasAttribute("target")) {
        const tgt = String(node.getAttribute("target") || "").trim().toLowerCase();
        if (tgt === "_blank") {
          const existingRel = String(node.getAttribute("rel") || "")
            .split(/\s+/)
            .filter(Boolean);
          if (!existingRel.includes("noopener")) existingRel.push("noopener");
          if (!existingRel.includes("noreferrer")) existingRel.push("noreferrer");
          node.setAttribute("rel", existingRel.join(" "));
        } else if (tgt !== "_self") {
          node.removeAttribute("target");
        }
      }

      if (node.hasAttribute("src")) {
        if (tag === "IMG") {
          const srcVal = normalizeUrlForCheck(node.getAttribute("src"));
          if (isAllowedMediaSrc(srcVal)) {
            node.setAttribute("src", srcVal);
          } else {
            node.removeAttribute("src");
          }
        } else {
          node.removeAttribute("src");
        }
      }

      if (node.hasAttribute("data-media-id")) {
        const mediaId = String(node.getAttribute("data-media-id") || "").trim();
        if (tag !== "IMG" || !/^[A-Za-z0-9_-]{8,64}$/.test(mediaId)) {
          node.removeAttribute("data-media-id");
        }
      }

      if (node.hasAttribute("data-yt-id")) {
        const ytId = String(node.getAttribute("data-yt-id") || "").trim();
        if (!/^[A-Za-z0-9_-]{11}$/.test(ytId)) {
          node.removeAttribute("data-yt-id");
        }
      }
    });
    __domPurifyHooksBound = true;
  }

  function sanitizeRichHtml(dirtyHtml) {
    const raw = String(dirtyHtml || "");
    if (!raw.trim()) return "";
    if (typeof window !== "undefined" && window.DOMPurify && typeof window.DOMPurify.sanitize === "function") {
      ensureDomPurifyHooks();
      return window.DOMPurify.sanitize(raw, {
        FORBID_TAGS: ["script", "iframe", "object", "embed", "svg", "math", "form", "input", "textarea", "style", "video", "source"],
        FORBID_ATTR: [
          "onerror", "onload", "onclick", "onmouseover", "onmouseout", "onmouseenter",
          "onmouseleave", "onfocus", "onblur", "onchange", "onsubmit", "onkeydown",
          "onkeyup", "onkeypress", "formaction"
        ],
        ADD_TAGS: ["figure", "figcaption"],
        ADD_ATTR: ["target", "rel", "data-media-id", "data-yt-id"],
        ALLOW_UNKNOWN_PROTOCOLS: false
      });
    }
    return `<p>${escapeHtml(raw)}</p>`;
  }

  const localMediaFallbackCache = new Map();

  function cacheMediaDataUrl(mediaId, dataUrl) {
    if (!mediaId || !dataUrl) return;
    localMediaFallbackCache.set(String(mediaId), dataUrl);
    if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.cacheMediaImage === "function") {
      window.ThuysTalkFirebase.cacheMediaImage(mediaId, dataUrl);
    }
  }

  function getCachedMediaDataUrl(mediaId) {
    if (!mediaId) return "";
    if (localMediaFallbackCache.has(String(mediaId))) {
      return localMediaFallbackCache.get(String(mediaId)) || "";
    }
    if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getCachedMediaImage === "function") {
      return window.ThuysTalkFirebase.getCachedMediaImage(mediaId) || "";
    }
    return "";
  }

  function prepareRichHtmlForStorage(sanitizedHtml) {
    const html = String(sanitizedHtml || "").trim();
    if (!html) return "";
    let strippedInlineDataCount = 0;
    try {
      const tpl = document.createElement("template");
      tpl.innerHTML = html;
      tpl.content.querySelectorAll("img").forEach((img) => {
        const mediaId = String(img.getAttribute("data-media-id") || "").trim();
        const currentSrc = String(img.getAttribute("src") || "").trim();
        if (mediaId && /^[A-Za-z0-9_-]{8,64}$/.test(mediaId)) {
          if (!currentSrc || /^data:/i.test(currentSrc)) {
            img.removeAttribute("src");
          }
        } else if (/^data:/i.test(currentSrc)) {
          const parentFig = img.closest("figure");
          img.remove();
          if (parentFig && !parentFig.querySelector("img") && !parentFig.querySelector("[data-yt-id]")) {
            parentFig.remove();
          }
          strippedInlineDataCount++;
        }
      });
      if (strippedInlineDataCount > 0) {
        showToast(
          `Đã loại bỏ ${strippedInlineDataCount} ảnh dạng base64 trực tiếp (chỉ giữ ảnh đã nén lưu vào media_images).`
        );
      }
      return tpl.innerHTML.trim();
    } catch (e) {
      let cleaned = html.replace(
        /(<img\b[^>]*?\bdata-media-id=["'][A-Za-z0-9_-]{8,64}["'][^>]*?)\s+src=["']data:[^"']*["']/gi,
        "$1"
      );
      const beforeLen = cleaned.length;
      cleaned = cleaned.replace(/<img\b(?![^>]*\bdata-media-id=)[^>]*\bsrc=["']data:[^"']*["'][^>]*>/gi, "");
      if (cleaned.length !== beforeLen) {
        showToast("Đã loại bỏ ảnh dạng base64 trực tiếp (chỉ giữ ảnh đã nén lưu vào media_images).");
      }
      return cleaned;
    }
  }

  function hydrateMediaImages(rootEl, opts = {}) {
    const scope = rootEl || document;
    const renderYt = opts.renderYoutubePlaceholders !== false;
    if (!scope || typeof scope.querySelectorAll !== "function") return;

    scope.querySelectorAll("img[data-media-id]").forEach((img) => {
      const mediaId = String(img.getAttribute("data-media-id") || "").trim();
      if (!/^[A-Za-z0-9_-]{8,64}$/.test(mediaId)) return;
      const curSrc = img.getAttribute("src") || "";
      if (curSrc.startsWith("data:image/")) return;

      const cached = getCachedMediaDataUrl(mediaId);
      if (cached) {
        const safeCached = sanitizeSafeMediaUrl(cached, "");
        if (safeCached) {
          img.src = safeCached;
          return;
        }
      }

      if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.fetchMediaImage === "function") {
        window.ThuysTalkFirebase.fetchMediaImage(mediaId).then((fetchedUrl) => {
          if (fetchedUrl && img.isConnected) {
            const safeFetched = sanitizeSafeMediaUrl(fetchedUrl, "");
            if (safeFetched) {
              cacheMediaDataUrl(mediaId, safeFetched);
              img.src = safeFetched;
            }
          }
        });
      }
    });

    if (renderYt) {
      scope.querySelectorAll("[data-yt-id]").forEach((node) => {
        if (node.dataset.ytHydrated === "1") return;
        const ytId = String(node.getAttribute("data-yt-id") || "").trim();
        if (!isValidYoutubeId(ytId)) return;
        node.dataset.ytHydrated = "1";
        node.innerHTML = `
          <div style="position:relative; width:100%; max-width:640px; margin:12px auto; aspect-ratio:16/9; border-radius:10px; overflow:hidden; background:#042820;">
            <iframe
              src="https://www.youtube.com/embed/${escapeHtml(ytId)}?rel=0"
              title="YouTube video player"
              frameborder="0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerpolicy="strict-origin-when-cross-origin"
              allowfullscreen
              style="position:absolute; inset:0; width:100%; height:100%; border:0;"
            ></iframe>
          </div>`;
      });
    }
  }

  function isVerifiedHttpUrl(rawUrl) {
    const val = normalizeUrlForCheck(rawUrl);
    if (!val) return false;
    try {
      const parsed = new URL(val);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch (e) {
      return false;
    }
  }

  function renderLegalFieldsCmsMarkup(prefix) {
    const todayStr = new Date().toLocaleDateString("vi-VN");
    return `
      <div class="cms-legal-fields-box" style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:10px; padding:12px 14px; margin:12px 0;">
        <div style="font-size:0.84rem; font-weight:800; color:var(--jade-900); margin-bottom:8px;">
          Thông tin Pháp lý &amp; Hiệu lực (Hiển thị minh bạch dưới nội dung)
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label>Căn cứ pháp lý (Số hiệu văn bản)</label>
            <input type="text" id="${escapeHtml(prefix)}RefNumber" class="form-control" style="background:#fff;" placeholder="VD: QĐ 31/2026/QĐ-TTg, CV 23913/CHQ-GSQL..." />
          </div>
          <div class="form-group">
            <label>Ngày hiệu lực văn bản</label>
            <input type="text" id="${escapeHtml(prefix)}EffectiveDate" class="form-control" style="background:#fff;" placeholder="VD: 01/07/2026" />
          </div>
        </div>
        <div class="form-row-2" style="margin-bottom:0;">
          <div class="form-group">
            <label>Link văn bản gốc (URL https:// hoặc http:// đã xác minh)</label>
            <input type="text" id="${escapeHtml(prefix)}SourceUrl" class="form-control" style="background:#fff;" placeholder="https://vanban.chinhphu.vn/..." />
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <div class="form-group" style="margin-bottom:0;">
              <label>Cập nhật lần cuối</label>
              <input type="text" id="${escapeHtml(prefix)}LastUpdated" class="form-control" style="background:#fff;" value="${escapeHtml(todayStr)}" placeholder="dd/mm/yyyy" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Tình trạng hiệu lực</label>
              <select id="${escapeHtml(prefix)}ValidityStatus" class="form-control" style="background:#fff;">
                <option value="Còn hiệu lực">Còn hiệu lực</option>
                <option value="Sửa đổi/bổ sung">Sửa đổi/bổ sung</option>
                <option value="Hết hiệu lực">Hết hiệu lực</option>
                <option value="Tham khảo thực tiễn">Tham khảo thực tiễn</option>
                <option value="">-- Không chọn --</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function readLegalFieldsFromCms(prefix) {
    const refEl = document.getElementById(prefix + "RefNumber");
    const effEl = document.getElementById(prefix + "EffectiveDate");
    const urlEl = document.getElementById(prefix + "SourceUrl");
    const updEl = document.getElementById(prefix + "LastUpdated");
    const stEl = document.getElementById(prefix + "ValidityStatus");

    const refNumber = refEl ? refEl.value.trim() : "";
    const effectiveDate = effEl ? effEl.value.trim() : "";
    const rawUrl = urlEl ? urlEl.value.trim() : "";
    const lastUpdated = updEl ? updEl.value.trim() : "";
    const validityStatus = stEl ? stEl.value.trim() : "";

    if (rawUrl && !isVerifiedHttpUrl(rawUrl)) {
      return {
        ok: false,
        error: "Link văn bản gốc phải là địa chỉ URL hợp lệ (bắt đầu bằng https:// hoặc http://)."
      };
    }

    return {
      ok: true,
      legalBasis: {
        refNumber,
        effectiveDate,
        sourceUrl: rawUrl ? normalizeUrlForCheck(rawUrl) : ""
      },
      lastUpdated,
      validityStatus
    };
  }

  function fillLegalFieldsToCms(prefix, item) {
    const lb = (item && item.legalBasis) || {};
    const refEl = document.getElementById(prefix + "RefNumber");
    const effEl = document.getElementById(prefix + "EffectiveDate");
    const urlEl = document.getElementById(prefix + "SourceUrl");
    const updEl = document.getElementById(prefix + "LastUpdated");
    const stEl = document.getElementById(prefix + "ValidityStatus");
    if (refEl) refEl.value = lb.refNumber || "";
    if (effEl) effEl.value = lb.effectiveDate || "";
    if (urlEl) urlEl.value = lb.sourceUrl || "";
    if (updEl) updEl.value = (item && item.lastUpdated) || new Date().toLocaleDateString("vi-VN");
    if (stEl) stEl.value = (item && item.validityStatus) !== undefined ? item.validityStatus : "Còn hiệu lực";
  }

  function resetLegalFieldsInCms(prefix) {
    fillLegalFieldsToCms(prefix, {
      legalBasis: { refNumber: "", effectiveDate: "", sourceUrl: "" },
      lastUpdated: new Date().toLocaleDateString("vi-VN"),
      validityStatus: "Còn hiệu lực"
    });
  }

  function renderLegalMetadataBlockHtml(item, fallbackItem = null) {
    const primaryLb = (item && item.legalBasis) || {};
    const backupLb = (fallbackItem && fallbackItem.legalBasis) || {};
    const refNumber = String(primaryLb.refNumber || backupLb.refNumber || "").trim();
    const effectiveDate = String(primaryLb.effectiveDate || backupLb.effectiveDate || "").trim();
    const rawUrl = String(primaryLb.sourceUrl || backupLb.sourceUrl || "").trim();
    const safeUrl = rawUrl && isVerifiedHttpUrl(rawUrl) ? normalizeUrlForCheck(rawUrl) : "";
    const lastUpdated = String((item && item.lastUpdated) || (fallbackItem && fallbackItem.lastUpdated) || "").trim();
    const validityStatus = String((item && item.validityStatus) || (fallbackItem && fallbackItem.validityStatus) || "").trim();

    if (!refNumber && !effectiveDate && !safeUrl && !lastUpdated && !validityStatus) {
      return "";
    }

    let badgeStyle = "background:#ecfdf5; color:#047857; border:1px solid #6ee7b7;";
    if (/hết hiệu lực/i.test(validityStatus)) {
      badgeStyle = "background:#fef2f2; color:#b91c1c; border:1px solid #fca5a5;";
    } else if (/sửa đổi|bổ sung/i.test(validityStatus)) {
      badgeStyle = "background:#fffbeb; color:#b45309; border:1px solid #fcd34d;";
    } else if (/tham khảo/i.test(validityStatus)) {
      badgeStyle = "background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;";
    }

    const parts = [];
    if (refNumber || effectiveDate || safeUrl) {
      const refDisp = refNumber ? `<strong>${escapeHtml(refNumber)}</strong>` : "";
      const effDisp = effectiveDate ? ` (Hiệu lực: ${escapeHtml(effectiveDate)})` : "";
      const linkDisp = safeUrl
        ? ` · <a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0f766e; font-weight:700; text-decoration:underline;">Xem văn bản gốc</a>`
        : "";
      parts.push(`<div><strong>Căn cứ pháp lý:</strong> ${refDisp}${effDisp}${linkDisp}</div>`);
    }
    if (lastUpdated) {
      parts.push(`<div><strong>Cập nhật lần cuối:</strong> ${escapeHtml(lastUpdated)}</div>`);
    }
    if (validityStatus) {
      parts.push(
        `<div><strong>Tình trạng hiệu lực:</strong> <span class="legal-validity-badge" style="display:inline-block; padding:2px 8px; border-radius:999px; font-size:0.75rem; font-weight:800; ${badgeStyle}">${escapeHtml(validityStatus)}</span></div>`
      );
    }

    return `
      <div class="legal-metadata-card" style="margin-top:14px; padding:10px 14px; border-radius:10px; background:#f8fafc; border:1px solid #cbd5e1; font-size:0.82rem; color:#1e293b; display:flex; flex-direction:column; gap:4px;">
        ${parts.join("")}
      </div>
    `;
  }

  function showToast(msg) {
    const el = document.getElementById("toastNotification");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => {
      el.classList.remove("show");
    }, 3800);
  }

  function getPhotoStyle(slotKey) {
    const m = state.media[slotKey] || window.THUYSTALK_DEFAULT_MEDIA[slotKey];
    if (!m) return "";
    const posX = Number.isFinite(Number(m.posX)) ? Number(m.posX) : 50;
    const posY = Number.isFinite(Number(m.posY)) ? Number(m.posY) : 20;
    const scaleNum = Number.isFinite(Number(m.scale)) ? Number(m.scale) : 100;
    const scale = scaleNum / 100;
    return `object-position: ${posX}% ${posY}%; transform: scale(${scale});`;
  }

  function getPhotoUrl(slotKey) {
    const m = state.media[slotKey] || window.THUYSTALK_DEFAULT_MEDIA[slotKey];
    if (!m) return "";
    if (m.mediaId) {
      const cached = getCachedMediaDataUrl(m.mediaId);
      if (cached) return sanitizeSafeMediaUrl(cached, "");
    }
    return sanitizeSafeMediaUrl(m.url, "");
  }

  function getSlotMediaId(slotKey) {
    const m = state.media[slotKey];
    return m && m.mediaId && /^[A-Za-z0-9_-]{8,64}$/.test(String(m.mediaId)) ? String(m.mediaId) : "";
  }

  function isValidYoutubeId(id) {
    return /^[A-Za-z0-9_-]{11}$/.test(String(id || "").trim());
  }

  // Extract 11-char YouTube Video ID and full embed src from ANY input:
  // - Full <iframe src="https://www.youtube.com/embed/89D3QY2Cjs8?si=..." ...></iframe>
  // - Watch link: https://www.youtube.com/watch?v=89D3QY2Cjs8
  // - Share link: https://youtu.be/89D3QY2Cjs8?si=...
  // - Shorts link: https://www.youtube.com/shorts/89D3QY2Cjs8
  function extractYoutubeId(input) {
    const s = String(input || "").trim();
    if (!s) return "";
    if (isValidYoutubeId(s)) return s;
    const iframeSrcMatch = s.match(/src=["']([^"']+)["']/i);
    const target = iframeSrcMatch ? iframeSrcMatch[1] : s;
    const m = target.match(
      /(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})(?:[?&#/]|$)/
    );
    return m && isValidYoutubeId(m[1]) ? m[1] : "";
  }

  function buildYoutubeEmbedSrc(videoObjOrRaw) {
    if (!videoObjOrRaw) return "";
    if (
      typeof videoObjOrRaw === "object" &&
      videoObjOrRaw.youtubeEmbedId &&
      !isValidYoutubeId(videoObjOrRaw.youtubeEmbedId)
    ) {
      return "";
    }
    const raw =
      typeof videoObjOrRaw === "string"
        ? videoObjOrRaw
        : videoObjOrRaw.youtubeEmbedSrc || videoObjOrRaw.youtubeUrl || videoObjOrRaw.youtubeEmbedId || "";
    const s = String(raw || "").trim();
    const ytId = extractYoutubeId(s);
    if (!isValidYoutubeId(ytId)) return "";
    const isNoCookie = /youtube-nocookie\.com\/embed\//i.test(s);
    const host = isNoCookie ? "https://www.youtube-nocookie.com" : "https://www.youtube.com";
    const siMatch = s.match(/[?&]si=([a-zA-Z0-9_-]{1,64})(?:[&#"'\s]|$)/);
    return siMatch
      ? `${host}/embed/${ytId}?si=${siMatch[1]}`
      : `${host}/embed/${ytId}`;
  }

  // ==========================================================================
  // SOCIAL LINKS SVG ICONS & DYNAMIC RENDERER
  // ==========================================================================
  const SOCIAL_PLATFORM_META = {
    youtube: { name: "YouTube", placeholder: "https://youtube.com/@thuystalk" },
    facebook: { name: "Facebook", placeholder: "https://facebook.com/thuystalk" },
    zalo: { name: "Zalo", placeholder: "https://zalo.me/84767648862" },
    tiktok: { name: "TikTok", placeholder: "https://tiktok.com/@thuystalk" },
    linkedin: { name: "LinkedIn", placeholder: "https://linkedin.com/in/thuystalk" },
    instagram: { name: "Instagram", placeholder: "https://instagram.com/thuystalk" },
    email: { name: "Email", placeholder: "mailto:thuystalk.official@gmail.com" },
    website: { name: "Website", placeholder: SITE_URL }
  };

  function getSocialIconSvg(platform) {
    const p = String(platform || "website").toLowerCase();
    switch (p) {
      case "youtube":
        return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>`;
      case "facebook":
        return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.593 1.323-1.325V1.325C24 .593 23.407 0 22.675 0z"/></svg>`;
      case "zalo":
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5C6.75 2.5 2.5 6.3 2.5 11c0 2.68 1.38 5.08 3.55 6.64-.26 1.56-.94 2.86-1.55 3.86 1.88-.18 3.64-.95 4.86-1.76.83.17 1.71.26 2.64.26 5.25 0 9.5-3.8 9.5-8.5S17.25 2.5 12 2.5z" fill="currentColor" stroke="none"/><path d="M7.6 8.6h4.2l-4.2 5.4h4.4" stroke="#fff" stroke-width="1.75"/><path d="M14.2 10.6v3.4m2.6-3.4v3.4" stroke="#fff" stroke-width="1.65"/></svg>`;
      case "tiktok":
        return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z"/></svg>`;
      case "linkedin":
        return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>`;
      case "instagram":
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>`;
      case "email":
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>`;
      default:
        return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`;
    }
  }

  function renderSocialLinks() {
    const containers = document.querySelectorAll(".hero-socials");
    if (!containers.length) return;
    const links = Array.isArray(state.socialLinks) && state.socialLinks.length > 0
      ? state.socialLinks
      : (window.THUYSTALK_DEFAULT_SOCIALS || []);

    const html = links
      .filter((item) => item && item.url)
      .map((item) => {
        const platform = String(item.platform || "website").toLowerCase();
        const label = escapeHtml(item.label || (SOCIAL_PLATFORM_META[platform] ? SOCIAL_PLATFORM_META[platform].name : "Link"));
        const rawSafeUrl = sanitizeSafeHref(item.url, true);
        if (!rawSafeUrl) return "";
        const safeUrl = escapeHtml(rawSafeUrl);
        const isMail = rawSafeUrl.startsWith("mailto:");
        return `<a href="${safeUrl}" ${isMail ? "" : 'target="_blank" rel="noopener noreferrer"'} class="social-pill" data-platform="${escapeHtml(platform)}" title="${label}" aria-label="${label}">${getSocialIconSvg(platform)}</a>`;
      })
      .join("");

    containers.forEach((box) => {
      box.innerHTML = html;
    });
  }

  // ==========================================================================
  // RENDER ALL SECTIONS
  // ==========================================================================
  function renderAll() {
    const t = window.THUYSTALK_I18N[state.lang];
    document.documentElement.lang = state.lang;

    // 1. Header & Nav
    setText("navHome", t.nav.home);
    setText("navExpertise", t.nav.expertise);
    setText("navAbout", t.nav.about);
    setText("navElearning", t.nav.elearning);
    setText("navVideo", t.nav.video);
    setText("navArticles", t.nav.articles);
    setText("navNotebook", t.nav.notebook);
    setText("navConsult", t.nav.consult);
    setText("headerCtaBtn", t.nav.ctaTop);

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === state.lang);
    });

    // 2. Hero
    setText("heroGreetingText", t.hero.greeting);
    setText("heroFirstName", t.hero.firstName + " ");
    setText("heroHighlightName", t.hero.highlightName);
    setText("heroRole", t.hero.role);
    setText("heroBio", t.hero.bio);
    setText("heroBtnPrimary", t.hero.btnPrimary);
    setText("heroBtnSecondary", t.hero.btnSecondary);
    setText("heroScriptText", t.hero.scriptNote);
    setText("heroFloatingTitle", t.hero.floatingTitle);
    setText("heroFloatingSub", t.hero.floatingSub);
    renderSocialLinks();

    applySlotPhoto("heroPortraitImg", "heroPortrait");
    applySlotPhoto("aboutSpeakerImg", "aboutSpeaker");
    applySlotPhoto("customsAwardImg", "customsAward");
    applySlotPhoto("consultHostImg", "consultHost");

    // 3. Expertise Section (Typographic 01-04, Zero Icons)
    setText("expEyebrow", t.expertise.eyebrow);
    setText("expTitle", t.expertise.title);
    setText("expDesc", t.expertise.desc);
    setText("expExploreBtn", t.expertise.btnExplore);

    const expGrid = document.getElementById("expertiseCardsGrid");
    if (expGrid) {
      expGrid.innerHTML = t.expertise.cards
        .map(
          (c) => `
        <article class="expertise-card">
          <div>
            <div class="exp-num-badge ${c.tone === "orange" ? "exp-num-orange" : "exp-num-jade"}">${c.code}</div>
            <h3>${c.title}</h3>
            <p>${c.desc}</p>
          </div>
          <span class="exp-tag">${c.tag}</span>
        </article>`
        )
        .join("");
    }

    // 4. About Section
    setText("aboutScriptCallout", t.about.scriptCallout);
    setText("aboutExpYears", t.about.expYears);
    setText("aboutExpLabel", t.about.expLabel);
    setText("aboutMiniCaption", t.about.miniCaption);
    setText("aboutEyebrow", t.about.eyebrow);
    setText("aboutTitle", t.about.title);
    setText("aboutSubtitle", t.about.subtitle);
    setText("aboutP1", t.about.p1);
    setText("aboutP2", t.about.p2);
    setText("aboutBtnConnect", t.about.btnConnect);

    const msList = document.getElementById("aboutMilestonesList");
    if (msList) {
      msList.innerHTML = t.about.milestones.map((m) => `<li>${m}</li>`).join("");
    }

    const statsRow = document.getElementById("aboutStatsRow");
    if (statsRow) {
      statsRow.innerHTML = t.about.stats
        .map(
          (s) => `
        <div class="stat-item">
          <div class="stat-val">${s.val}</div>
          <div class="stat-lbl">${s.lbl}</div>
        </div>`
        )
        .join("");
    }

    // 5. E-Learning Section
    renderElearningSection(t);

    // 6. Video Section
    renderVideoSection(t);

    // 7. Articles Section
    renderArticlesSection(t);

    // 8. NotebookLM & AI Knowledge Section
    renderNotebookSection(t);

    // 9. Consultation Section
    renderConsultSection(t);
    renderTriageBar();
    syncMobileDrawerLanguage();
    syncAdminPhotoControls();
  }

  function renderTriageBar() {
    const labelEl = document.getElementById("heroTriageLabel");
    const gridEl = document.getElementById("heroTriageGrid");
    if (!labelEl || !gridEl) return;
    const isEn = state.lang === "en";
    labelEl.textContent = isEn ? "What do you need?" : "Bạn cần gì?";
    const copy = {
      policy: {
        title: isEn ? "Latest Policies & Rulings" : "Chính sách & Quy định mới",
        sub: isEn ? "New customs official letters & port clearance rules" : "Công văn hải quan & quy định cửa khẩu mới"
      },
      hs: {
        title: isEn ? "Clearance SOP & HS Code" : "Quy trình Thông quan & Mã HS",
        sub: isEn ? "AI lookup across 6 GRI rules & import/export procedures" : "Tra cứu AI 6 quy tắc GRI & thủ tục XNK"
      },
      risk: {
        title: isEn ? "Cross-Border Procurement Risks" : "Rủi ro Mua hàng Quốc tế",
        sub: isEn ? "Legal defense & post-clearance audit case studies" : "Case study phòng vệ pháp lý & hậu kiểm"
      },
      docs: {
        title: isEn ? "Shipping Document Check" : "Kiểm tra Bộ chứng từ",
        sub: isEn
          ? "AI cross-check, only sent to Thuy when you choose"
          : "AI đối chiếu, chỉ gửi Thúy khi bạn chọn"
      }
    };
    gridEl.querySelectorAll("[data-triage-key]").forEach((card) => {
      const item = copy[card.dataset.triageKey];
      if (!item) return;
      const tEl = card.querySelector(".triage-title");
      const sEl = card.querySelector(".triage-sub");
      if (tEl) tEl.textContent = item.title;
      if (sEl) sEl.textContent = item.sub;
    });
  }

  function initMobileNavigation() {
    const header = document.querySelector(".site-header");
    const mainNav = header ? header.querySelector(".main-nav") : null;
    const headerActions = header ? header.querySelector(".header-actions") : null;
    if (!header || !mainNav || !headerActions) return;
    if (document.getElementById("mobileNavToggleBtn")) return;

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.id = "mobileNavToggleBtn";
    toggleBtn.className = "mobile-nav-toggle";
    toggleBtn.setAttribute("aria-label", state.lang === "en" ? "Open navigation menu" : "Mở menu điều hướng");
    toggleBtn.setAttribute("aria-expanded", "false");
    toggleBtn.setAttribute("aria-controls", "mobileNavDrawer");
    toggleBtn.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>`;
    headerActions.appendChild(toggleBtn);

    const backdrop = document.createElement("div");
    backdrop.id = "mobileNavBackdrop";
    backdrop.className = "mobile-nav-backdrop";

    const drawer = document.createElement("aside");
    drawer.id = "mobileNavDrawer";
    drawer.className = "mobile-nav-drawer";
    drawer.setAttribute("aria-hidden", "true");

    const ctaEl = document.getElementById("headerCtaBtn");
    const ctaHref = (ctaEl && ctaEl.getAttribute("href")) || "index.html#tu-van";
    const ctaText = (ctaEl && ctaEl.textContent.trim()) || "Nhận tài liệu & Tư vấn";

    drawer.innerHTML = `
      <div class="mobile-nav-drawer-head">
        <strong style="color:var(--jade-900); font-size:0.98rem;">ThuysTalk Menu</strong>
        <button type="button" id="mobileNavCloseBtn" class="mobile-nav-close" aria-label="Đóng menu">&times;</button>
      </div>
      <nav class="mobile-nav-links" id="mobileNavLinksWrap" aria-label="Mobile Navigation"></nav>
      <a href="${escapeHtml(ctaHref)}" class="btn btn-primary btn-sm mobile-nav-cta" id="mobileDrawerCtaBtn" style="width:100%; justify-content:center;">${escapeHtml(ctaText)}</a>
    `;

    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);

    function openDrawer() {
      syncMobileDrawerLanguage();
      drawer.classList.add("open");
      backdrop.classList.add("open");
      drawer.setAttribute("aria-hidden", "false");
      toggleBtn.setAttribute("aria-expanded", "true");
    }

    function closeDrawer(restoreFocus = true) {
      const wasOpen = drawer.classList.contains("open");
      drawer.classList.remove("open");
      backdrop.classList.remove("open");
      drawer.setAttribute("aria-hidden", "true");
      toggleBtn.setAttribute("aria-expanded", "false");
      if (restoreFocus && wasOpen && typeof toggleBtn.focus === "function") {
        toggleBtn.focus();
      }
    }

    toggleBtn.addEventListener("click", () => {
      if (drawer.classList.contains("open")) closeDrawer();
      else openDrawer();
    });

    const closeBtn = drawer.querySelector("#mobileNavCloseBtn");
    if (closeBtn) closeBtn.addEventListener("click", () => closeDrawer(true));
    backdrop.addEventListener("click", () => closeDrawer(true));
    document.getElementById("mobileDrawerCtaBtn").addEventListener("click", () => closeDrawer(false));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && drawer.classList.contains("open")) closeDrawer(true);
    });

    drawer.__closeDrawer = closeDrawer;
    syncMobileDrawerLanguage();
  }

  function syncMobileDrawerLanguage() {
    const mainNav = document.querySelector(".site-header .main-nav");
    const linksWrap = document.getElementById("mobileNavLinksWrap");
    const drawer = document.getElementById("mobileNavDrawer");
    if (!mainNav || !linksWrap || !drawer) return;

    const links = Array.from(mainNav.querySelectorAll("a.nav-link"));
    linksWrap.innerHTML = links
      .map((a) => {
        const href = a.getAttribute("href") || "#";
        const isActive = a.classList.contains("active");
        return `<a href="${escapeHtml(href)}" class="mobile-nav-link ${isActive ? "active" : ""}">${escapeHtml(a.textContent.trim())}</a>`;
      })
      .join("");

    linksWrap.querySelectorAll("a.mobile-nav-link").forEach((a) => {
      a.addEventListener("click", () => {
        if (typeof drawer.__closeDrawer === "function") drawer.__closeDrawer(false);
      });
    });

    const ctaEl = document.getElementById("headerCtaBtn");
    const drawerCta = document.getElementById("mobileDrawerCtaBtn");
    if (ctaEl && drawerCta) {
      drawerCta.textContent = ctaEl.textContent.trim();
      drawerCta.setAttribute("href", ctaEl.getAttribute("href") || "index.html#tu-van");
    }
  }

  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function applySlotPhoto(imgId, slotKey) {
    const img = document.getElementById(imgId);
    if (!img) return;
    const mediaId = getSlotMediaId(slotKey);
    if (mediaId) {
      img.setAttribute("data-media-id", mediaId);
    } else {
      img.removeAttribute("data-media-id");
    }
    const url = getPhotoUrl(slotKey);
    if (url) img.src = url;
    img.setAttribute("style", getPhotoStyle(slotKey));
    if (mediaId && !url) {
      hydrateMediaImages(img.parentElement || document);
    }
  }

  // ==========================================================================
  // 5. E-LEARNING SECTION & MULTI-QUESTION MINI TEST CLASSROOM
  // ==========================================================================
  function persistLearnerProgressIfSignedIn() {
    if (
      state.learnerUid &&
      state.learnerEmail &&
      window.ThuysTalkFirebase &&
      typeof window.ThuysTalkFirebase.saveLearnerProgress === "function"
    ) {
      window.ThuysTalkFirebase
        .saveLearnerProgress(state.learnerEmail, state.completedLessons)
        .catch(() => {});
    }
  }

  function getCourseProgress(course) {
    const total = course.lessons ? course.lessons.length : 0;
    if (!total) return 0;
    let done = 0;
    course.lessons.forEach((l) => {
      if (state.completedLessons[l.id]) done++;
    });
    return Math.round((done / total) * 100);
  }

  const carouselSyncCallbacks = new Map();
  let __carouselResizeBound = false;

  function setupHorizontalCarouselControls({ gridId, sectionSel, itemSelector, allHref }) {
    const grid = document.getElementById(gridId);
    if (!grid) return;
    const items = Array.from(grid.querySelectorAll(itemSelector));
    const total = items.length;

    let wrap = grid.parentElement;
    if (!wrap || !wrap.classList.contains("carousel-track-wrap")) {
      wrap = document.createElement("div");
      wrap.className = "carousel-track-wrap";
      if (grid.parentNode) {
        grid.parentNode.insertBefore(wrap, grid);
      }
      wrap.appendChild(grid);
    }

    Array.from(wrap.children).forEach((ch) => {
      if (ch.classList && ch.classList.contains("carousel-edge-btn")) ch.remove();
    });

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "carousel-edge-btn prev is-hidden";
    prevBtn.setAttribute("aria-label", state.lang === "en" ? "Scroll left" : "Trượt sang trái");
    prevBtn.innerHTML = "&lsaquo;";

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.className = "carousel-edge-btn next is-hidden";
    nextBtn.setAttribute("aria-label", state.lang === "en" ? "Scroll right" : "Trượt sang phải");
    nextBtn.innerHTML = "&rsaquo;";

    wrap.appendChild(prevBtn);
    wrap.appendChild(nextBtn);

    let miniPrev = null;
    let miniNext = null;
    let counterPill = null;

    if (isHomePage() && sectionSel) {
      const bar = document.querySelector(`${sectionSel} .section-header-bar`);
      if (bar) {
        bar.querySelectorAll(":scope > a.btn").forEach((a) => {
          a.style.display = "none";
        });
        const oldControls = bar.querySelector(".carousel-header-controls");
        if (oldControls) oldControls.remove();

        if (total > 0) {
          const controls = document.createElement("div");
          controls.className = "carousel-header-controls";
          controls.innerHTML = `
            <button type="button" class="carousel-nav-mini-btn carousel-mini-prev" aria-label="${state.lang === "en" ? "Previous item" : "Xem mục trước"}">&lsaquo;</button>
            <span class="carousel-counter-pill">1/${total}</span>
            <button type="button" class="carousel-nav-mini-btn carousel-mini-next" aria-label="${state.lang === "en" ? "Next item" : "Xem mục tiếp"}">&rsaquo;</button>
            <a href="${escapeHtml(allHref)}" class="carousel-all-link">${state.lang === "en" ? "All →" : "Tất cả →"}</a>
          `;
          bar.appendChild(controls);
          miniPrev = controls.querySelector(".carousel-mini-prev");
          miniNext = controls.querySelector(".carousel-mini-next");
          counterPill = controls.querySelector(".carousel-counter-pill");
        }
      }
    }

    const getStep = () => {
      const first = items[0];
      if (first && first.offsetWidth > 0) return first.offsetWidth + 10;
      return Math.max(220, Math.round(grid.clientWidth * 0.8));
    };

    const scrollByStep = (dir) => {
      const step = getStep();
      const maxScroll = Math.max(0, grid.scrollWidth - grid.clientWidth);
      if (dir > 0 && grid.scrollLeft >= maxScroll - 8) {
        grid.scrollTo({ left: 0, behavior: "smooth" });
      } else if (dir < 0 && grid.scrollLeft <= 6) {
        grid.scrollTo({ left: maxScroll, behavior: "smooth" });
      } else {
        grid.scrollBy({ left: dir * step, behavior: "smooth" });
      }
    };

    const syncUi = () => {
      const canScroll = total > 1 && grid.scrollWidth > grid.clientWidth + 6;
      const step = getStep();
      const maxScroll = Math.max(0, grid.scrollWidth - grid.clientWidth);
      let idx = 1;
      if (canScroll && step > 0) {
        if (grid.scrollLeft >= maxScroll - 8) idx = total;
        else idx = Math.min(total, Math.max(1, Math.round(grid.scrollLeft / step) + 1));
      }
      if (counterPill) {
        counterPill.textContent = `${idx}/${total}`;
        counterPill.style.display = canScroll ? "" : "none";
      }
      if (miniPrev) miniPrev.style.display = canScroll ? "" : "none";
      if (miniNext) miniNext.style.display = canScroll ? "" : "none";
      prevBtn.classList.toggle("is-hidden", !canScroll || grid.scrollLeft <= 6);
      nextBtn.classList.toggle("is-hidden", !canScroll || grid.scrollLeft >= maxScroll - 6);
    };

    prevBtn.addEventListener("click", () => scrollByStep(-1));
    nextBtn.addEventListener("click", () => scrollByStep(1));
    if (miniPrev) miniPrev.addEventListener("click", () => scrollByStep(-1));
    if (miniNext) miniNext.addEventListener("click", () => scrollByStep(1));

    grid.__carouselSync = syncUi;
    if (!grid.dataset.carouselBound) {
      grid.dataset.carouselBound = "1";
      grid.addEventListener("scroll", () => {
        if (typeof grid.__carouselSync === "function") grid.__carouselSync();
      }, { passive: true });
    }

    carouselSyncCallbacks.set(gridId, syncUi);
    if (!__carouselResizeBound) {
      __carouselResizeBound = true;
      window.addEventListener("resize", () => {
        carouselSyncCallbacks.forEach((fn) => fn());
      }, { passive: true });
    }

    syncUi();
    if (typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(syncUi);
    }
    window.setTimeout(syncUi, 60);
  }

  function renderElearningSection(t) {
    setText("elearnEyebrow", t.elearning.eyebrow);
    setText("elearnTitle", t.elearning.title);
    setText("elearnDesc", t.elearning.desc);

    const banner = document.getElementById("learnerStatusBanner");
    if (banner) {
      if (state.learnerEmail) {
        const displayName = state.learnerName || localStorage.getItem(STORAGE_KEYS.LEARNER_NAME) || state.learnerEmail.split("@")[0];
        banner.innerHTML = `
          <div class="learner-info">
            <div class="learner-badge-code">EDU</div>
            <div>
              <h4>Xin chào, <span class="text-orange">${escapeHtml(displayName)}</span>!</h4>
              <p style="font-size:0.83rem; margin:0; line-height:1.45;">Tài khoản: <strong>${escapeHtml(state.learnerEmail)}</strong> · Tiến trình học tập &amp; tài liệu mở khóa tự động.</p>
            </div>
          </div>
          <div class="learner-email-form" style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <button type="button" class="btn btn-jade btn-sm" id="bannerProfileBtn">
              Hồ Sơ Cá Nhân
            </button>
            <button type="button" class="btn btn-outline btn-sm" id="bannerLogoutBtn">
              Đăng Xuất
            </button>
          </div>`;
        const profileBtn = document.getElementById("bannerProfileBtn");
        if (profileBtn) {
          profileBtn.addEventListener("click", () => openUserProfileModal("info"));
        }
        const logoutBtn = document.getElementById("bannerLogoutBtn");
        if (logoutBtn) {
          logoutBtn.addEventListener("click", async () => {
            if (window.ThuysTalkFirebase) {
              await window.ThuysTalkFirebase.logoutLearner();
            }
            clearLearnerClientState();
            showToast("Đã đăng xuất tài khoản thành công.");
          });
        }
      } else {
        banner.innerHTML = `
          <div class="learner-info">
            <div class="learner-badge-code">EDU</div>
            <div>
              <h4>Đăng ký hoặc Đăng nhập để lưu tiến độ học &amp; tải bộ tài liệu gốc</h4>
              <p style="font-size:0.83rem; margin:0; line-height:1.45;">Tài khoản hoàn toàn miễn phí. Đăng nhập để lưu tiến độ, làm Mini Test và tải biểu mẫu, checklist chuyên ngành.</p>
            </div>
          </div>
          <div class="learner-email-form" style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
            <button type="button" class="btn btn-jade btn-sm" id="bannerLoginBtn">
              Đăng Nhập Tài Khoản
            </button>
            <button type="button" class="btn btn-outline btn-sm" id="bannerRegisterBtn">
              Đăng Ký Tài Khoản Mới
            </button>
          </div>`;
        const loginBtn = document.getElementById("bannerLoginBtn");
        if (loginBtn) {
          loginBtn.addEventListener("click", () => openLearnerAuthModal("login"));
        }
        const regBtn = document.getElementById("bannerRegisterBtn");
        if (regBtn) {
          regBtn.addEventListener("click", () => openLearnerAuthModal("register"));
        }
      }
    }

    const grid = document.getElementById("coursesGrid");
    if (!grid) return;

    const displayedCourses = isHomePage() ? state.courses.slice(0, 3) : state.courses;

    if (!displayedCourses.length) {
      grid.innerHTML = `
        <div class="empty-state-card" style="grid-column:1 / -1; background:#fff; border:1px dashed var(--border-subtle); border-radius:16px; padding:32px 20px; text-align:center; color:var(--ink-600);">
          <strong style="display:block; color:var(--jade-900); font-size:1rem; margin-bottom:6px;">
            ${state.lang === "en" ? "No courses available yet" : "Chưa có tài liệu nào"}
          </strong>
          <span style="font-size:0.88rem;">
            ${state.lang === "en" ? "New practical modules and templates will be published here soon." : "Các chuyên đề Tài liệu & Mini Test mới sẽ được cập nhật sớm."}
          </span>
        </div>`;
      return;
    }

    grid.innerHTML = displayedCourses
      .map((c) => {
        const pct = Number(getCourseProgress(c)) || 0;
        const slotKey = c.photoSlot || "aboutSpeaker";
        const slotMediaId = c.customCover ? "" : getSlotMediaId(slotKey);
        const photoUrl = sanitizeSafeMediaUrl(c.customCover || getPhotoUrl(slotKey), "assets/images/about-speaker.webp");
        const photoStyle = c.customCover ? "" : getPhotoStyle(slotKey);
        const titleText = typeof c.title === "object" ? c.title[state.lang] || c.title.vi : c.title;
        const descText = typeof c.desc === "object" ? c.desc[state.lang] || c.desc.vi : c.desc;
        const metaText = typeof c.meta === "object" ? c.meta[state.lang] || c.meta.vi : c.meta;
        const badgeText = typeof c.badge === "object" ? c.badge[state.lang] || c.badge.vi : c.badge;
        const delivText = typeof c.deliverable === "object" ? c.deliverable[state.lang] || c.deliverable.vi : c.deliverable;
        const cAtts = getPublicAttachments(c);

        return `
        <article class="course-card">
          <div class="course-thumb editable-photo-wrap">
            <img src="${escapeHtml(photoUrl)}" ${slotMediaId ? `data-media-id="${escapeHtml(slotMediaId)}"` : ""} alt="${escapeHtml(titleText)}" style="${photoStyle}" />
            <span class="course-badge-top">${escapeHtml(badgeText)}</span>
            ${
              c.photoSlot && isVerifiedAdminSession()
                ? `<button type="button" class="photo-change-trigger" data-slot="${escapeHtml(c.photoSlot)}">
                    ${state.lang === "vi" ? "Đổi ảnh" : "Change Photo"}
                   </button>`
                : ""
            }
          </div>
          <div class="course-body">
            <div class="course-meta">${escapeHtml(metaText)}</div>
            <h3 class="course-title">${escapeHtml(titleText)}</h3>
            <p class="course-desc">${escapeHtml(descText)}</p>
            <div class="course-deliverable-box">${escapeHtml(delivText)}</div>
            <div class="course-progress-wrap">
              <div class="course-progress-label">
                <span>${state.lang === "vi" ? "Tiến độ hoàn thành" : "Completion Progress"}</span>
                <span>${pct}%</span>
              </div>
              <div class="course-progress-bar">
                <div class="course-progress-fill" style="width: ${pct}%"></div>
              </div>
            </div>
            ${
              cAtts.length > 0
                ? `<div class="course-actions">
                    <button type="button" class="btn btn-primary btn-sm open-course-btn" data-course="${escapeHtml(c.id)}">
                      ${t.elearning.btnStartCourse}
                    </button>
                    <button type="button" class="btn btn-outline-orange btn-sm send-kit-btn" data-course="${escapeHtml(c.id)}">
                      ${state.lang === "en" ? "Download: " : "Tải: "}${escapeHtml(cAtts[0].name)}${cAtts.length > 1 ? ` (+${cAtts.length - 1})` : ""}
                    </button>
                  </div>`
                : `<div class="course-actions">
                    <button type="button" class="btn btn-primary btn-sm open-course-btn" data-course="${escapeHtml(c.id)}">
                      ${t.elearning.btnStartCourse}
                    </button>
                  </div>`
            }
          </div>
        </article>`;
      })
      .join("");

    grid.querySelectorAll(".open-course-btn").forEach((btn) => {
      btn.addEventListener("click", () => openCourseClassroom(btn.dataset.course));
    });

    grid.querySelectorAll(".send-kit-btn").forEach((btn) => {
      btn.addEventListener("click", () => handleSendCourseKit(btn.dataset.course));
    });

    bindPhotoTriggers(grid);
    hydrateMediaImages(grid);
    setupHorizontalCarouselControls({
      gridId: "coursesGrid",
      sectionSel: "#hoc",
      itemSelector: ".course-card",
      allHref: "elearning.html"
    });
  }

  function getNextUnfinishedLessonIndex(course) {
    if (!course || !Array.isArray(course.lessons) || !course.lessons.length) return 0;
    const savedIdx = state.lastLessonMap && typeof state.lastLessonMap[course.id] === "number"
      ? state.lastLessonMap[course.id]
      : null;
    if (savedIdx !== null && savedIdx >= 0 && savedIdx < course.lessons.length) {
      const savedLesson = course.lessons[savedIdx];
      if (savedLesson && !state.completedLessons[savedLesson.id]) {
        return savedIdx;
      }
    }
    const firstUnfinished = course.lessons.findIndex((l) => !state.completedLessons[l.id]);
    return firstUnfinished >= 0 ? firstUnfinished : 0;
  }

  function saveLastLessonIndex(courseId, lessonIndex) {
    if (!courseId || typeof lessonIndex !== "number") return;
    state.lastLessonMap[courseId] = lessonIndex;
    try {
      localStorage.setItem(STORAGE_KEYS.LAST_LESSON_MAP, JSON.stringify(state.lastLessonMap));
    } catch (e) {}
  }

  function openCourseClassroom(courseId, explicitLessonIdx = null) {
    const course = state.courses.find((c) => c.id === courseId);
    if (!course) return;
    const totalLessons = (course.lessons && course.lessons.length) || 1;
    let targetIdx =
      explicitLessonIdx !== null && explicitLessonIdx !== undefined && !isNaN(Number(explicitLessonIdx))
        ? Math.max(0, Math.min(totalLessons - 1, parseInt(explicitLessonIdx, 10)))
        : getNextUnfinishedLessonIndex(course);

    const modalEl = document.getElementById("classroomModal");
    if (!modalEl) {
      window.location.href = `elearning.html?openCourse=${encodeURIComponent(courseId)}&lesson=${targetIdx}`;
      return;
    }

    state.activeCourseId = courseId;
    state.activeLessonIndex = targetIdx;
    saveLastLessonIndex(courseId, targetIdx);
    renderClassroomModal();
    modalEl.classList.add("open");
  }

  function renderClassroomModal() {
    const course = state.courses.find((c) => c.id === state.activeCourseId);
    if (!course || !course.lessons || !course.lessons.length) return;
    const lesson = course.lessons[state.activeLessonIndex] || course.lessons[0];
    const isDone = !!state.completedLessons[lesson.id];

    const cTitle = typeof course.title === "object" ? course.title[state.lang] || course.title.vi : course.title;
    const lTitle = typeof lesson.title === "object" ? lesson.title[state.lang] || lesson.title.vi : lesson.title;
    const lSummary = typeof lesson.summary === "object" ? lesson.summary[state.lang] || lesson.summary.vi : lesson.summary;
    const lContent = typeof lesson.content === "object" ? lesson.content[state.lang] || lesson.content.vi : lesson.content;
    const lExercise = lesson.exercise
      ? typeof lesson.exercise === "object"
        ? lesson.exercise[state.lang] || lesson.exercise.vi
        : lesson.exercise
      : "";
    const cDeliv = typeof course.deliverable === "object" ? course.deliverable[state.lang] || course.deliverable.vi : course.deliverable;

    document.getElementById("classroomModalTitle").textContent = cTitle;

    const lessonTabs = course.lessons
      .map((l, idx) => {
        const doneTag = state.completedLessons[l.id] ? "[Đã học] " : "";
        const durText = String(l.duration || "").trim();
        return `
        <button type="button" class="filter-tab ${idx === state.activeLessonIndex ? "active" : ""}" data-lidx="${idx}">
          ${doneTag}${state.lang === "vi" ? "Bài" : "Lesson"} ${idx + 1}${durText ? ` (${escapeHtml(durText)})` : ""}
        </button>`;
      })
      .join("");

    // Support multi-question miniTest array
    const miniTestArr = Array.isArray(lesson.miniTest)
      ? lesson.miniTest
      : lesson.quiz
      ? [lesson.quiz]
      : [];

    const quizHtml = miniTestArr.length
      ? `
      <div class="quiz-box" id="lessonQuizBox">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <h4 style="color:var(--jade-900); font-size:1.05rem;">
            ${state.lang === "vi" ? `Bộ Mini Test Kiểm Tra Kiến Thức (${miniTestArr.length} câu hỏi)` : `Knowledge Check Mini Test (${miniTestArr.length} Questions)`}
          </h4>
          <span style="font-size:0.78rem; font-weight:700; color:var(--orange-600);">
            ${state.lang === "vi" ? "Chọn đáp án để chấm điểm tức thì" : "Select an option for instant grading"}
          </span>
        </div>
        ${miniTestArr
          .map((qItem, qIdx) => {
            const qText = typeof qItem.q === "object" ? qItem.q[state.lang] || qItem.q.vi : qItem.q;
            const opts = Array.isArray(qItem.options)
              ? qItem.options
              : qItem.options[state.lang] || qItem.options.vi || [];
            return `
            <div class="quiz-question-card" data-qcard="${qIdx}">
              <p style="font-weight:800; color:var(--ink-900); margin-bottom:8px;">${escapeHtml(qText)}</p>
              <div class="quiz-options-group">
                ${opts
                  .map(
                    (opt, oIdx) => `
                  <button type="button" class="quiz-option" data-qidx="${qIdx}" data-oidx="${oIdx}">${escapeHtml(opt)}</button>`
                  )
                  .join("")}
              </div>
              <div class="quiz-feedback" id="quizFb_${qIdx}" style="margin-top:10px; font-size:0.84rem; font-weight:700;"></div>
            </div>`;
          })
          .join("")}
      </div>`
      : "";

    const exerciseHtml = lExercise
      ? `
      <div class="cms-panel-box" style="margin-top:18px; border-left:4px solid var(--orange-500); background:var(--orange-50);">
        <h4 style="color:var(--orange-700); font-size:0.95rem; margin-bottom:6px;">
          ${state.lang === "vi" ? "Bài Tập Thực Hành Ứng Dụng Thực Tế" : "Actionable Practical Exercise"}
        </h4>
        <p style="font-size:0.88rem; color:var(--ink-800);">${escapeHtml(lExercise)}</p>
      </div>`
      : "";

    const cAtts = getPublicAttachments(course);
    const courseAttButtonsHtml = cAtts
      .map(
        (att, idx) => `
          <button type="button" class="btn btn-primary btn-sm course-att-download-btn" data-course-att-idx="${idx}">
            ${state.lang === "en" ? "Download: " : "Tải: "}${escapeHtml(att.name)}
          </button>`
      )
      .join("");

    const courseIdx = state.courses.findIndex((c) => c.id === course.id);
    const totalLessons = course.lessons.length;
    const hasPrev = state.activeLessonIndex > 0 || state.courses.length > 1;
    const hasNext = state.activeLessonIndex < totalLessons - 1 || state.courses.length > 1;
    const lessonNavHtml = hasPrev || hasNext
      ? `
      <div class="reader-modal-nav">
        <button type="button" class="reader-nav-btn prev" id="modalPrevLessonBtn">
          &lsaquo; ${state.activeLessonIndex > 0 ? (state.lang === "en" ? "Prev lesson" : "Bài học trước") : (state.lang === "en" ? "Prev module" : "Chuyên đề trước")}
        </button>
        <span class="reader-nav-index">${state.lang === "en" ? "Lesson" : "Bài"} ${state.activeLessonIndex + 1}/${totalLessons}</span>
        <button type="button" class="reader-nav-btn next" id="modalNextLessonBtn">
          ${state.activeLessonIndex < totalLessons - 1 ? (state.lang === "en" ? "Next lesson" : "Bài học tiếp") : (state.lang === "en" ? "Next module" : "Chuyên đề tiếp")} &rsaquo;
        </button>
      </div>`
      : "";

    const bodyEl = document.getElementById("classroomModalBody");
    bodyEl.innerHTML = `
      <div class="filter-tabs" style="margin-bottom:20px;">${lessonTabs}</div>
      <div class="reader-content">
        <h2>${escapeHtml(lTitle)}</h2>
        <p style="color:var(--jade-700); font-weight:700;">${escapeHtml(lSummary)}</p>
        <hr style="border:none; border-top:1px solid var(--ink-200); margin:16px 0;" />
        ${sanitizeRichHtml(lContent)}
        ${renderLegalMetadataBlockHtml(lesson, course)}
      </div>
      ${exerciseHtml}
      ${quizHtml}
      <div class="material-lead-box" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:14px;">
        <div>
          <strong style="color:var(--jade-900); display:block;">${escapeHtml(cDeliv)}</strong>
          <span style="font-size:0.82rem; color:var(--ink-600);">
            ${
              state.learnerEmail
                ? state.lang === "vi"
                  ? `Đang lưu tiến độ cho: ${escapeHtml(state.learnerEmail)}`
                  : `Saving progress for: ${escapeHtml(state.learnerEmail)}`
                : state.lang === "vi"
                ? "Đăng nhập để lưu tiến độ học tập" + (cAtts.length ? " và tải các tài liệu đính kèm." : ".")
                : "Sign in to save learning progress" + (cAtts.length ? " and download attached files." : ".")
            }
          </span>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button type="button" class="btn ${isDone ? "btn-jade" : "btn-outline"} btn-sm" id="toggleLessonDoneBtn">
            ${
              isDone
                ? state.lang === "vi"
                  ? "Đã hoàn thành Mini Test"
                  : "Lesson Completed"
                : state.lang === "vi"
                ? "Đánh dấu hoàn thành & Lưu tiến độ"
                : "Mark Complete & Save Progress"
            }
          </button>
          ${courseAttButtonsHtml}
        </div>
      </div>
      ${lessonNavHtml}`;

    bodyEl.querySelectorAll("[data-lidx]").forEach((b) => {
      b.addEventListener("click", () => {
        state.activeLessonIndex = parseInt(b.dataset.lidx, 10);
        saveLastLessonIndex(course.id, state.activeLessonIndex);
        renderClassroomModal();
      });
    });

    hydrateMediaImages(bodyEl);

    bodyEl.querySelectorAll(".quiz-option").forEach((optBtn) => {
      optBtn.addEventListener("click", () => {
        const qIdx = parseInt(optBtn.dataset.qidx, 10);
        const picked = parseInt(optBtn.dataset.oidx, 10);
        const qItem = miniTestArr[qIdx];
        if (!qItem) return;
        const correct = qItem.correctIndex;
        const card = bodyEl.querySelector(`[data-qcard="${qIdx}"]`);
        card.querySelectorAll(".quiz-option").forEach((b, i) => {
          b.classList.remove("correct", "wrong");
          if (i === correct) b.classList.add("correct");
          else if (i === picked) b.classList.add("wrong");
        });
        const fb = document.getElementById("quizFb_" + qIdx);
        const expText = typeof qItem.explanation === "object" ? qItem.explanation[state.lang] || qItem.explanation.vi : qItem.explanation;
        if (picked === correct) {
          fb.style.color = "var(--jade-800)";
          fb.textContent = expText;
          state.completedLessons[lesson.id] = true;
          localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(state.completedLessons));
          persistLearnerProgressIfSignedIn();
          renderElearningSection(window.THUYSTALK_I18N[state.lang]);
        } else {
          fb.style.color = "#B91C1C";
          fb.textContent =
            state.lang === "vi"
              ? "Chưa chính xác — hãy xem đáp án đúng được tô màu xanh."
              : "Not quite right — check the highlighted green answer.";
        }
      });
    });

    document.getElementById("toggleLessonDoneBtn").addEventListener("click", () => {
      state.completedLessons[lesson.id] = !state.completedLessons[lesson.id];
      localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(state.completedLessons));
      persistLearnerProgressIfSignedIn();
      renderClassroomModal();
      renderElearningSection(window.THUYSTALK_I18N[state.lang]);
      showToast(
        state.lang === "vi"
          ? "Đã cập nhật tiến độ Mini Test"
          : "Lesson progress updated"
      );
    });

    bodyEl.querySelectorAll(".course-att-download-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.courseAttIdx, 10) || 0;
        handleSendCourseKit(course.id, idx);
      });
    });

    const prevLessonBtn = document.getElementById("modalPrevLessonBtn");
    if (prevLessonBtn) {
      prevLessonBtn.addEventListener("click", () => {
        if (state.activeLessonIndex > 0) {
          state.activeLessonIndex -= 1;
          saveLastLessonIndex(course.id, state.activeLessonIndex);
          renderClassroomModal();
        } else if (state.courses.length > 1 && courseIdx >= 0) {
          const prevCourse = state.courses[(courseIdx - 1 + state.courses.length) % state.courses.length];
          const lastIdx = Math.max(0, (prevCourse.lessons ? prevCourse.lessons.length : 1) - 1);
          openCourseClassroom(prevCourse.id, lastIdx);
        }
        bodyEl.scrollTop = 0;
      });
    }

    const nextLessonBtn = document.getElementById("modalNextLessonBtn");
    if (nextLessonBtn) {
      nextLessonBtn.addEventListener("click", () => {
        if (state.activeLessonIndex < totalLessons - 1) {
          state.activeLessonIndex += 1;
          saveLastLessonIndex(course.id, state.activeLessonIndex);
          renderClassroomModal();
        } else if (state.courses.length > 1 && courseIdx >= 0) {
          const nextCourse = state.courses[(courseIdx + 1) % state.courses.length];
          openCourseClassroom(nextCourse.id, 0);
        }
        bodyEl.scrollTop = 0;
      });
    }
  }

  const inFlightDownloadKeys = new Set();

  function buildDownloadDedupKey(uid, itemType, itemId, fileName) {
    return `${uid || "anon"}::${itemType || ""}::${itemId || ""}::${fileName || ""}`;
  }

  function shouldRecordDownloadLeadNow(uid, itemType, itemId, fileName) {
    if (!uid) return false;
    const key = buildDownloadDedupKey(uid, itemType, itemId, fileName);
    if (inFlightDownloadKeys.has(key)) return false;
    const map = readStorageJson(localStorage, STORAGE_KEYS.DOWNLOAD_DEDUP, {});
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const ts = Number(map[key] || 0);
    return !(ts > 0 && now - ts < DAY_MS);
  }

  function markDownloadLeadRecorded(uid, itemType, itemId, fileName) {
    if (!uid) return;
    const key = buildDownloadDedupKey(uid, itemType, itemId, fileName);
    const map = readStorageJson(localStorage, STORAGE_KEYS.DOWNLOAD_DEDUP, {});
    const now = Date.now();
    const DAY_MS = 24 * 60 * 60 * 1000;
    Object.keys(map).forEach((k) => {
      if (now - Number(map[k] || 0) >= DAY_MS) delete map[k];
    });
    map[key] = now;
    writeStorageJson(localStorage, STORAGE_KEYS.DOWNLOAD_DEDUP, map);
  }

  function parseGoogleDriveUrl(rawUrl) {
    const raw = normalizeUrlForCheck(rawUrl);
    if (!raw) return { ok: false, error: "Chưa nhập link Google Drive." };
    let parsed;
    try {
      parsed = new URL(raw);
    } catch (e) {
      return { ok: false, error: "Định dạng đường dẫn URL không hợp lệ." };
    }
    if (parsed.protocol !== "https:") {
      return { ok: false, error: "Link tài liệu bắt buộc phải sử dụng giao thức https://." };
    }
    const host = String(parsed.hostname || "").toLowerCase();
    const path = parsed.pathname || "";
    let fileId = "";
    let kind = "drive";

    if (host === "drive.google.com") {
      const mFile = path.match(/^\/file\/d\/([A-Za-z0-9_-]{20,})(?:\/|$)/);
      if (mFile) {
        fileId = mFile[1];
        kind = "drive";
      } else if (path === "/open" || path === "/uc") {
        const idParam = parsed.searchParams.get("id") || "";
        if (/^[A-Za-z0-9_-]{20,}$/.test(idParam)) {
          fileId = idParam;
          kind = "drive";
        }
      }
    } else if (host === "docs.google.com") {
      const mDoc = path.match(/^\/document\/d\/([A-Za-z0-9_-]{20,})(?:\/|$)/);
      const mSheet = path.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})(?:\/|$)/);
      const mSlide = path.match(/^\/presentation\/d\/([A-Za-z0-9_-]{20,})(?:\/|$)/);
      if (mDoc) {
        fileId = mDoc[1];
        kind = "gdoc";
      } else if (mSheet) {
        fileId = mSheet[1];
        kind = "gsheet";
      } else if (mSlide) {
        fileId = mSlide[1];
        kind = "gslide";
      }
    }

    if (!/^[A-Za-z0-9_-]{20,}$/.test(fileId)) {
      return {
        ok: false,
        error: "Link không thuộc định dạng Google Drive/Docs/Sheets/Slides hợp lệ (cần ID >= 20 ký tự)."
      };
    }
    return {
      ok: true,
      fileId,
      kind,
      canonicalUrl: buildGoogleDriveSharePreviewUrl(fileId, kind)
    };
  }

  function buildGoogleDriveSharePreviewUrl(fileId, kind = "drive") {
    const cleanId = String(fileId || "").trim();
    if (!/^[A-Za-z0-9_-]{20,}$/.test(cleanId)) return "";
    if (kind === "gdoc") return `https://docs.google.com/document/d/${cleanId}/edit`;
    if (kind === "gsheet") return `https://docs.google.com/spreadsheets/d/${cleanId}/edit`;
    if (kind === "gslide") return `https://docs.google.com/presentation/d/${cleanId}/edit`;
    return `https://drive.google.com/file/d/${cleanId}/view`;
  }

  function buildGoogleDriveDownloadUrl(fileId, kind = "drive") {
    const cleanId = String(fileId || "").trim();
    if (!/^[A-Za-z0-9_-]{20,}$/.test(cleanId)) return "";
    if (kind === "gdoc") return `https://docs.google.com/document/d/${cleanId}/export?format=docx`;
    if (kind === "gsheet") return `https://docs.google.com/spreadsheets/d/${cleanId}/export?format=xlsx`;
    if (kind === "gslide") return `https://docs.google.com/presentation/d/${cleanId}/export?format=pptx`;
    return `https://drive.google.com/uc?export=download&id=${cleanId}`;
  }

  function getPublicAttachments(item) {
    if (!item || !Array.isArray(item.attachments)) return [];
    return item.attachments
      .filter((a) => a && typeof a.name === "string" && a.name.trim().length > 0)
      .slice(0, 5)
      .map((a) => ({
        name: a.name.trim(),
        kind: ["drive", "gdoc", "gsheet", "gslide"].includes(a.kind) ? a.kind : "drive"
      }));
  }

  function showManualDownloadBanner(fileName, downloadUrl) {
    const prev = document.getElementById("manualDownloadFallbackBar");
    if (prev) prev.remove();
    const safeHref = sanitizeSafeHref(downloadUrl, false);
    if (!safeHref) return;
    const bar = document.createElement("div");
    bar.id = "manualDownloadFallbackBar";
    bar.style.cssText =
      "position:fixed;right:20px;bottom:76px;z-index:9998;max-width:380px;background:#064E3B;color:#FFFFFF;border:1.5px solid #34D399;border-radius:12px;padding:12px 14px;box-shadow:0 16px 36px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:0.83rem;";
    bar.innerHTML = `
      <div style="min-width:0;">
        <div style="font-weight:800;color:#ECFDF5;">Sẵn sàng tải tài liệu</div>
        <div style="font-size:0.78rem;color:#D1FAE5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(fileName || "Tài liệu đính kèm")}</div>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
        <a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" id="manualDownloadNowBtn" class="btn btn-primary btn-xs" style="background:#F59E0B;border-color:#F59E0B;color:#0F172A;font-weight:800;text-decoration:none;">Mở link tải</a>
        <button type="button" id="manualDownloadCloseBtn" aria-label="Đóng" style="border:none;background:transparent;color:#D1FAE5;font-size:1.1rem;cursor:pointer;padding:2px 4px;">&times;</button>
      </div>
    `;
    document.body.appendChild(bar);
    const nowBtn = bar.querySelector("#manualDownloadNowBtn");
    const closeBtn = bar.querySelector("#manualDownloadCloseBtn");
    if (nowBtn) {
      nowBtn.addEventListener("click", () => {
        setTimeout(() => {
          if (bar.parentNode) bar.remove();
        }, 300);
      });
    }
    if (closeBtn) closeBtn.addEventListener("click", () => bar.remove());
    setTimeout(() => {
      if (bar.parentNode) bar.remove();
    }, 15000);
  }

  async function executeVerifiedMaterialDownload(user, meta, fromAsyncFlow) {
    const activeUser =
      user ||
      (window.ThuysTalkFirebase && window.ThuysTalkFirebase.getCurrentUser
        ? window.ThuysTalkFirebase.getCurrentUser()
        : null);
    const uid = (activeUser && activeUser.uid) || state.learnerUid || "";

    let links = null;
    if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.fetchDocLinks === "function") {
      links = await window.ThuysTalkFirebase.fetchDocLinks(meta.itemType, meta.itemId);
    }

    const attIdx = Number.isInteger(meta.attachmentIndex) ? meta.attachmentIndex : 0;
    const chosen =
      Array.isArray(links) && links.length > 0
        ? links[attIdx] || links.find((x) => x && x.name === meta.fileName) || links[0]
        : null;

    const downloadUrl =
      chosen && chosen.fileId
        ? buildGoogleDriveDownloadUrl(chosen.fileId, chosen.kind || "drive")
        : "";
    if (!downloadUrl) {
      showToast("Không tìm thấy đường link tải tài liệu hợp lệ (hoặc tài liệu chưa được chia sẻ công khai trên Drive).");
      return;
    }

    const finalFileName = (chosen && chosen.name) || meta.fileName || "Tai_Lieu_Dinh_Kem";
    const dedupKey = buildDownloadDedupKey(uid, meta.itemType, meta.itemId, finalFileName);

    if (shouldRecordDownloadLeadNow(uid, meta.itemType, meta.itemId, finalFileName)) {
      inFlightDownloadKeys.add(dedupKey);
      if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.recordDownloadLead === "function") {
        window.ThuysTalkFirebase
          .recordDownloadLead({
            name: state.learnerName || (activeUser && activeUser.displayName) || "",
            itemType: meta.itemType,
            itemId: meta.itemId,
            itemTitle: meta.itemTitle,
            fileName: finalFileName
          })
          .then((saved) => {
            if (saved) markDownloadLeadRecorded(uid, meta.itemType, meta.itemId, finalFileName);
          })
          .catch(() => {})
          .finally(() => {
            inFlightDownloadKeys.delete(dedupKey);
          });
      } else {
        inFlightDownloadKeys.delete(dedupKey);
      }
    }

    const opened = window.open(downloadUrl, "_blank", "noopener,noreferrer");
    if (fromAsyncFlow || !opened) {
      showManualDownloadBanner(finalFileName, downloadUrl);
    }
    showToast(`Đang mở tải xuống: ${finalFileName}`);
  }

  function triggerGatedMaterialDownload(meta) {
    const fbUser =
      window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getCurrentUser === "function"
        ? window.ThuysTalkFirebase.getCurrentUser()
        : null;
    const isVerifiedLoggedIn = !!(fbUser && fbUser.emailVerified === true && state.learnerUid && state.learnerEmail);

    if (isVerifiedLoggedIn) {
      executeVerifiedMaterialDownload(fbUser, meta, false);
      return;
    }

    requireLearnerLogin({
      reason: "Đăng nhập để tải tài liệu (1 chạm với Google)",
      pendingAction: {
        type: "download",
        itemType: meta.itemType,
        itemId: meta.itemId,
        attachmentIndex: Number.isInteger(meta.attachmentIndex) ? meta.attachmentIndex : 0
      },
      onSuccess: (loggedUser) => {
        setSessionFlag(STORAGE_KEYS.PENDING_ACTION, "");
        executeVerifiedMaterialDownload(loggedUser, meta, true);
      }
    });
  }

  window.__thuystalkResumePendingAction = function (pendingAct, user) {
    if (!pendingAct || pendingAct.type !== "download") return;
    const attIdx = Number.isInteger(pendingAct.attachmentIndex) ? pendingAct.attachmentIndex : 0;
    if (pendingAct.itemType === "course") {
      const course = state.courses.find((c) => c.id === pendingAct.itemId);
      if (course) {
        const atts = getPublicAttachments(course);
        const cTitleVi = typeof course.title === "object" ? course.title.vi : course.title;
        executeVerifiedMaterialDownload(
          user,
          {
            itemType: "course",
            itemId: course.id,
            itemTitle: cTitleVi,
            attachmentIndex: attIdx,
            fileName: (atts[attIdx] && atts[attIdx].name) || cTitleVi
          },
          true
        );
      }
    } else if (pendingAct.itemType === "video") {
      const video = state.videos.find((v) => v.id === pendingAct.itemId);
      if (video) {
        const atts = getPublicAttachments(video);
        const vTitleVi = typeof video.title === "object" ? video.title.vi : video.title;
        executeVerifiedMaterialDownload(
          user,
          {
            itemType: "video",
            itemId: video.id,
            itemTitle: vTitleVi,
            attachmentIndex: attIdx,
            fileName: (atts[attIdx] && atts[attIdx].name) || vTitleVi
          },
          true
        );
      }
    } else if (pendingAct.itemType === "article") {
      const art = state.articles.find((a) => a.id === pendingAct.itemId);
      if (art) {
        const atts = getPublicAttachments(art);
        const aTitleVi = typeof art.title === "object" ? art.title.vi : art.title;
        executeVerifiedMaterialDownload(
          user,
          {
            itemType: "article",
            itemId: art.id,
            itemTitle: aTitleVi,
            attachmentIndex: attIdx,
            fileName: (atts[attIdx] && atts[attIdx].name) || aTitleVi
          },
          true
        );
      }
    }
  };

  function handleSendCourseKit(courseId, attachmentIndex = 0) {
    const course = state.courses.find((c) => c.id === courseId);
    if (!course) return;
    const atts = getPublicAttachments(course);
    if (!atts.length) return;
    const idx = Math.max(0, Math.min(atts.length - 1, Number(attachmentIndex) || 0));
    const cTitleVi = typeof course.title === "object" ? course.title.vi : course.title;
    triggerGatedMaterialDownload({
      itemType: "course",
      itemId: course.id,
      itemTitle: cTitleVi,
      attachmentIndex: idx,
      fileName: atts[idx].name
    });
  }

  // ==========================================================================
  // 6. VIDEO THUYTALK SECTION (With Direct YouTube Iframe Embed)
  // ==========================================================================
  function getVideoCategoryList() {
    return Array.isArray(state.videoCategories) && state.videoCategories.length
      ? state.videoCategories
      : (window.THUYSTALK_DEFAULT_VIDEO_CATEGORIES || []);
  }

  function getVideoCategoryLabel(cmId, fallbackObj, lang = state.lang) {
    const found = getVideoCategoryList().find((c) => c.id === cmId);
    if (found) {
      return lang === "en" ? (found.labelEn || found.labelVi || found.id) : (found.labelVi || found.labelEn || found.id);
    }
    if (fallbackObj && typeof fallbackObj === "object") {
      return fallbackObj[lang] || fallbackObj.vi || cmId || "";
    }
    return fallbackObj || cmId || "";
  }

  function renderVideoSection(t) {
    setText("vidEyebrow", t.video.eyebrow);
    setText("vidTitle", t.video.title);
    setText("vidDesc", t.video.desc);

    const dynamicCats = getVideoCategoryList();
    if (state.activeVideoCat !== "all" && !dynamicCats.some((c) => c.id === state.activeVideoCat)) {
      state.activeVideoCat = "all";
    }

    const tabsData = [
      { id: "all", label: state.lang === "en" ? "All Videos" : "Tất cả video" },
      ...dynamicCats.map((c) => ({
        id: c.id,
        label: state.lang === "en" ? (c.labelEn || c.labelVi || c.id) : (c.labelVi || c.labelEn || c.id)
      }))
    ];

    const tabsWrap = document.getElementById("videoFilterTabs");
    if (tabsWrap) {
      tabsWrap.innerHTML = tabsData
        .map(
          (tab) => `
        <button type="button" class="filter-tab ${state.activeVideoCat === tab.id ? "active" : ""}" data-vcat="${escapeHtml(tab.id)}">
          ${escapeHtml(tab.label)}
        </button>`
        )
        .join("");

      tabsWrap.querySelectorAll("[data-vcat]").forEach((b) => {
        b.addEventListener("click", () => {
          state.activeVideoCat = b.dataset.vcat;
          const filtered = getFilteredVideos();
          if (filtered.length && !filtered.some((v) => v.id === state.activeVideoId)) {
            state.activeVideoId = filtered[0].id;
          }
          renderVideoSection(window.THUYSTALK_I18N[state.lang]);
        });
      });
    }

    const filtered = getFilteredVideos();
    const activeVid = filtered.find((v) => v.id === state.activeVideoId) || filtered[0];

    const stageEl = document.getElementById("featuredVideoStage");
    if (stageEl && !activeVid) {
      stageEl.innerHTML = `
        <div class="empty-state-card" style="background:rgba(255,255,255,0.06); border:1px dashed rgba(255,255,255,0.25); border-radius:16px; padding:42px 24px; text-align:center; color:#e2e8f0; grid-column:1 / -1;">
          <strong style="display:block; font-size:1.05rem; color:#fff; margin-bottom:6px;">
            ${state.lang === "en" ? "No videos available yet" : "Chưa có video nào"}
          </strong>
          <span style="font-size:0.88rem; color:#cbd5e1;">
            ${state.lang === "en" ? "New video lessons will appear here once published." : "Video chia sẻ kiến thức và kịch bản chuyên đề sẽ được cập nhật sớm."}
          </span>
        </div>`;
    }
    if (stageEl && activeVid) {
      const activeVidAtts = getPublicAttachments(activeVid);
      const readScriptBtnLabel = activeVidAtts.length > 0
        ? (t.video.btnReadScriptWithFiles || t.video.btnReadScript)
        : t.video.btnReadScript;
      const rawYtId = extractYoutubeId(activeVid.youtubeEmbedId || activeVid.youtubeEmbedSrc || activeVid.youtubeUrl);
      const ytId =
        (!activeVid.youtubeEmbedId || isValidYoutubeId(activeVid.youtubeEmbedId)) && isValidYoutubeId(rawYtId)
          ? rawYtId
          : "";
      const embedSrc = ytId ? buildYoutubeEmbedSrc(activeVid) : "";
      const vTitle = typeof activeVid.title === "object" ? activeVid.title[state.lang] || activeVid.title.vi : activeVid.title;
      const vDesc = typeof activeVid.desc === "object" ? activeVid.desc[state.lang] || activeVid.desc.vi : activeVid.desc;
      const vCmLabel = getVideoCategoryLabel(activeVid.cm, activeVid.cmLabel, state.lang);
      const thumbSlotKey = activeVid.thumbSlot || "aboutSpeaker";
      const thumbSlotMediaId = ytId ? "" : getSlotMediaId(thumbSlotKey);
      const thumbUrl = ytId
        ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
        : sanitizeSafeMediaUrl(getPhotoUrl(thumbSlotKey), "assets/images/about-speaker.webp");
      const thumbStyle = ytId ? "" : getPhotoStyle(thumbSlotKey);
      const safeWatchHref = escapeHtml(
        ytId
          ? `https://www.youtube.com/watch?v=${ytId}`
          : sanitizeSafeHref(activeVid.youtubeUrl, false) || "https://www.youtube.com/@thuystalk"
      );

      const isFileProtocol = window.location.protocol === "file:";
      const localHopBase = isFileProtocol ? getApiBase() : "";
      const playerMediaHtml = embedSrc
        ? isFileProtocol
          ? `
            <img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(vTitle)}" style="width:100%;height:100%;object-fit:cover;opacity:0.55;" />
            <div class="video-play-overlay" style="background:rgba(4,40,32,0.78); padding:24px; text-align:center;">
              <a href="${escapeHtml(localHopBase)}/index.html#video" class="play-btn-pill" style="text-decoration:none;">
                Mở qua máy chủ nội bộ để phát Video YouTube trực tiếp (Tránh lỗi 153 của trình duyệt khi mở file://)
              </a>
              <a href="https://www.youtube.com/watch?v=${escapeHtml(ytId)}" target="_blank" rel="noopener noreferrer" style="color:#FFF; font-size:0.84rem; font-weight:700; text-decoration:underline; margin-top:6px;">
                Hoặc mở xem ngay trên YouTube (@thuystalk)
              </a>
            </div>`
          : `<iframe width="560" height="315" src="${escapeHtml(embedSrc)}" title="${escapeHtml(vTitle)}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`
        : `
          <img src="${escapeHtml(thumbUrl)}" ${thumbSlotMediaId ? `data-media-id="${escapeHtml(thumbSlotMediaId)}"` : ""} alt="${escapeHtml(vTitle)}" style="${thumbStyle}" />
          ${
            activeVid.thumbSlot && isVerifiedAdminSession()
              ? `<button type="button" class="photo-change-trigger" data-slot="${escapeHtml(activeVid.thumbSlot)}">
                  ${state.lang === "vi" ? "Đổi ảnh" : "Change Photo"}
                 </button>`
              : ""
          }
          <div class="video-play-overlay">
            <button type="button" class="play-btn-pill" id="openVideoScriptModalBtn">
              ${state.lang === "en" ? "Read Script" : "Đọc kịch bản"}
            </button>
            <span class="video-coming-soon-badge" style="font-size:0.78rem; font-weight:800; background:rgba(6,61,49,0.92); color:#FEF08A; padding:5px 14px; border-radius:99px; border:1px solid var(--orange-400);">
              ${escapeHtml(vCmLabel)} · ${state.lang === "en" ? "Coming Soon" : "Sắp ra mắt"}
            </span>
          </div>`;

      const stageScriptLabel = !ytId && activeVidAtts.length === 0
        ? (state.lang === "en" ? "Read Script" : "Đọc kịch bản")
        : readScriptBtnLabel;

      stageEl.innerHTML = `
        <div class="video-player-stage editable-photo-wrap">
          ${playerMediaHtml}
        </div>
        <div class="featured-video-info">
          <span style="color:var(--orange-400); font-size:0.76rem; font-weight:800; letter-spacing:0.08em;">
            @THUYSTALK OFFICIAL SERIES · ${escapeHtml(activeVid.date || "11/2026")}
          </span>
          <h3>${escapeHtml(vTitle)}</h3>
          <p>${escapeHtml(vDesc)}</p>
          <div style="display:flex; gap:12px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="readFullScriptBtn">
              ${escapeHtml(stageScriptLabel)}
            </button>
            <a href="${safeWatchHref}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,0.1); color:#FFF; border-color:rgba(255,255,255,0.25);">
              ${t.video.btnYoutubeChannel}
            </a>
          </div>
        </div>`;

      const overlayBtn = document.getElementById("openVideoScriptModalBtn");
      if (overlayBtn) overlayBtn.addEventListener("click", () => openVideoModal(activeVid));
      document.getElementById("readFullScriptBtn").addEventListener("click", () => openVideoModal(activeVid));
      bindPhotoTriggers(stageEl);
      hydrateMediaImages(stageEl);
    }

    const listEl = document.getElementById("videoPlaylistCol");
    if (listEl) {
      const playlistItems = isHomePage() ? filtered.slice(0, 4) : filtered;
      if (!playlistItems.length) {
        listEl.innerHTML = `
          <div class="empty-state-card" style="background:rgba(255,255,255,0.04); border:1px dashed rgba(255,255,255,0.18); border-radius:12px; padding:22px 16px; text-align:center; color:#cbd5e1; font-size:0.85rem;">
            ${state.lang === "en" ? "Playlist is currently empty." : "Danh sách phát hiện chưa có video nào trong chuyên mục này."}
          </div>`;
        return;
      }
      listEl.innerHTML = playlistItems
        .map((v) => {
          const rawItemYtId = extractYoutubeId(v.youtubeEmbedId || v.youtubeEmbedSrc || v.youtubeUrl);
          const ytId =
            (!v.youtubeEmbedId || isValidYoutubeId(v.youtubeEmbedId)) && isValidYoutubeId(rawItemYtId)
              ? rawItemYtId
              : "";
          const tSlotKey = v.thumbSlot || "aboutSpeaker";
          const tMediaId = ytId ? "" : getSlotMediaId(tSlotKey);
          const tUrl = ytId
            ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`
            : sanitizeSafeMediaUrl(getPhotoUrl(tSlotKey), "assets/images/about-speaker.webp");
          const tStyle = ytId ? "" : getPhotoStyle(tSlotKey);
          const vTitle = typeof v.title === "object" ? v.title[state.lang] || v.title.vi : v.title;
          const vCmLabel = getVideoCategoryLabel(v.cm, v.cmLabel, state.lang);
          const cleanDur = ytId ? String(v.duration || "").trim() : "";
          const badgeHtml = !ytId
            ? `<span class="dur coming-soon" style="background:rgba(244,122,32,0.92); color:#FFF;">${state.lang === "en" ? "Coming Soon" : "Sắp ra mắt"}</span>`
            : cleanDur
            ? `<span class="dur">${escapeHtml(cleanDur)}</span>`
            : "";
          return `
          <div class="video-list-item ${activeVid && v.id === activeVid.id ? "active" : ""}" data-vid="${escapeHtml(v.id)}">
            <div class="video-list-thumb">
              <img src="${escapeHtml(tUrl)}" ${tMediaId ? `data-media-id="${escapeHtml(tMediaId)}"` : ""} alt="${escapeHtml(vTitle)}" style="${tStyle}" />
              ${badgeHtml}
            </div>
            <div class="video-list-meta">
              <span class="cm-tag">${escapeHtml(vCmLabel)}</span>
              <h4>${escapeHtml(vTitle)}</h4>
              <span>${escapeHtml(v.date || "11/2026")} · YouTube @thuystalk</span>
            </div>
          </div>`;
        })
        .join("");

      listEl.querySelectorAll("[data-vid]").forEach((item) => {
        item.addEventListener("click", () => {
          state.activeVideoId = item.dataset.vid;
          renderVideoSection(window.THUYSTALK_I18N[state.lang]);
        });
      });
      hydrateMediaImages(listEl);
      setupHorizontalCarouselControls({
        gridId: "videoPlaylistCol",
        sectionSel: "#video",
        itemSelector: ".video-list-item",
        allHref: "videos.html"
      });
    }
  }

  function getFilteredVideos() {
    if (state.activeVideoCat === "all") return state.videos;
    return state.videos.filter((v) => v.cm === state.activeVideoCat);
  }

  function openVideoModal(video) {
    const vTitle = typeof video.title === "object" ? video.title[state.lang] || video.title.vi : video.title;
    const vCmLabel = getVideoCategoryLabel(video.cm, video.cmLabel, state.lang);
    const vScript = typeof video.script === "object" ? video.script[state.lang] || video.script.vi : video.script;
    const vAtts = getPublicAttachments(video);
    const vidAttBoxHtml = vAtts.length
      ? `<div class="material-lead-box" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
          <div>
            <strong>${state.lang === "vi" ? "Tài liệu đính kèm từ video:" : "Attached materials from this video:"}</strong>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${vAtts
              .map(
                (att, idx) => `
              <button type="button" class="btn btn-primary btn-sm video-att-download-btn" data-vid-att-idx="${idx}">
                ${state.lang === "en" ? "Download: " : "Tải: "}${escapeHtml(att.name)}
              </button>`
              )
              .join("")}
          </div>
        </div>`
      : "";

    const rawModalYt = extractYoutubeId(video.youtubeEmbedId || video.youtubeEmbedSrc || video.youtubeUrl);
    const hasModalYt = Boolean(rawModalYt && isValidYoutubeId(rawModalYt));
    const cleanModalDur = hasModalYt ? String(video.duration || "").trim() : "";
    const vidMetaLine = hasModalYt
      ? `${cleanModalDur ? `Thời lượng: ${escapeHtml(cleanModalDur)} · ` : ""}Ngày đăng: ${escapeHtml(video.date || "11/2026")}`
      : `Trạng thái: ${state.lang === "en" ? "Coming Soon" : "Sắp ra mắt"} · Ngày đăng: ${escapeHtml(video.date || "11/2026")}`;

    const filteredVideos = getFilteredVideos();
    const vidList = filteredVideos.length ? filteredVideos : state.videos;
    const vidIdx = vidList.findIndex((v) => v.id === video.id);
    const vidNavHtml = vidList.length > 1 && vidIdx >= 0
      ? `
      <div class="reader-modal-nav">
        <button type="button" class="reader-nav-btn prev" id="modalPrevVideoBtn">
          &lsaquo; ${state.lang === "en" ? "Prev video" : "Video trước"}
        </button>
        <span class="reader-nav-index">${state.lang === "en" ? "Ep." : "Tập"} ${vidIdx + 1}/${vidList.length}</span>
        <button type="button" class="reader-nav-btn next" id="modalNextVideoBtn">
          ${state.lang === "en" ? "Next video" : "Video tiếp theo"} &rsaquo;
        </button>
      </div>`
      : "";

    document.getElementById("articleModalTitle").textContent = vCmLabel + " · @thuystalk";
    const modalBodyEl = document.getElementById("articleModalBody");
    modalBodyEl.innerHTML = `
      <div class="reader-content">
        <h2>${escapeHtml(vTitle)}</h2>
        <p style="color:var(--jade-700); font-weight:700;">${vidMetaLine}</p>
        <hr style="border:none; border-top:1px solid var(--ink-200); margin:16px 0;" />
        ${sanitizeRichHtml(vScript)}
      </div>
      ${vidAttBoxHtml}
      ${vidNavHtml}`;

    const prevVidBtn = document.getElementById("modalPrevVideoBtn");
    if (prevVidBtn) {
      prevVidBtn.addEventListener("click", () => {
        const targetVid = vidList[(vidIdx - 1 + vidList.length) % vidList.length];
        if (targetVid) {
          openVideoModal(targetVid);
          modalBodyEl.scrollTop = 0;
        }
      });
    }
    const nextVidBtn = document.getElementById("modalNextVideoBtn");
    if (nextVidBtn) {
      nextVidBtn.addEventListener("click", () => {
        const targetVid = vidList[(vidIdx + 1) % vidList.length];
        if (targetVid) {
          openVideoModal(targetVid);
          modalBodyEl.scrollTop = 0;
        }
      });
    }

    document.getElementById("articleModalBody").querySelectorAll(".video-att-download-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.vidAttIdx, 10) || 0;
        const vTitleVi = typeof video.title === "object" ? video.title.vi : video.title;
        triggerGatedMaterialDownload({
          itemType: "video",
          itemId: video.id || "video",
          itemTitle: vTitleVi,
          attachmentIndex: idx,
          fileName: (vAtts[idx] && vAtts[idx].name) || vTitleVi
        });
      });
    });

    hydrateMediaImages(document.getElementById("articleModalBody"));
    document.getElementById("articleModal").classList.add("open");
  }

  // ==========================================================================
  // 7. FULL-TEXT ARTICLES SECTION
  // ==========================================================================
  function renderArticlesSection(t) {
    setText("artEyebrow", t.articles.eyebrow);
    setText("artTitle", t.articles.title);
    setText("artDesc", t.articles.desc);

    const tabsWrap = document.getElementById("articleFilterTabs");
    if (tabsWrap) {
      tabsWrap.innerHTML = t.articles.tabs
        .map(
          (tab) => `
        <button type="button" class="filter-tab ${state.activeArticleCat === tab.id ? "active" : ""}" data-acat="${tab.id}">
          ${tab.label}
        </button>`
        )
        .join("");

      tabsWrap.querySelectorAll("[data-acat]").forEach((b) => {
        b.addEventListener("click", () => {
          state.activeArticleCat = b.dataset.acat;
          renderArticlesSection(window.THUYSTALK_I18N[state.lang]);
        });
      });
    }

    const filtered =
      state.activeArticleCat === "all"
        ? state.articles
        : state.articles.filter((a) => a.pillar === state.activeArticleCat);

    const grid = document.getElementById("articlesGrid");
    if (!grid) return;

    const displayedArticles = isHomePage() ? filtered.slice(0, 4) : filtered;

    if (!displayedArticles.length) {
      grid.innerHTML = `
        <div class="empty-state-card" style="grid-column:1 / -1; background:#fff; border:1px dashed var(--border-subtle); border-radius:16px; padding:32px 20px; text-align:center; color:var(--ink-600);">
          <strong style="display:block; color:var(--jade-900); font-size:1rem; margin-bottom:6px;">
            ${state.lang === "en" ? "No articles published yet" : "Chưa có bài viết nào"}
          </strong>
          <span style="font-size:0.88rem;">
            ${state.lang === "en" ? "New case studies and regulatory analyses will appear here soon." : "Các bài phân tích nghiệp vụ và văn bản pháp lý mới sẽ được cập nhật sớm."}
          </span>
        </div>`;
      return;
    }

    grid.innerHTML = displayedArticles
      .map((a) => {
        const pSlotKey = a.photoSlot || "heroPortrait";
        const pMediaId = a.customImg ? "" : getSlotMediaId(pSlotKey);
        const pUrl = sanitizeSafeMediaUrl(a.customImg || getPhotoUrl(pSlotKey), "assets/images/hero-portrait.webp");
        const pStyle = a.customImg ? "" : getPhotoStyle(pSlotKey);
        const aTitle = typeof a.title === "object" ? a.title[state.lang] || a.title.vi : a.title;
        const aExcerpt = typeof a.excerpt === "object" ? a.excerpt[state.lang] || a.excerpt.vi : a.excerpt;
        const aPillar = typeof a.pillarLabel === "object" ? a.pillarLabel[state.lang] || a.pillarLabel.vi : a.pillar;
        const aRead = typeof a.readTime === "object" ? a.readTime[state.lang] || a.readTime.vi : a.readTime || "5 phút đọc";

        return `
        <article class="article-card">
          <div class="article-thumb editable-photo-wrap">
            <img src="${escapeHtml(pUrl)}" ${pMediaId ? `data-media-id="${escapeHtml(pMediaId)}"` : ""} alt="${escapeHtml(aTitle)}" style="${pStyle}" />
            <span class="article-pillar-badge">${escapeHtml(aPillar)}</span>
            ${
              a.photoSlot && !a.customImg && isVerifiedAdminSession()
                ? `<button type="button" class="photo-change-trigger" data-slot="${escapeHtml(a.photoSlot)}">
                    ${state.lang === "vi" ? "Đổi ảnh" : "Change Photo"}
                   </button>`
                : ""
            }
          </div>
          <div class="article-body">
            <div class="article-date">${escapeHtml(a.date || "")} · ${escapeHtml(aRead)}</div>
            <h3 class="article-title">${escapeHtml(aTitle)}</h3>
            <p class="article-excerpt">${escapeHtml(aExcerpt)}</p>
            <div class="article-footer">
              <button type="button" class="article-read-btn" data-artid="${escapeHtml(a.id)}">
                ${t.articles.readFull}
              </button>
              <span class="article-read-pill" data-artid="${escapeHtml(a.id)}">${state.lang === "vi" ? "Mở bài" : "Open"}</span>
            </div>
          </div>
        </article>`;
      })
      .join("");

    grid.querySelectorAll("[data-artid]").forEach((el) => {
      el.addEventListener("click", () => {
        const art = state.articles.find((x) => x.id === el.dataset.artid);
        if (art) openArticleReader(art);
      });
    });

    bindPhotoTriggers(grid);
    hydrateMediaImages(grid);
    setupHorizontalCarouselControls({
      gridId: "articlesGrid",
      sectionSel: "#bai-viet",
      itemSelector: ".article-card",
      allHref: "bai-viet.html"
    });
  }

  function openArticleReader(art) {
    const aTitle = typeof art.title === "object" ? art.title[state.lang] || art.title.vi : art.title;
    const aPillar = typeof art.pillarLabel === "object" ? art.pillarLabel[state.lang] || art.pillarLabel.vi : art.pillar;
    const aRead = typeof art.readTime === "object" ? art.readTime[state.lang] || art.readTime.vi : art.readTime || "5 phút đọc";
    const aBody = typeof art.body === "object" ? art.body[state.lang] || art.body.vi : art.body;
    const aAtts = getPublicAttachments(art);
    const artAttButtonsHtml = aAtts
      .map(
        (att, idx) => `
          <button type="button" class="btn btn-primary btn-sm article-att-download-btn" data-art-att-idx="${idx}">
            ${state.lang === "en" ? "Download: " : "Tải: "}${escapeHtml(att.name)}
          </button>`
      )
      .join("");

    const filteredArts =
      state.activeArticleCat === "all"
        ? state.articles
        : state.articles.filter((a) => a.pillar === state.activeArticleCat);
    const artList = filteredArts.length ? filteredArts : state.articles;
    const artIdx = artList.findIndex((a) => a.id === art.id);
    const artNavHtml = artList.length > 1 && artIdx >= 0
      ? `
      <div class="reader-modal-nav">
        <button type="button" class="reader-nav-btn prev" id="modalPrevArticleBtn">
          &lsaquo; ${state.lang === "en" ? "Prev article" : "Bài trước"}
        </button>
        <span class="reader-nav-index">${state.lang === "en" ? "Article" : "Bài"} ${artIdx + 1}/${artList.length}</span>
        <button type="button" class="reader-nav-btn next" id="modalNextArticleBtn">
          ${state.lang === "en" ? "Next article" : "Bài tiếp theo"} &rsaquo;
        </button>
      </div>`
      : "";

    document.getElementById("articleModalTitle").textContent = aPillar + " · " + (art.date || "");
    const modalBodyEl = document.getElementById("articleModalBody");
    modalBodyEl.innerHTML = `
      <div class="reader-content">
        <h2>${escapeHtml(aTitle)}</h2>
        <p style="color:var(--ink-500); font-size:0.85rem; font-weight:700;">
          Tác giả: Nguyễn Thị Ngọc Thúy · Ngày đăng: ${escapeHtml(art.date || "")} · ${escapeHtml(aRead)}
        </p>
        <hr style="border:none; border-top:1px solid var(--ink-200); margin:16px 0;" />
        ${sanitizeRichHtml(aBody)}
        ${renderLegalMetadataBlockHtml(art)}
      </div>
      <div class="material-lead-box" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:14px;">
        <div>
          <strong style="color:var(--jade-900); display:block;">
            ${
              aAtts.length
                ? state.lang === "vi"
                  ? "Tải biểu mẫu & công văn đính kèm"
                  : "Download attached templates & official documents"
                : state.lang === "vi"
                ? "Cần tư vấn tình huống thực tế của doanh nghiệp bạn?"
                : "Need 1-on-1 advisory for your company's specific case?"
            }
          </strong>
          <span style="font-size:0.82rem; color:var(--ink-600);">
            ${state.lang === "vi" ? "Đặt câu hỏi tư vấn trực tiếp cho tình huống của doanh nghiệp bạn." : "Book a 1-on-1 consultation for your company's specific case."}
          </span>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          ${artAttButtonsHtml}
          <a href="#tu-van" class="btn btn-outline btn-sm" id="artGoConsultBtn">
            ${state.lang === "vi" ? "Đăng ký tư vấn" : "Book Advisory"}
          </a>
        </div>
      </div>
      ${artNavHtml}`;

    const prevArtBtn = document.getElementById("modalPrevArticleBtn");
    if (prevArtBtn) {
      prevArtBtn.addEventListener("click", () => {
        const targetArt = artList[(artIdx - 1 + artList.length) % artList.length];
        if (targetArt) {
          openArticleReader(targetArt);
          modalBodyEl.scrollTop = 0;
        }
      });
    }
    const nextArtBtn = document.getElementById("modalNextArticleBtn");
    if (nextArtBtn) {
      nextArtBtn.addEventListener("click", () => {
        const targetArt = artList[(artIdx + 1) % artList.length];
        if (targetArt) {
          openArticleReader(targetArt);
          modalBodyEl.scrollTop = 0;
        }
      });
    }

    document.getElementById("articleModalBody").querySelectorAll(".article-att-download-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.artAttIdx, 10) || 0;
        const aTitleVi = typeof art.title === "object" ? art.title.vi : art.title;
        triggerGatedMaterialDownload({
          itemType: "article",
          itemId: art.id || "article",
          itemTitle: aTitleVi,
          attachmentIndex: idx,
          fileName: (aAtts[idx] && aAtts[idx].name) || aTitleVi
        });
      });
    });
    document.getElementById("artGoConsultBtn").addEventListener("click", () => {
      document.getElementById("articleModal").classList.remove("open");
    });

    hydrateMediaImages(document.getElementById("articleModalBody"));
    document.getElementById("articleModal").classList.add("open");
  }

  // ==========================================================================
  // 8. THUYSTALK AI LEGAL & CUSTOMS LOOKUP ENGINE (SILENT 5-QUERY GUEST QUOTA)
  // ==========================================================================
  function renderNotebookSection(t) {
    setText("nbEyebrow", t.notebook.eyebrow);
    setText("nbTitle", t.notebook.title);
    setText("nbDesc", t.notebook.desc);
    setText("nbLiveQueryBtn", t.notebook.liveNotebookBtn);

    const inp = document.getElementById("notebookQueryInput");
    if (inp) inp.placeholder = t.notebook.inputPlaceholder;

    const homeInp = document.getElementById("homeQuickQueryInput");
    if (homeInp) homeInp.placeholder = t.notebook.inputPlaceholder;

    const routesEl = document.getElementById("notebookRoutingPills");
    if (routesEl) {
      routesEl.innerHTML = window.THUYSTALK_NOTEBOOK_ROUTES.map((r) => {
        const isActive = state.activeNotebookBranch === r.id;
        const subText = r.subtitle ? r.subtitle[state.lang] || r.subtitle.vi : "Kho dữ liệu pháp lý chuyên sâu";
        return `
        <button type="button" class="nb-route-card ${isActive ? "active" : ""}" data-nbroute="${r.id}">
          <span class="nb-route-code">${r.branch}</span>
          <h4>${r.title[state.lang]}</h4>
          <span>${escapeHtml(subText)}</span>
        </button>`;
      }).join("");

      routesEl.querySelectorAll("[data-nbroute]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.activeNotebookBranch =
            state.activeNotebookBranch === btn.dataset.nbroute ? "auto" : btn.dataset.nbroute;
          renderNotebookSection(window.THUYSTALK_I18N[state.lang]);
        });
      });
    }
    updateGuestQuotaWarning();
  }

  function updateGuestQuotaWarning(overrideCount, chatBoxId = "notebookChatMessages") {
    const isPopup = chatBoxId === "popupChatMessages";
    const chatBody = isPopup
      ? document.querySelector("#aiChatPopupModal .ai-chat-popup-card")
      : document.querySelector(".notebook-chat-body");
    if (!chatBody) return;
    const warnId = isPopup ? "popupGuestQuotaWarning" : "guestQuotaWarning";
    let warnEl = document.getElementById(warnId);
    const isLoggedIn = Boolean(state.learnerEmail && state.learnerUid);
    const usedCount = typeof overrideCount === "number"
      ? overrideCount
      : parseInt(localStorage.getItem(STORAGE_KEYS.GUEST_QUERY_COUNT) || "0", 10);
    const remaining = Math.max(0, 5 - usedCount);

    if (isLoggedIn || usedCount < 3 || usedCount >= 5) {
      if (warnEl) warnEl.style.display = "none";
      return;
    }

    if (!warnEl) {
      warnEl = document.createElement("div");
      warnEl.id = warnId;
      warnEl.className = "guest-quota-warning";
      const anchor = isPopup
        ? chatBody.querySelector(".ai-popup-input-row")
        : chatBody.querySelector(".chat-disclaimer-bar");
      if (anchor) {
        chatBody.insertBefore(warnEl, anchor);
      } else {
        chatBody.appendChild(warnEl);
      }
    }

    warnEl.style.display = "flex";
    const msg = state.lang === "en"
      ? `${remaining} free lookup${remaining > 1 ? "s" : ""} remaining before sign-in is required.`
      : `Còn ${remaining} lượt tra cứu miễn phí trước khi cần đăng nhập.`;
    const btnText = state.lang === "en" ? "Sign in" : "Đăng nhập ngay";
    warnEl.innerHTML = `
      <span>${escapeHtml(msg)}</span>
      <button type="button" class="guest-quota-login-link">${escapeHtml(btnText)}</button>
    `;
    const loginLink = warnEl.querySelector(".guest-quota-login-link");
    if (loginLink) {
      loginLink.addEventListener("click", () => {
        requireLearnerLogin({
          reason: state.lang === "en"
            ? "Sign in with Google to unlock unlimited free legal lookups."
            : "Đăng nhập tài khoản ThuysTalk để tra cứu không giới hạn miễn phí."
        });
      });
    }
  }

  function detectNotebookRoute(question) {
    if (state.activeNotebookBranch !== "auto") {
      const manual = window.THUYSTALK_NOTEBOOK_ROUTES.find((r) => r.id === state.activeNotebookBranch);
      if (manual) return manual;
    }
    const qLower = question.toLowerCase();
    let bestRoute = null;
    let bestScore = 0;
    window.THUYSTALK_NOTEBOOK_ROUTES.forEach((r) => {
      let score = 0;
      r.keywords.forEach((kw) => {
        if (qLower.includes(kw)) score += 3;
      });
      if (score > bestScore) {
        bestScore = score;
        bestRoute = r;
      }
    });
    return bestScore > 0 ? bestRoute : null;
  }

  function doesKbItemMatchRoute(item, routeId) {
    if (!routeId) return true;
    const branch = String((item && item.notebookBranch) || "").toLowerCase();
    if (!branch) return routeId === "nb-hs-code";
    if (routeId === "nb-hs-code") return branch.includes("mã hs") || branch.includes("biểu thuế");
    if (routeId === "nb-china-export") return branch.includes("xuất khẩu") || branch.includes("quốc tế");
    if (routeId === "nb-specialized") return branch.includes("chuyên ngành") || branch.includes("cảng biển");
    if (routeId === "nb-high-risk") return branch.includes("rủi ro") || branch.includes("cửa khẩu") || branch.includes("sau thông quan");
    return true;
  }

  function searchLocalKnowledgeBase(question, routeId = null) {
    const qLower = question.toLowerCase().trim();
    const stopWords = new Set([
      "hs",
      "code",
      "mã",
      "ma",
      "hàng",
      "hang",
      "hóa",
      "hoa",
      "nhập",
      "khẩu",
      "xuất",
      "là",
      "gì",
      "tra",
      "cứu",
      "cho",
      "hỏi",
      "về",
      "quy",
      "định",
      "thủ",
      "tục",
      "của",
      "khi",
      "như",
      "thế",
      "nào",
      "năm",
      "2026"
    ]);

    const specificTokens = qLower
      .replace(/[?.,!;:()"']/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !stopWords.has(w));

    let bestItem = null;
    let bestScore = 0;

    state.aiKb.forEach((item) => {
      if (routeId && !doesKbItemMatchRoute(item, routeId)) return;
      const kwLower = (item.keywords || "").toLowerCase();
      const topicLower = (item.topic || "").toLowerCase();
      const ansLower = (item.answer || "").toLowerCase();
      let score = 0;

      const kwPhrases = kwLower
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length >= 3);
      kwPhrases.forEach((phrase) => {
        if (qLower.includes(phrase)) score += 25;
      });

      let matchedSpecificCount = 0;
      specificTokens.forEach((tk) => {
        if (kwLower.includes(tk)) {
          score += 8;
          matchedSpecificCount++;
        } else if (topicLower.includes(tk)) {
          score += 5;
          matchedSpecificCount++;
        } else if (ansLower.includes(tk)) {
          score += 1;
        }
      });

      if (specificTokens.length >= 2 && matchedSpecificCount < 2 && score < 25) {
        score = 0;
      }

      if (score > bestScore) {
        bestScore = score;
        bestItem = {
          answer: item.answer,
          source: (item.notebookBranch || "Kho Tri Thức Pháp Lý ThuysTalk")
            .replace(/Google\s+Notebook\s*LM|Notebook\s*LM|Google\s+Gemini\s+Notebook|Gemini\s+Notebook|\/notebook|\bsổ\s+tay\b/gi, "Kho Tri Thức ThuysTalk")
            .replace(/\([a-f0-9-]{20,}\)/gi, "")
            .trim(),
          topic: item.topic,
          legalBasis: item.legalBasis || null,
          lastUpdated: item.lastUpdated || "",
          validityStatus: item.validityStatus || "",
          score
        };
      }
    });

    return bestItem && bestItem.score >= 14 ? bestItem : null;
  }

  function formatInlineAi(str) {
    let s = escapeHtml(str);
    // LaTeX & Math symbols clean-up
    s = s.replace(/\\+(?:le|leq)\b/gi, "≤");
    s = s.replace(/\\+(?:ge|geq)\b/gi, "≥");
    s = s.replace(/\\+(?:times)\b/gi, "×");
    s = s.replace(/\\+(?:approx)\b/gi, "≈");
    s = s.replace(/\\+(?:ne|neq)\b/gi, "≠");
    s = s.replace(/\\+(?:pm)\b/gi, "±");
    // Strip LaTeX math wrappers \( \) \[ \] and nested parens (( ))
    s = s.replace(/\\+\(/g, "(").replace(/\\+\)/g, ")");
    s = s.replace(/\\+\[|\\+\]/g, "");
    s = s.replace(/\(\(+/g, "(").replace(/\)\)+/g, ")");

    // Bold: **text**
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    // Italic: *text*
    s = s.replace(/(^|[^*])\*([^*]+)\*([^*]|$)/g, "$1<em>$2</em>$3");
    // Citation tags [1, 2] or [24–26]
    s = s.replace(/\[(\d+(?:[–\-, \s]+\d+)*)\]/g, '<button type="button" class="ai-cite-tag" data-cite-nums="$1" title="Xem tài liệu tham chiếu">[$1]</button>');
    return s;
  }

  function formatAiResponseHtml(rawText) {
    if (!rawText) return "";

    // 1. Strip emojis (Zero Emojis rule) and clean residual NotebookLM / web-search terms
    let clean = String(rawText)
      .replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}💡📌🔍📎🔗🎯🚀✨⚡✅❌⚠️]/gu, "")
      .replace(/Google\s+Notebook\s*LM|Notebook\s*LM|Google\s+Gemini\s+Notebook|Gemini\s+Notebook/gi, "kho tri thức ThuysTalk")
      .replace(/\b(?:các\s+)?sổ\s+tay(?:\s+này)?\b/gi, "kho tri thức ThuysTalk");

    const rawLines = clean.split("\n");
    const out = [];
    let inBulletList = false;
    let inNumList = false;

    function closeLists() {
      if (inBulletList) { out.push("</ul>"); inBulletList = false; }
      if (inNumList) { out.push("</ol>"); inNumList = false; }
    }

    for (let i = 0; i < rawLines.length; i++) {
      const rawLine = rawLines[i].trim();

      if (!rawLine) {
        closeLists();
        continue;
      }

      // Divider --- or *** or ___
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(rawLine)) {
        closeLists();
        out.push('<hr class="ai-chat-divider" />');
        continue;
      }

      // Headings: ### Title or ## Title or # Title
      const headingMatch = rawLine.match(/^#{1,6}\s+(.*)$/);
      if (headingMatch) {
        closeLists();
        out.push('<h4 class="ai-chat-heading">' + formatInlineAi(headingMatch[1]) + "</h4>");
        continue;
      }

      // Bullet items: * item, - item, • item
      const bulletMatch = rawLine.match(/^[\*\-•]\s+(.*)$/);
      if (bulletMatch) {
        if (inNumList) { out.push("</ol>"); inNumList = false; }
        if (!inBulletList) { out.push('<ul class="ai-chat-list">'); inBulletList = true; }
        out.push("<li>" + formatInlineAi(bulletMatch[1]) + "</li>");
        continue;
      }

      // Numbered items: 1. item, 2. item
      const numMatch = rawLine.match(/^(\d+)[\.\)]\s+(.*)$/);
      if (numMatch) {
        if (inBulletList) { out.push("</ul>"); inBulletList = false; }
        if (!inNumList) {
          const startNum = Math.max(1, parseInt(numMatch[1], 10) || 1);
          out.push(`<ol class="ai-chat-numlist" start="${startNum}">`);
          inNumList = true;
        }
        out.push("<li>" + formatInlineAi(numMatch[2]) + "</li>");
        continue;
      }

      // Suggestion / Callout line: *Bạn có muốn...* or Bạn có muốn...
      const suggestMatch = rawLine.match(/^\*?\s*(Bạn có muốn.+?\??)\s*\*?$/i);
      if (suggestMatch) {
        closeLists();
        out.push('<div class="ai-chat-suggestion">' + formatInlineAi(suggestMatch[1]) + "</div>");
        continue;
      }

      // Normal paragraph
      closeLists();
      out.push('<p class="ai-chat-p">' + formatInlineAi(rawLine) + "</p>");
    }

    closeLists();
    return out.join("");
  }

  function isAiNoInfoAnswer(rawText) {
    const s = String(rawText || "").toLowerCase();
    if (!s) return false;
    return (
      s.includes("kho không có thông tin") ||
      s.includes("không có thông tin") ||
      s.includes("không tìm thấy thông tin") ||
      s.includes("chưa có dữ liệu") ||
      s.includes("chưa có thông tin") ||
      s.includes("ngoài phạm vi") ||
      s.includes("không được đề cập") ||
      s.includes("không nằm trong tài liệu") ||
      s.includes("tài liệu được cung cấp không") ||
      s.includes("no information") ||
      s.includes("does not contain information") ||
      s.includes("not mentioned in")
    );
  }

  function renderAiSourcesListHtml(sources) {
    if (!Array.isArray(sources) || !sources.length) return "";
    const valid = sources.filter((s) => s && s.title && Number(s.number) >= 1);
    if (!valid.length) return "";
    const itemsHtml = valid
      .map((s) => {
        const num = Math.max(1, parseInt(s.number, 10) || 1);
        return `<li class="ai-source-item" data-source-num="${num}"><span class="ai-source-num">[${num}]</span> <span class="ai-source-name">${escapeHtml(String(s.title))}</span></li>`;
      })
      .join("");
    const titleLabel = state.lang === "en" ? `Cited Documents (${valid.length})` : `Tài liệu tham chiếu (${valid.length})`;
    return `
      <div class="ai-sources-list-box">
        <div class="ai-sources-title">${escapeHtml(titleLabel)}</div>
        <ol class="ai-sources-list">${itemsHtml}</ol>
      </div>
    `;
  }

  function appendChatMessage(role, text, citation, legalMetaItem = null, options = {}) {
    const chatBoxId = options.chatBoxId || "notebookChatMessages";
    const box = document.getElementById(chatBoxId);
    if (!box) return null;
    const div = document.createElement("div");
    div.className = `chat-bubble ${role === "user" ? "chat-bubble-user" : "chat-bubble-ai"}`;
    if (role === "user") {
      const formatted = escapeHtml(text).replace(/\n/g, "<br>");
      div.innerHTML = `<div class="chat-msg-text">${formatted}</div>`;
    } else {
      const formatted = formatAiResponseHtml(text);
      const legalHtml = legalMetaItem ? renderLegalMetadataBlockHtml(legalMetaItem) : "";
      const sourcesHtml = renderAiSourcesListHtml(options.sources);
      const hasPersistentBar =
        chatBoxId === "popupChatMessages"
          ? !!document.querySelector("#aiChatPopupModal .ai-popup-disclaimer")
          : !!document.querySelector(".chat-disclaimer-bar");
      const showSendToThuy = !!options.showSendToThuy || isAiNoInfoAnswer(text);
      let resolvedQuery = String(options.query || "").trim();
      if (!resolvedQuery) {
        const userBubbles = box.querySelectorAll(".chat-bubble-user .chat-msg-text");
        if (userBubbles.length) {
          resolvedQuery = (userBubbles[userBubbles.length - 1].textContent || "").trim();
        }
      }
      div.innerHTML = `
        <div class="chat-msg-text">${formatted}</div>
        ${sourcesHtml}
        ${legalHtml}
        ${citation ? `<div class="chat-source-citation">Nguồn trích xuất: ${escapeHtml(citation)}</div>` : ""}
        ${showSendToThuy ? `
        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:10px;">
          <button type="button" class="btn btn-outline btn-sm ai-send-thuy-btn">Gửi câu hỏi này cho Thúy</button>
        </div>` : ""}
        ${hasPersistentBar ? "" : `
        <div class="chat-bubble-disclaimer">
          AI có thể có sai sót, hãy liên hệ với Thúy <a href="tel:0767648862">0767.648.862</a> để được tư vấn cụ thể.
        </div>`}
      `;
      div.querySelectorAll(".ai-cite-tag[data-cite-nums]").forEach((tagBtn) => {
        tagBtn.addEventListener("click", () => {
          const m = String(tagBtn.dataset.citeNums || "").match(/\d+/);
          if (!m) return;
          const targetEl = div.querySelector(`.ai-source-item[data-source-num="${m[0]}"]`);
          if (!targetEl) return;
          targetEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
          targetEl.classList.remove("highlight-flash");
          void targetEl.offsetWidth;
          targetEl.classList.add("highlight-flash");
          window.setTimeout(() => targetEl.classList.remove("highlight-flash"), 1800);
        });
      });
      if (showSendToThuy) {
        const sendThuyBtn = div.querySelector(".ai-send-thuy-btn");
        if (sendThuyBtn) {
          sendThuyBtn.addEventListener("click", () => {
            prefillAndOpenConsultForm(resolvedQuery);
          });
        }
      }
    }
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
    return div;
  }

  function appendLearnerLoginGate(pendingQuery, forceDeepLookup, route = null, chatBoxId = "notebookChatMessages") {
    const box = document.getElementById(chatBoxId || "notebookChatMessages");
    if (!box) return;
    const gateId = "gate_" + Date.now();
    const div = document.createElement("div");
    div.className = "chat-login-gate-card";
    div.id = gateId;
    div.innerHTML = `
      <h4>Đăng Nhập Tài Khoản Để Tiếp Tục Tra Cứu Miễn Phí</h4>
      <p>
        Bạn đã sử dụng hết 5 lượt tra cứu miễn phí. Vui lòng đăng nhập tài khoản ThuysTalk (đã xác thực email) để tiếp tục sử dụng không giới hạn Hệ thống Tra cứu Pháp lý Hải quan &amp; Mã HS.
      </p>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <button type="button" class="btn btn-primary btn-sm gate-open-login-btn">
          Đăng nhập &amp; Tiếp tục tra cứu
        </button>
      </div>
    `;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;

    const openBtn = div.querySelector(".gate-open-login-btn");
    if (openBtn) {
      openBtn.addEventListener("click", () => {
        requireLearnerLogin({
          reason: "Vui lòng đăng nhập tài khoản ThuysTalk để tiếp tục tra cứu miễn phí.",
          onSuccess: () => {
            if (div.parentNode) div.remove();
            executeAiQuery(pendingQuery, forceDeepLookup, route, chatBoxId);
          }
        });
      });
    }
  }

  function normalizeAiQueryKey(q) {
    return String(q || "")
      .toLowerCase()
      .trim()
      .replace(/\s+/g, " ")
      .replace(/^[?!.,;:\s]+|[?!.,;:\s]+$/g, "");
  }

  function loadUserAiCache() {
    const list = readStorageJson(localStorage, STORAGE_KEYS.AI_USER_CACHE, []);
    return Array.isArray(list) ? list : [];
  }

  function findUserAiCacheMatch(question, notebookId) {
    const qKey = normalizeAiQueryKey(question);
    if (!qKey) return null;
    const list = loadUserAiCache();
    for (let i = list.length - 1; i >= 0; i--) {
      const entry = list[i];
      if (!entry || typeof entry.answer !== "string" || !entry.answer.trim()) continue;
      if (entry.qKey === qKey && (!notebookId || !entry.notebookId || entry.notebookId === notebookId)) {
        return {
          answer: entry.answer,
          source: entry.source || "Kho Tri Thức Pháp Lý ThuysTalk",
          sources: Array.isArray(entry.sources) ? entry.sources : []
        };
      }
    }
    return null;
  }

  function saveUserAiCacheEntry({ query, notebookId, answer, source, sources }) {
    const qKey = normalizeAiQueryKey(query);
    const cleanAnswer = String(answer || "").trim();
    if (!qKey || !cleanAnswer) return;
    const list = loadUserAiCache().filter(
      (item) => item && !(item.qKey === qKey && (!notebookId || item.notebookId === notebookId))
    );
    list.push({
      qKey,
      query: String(query || "").trim(),
      notebookId: notebookId || "",
      source: source || "Kho Tri Thức Pháp Lý ThuysTalk",
      sources: Array.isArray(sources) ? sources : [],
      answer: cleanAnswer,
      cachedAt: Date.now()
    });
    while (list.length > 30) {
      list.shift();
    }
    writeStorageJson(localStorage, STORAGE_KEYS.AI_USER_CACHE, list);
  }

  function prefillAndOpenConsultForm(questionText) {
    const cleanQ = String(questionText || "").trim();
    const aiPopup = document.getElementById("aiChatPopupModal");
    if (aiPopup) aiPopup.classList.remove("open");
    const msgInp = document.getElementById("consultMsgInput");
    if (msgInp) {
      if (cleanQ) msgInp.value = cleanQ;
      const sec = document.getElementById("tu-van") || msgInp;
      if (sec && typeof sec.scrollIntoView === "function") {
        sec.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      window.setTimeout(() => {
        try {
          msgInp.focus();
        } catch (e) {}
      }, 250);
      return;
    }
    setSessionFlag(STORAGE_KEYS.PENDING_CONSULT_QUERY, cleanQ);
    window.location.href = "index.html#tu-van";
  }

  function appendAiActionNotice(messageText, options = {}) {
    const chatBoxId = options.chatBoxId || "notebookChatMessages";
    const box = document.getElementById(chatBoxId);
    if (!box) return null;
    const div = document.createElement("div");
    div.className = "chat-bubble chat-bubble-ai";
    const showRetry = !!options.showRetry && typeof options.onRetry === "function";
    const showSendToThuy = options.showSendToThuy !== false;
    const hasPersistentBar =
      chatBoxId === "popupChatMessages"
        ? !!document.querySelector("#aiChatPopupModal .ai-popup-disclaimer")
        : !!document.querySelector(".chat-disclaimer-bar");
    div.innerHTML = `
      <div class="chat-msg-text"><p class="ai-chat-p">${escapeHtml(messageText)}</p></div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:10px;">
        ${showRetry ? `<button type="button" class="btn btn-primary btn-sm ai-retry-btn">Thử lại</button>` : ""}
        ${showSendToThuy ? `<button type="button" class="btn btn-outline btn-sm ai-send-thuy-btn">Gửi câu hỏi này cho Thúy</button>` : ""}
      </div>
      ${hasPersistentBar ? "" : `
      <div class="chat-bubble-disclaimer">
        AI có thể có sai sót, hãy liên hệ với Thúy <a href="tel:0767648862">0767.648.862</a> để được tư vấn cụ thể.
      </div>`}
    `;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;

    const retryBtn = div.querySelector(".ai-retry-btn");
    if (retryBtn && typeof options.onRetry === "function") {
      retryBtn.addEventListener("click", () => {
        retryBtn.disabled = true;
        options.onRetry();
      });
    }
    const sendThuyBtn = div.querySelector(".ai-send-thuy-btn");
    if (sendThuyBtn) {
      sendThuyBtn.addEventListener("click", () => {
        prefillAndOpenConsultForm(options.query || "");
      });
    }
    return div;
  }

  function renderLocalKbHit(matched, options = {}) {
    if (!matched) return;
    appendChatMessage("ai", matched.answer, matched.source, matched, {
      sources: Array.isArray(matched.sources) ? matched.sources : [],
      chatBoxId: options.chatBoxId || "notebookChatMessages",
      query: options.query || ""
    });
  }

  function appendTopicPickerPrompt(pendingQuery, forceDeepLookup, chatBoxId = "notebookChatMessages") {
    const box = document.getElementById(chatBoxId || "notebookChatMessages");
    if (!box) return;
    const isEn = state.lang === "en";
    const div = document.createElement("div");
    div.className = "chat-bubble chat-bubble-ai topic-picker-card";
    const chipsHtml = (window.THUYSTALK_NOTEBOOK_ROUTES || []).map((r) => `
      <button type="button" class="prompt-chip topic-picker-chip" data-pick-route="${r.id}">
        <strong>${escapeHtml(r.branch)}</strong> · ${escapeHtml((r.title && (r.title[state.lang] || r.title.vi)) || r.id)}
      </button>
    `).join("");

    div.innerHTML = `
      <div class="chat-msg-text">
        <p class="ai-chat-p"><strong>${isEn ? "Which topic does this question belong to?" : "Câu hỏi của bạn thuộc chủ đề nào?"}</strong></p>
        <p class="ai-chat-p" style="font-size:0.84rem; color:var(--ink-600);">
          ${isEn ? "Tap 1 of the 4 knowledge topics below so AI searches the exact legal documents:" : "Chọn nhanh 1 trong 4 chuyên đề dưới đây để hệ thống tra đúng kho văn bản:"}
        </p>
      </div>
      <div class="topic-picker-chips">${chipsHtml}</div>
    `;
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;

    div.querySelectorAll("[data-pick-route]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = (window.THUYSTALK_NOTEBOOK_ROUTES || []).find((r) => r.id === btn.dataset.pickRoute);
        if (!chosen) return;
        if (div.parentNode) div.remove();
        runWithGuestQuotaAndExecute(pendingQuery, forceDeepLookup, chosen, chatBoxId);
      });
    });
  }

  async function runWithGuestQuotaAndExecute(q, forceDeepLookup, route, chatBoxId = "notebookChatMessages") {
    // 5-QUERY FREE QUOTA FOR GUESTS; warn when <= 2 remain, gate on 6th lookup
    if (!state.learnerEmail || !state.learnerUid) {
      const usedCount = parseInt(localStorage.getItem(STORAGE_KEYS.GUEST_QUERY_COUNT) || "0", 10);
      if (usedCount >= 5) {
        updateGuestQuotaWarning(usedCount, chatBoxId);
        appendLearnerLoginGate(q, forceDeepLookup, route, chatBoxId);
        return;
      }
      const nextCount = usedCount + 1;
      localStorage.setItem(STORAGE_KEYS.GUEST_QUERY_COUNT, String(nextCount));
      updateGuestQuotaWarning(nextCount, chatBoxId);
    }
    await executeAiQuery(q, forceDeepLookup, route, chatBoxId);
  }

  async function handleNotebookSearch(forceDeepLookup = false) {
    const inp = document.getElementById("notebookQueryInput");
    if (!inp) return;
    const q = inp.value.trim();
    if (!q) {
      showToast("Vui lòng nhập câu hỏi cần tra cứu.");
      return;
    }

    appendChatMessage("user", q);
    inp.value = "";
    if (typeof inp.__resetTextareaHeight === "function") inp.__resetTextareaHeight();

    const route = detectNotebookRoute(q);
    const userCached = findUserAiCacheMatch(q, route ? route.notebookId : "");
    if (userCached) {
      renderLocalKbHit(userCached, { query: q });
      return;
    }

    const localMatched = !forceDeepLookup ? searchLocalKnowledgeBase(q, route ? route.id : null) : null;
    if (localMatched) {
      renderLocalKbHit(localMatched, { query: q });
      return;
    }

    if (!route) {
      appendTopicPickerPrompt(q, forceDeepLookup, "notebookChatMessages");
      return;
    }

    await runWithGuestQuotaAndExecute(q, forceDeepLookup, route, "notebookChatMessages");
  }

  async function executeAiQuery(q, forceDeepLookup = false, precomputedRoute = null, chatBoxId = "notebookChatMessages") {
    const targetBoxId = chatBoxId || "notebookChatMessages";
    const route = precomputedRoute || detectNotebookRoute(q);
    if (!route) {
      appendTopicPickerPrompt(q, forceDeepLookup, targetBoxId);
      return;
    }

    // 1. Check visitor FIFO cache & high-confidence local KB match first
    const userCached = findUserAiCacheMatch(q, route.notebookId);
    if (userCached) {
      renderLocalKbHit(userCached, { chatBoxId: targetBoxId, query: q });
      return;
    }
    const matched = !forceDeepLookup ? searchLocalKnowledgeBase(q, route.id) : null;
    if (matched) {
      renderLocalKbHit(matched, { chatBoxId: targetBoxId, query: q });
      return;
    }

    // 2. Call the async backend AI Knowledge Bridge
    const queryEndpoint = getApiUrl("/api/notebook-query");
    if (!queryEndpoint) {
      const kbFallback = searchLocalKnowledgeBase(q, route.id);
      if (kbFallback) {
        renderLocalKbHit(kbFallback, { chatBoxId: targetBoxId, query: q });
        return;
      }
      appendAiActionNotice(
        "Hệ thống tra cứu chuyên sâu chưa có kết nối máy chủ API lúc này. Vui lòng gửi câu hỏi cho Thúy để được hỗ trợ trực tiếp.",
        {
          chatBoxId: targetBoxId,
          showRetry: true,
          showSendToThuy: true,
          query: q,
          onRetry: () => executeAiQuery(q, forceDeepLookup, route, targetBoxId)
        }
      );
      return;
    }
    const chatBox = document.getElementById(targetBoxId);
    let loadingBubble = null;
    let thinkingTimerId = null;

    if (chatBox) {
      let elapsedSec = 0;
      loadingBubble = document.createElement("div");
      loadingBubble.className = "chat-bubble chat-bubble-ai chat-bubble-thinking";
      loadingBubble.innerHTML = `
        <div class="ai-thinking-row">
          <div class="ai-thinking-spinner" aria-hidden="true"></div>
          <div>
            <div class="ai-thinking-meta">
              <span class="ai-thinking-title">${state.lang === "en" ? "Queuing request..." : "Đang xếp hàng chờ xử lý..."}</span>
              <span class="ai-thinking-timer" data-thinking-seconds>0 giây</span>
            </div>
            <div class="ai-thinking-sub">${escapeHtml(route.title.vi)} · "${escapeHtml(q)}"</div>
          </div>
        </div>
      `;
      chatBox.appendChild(loadingBubble);
      chatBox.scrollTop = chatBox.scrollHeight;

      const secBadge = loadingBubble.querySelector("[data-thinking-seconds]");
      thinkingTimerId = window.setInterval(() => {
        elapsedSec += 1;
        if (secBadge) {
          secBadge.textContent = state.lang === "en" ? `${elapsedSec}s` : `${elapsedSec} giây`;
        }
      }, 1000);
    }

    const updateThinkingTitle = (text) => {
      if (!loadingBubble) return;
      const titleEl = loadingBubble.querySelector(".ai-thinking-title");
      if (titleEl) titleEl.textContent = text;
    };

    const stopThinkingUi = () => {
      if (thinkingTimerId !== null) {
        window.clearInterval(thinkingTimerId);
        thinkingTimerId = null;
      }
      if (loadingBubble) {
        loadingBubble.remove();
        loadingBubble = null;
      }
    };

    const handleAiPauseOrQuotaError = (payload, statusCode) => {
      stopThinkingUi();
      const errCode = (payload && payload.error_code) || "";
      if (errCode === "ai_quota") {
        const hhMm = (payload && payload.reset_time_str) || "";
        const pauseMsg =
          (payload && payload.error) ||
          (hhMm
            ? `Tra cứu AI đang tạm nghỉ đến ${hhMm}. Câu hỏi phổ biến vẫn trả lời ngay`
            : "Tra cứu AI đang tạm nghỉ. Câu hỏi phổ biến vẫn trả lời ngay");
        const fallbackKb = searchLocalKnowledgeBase(q, route.id);
        if (fallbackKb) {
          renderLocalKbHit(fallbackKb, { chatBoxId: targetBoxId, query: q });
        }
        appendAiActionNotice(pauseMsg, {
          chatBoxId: targetBoxId,
          showRetry: false,
          showSendToThuy: true,
          query: q
        });
        return;
      }
      if (statusCode === 429 || errCode === "rate_limit") {
        appendAiActionNotice(
          (payload && payload.error) || "Bạn đã dùng hết lượt tra cứu AI trong khung giờ này. Vui lòng thử lại sau ít phút.",
          {
            chatBoxId: targetBoxId,
            showRetry: false,
            showSendToThuy: true,
            query: q
          }
        );
        return;
      }
      appendAiActionNotice(
        (payload && payload.error) || "Hệ thống tra cứu chuyên sâu hiện chưa thể xử lý câu hỏi này. Vui lòng bấm Thử lại hoặc gửi câu hỏi cho Thúy.",
        {
          chatBoxId: targetBoxId,
          showRetry: true,
          showSendToThuy: true,
          query: q,
          onRetry: () => executeAiQuery(q, forceDeepLookup, route, targetBoxId)
        }
      );
    };

    const deliverSuccessAnswer = (answerText, sourcesList = []) => {
      stopThinkingUi();
      const citationSource = `Kho Tri Thức Pháp Lý ThuysTalk · ${route.title.vi}`;
      const cleanSources = Array.isArray(sourcesList) ? sourcesList : [];
      appendChatMessage("ai", answerText, citationSource, null, {
        chatBoxId: targetBoxId,
        query: q,
        sources: cleanSources
      });
      if (!isAiNoInfoAnswer(answerText)) {
        saveUserAiCacheEntry({
          query: q,
          notebookId: route.notebookId,
          answer: answerText,
          source: citationSource,
          sources: cleanSources
        });
      }
    };

    try {
      const headers = { "Content-Type": "application/json" };
      if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getIdToken === "function") {
        const token = await window.ThuysTalkFirebase.getIdToken(false).catch(() => null);
        if (token) headers.Authorization = "Bearer " + token;
      }

      const resp = await fetch(queryEndpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          notebook_id: route.notebookId,
          query: q
        })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        handleAiPauseOrQuotaError(data, resp.status);
        return;
      }

      if (data && data.status === "done" && data.answer) {
        deliverSuccessAnswer(data.answer, data.sources);
        return;
      }

      if (!data || !data.job_id) {
        if (data && data.answer) {
          deliverSuccessAnswer(data.answer, data.sources);
          return;
        }
        handleAiPauseOrQuotaError(data, resp.status);
        return;
      }

      const pollUrl = getApiUrl(`/api/notebook-job?id=${encodeURIComponent(data.job_id)}`);
      const pollStartedAt = Date.now();
      const MAX_POLL_MS = 6 * 60 * 1000;

      while (Date.now() - pollStartedAt < MAX_POLL_MS) {
        await new Promise((resolve) => window.setTimeout(resolve, 3000));
        let jobResp;
        try {
          jobResp = await fetch(pollUrl, { method: "GET" });
        } catch (pollNetErr) {
          stopThinkingUi();
          appendAiActionNotice(
            "Mất kết nối tới máy chủ tra cứu trong lúc đang xử lý. Vui lòng kiểm tra kết nối rồi bấm Thử lại hoặc gửi câu hỏi cho Thúy.",
            {
              chatBoxId: targetBoxId,
              showRetry: true,
              showSendToThuy: true,
              query: q,
              onRetry: () => executeAiQuery(q, forceDeepLookup, route, targetBoxId)
            }
          );
          return;
        }

        const jobData = await jobResp.json().catch(() => ({}));
        if (!jobResp.ok) {
          handleAiPauseOrQuotaError(jobData, jobResp.status);
          return;
        }

        if (jobData.status === "running") {
          updateThinkingTitle(
            state.lang === "en" ? "Analyzing legal database..." : "Đang phân tích & đối chiếu dữ liệu pháp lý..."
          );
        } else if (jobData.status === "queued") {
          updateThinkingTitle(state.lang === "en" ? "Queuing request..." : "Đang xếp hàng chờ xử lý...");
        } else if (jobData.status === "done" && jobData.answer) {
          deliverSuccessAnswer(jobData.answer, jobData.sources);
          return;
        } else if (jobData.status === "error") {
          handleAiPauseOrQuotaError(jobData, 200);
          return;
        }
      }

      stopThinkingUi();
      appendAiActionNotice(
        "Quá trình tra cứu vượt quá 6 phút nên đã tạm dừng. Vui lòng bấm Thử lại hoặc gửi câu hỏi cho Thúy để được hỗ trợ trực tiếp.",
        {
          chatBoxId: targetBoxId,
          showRetry: true,
          showSendToThuy: true,
          query: q,
          onRetry: () => executeAiQuery(q, forceDeepLookup, route, targetBoxId)
        }
      );
    } catch (err) {
      stopThinkingUi();
      appendAiActionNotice(
        "Hiện không kết nối được tới máy chủ tra cứu chuyên sâu. Vui lòng bấm Thử lại sau giây lát hoặc gửi câu hỏi cho Thúy.",
        {
          chatBoxId: targetBoxId,
          showRetry: true,
          showSendToThuy: true,
          query: q,
          onRetry: () => executeAiQuery(q, forceDeepLookup, route, targetBoxId)
        }
      );
    }
  }

  function bindAutoExpandTextarea(el, maxHeightPx = 128, minHeightPx = 38) {
    if (!el || el.dataset.autoExpandBound === "1") return;
    el.dataset.autoExpandBound = "1";
    const resize = () => {
      el.style.height = "auto";
      const nextH = Math.min(maxHeightPx, Math.max(minHeightPx, el.scrollHeight));
      el.style.height = nextH + "px";
    };
    el.__resetTextareaHeight = () => {
      el.style.height = minHeightPx + "px";
    };
    el.__resizeTextarea = resize;
    el.addEventListener("input", resize);
    el.addEventListener("change", resize);
    el.addEventListener("paste", () => window.setTimeout(resize, 0));
    resize();
  }

  const FLOATING_VAULT_META = [
    {
      routeId: "nb-hs-code",
      tagVi: "KHO A · 87 VĂN BẢN",
      tagEn: "VAULT A · 87 DOCS",
      shortVi: "Kho A",
      shortEn: "Vault A",
      titleVi: "Phân loại Mã HS & 6 Quy tắc GRI",
      titleEn: "HS Code Classification & 6 GRI"
    },
    {
      routeId: "nb-china-export",
      tagVi: "KHO B · 26 VĂN BẢN",
      tagEn: "VAULT B · 26 DOCS",
      shortVi: "Kho B",
      shortEn: "Vault B",
      titleVi: "Kiểm soát Xuất khẩu TQ 2026",
      titleEn: "China Export Control 2026"
    },
    {
      routeId: "nb-specialized",
      tagVi: "KHO C · 52 VĂN BẢN",
      tagEn: "VAULT C · 52 DOCS",
      shortVi: "Kho C",
      shortEn: "Vault C",
      titleVi: "Thủ tục Kiểm tra Chuyên ngành",
      titleEn: "Specialized Customs Inspection"
    },
    {
      routeId: "nb-high-risk",
      tagVi: "KHO D · 21 VĂN BẢN",
      tagEn: "VAULT D · 21 DOCS",
      shortVi: "Kho D",
      shortEn: "Vault D",
      titleVi: "Hàng Rủi Ro & Cửa Khẩu QĐ 31",
      titleEn: "High-Risk Cargo & Dec. 31"
    },
    {
      routeId: "nb-doc-check",
      tagVi: "KHO E · KIỂM TRA CHỨNG TỪ",
      tagEn: "VAULT E · DOC CHECK",
      shortVi: "Kho E",
      shortEn: "Vault E",
      titleVi: "Kiểm tra bộ chứng từ",
      titleEn: "Document Set Check"
    }
  ];

  function initFloatingAiChatPopup() {
    if (document.getElementById("floatingAiChatFab")) return;
    let selectedRouteId = "";

    const DOCCHECK_ROUTE_ID = "nb-doc-check";
    const DOCCHECK_ALLOWED_EXT = new Set(["pdf", "xlsx", "docx", "txt", "jpg", "jpeg", "png", "webp"]);
    const DOCCHECK_IMAGE_EXT = new Set(["jpg", "jpeg", "png", "webp"]);
    const DOCCHECK_MAX_FILES = 8;
    const DOCCHECK_MAX_FILE_BYTES = 5 * 1024 * 1024;
    const DOCCHECK_MAX_TOTAL_BYTES = 14 * 1024 * 1024;
    const DOCCHECK_MAX_NOTES = 500;

    // Strictly kept in page JS memory only (never localStorage / sessionStorage / cookie)
    const docCheckState = {
      sessionId: "",
      ownerUid: "",
      sessionFilesCount: 0,
      sessionTotalBytes: 0,
      queuedFiles: [],
      ramFiles: [],
      uploadedSummaries: [],
      uploadedWithAi: false,
      lastMode: "machine",
      modeReason: "",
      quotaRemaining: null,
      quotaLimit: null,
      consentUpdateRequired: false,
      consentDeferred: false,
      aiPausedUntil: 0,
      activeJobId: "",
      isSubmitting: false,
      pollTimer: null,
      activeRuleBubbleEl: null,
      renderedRuleForJobId: "",
      renderedDoneForJobId: "",
      lastRuleResult: null,
      sendPanelOpen: false,
      quotaFetchedOnce: false
    };

    const getDocFileExt = (fileName) => {
      const m = String(fileName || "").toLowerCase().match(/\.([a-z0-9]+)$/);
      return m ? m[1] : "";
    };

    const formatBytesShort = (bytes) => {
      const b = Number(bytes) || 0;
      if (b < 1024) return `${b} B`;
      if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
      return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    };

    const isDocCheckLoggedIn = () => Boolean(state.learnerEmail && state.learnerUid);

    const getDocCheckBearerToken = async (forceRefresh = false) => {
      if (!isDocCheckLoggedIn()) return null;
      if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getIdToken === "function") {
        try {
          return await window.ThuysTalkFirebase.getIdToken(Boolean(forceRefresh));
        } catch (e) {
          return null;
        }
      }
      return null;
    };

    const docCheckApiFetch = async (apiPath, options = {}, retry401 = true) => {
      const url = getApiUrl(apiPath);
      if (!url) {
        const err = new Error("API_UNAVAILABLE");
        err.code = "api_unavailable";
        throw err;
      }
      const headers = Object.assign({}, options.headers || {});
      const token = await getDocCheckBearerToken(false);
      if (token) headers.Authorization = "Bearer " + token;
      const resp = await fetch(url, { ...options, headers });
      if (resp.status === 401 && retry401 && isDocCheckLoggedIn()) {
        const freshToken = await getDocCheckBearerToken(true);
        if (freshToken) {
          headers.Authorization = "Bearer " + freshToken;
          return fetch(url, { ...options, headers });
        }
      }
      return resp;
    };

    const docCheckPostJsonXhr = (apiPath, payloadObj, onProgress) => {
      const url = getApiUrl(apiPath);
      if (!url) {
        return Promise.reject(Object.assign(new Error("API_UNAVAILABLE"), { code: "api_unavailable" }));
      }
      const sendOnce = async (forceRefresh) => {
        const token = await getDocCheckBearerToken(forceRefresh);
        return new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", url, true);
          xhr.setRequestHeader("Content-Type", "application/json");
          if (token) xhr.setRequestHeader("Authorization", "Bearer " + token);
          xhr.upload.onprogress = (evt) => {
            if (evt && evt.lengthComputable && typeof onProgress === "function") {
              const pct = Math.max(0, Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
              onProgress(pct);
            }
          };
          xhr.onerror = () => reject(new Error("Lỗi kết nối tới máy chủ kiểm tra chứng từ."));
          xhr.ontimeout = () => reject(new Error("Hết thời gian kết nối tải tệp lên máy chủ."));
          xhr.timeout = 120000;
          xhr.onload = () => {
            let parsed = {};
            try {
              parsed = xhr.responseText ? JSON.parse(xhr.responseText) : {};
            } catch (e) {
              parsed = {};
            }
            resolve({ status: xhr.status, data: parsed });
          };
          xhr.send(JSON.stringify(payloadObj));
        });
      };
      return sendOnce(false).then((res) => {
        if (res.status === 401 && isDocCheckLoggedIn()) {
          return sendOnce(true);
        }
        return res;
      });
    };

    const fileToBase64 = (file) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const raw = String(reader.result || "");
        const commaIdx = raw.indexOf(",");
        resolve(commaIdx >= 0 ? raw.slice(commaIdx + 1) : raw);
      };
      reader.onerror = () => reject(new Error(`Không đọc được tệp ${file.name}`));
      reader.readAsDataURL(file);
    });

    const formatDocCheckAiAnalysisHtml = (rawAnalysis) => {
      const text = String(rawAnalysis || "").trim();
      if (!text) return "";
      const summaryMatch = text.match(/(?:^|\n)\s*(?:\*\*|#{1,4}\s*)?Tóm tắt\s*:\s*(?:\*\*)?/i);
      if (summaryMatch && typeof summaryMatch.index === "number" && text.length > 2500) {
        const bodyPart = text.slice(0, summaryMatch.index).trim();
        const summaryPart = text.slice(summaryMatch.index + summaryMatch[0].length).trim();
        if (summaryPart && bodyPart) {
          const sumHtml = sanitizeRichHtml(formatAiResponseHtml(summaryPart));
          const bodyHtml = sanitizeRichHtml(formatAiResponseHtml(bodyPart));
          return (
            `<div class="doccheck-summary-highlight">` +
            `<div style="font-size:0.74rem; font-weight:900; color:var(--orange-700); margin-bottom:4px;">TÓM TẮT</div>` +
            `${sumHtml}</div>` +
            `<details class="doccheck-details-toggle">` +
            `<summary>Xem chi tiết (${bodyPart.length.toLocaleString("vi-VN")} ký tự)</summary>` +
            `<div style="margin-top:8px;">${bodyHtml}</div>` +
            `</details>`
          );
        }
      }
      return sanitizeRichHtml(formatAiResponseHtml(text));
    };

    const fab = document.createElement("button");
    fab.type = "button";
    fab.id = "floatingAiChatFab";
    fab.className = "ai-chat-fab";
    fab.setAttribute("aria-haspopup", "dialog");
    fab.setAttribute("aria-controls", "aiChatPopupModal");
    fab.innerHTML = `<span class="ai-fab-dot" aria-hidden="true"></span><span id="floatingAiFabLabel"></span>`;

    const modal = document.createElement("div");
    modal.id = "aiChatPopupModal";
    modal.className = "ai-chat-popup-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-hidden", "true");
    modal.innerHTML = `
      <div class="ai-chat-popup-card" id="aiChatPopupCard">
        <div class="ai-popup-head">
          <div>
            <div class="ai-popup-title" id="aiPopupTitle"></div>
            <div class="ai-popup-sub" id="aiPopupSub"></div>
          </div>
          <div class="ai-popup-head-actions">
            <a href="tra-cuu.html" class="ai-popup-expand-link" id="aiPopupExpandLink"></a>
            <button type="button" class="ai-popup-close" id="aiChatPopupCloseBtn" aria-label="Đóng">&times;</button>
          </div>
        </div>
        <div class="ai-popup-topics" id="aiPopupTopicsWrap">
          <span class="ai-step-label" id="popupStep1Label"></span>
          <div class="ai-vault-grid" id="popupVaultGrid"></div>
        </div>
        <div class="doccheck-popup-topbar" id="docCheckTopBar" style="display:none;">
          <div class="doccheck-popup-controls">
            <div class="doccheck-popup-controls-left">
              <select id="docCheckTradeSelect" class="doccheck-trade-select" aria-label="Loại hình">
                <option value="Nhập khẩu">Nhập khẩu</option>
                <option value="Xuất khẩu">Xuất khẩu</option>
                <option value="Chưa rõ">Chưa rõ</option>
              </select>
              <span id="docCheckQuotaBadge" class="doccheck-quota-badge">Đang kiểm tra hạn mức...</span>
            </div>
            <div class="doccheck-banner-actions">
              <button type="button" id="docCheckOpenSendBtn" class="doccheck-mini-btn secondary" style="display:none;">Gửi Thúy</button>
              <button type="button" id="docCheckNewSessionBtn" class="doccheck-new-btn">Bộ mới</button>
            </div>
          </div>
          <div id="docCheckGuestNotice" class="doccheck-banner info" style="display:none;">
            <div>
              <strong>Chế độ máy:</strong> Chưa đăng nhập: AI không đọc tệp của bạn; tệp chỉ kiểm trên máy rồi xóa ngay. Đăng nhập để AI đọc và nhận xét bộ chứng từ.
              <div style="font-size:0.65rem; color:#7C2D12; margin-top:2px;">Bật cửa sổ bật lên khi bấm đăng nhập Google (nếu chuyển hướng trang, tệp đang chọn trong RAM sẽ được làm mới).</div>
            </div>
            <div class="doccheck-banner-actions">
              <button type="button" id="docCheckGoogleLoginBtn" class="doccheck-mini-btn primary">Đăng nhập Google</button>
            </div>
          </div>
          <div id="docCheckConsentBanner" class="doccheck-banner consent" style="display:none;">
            <div>
              <strong>Cập nhật chính sách bảo mật (Điều 6):</strong> Cho phép AI xử lý tệp chứng từ tạm thời trên Google Cloud / NotebookLM (tự động xóa sau tối đa 7 ngày, không gửi thư khi bạn chưa bấm gửi).
            </div>
            <div class="doccheck-banner-actions">
              <button type="button" id="docCheckConsentAgreeBtn" class="doccheck-mini-btn primary">Đồng ý</button>
              <button type="button" id="docCheckConsentDeferBtn" class="doccheck-mini-btn secondary">Để sau, chỉ kiểm bằng máy</button>
            </div>
          </div>
          <div id="docCheckAiReadyBanner" class="doccheck-banner ai-ready" style="display:none;">
            <span>Đã sẵn sàng chế độ AI cho bộ tệp bạn vừa chọn trong bộ nhớ trang.</span>
            <div class="doccheck-banner-actions">
              <button type="button" id="docCheckRunAiBtn" class="doccheck-mini-btn primary">Cho AI đọc bộ này</button>
            </div>
          </div>
        </div>
        <div class="ai-popup-msgs" id="popupChatMessages">
          <div class="chat-bubble chat-bubble-ai" id="popupWelcomeBubble">
            <div class="chat-msg-text"><p class="ai-chat-p" id="popupWelcomeText"></p></div>
          </div>
        </div>
        <div class="ai-popup-msgs" id="docCheckPopupMessages" style="display:none;">
          <div class="chat-bubble chat-bubble-ai" id="docCheckWelcomeBubble">
            <div class="chat-msg-text">
              <p class="ai-chat-p">Chọn hoặc kéo thả tối đa 8 tệp chứng từ (PDF, XLSX, DOCX, TXT, JPG, PNG, WEBP · mỗi tệp ≤ 5 MB, tổng ≤ 14 MB) rồi bấm <strong>Gửi</strong> để kiểm tra đối chiếu 12 tiêu chí.</p>
            </div>
          </div>
        </div>
        <div id="docCheckSendPanel" class="doccheck-send-panel" style="display:none;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <strong style="font-size:0.78rem; color:var(--jade-900);">Gửi bộ chứng từ cho Thúy kiểm tra bảo mật</strong>
            <button type="button" id="docCheckCloseSendBtn" class="doccheck-new-btn">Đóng</button>
          </div>
          <div id="docCheckSendLoginWarn" class="doccheck-banner info" style="display:none;">
            <span>Vui lòng đăng nhập tài khoản Google đã xác thực email để gửi bộ chứng từ tới thuystalk.official@gmail.com.</span>
            <button type="button" id="docCheckSendLoginBtn" class="doccheck-mini-btn primary">Đăng nhập Google</button>
          </div>
          <div id="docCheckSendFieldsWrap" style="display:flex; flex-direction:column; gap:7px;">
            <div style="font-size:0.7rem; color:var(--ink-600);">Email tài khoản gửi: <strong id="docCheckSendAccountEmail">—</strong></div>
            <div class="doccheck-send-grid">
              <input type="text" id="docCheckSendName" class="doccheck-send-field" placeholder="Họ tên * (ít nhất 2 ký tự)" maxlength="120" />
              <input type="tel" id="docCheckSendPhone" class="doccheck-send-field" placeholder="Số điện thoại / Zalo * (≥ 7 số)" maxlength="40" />
            </div>
            <textarea id="docCheckSendNotes" class="doccheck-send-field" rows="2" placeholder="Ghi chú thêm cho Thúy (không bắt buộc, tối đa 500 ký tự)" maxlength="500"></textarea>
            <label style="display:flex; align-items:flex-start; gap:7px; font-size:0.71rem; color:var(--ink-800); line-height:1.38; cursor:pointer;">
              <input type="checkbox" id="docCheckSendConsent" style="margin-top:2px; flex-shrink:0;" />
              <span>Tôi đồng ý cho ThuysTalk gửi bộ chứng từ và kết quả đối chiếu của phiên này tới chuyên gia ThuysTalk (thuystalk.official@gmail.com) theo Chính sách bảo mật (phiên bản 2).</span>
            </label>
            <div style="display:flex; justify-content:flex-end; gap:8px;">
              <button type="button" id="docCheckSendCancelBtn" class="doccheck-mini-btn secondary">Hủy</button>
              <button type="button" id="docCheckSendConfirmBtn" class="doccheck-mini-btn primary">Xác nhận gửi Thúy</button>
            </div>
          </div>
        </div>
        <div class="ai-popup-input-row">
          <span class="ai-step-label" id="popupStep2Label" style="margin-bottom:2px;"></span>
          <div id="popupStep1ReminderBox" class="ai-popup-step1-gate">
            <div class="ai-popup-step1-gate-title" id="popupStep1ReminderText"></div>
            <div class="ai-popup-step1-pills" id="popupStep1ReminderPills"></div>
          </div>
          <div id="docCheckChipsWrap" class="doccheck-chips-wrap" style="display:none;"></div>
          <div id="docCheckProgressWrap" class="doccheck-progress-wrap" style="display:none;">
            <div class="doccheck-progress-bar"><div id="docCheckProgressFill" class="doccheck-progress-fill"></div></div>
            <div id="docCheckProgressText" class="doccheck-progress-text">Đang chuẩn bị...</div>
          </div>
          <div class="ai-popup-input-flex" id="popupInputFlex" style="display:none;">
            <input type="file" id="docCheckPopupFileInput" multiple accept=".pdf,.xlsx,.docx,.txt,.jpg,.jpeg,.png,.webp" hidden />
            <button type="button" id="docCheckAttachBtn" class="doccheck-attach-btn" style="display:none;">+ Tệp</button>
            <div class="ai-popup-textarea-wrap">
              <textarea id="popupAiQueryInput" class="ai-popup-textarea" rows="1" autocomplete="off"></textarea>
            </div>
            <button type="button" id="popupAiSendBtn" class="ai-popup-send-btn"></button>
          </div>
          <div class="ai-popup-input-hint" id="popupInputHintRow" style="display:none;">
            <span id="popupInputHintLeft"></span>
            <span id="popupInputHintRight" style="font-weight:700; color:var(--jade-800);"></span>
          </div>
        </div>
        <div class="ai-popup-disclaimer" id="aiPopupDisclaimer"></div>
      </div>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(modal);

    const popupCard = document.getElementById("aiChatPopupCard");
    const expandLink = document.getElementById("aiPopupExpandLink");
    const topicsWrap = document.getElementById("aiPopupTopicsWrap");
    const vaultGrid = document.getElementById("popupVaultGrid");
    const popupChatMessagesEl = document.getElementById("popupChatMessages");
    const docCheckMsgsEl = document.getElementById("docCheckPopupMessages");
    const docCheckTopBar = document.getElementById("docCheckTopBar");
    const docCheckTradeSelect = document.getElementById("docCheckTradeSelect");
    const docCheckQuotaBadge = document.getElementById("docCheckQuotaBadge");
    const docCheckGuestNotice = document.getElementById("docCheckGuestNotice");
    const docCheckGoogleLoginBtn = document.getElementById("docCheckGoogleLoginBtn");
    const docCheckConsentBanner = document.getElementById("docCheckConsentBanner");
    const docCheckConsentAgreeBtn = document.getElementById("docCheckConsentAgreeBtn");
    const docCheckConsentDeferBtn = document.getElementById("docCheckConsentDeferBtn");
    const docCheckAiReadyBanner = document.getElementById("docCheckAiReadyBanner");
    const docCheckRunAiBtn = document.getElementById("docCheckRunAiBtn");
    const docCheckNewSessionBtn = document.getElementById("docCheckNewSessionBtn");
    const docCheckOpenSendBtn = document.getElementById("docCheckOpenSendBtn");
    const docCheckSendPanel = document.getElementById("docCheckSendPanel");
    const docCheckCloseSendBtn = document.getElementById("docCheckCloseSendBtn");
    const docCheckSendCancelBtn = document.getElementById("docCheckSendCancelBtn");
    const docCheckSendConfirmBtn = document.getElementById("docCheckSendConfirmBtn");
    const docCheckSendLoginWarn = document.getElementById("docCheckSendLoginWarn");
    const docCheckSendLoginBtn = document.getElementById("docCheckSendLoginBtn");
    const docCheckSendFieldsWrap = document.getElementById("docCheckSendFieldsWrap");
    const docCheckChipsWrap = document.getElementById("docCheckChipsWrap");
    const docCheckProgressWrap = document.getElementById("docCheckProgressWrap");
    const docCheckProgressFill = document.getElementById("docCheckProgressFill");
    const docCheckProgressText = document.getElementById("docCheckProgressText");
    const docCheckFileInput = document.getElementById("docCheckPopupFileInput");
    const docCheckAttachBtn = document.getElementById("docCheckAttachBtn");
    const popupInp = document.getElementById("popupAiQueryInput");
    const popupSendBtn = document.getElementById("popupAiSendBtn");
    const closeBtn = document.getElementById("aiChatPopupCloseBtn");
    const step1ReminderBox = document.getElementById("popupStep1ReminderBox");
    const step1ReminderText = document.getElementById("popupStep1ReminderText");
    const step1ReminderPills = document.getElementById("popupStep1ReminderPills");
    const popupInputFlex = document.getElementById("popupInputFlex");
    const popupInputHintRow = document.getElementById("popupInputHintRow");

    bindAutoExpandTextarea(popupInp, 128, 38);

    const isDocCheckSelected = () => selectedRouteId === DOCCHECK_ROUTE_ID;

    const appendDocCheckBubble = (role, htmlBody) => {
      if (!docCheckMsgsEl) return null;
      const wrap = document.createElement("div");
      wrap.className = `chat-bubble ${role === "user" ? "chat-bubble-user" : "chat-bubble-ai"}`;
      const inner = document.createElement("div");
      inner.className = "chat-msg-text";
      inner.innerHTML = htmlBody;
      wrap.appendChild(inner);
      docCheckMsgsEl.appendChild(wrap);
      docCheckMsgsEl.scrollTop = docCheckMsgsEl.scrollHeight;
      return wrap;
    };

    const scrollDocCheckToBottom = () => {
      if (docCheckMsgsEl) docCheckMsgsEl.scrollTop = docCheckMsgsEl.scrollHeight;
    };

    const setDocCheckProgress = (visible, pct = 0, text = "") => {
      if (!docCheckProgressWrap) return;
      docCheckProgressWrap.style.display = visible ? "flex" : "none";
      if (docCheckProgressFill) docCheckProgressFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      if (docCheckProgressText && text) docCheckProgressText.textContent = text;
    };

    const renderDocCheckChips = () => {
      if (!docCheckChipsWrap) return;
      const loggedIn = isDocCheckLoggedIn();
      const showChips = isDocCheckSelected() && (docCheckState.queuedFiles.length > 0 || docCheckState.uploadedSummaries.length > 0);
      docCheckChipsWrap.style.display = showChips ? "flex" : "none";
      if (!showChips) {
        docCheckChipsWrap.innerHTML = "";
        return;
      }
      const queuedHtml = docCheckState.queuedFiles.map((f, idx) => {
        const ext = getDocFileExt(f.name);
        const isImg = DOCCHECK_IMAGE_EXT.has(ext);
        const imgNote = !loggedIn && isImg ? `<span class="doccheck-file-chip-note">Ảnh cần đăng nhập để AI đọc</span>` : "";
        return (
          `<span class="doccheck-file-chip">` +
          `<span class="doccheck-file-chip-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>` +
          `<span>(${escapeHtml(formatBytesShort(f.size))})</span>` +
          `${imgNote}` +
          `<button type="button" class="doccheck-file-chip-rm" data-doccheck-rm="${idx}" aria-label="Xóa tệp">&times;</button>` +
          `</span>`
        );
      }).join("");
      const sentHtml = docCheckState.uploadedSummaries.map((u) => {
        const imgNote = !loggedIn && u.isImage ? `<span class="doccheck-file-chip-note">Ảnh cần đăng nhập để AI đọc</span>` : "";
        return (
          `<span class="doccheck-file-chip" style="background:#F8FAFC; border-style:dashed;">` +
          `<span class="doccheck-file-chip-name" title="${escapeHtml(u.name)}">${escapeHtml(u.name)}</span>` +
          `<span>(${escapeHtml(formatBytesShort(u.size))} · trong phiên)</span>` +
          `${imgNote}` +
          `</span>`
        );
      }).join("");
      docCheckChipsWrap.innerHTML = sentHtml + queuedHtml;
      docCheckChipsWrap.querySelectorAll("[data-doccheck-rm]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const i = parseInt(btn.dataset.doccheckRm, 10);
          if (!Number.isNaN(i)) {
            docCheckState.queuedFiles.splice(i, 1);
            renderDocCheckChips();
            renderDocCheckTopState();
          }
        });
      });
    };

    const renderDocCheckTopState = () => {
      if (!isDocCheckSelected()) return;
      const loggedIn = isDocCheckLoggedIn();
      if (docCheckGuestNotice) {
        docCheckGuestNotice.style.display = loggedIn ? "none" : "flex";
      }
      if (docCheckConsentBanner) {
        const showConsent = loggedIn && docCheckState.consentUpdateRequired && !docCheckState.consentDeferred;
        docCheckConsentBanner.style.display = showConsent ? "flex" : "none";
      }
      if (docCheckAiReadyBanner) {
        const canAnalyzeWithAi =
          loggedIn &&
          docCheckState.lastMode === "ai" &&
          !docCheckState.uploadedWithAi &&
          (docCheckState.ramFiles.length > 0 || docCheckState.queuedFiles.length > 0);
        docCheckAiReadyBanner.style.display = canAnalyzeWithAi ? "flex" : "none";
      }
      if (docCheckOpenSendBtn) {
        const hasAnyFiles = docCheckState.ramFiles.length > 0 || docCheckState.queuedFiles.length > 0;
        docCheckOpenSendBtn.style.display = hasAnyFiles ? "inline-flex" : "none";
      }
      if (docCheckQuotaBadge) {
        if (!getApiUrl("/api/doc-check/quota")) {
          docCheckQuotaBadge.textContent = "Chưa kết nối máy chủ API";
        } else if (typeof docCheckState.quotaRemaining === "number" && typeof docCheckState.quotaLimit === "number") {
          const modeLabel = docCheckState.lastMode === "ai" ? "Chế độ: AI" : "Chế độ: Máy";
          docCheckQuotaBadge.textContent = `Còn ${docCheckState.quotaRemaining}/${docCheckState.quotaLimit} lượt · ${modeLabel}`;
        } else {
          docCheckQuotaBadge.textContent = loggedIn ? "Đã đăng nhập · Sẵn sàng" : "Khách: tối đa 2 lượt miễn phí/ngày";
        }
      }
      if (docCheckSendPanel && docCheckSendPanel.style.display !== "none") {
        syncDocCheckSendPanelState();
      }
    };

    const fetchDocCheckQuota = async () => {
      if (!getApiUrl("/api/doc-check/quota")) {
        docCheckState.quotaRemaining = null;
        docCheckState.quotaLimit = null;
        renderDocCheckTopState();
        return null;
      }
      try {
        const resp = await docCheckApiFetch("/api/doc-check/quota", { method: "GET" });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && data && data.ok) {
          docCheckState.quotaFetchedOnce = true;
          docCheckState.quotaRemaining = typeof data.remaining === "number" ? data.remaining : null;
          docCheckState.quotaLimit = typeof data.limit === "number" ? data.limit : null;
          docCheckState.lastMode = data.mode || "machine";
          docCheckState.modeReason = data.modeReason || "";
          docCheckState.consentUpdateRequired = Boolean(data.consentUpdateRequired);
          docCheckState.aiPausedUntil = Number(data.aiPausedUntil || 0);
          if (!isDocCheckLoggedIn() && typeof data.limit === "number" && typeof data.remaining === "number") {
            try {
              localStorage.setItem(STORAGE_KEYS.GUEST_DOCCHECK_COUNT, String(Math.max(0, data.limit - data.remaining)));
            } catch (e) {}
          }
          renderDocCheckTopState();
          return data;
        }
      } catch (e) {
        console.warn("doc-check quota warning:", e);
      }
      renderDocCheckTopState();
      return null;
    };

    const syncDocCheckSendPanelState = () => {
      const loggedIn = isDocCheckLoggedIn();
      if (docCheckSendLoginWarn) docCheckSendLoginWarn.style.display = loggedIn ? "none" : "flex";
      if (docCheckSendFieldsWrap) docCheckSendFieldsWrap.style.display = loggedIn ? "flex" : "none";
      const emailEl = document.getElementById("docCheckSendAccountEmail");
      if (emailEl) emailEl.textContent = loggedIn ? state.learnerEmail : "—";
      const nameInp = document.getElementById("docCheckSendName");
      if (nameInp && !nameInp.value && state.learnerName) nameInp.value = state.learnerName;
    };

    const triggerDocCheckGoogleLogin = async (btnEl) => {
      if (!window.ThuysTalkFirebase || typeof window.ThuysTalkFirebase.loginLearnerWithGoogle !== "function") {
        openLearnerAuthModal("login");
        return;
      }
      const origText = btnEl ? btnEl.textContent : "";
      if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = "Đang kết nối Google...";
      }
      activeAuthStep = "google_popup";
      try {
        const gRes = await window.ThuysTalkFirebase.loginLearnerWithGoogle();
        if (gRes && gRes.redirected) return;
        await handleGoogleLoginOutcome(gRes, false);
        await fetchDocCheckQuota();
      } catch (err) {
        activeAuthStep = "";
        const code = err && err.code ? err.code : "";
        if (code !== "auth/popup-closed-by-user" && code !== "auth/cancelled-popup-request") {
          showToast("Không thể đăng nhập bằng Google: " + (err && err.message ? err.message : err));
        }
      } finally {
        if (btnEl) {
          btnEl.disabled = false;
          btnEl.textContent = origText || "Đăng nhập Google";
        }
      }
    };

    const endDocCheckSessionOnServer = (sessId) => {
      const id = String(sessId || "").trim();
      if (!id) return;
      const endUrl = getApiUrl("/api/doc-check/end");
      if (!endUrl) return;
      try {
        if (navigator.sendBeacon) {
          navigator.sendBeacon(endUrl, JSON.stringify({ session: id }));
          return;
        }
      } catch (e) {}
      fetch(endUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ session: id }),
        keepalive: true
      }).catch(() => {});
    };

    const resetDocCheckSessionUi = (notifyServer = true) => {
      if (docCheckState.pollTimer) {
        window.clearTimeout(docCheckState.pollTimer);
        docCheckState.pollTimer = null;
      }
      if (notifyServer && docCheckState.sessionId) {
        endDocCheckSessionOnServer(docCheckState.sessionId);
      }
      docCheckState.sessionId = "";
      docCheckState.ownerUid = "";
      docCheckState.sessionFilesCount = 0;
      docCheckState.sessionTotalBytes = 0;
      docCheckState.queuedFiles = [];
      docCheckState.ramFiles = [];
      docCheckState.uploadedSummaries = [];
      docCheckState.uploadedWithAi = false;
      docCheckState.activeJobId = "";
      docCheckState.isSubmitting = false;
      docCheckState.activeRuleBubbleEl = null;
      docCheckState.renderedRuleForJobId = "";
      docCheckState.renderedDoneForJobId = "";
      docCheckState.lastRuleResult = null;
      docCheckState.sendPanelOpen = false;
      if (docCheckFileInput) docCheckFileInput.value = "";
      if (docCheckSendPanel) docCheckSendPanel.style.display = "none";
      setDocCheckProgress(false, 0, "");
      if (docCheckMsgsEl) {
        docCheckMsgsEl.innerHTML =
          `<div class="chat-bubble chat-bubble-ai">` +
          `<div class="chat-msg-text"><p class="ai-chat-p">Đã mở bộ chứng từ mới. Chọn hoặc kéo thả tối đa 8 tệp (PDF, XLSX, DOCX, TXT, JPG, PNG, WEBP) để kiểm tra.</p></div>` +
          `</div>`;
      }
      renderDocCheckChips();
      renderDocCheckTopState();
    };

    const addDocCheckFiles = (fileList) => {
      const incoming = Array.from(fileList || []);
      if (!incoming.length) return;
      let existingTotal = docCheckState.sessionTotalBytes + docCheckState.queuedFiles.reduce((s, f) => s + (f.size || 0), 0);
      let existingCount = docCheckState.sessionFilesCount + docCheckState.queuedFiles.length;
      const skipped = [];
      for (const f of incoming) {
        const ext = getDocFileExt(f.name);
        if (!DOCCHECK_ALLOWED_EXT.has(ext)) {
          skipped.push(`${f.name}: định dạng không hỗ trợ`);
          continue;
        }
        if ((f.size || 0) <= 0 || f.size > DOCCHECK_MAX_FILE_BYTES) {
          skipped.push(`${f.name}: kích thước phải từ 1 B đến 5 MB`);
          continue;
        }
        if (existingCount + 1 > DOCCHECK_MAX_FILES) {
          skipped.push(`${f.name}: vượt tối đa 8 tệp trong một bộ`);
          continue;
        }
        if (existingTotal + f.size > DOCCHECK_MAX_TOTAL_BYTES) {
          skipped.push(`${f.name}: vượt giới hạn tổng 14 MB của một bộ`);
          continue;
        }
        const dup = docCheckState.queuedFiles.some(
          (q) => q.name === f.name && q.size === f.size && q.lastModified === f.lastModified
        );
        if (dup) continue;
        docCheckState.queuedFiles.push(f);
        existingCount += 1;
        existingTotal += f.size;
      }
      if (skipped.length) {
        showToast(skipped.slice(0, 2).join(" · "));
      }
      renderDocCheckChips();
      renderDocCheckTopState();
    };

    const buildRuleResultHtml = (ruleResult, filesList) => {
      const rr = ruleResult || {};
      const files = Array.isArray(filesList) && filesList.length ? filesList : (rr.files || []);
      const criteria = Array.isArray(rr.criteria) ? rr.criteria : [];
      const missing = Array.isArray(rr.missingMandatoryDocs) ? rr.missingMandatoryDocs : [];
      const manual = Array.isArray(rr.manualReviewItems) ? rr.manualReviewItems : [];

      const statusBadgeClass = (st) => {
        if (st === "khớp") return "ok";
        if (st === "lệch" || st === "không đọc được") return "fail";
        return "warn";
      };

      const filesHtml = files.length
        ? `<ul style="margin:6px 0 8px 16px; padding:0; font-size:0.72rem;">${files.map((f) => {
            const note = f.reason ? ` — ${escapeHtml(f.reason)}` : "";
            return `<li><strong>${escapeHtml(f.filename || "")}</strong> (${escapeHtml(f.docTypeLabel || f.docType || "")}): <em>${escapeHtml(f.status || "")}</em>${note}</li>`;
          }).join("")}</ul>`
        : "";

      const rowsHtml = criteria.map((row) => {
        const perDoc = row && row.giaTriTheoChungTu && typeof row.giaTriTheoChungTu === "object"
          ? Object.entries(row.giaTriTheoChungTu).map(([k, v]) => `<div><strong>${escapeHtml(k)}:</strong> ${escapeHtml(String(v || ""))}</div>`).join("")
          : "";
        const extraNote = [row.ghiChu, row.goiY].filter(Boolean).map((t) => escapeHtml(String(t))).join(" · ");
        const canCu = row.canCu ? `<div style="color:var(--ink-500); font-size:0.66rem;">Căn cứ: ${escapeHtml(String(row.canCu))}</div>` : "";
        return (
          `<tr>` +
          `<td><strong>${escapeHtml(row.tieuChi || row.maTruong || "")}</strong></td>` +
          `<td><span class="doc-check-status-pill ${statusBadgeClass(row.trangThai)}">${escapeHtml(row.trangThai || "")}</span></td>` +
          `<td>${perDoc}${extraNote ? `<div>${extraNote}</div>` : ""}${canCu}</td>` +
          `</tr>`
        );
      }).join("");

      const missingHtml = missing.length
        ? `<div style="margin-top:8px; font-size:0.72rem;"><strong>Chứng từ cần bổ sung / lưu ý:</strong><ul style="margin:4px 0 0 16px; padding:0;">${missing.map((m) =>
            `<li><strong>${escapeHtml(m.loaiChungTu || "")}</strong> (${escapeHtml(m.mucDo || "")})${m.goiY ? `: ${escapeHtml(m.goiY)}` : ""}</li>`
          ).join("")}</ul></div>`
        : "";

      const manualHtml = manual.length
        ? `<div style="margin-top:6px; font-size:0.7rem; color:var(--ink-600);"><strong>Phần cần tự kiểm / AI nhận xét thêm:</strong><ul style="margin:3px 0 0 16px; padding:0;">${manual.map((item) => `<li>${escapeHtml(String(item))}</li>`).join("")}</ul></div>`
        : "";

      const scanBanner = rr.scanNote
        ? `<div class="doccheck-banner info" style="margin:6px 0;"><span>${escapeHtml(rr.scanNote)}</span></div>`
        : "";

      return (
        `<div style="font-weight:800; color:var(--jade-900); margin-bottom:4px;">${escapeHtml(rr.summary || "Kết quả kiểm tra bằng máy (12 tiêu chí)")}</div>` +
        `${scanBanner}${filesHtml}` +
        `<div class="doc-check-table-wrap"><table class="doc-check-rule-table">` +
        `<thead><tr><th>Tiêu chí</th><th>Trạng thái</th><th>Chi tiết đối chiếu</th></tr></thead>` +
        `<tbody>${rowsHtml || `<tr><td colspan="3">Chưa có tiêu chí nào được chạy.</td></tr>`}</tbody>` +
        `</table></div>` +
        `${missingHtml}${manualHtml}` +
        `<div style="margin-top:8px; display:flex; flex-wrap:wrap; gap:8px; align-items:center;">` +
        `<button type="button" class="doccheck-mini-btn secondary" data-doccheck-open-send="1">Gửi bộ chứng từ cho Thúy</button>` +
        `</div>`
      );
    };

    const bindRuleBubbleActions = (containerEl) => {
      if (!containerEl) return;
      containerEl.querySelectorAll("[data-doccheck-open-send]").forEach((btn) => {
        btn.addEventListener("click", () => {
          docCheckState.sendPanelOpen = true;
          if (docCheckSendPanel) docCheckSendPanel.style.display = "flex";
          syncDocCheckSendPanelState();
          const nameInp = document.getElementById("docCheckSendName");
          if (nameInp && isDocCheckLoggedIn()) nameInp.focus();
        });
      });
    };

    const appendDocCheckLoginPromptBubble = (message) => {
      const b = appendDocCheckBubble(
        "ai",
        `<p class="ai-chat-p">${escapeHtml(message)}</p>` +
        `<div style="margin-top:6px;"><button type="button" class="doccheck-mini-btn primary" data-doccheck-inline-login="1">Đăng nhập Google (10 lượt AI/ngày)</button></div>`
      );
      if (b) {
        const btn = b.querySelector("[data-doccheck-inline-login]");
        if (btn) btn.addEventListener("click", () => triggerDocCheckGoogleLogin(btn));
      }
    };

    const pollDocCheckJob = async (jobId) => {
      try {
        const resp = await docCheckApiFetch(`/api/doc-check/job?id=${encodeURIComponent(jobId)}`, { method: "GET" });
        const job = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          setDocCheckProgress(false, 0, "");
          docCheckState.isSubmitting = false;
          appendDocCheckBubble("ai", `<p class="ai-chat-p">${escapeHtml((job && job.error) || "Không kiểm tra được trạng thái xử lý.")}</p>`);
          return;
        }

        const st = job.status || "queued";
        if (st === "queued") setDocCheckProgress(true, 18, "Đang xếp hàng xử lý...");
        else if (st === "extracting") setDocCheckProgress(true, 35, "Đang đọc cấu trúc chứng từ trên máy...");
        else if (st === "rules_done") setDocCheckProgress(true, 55, "Đã có kết quả kiểm tra bằng máy...");
        else if (st === "uploading") {
          const doneN = Number(job.uploadDone || 0);
          const totalN = Math.max(1, Number(job.uploadTotal || 1));
          setDocCheckProgress(true, 55 + Math.round((doneN / totalN) * 25), `Đang nạp tài liệu cho AI (${doneN}/${totalN})...`);
        } else if (st === "ai_running") {
          setDocCheckProgress(true, 88, "AI đang phân tích và đối chiếu chứng từ...");
        }

        if (job.ruleResult && docCheckState.renderedRuleForJobId !== jobId) {
          docCheckState.renderedRuleForJobId = jobId;
          docCheckState.lastRuleResult = job.ruleResult;
          const html = buildRuleResultHtml(job.ruleResult, job.files);
          if (docCheckState.activeRuleBubbleEl) {
            const inner = docCheckState.activeRuleBubbleEl.querySelector(".chat-msg-text");
            if (inner) inner.innerHTML = html;
            bindRuleBubbleActions(docCheckState.activeRuleBubbleEl);
          } else {
            const el = appendDocCheckBubble("ai", html);
            docCheckState.activeRuleBubbleEl = el;
            bindRuleBubbleActions(el);
          }
          scrollDocCheckToBottom();
        }

        if (st === "done") {
          setDocCheckProgress(false, 100, "");
          docCheckState.isSubmitting = false;
          docCheckState.activeJobId = "";
          if (docCheckState.renderedDoneForJobId === jobId) return;
          docCheckState.renderedDoneForJobId = jobId;

          if (typeof job.remaining === "number") docCheckState.quotaRemaining = job.remaining;
          if (typeof job.limit === "number") docCheckState.quotaLimit = job.limit;
          docCheckState.lastMode = job.mode || docCheckState.lastMode;
          docCheckState.modeReason = job.modeReason || "";
          if (job.aiPausedUntil) docCheckState.aiPausedUntil = Number(job.aiPausedUntil);

          if (!isDocCheckLoggedIn() && !job.refunded && typeof job.limit === "number" && typeof job.remaining === "number") {
            try {
              localStorage.setItem(STORAGE_KEYS.GUEST_DOCCHECK_COUNT, String(Math.max(0, job.limit - job.remaining)));
            } catch (e) {}
          }

          if (job.refunded) {
            appendDocCheckLoginPromptBubble(
              "Ảnh chụp và bản scan cần đăng nhập để AI đọc. Lượt kiểm tra miễn phí của bạn đã được hoàn lại."
            );
          } else if (job.aiStatus === "done" && job.analysis) {
            if (job.mode === "ai") docCheckState.uploadedWithAi = true;
            const discHtml = job.disclaimer
              ? `<p style="font-size:0.68rem; color:var(--ink-500); margin-top:8px; border-top:1px solid var(--ink-200); padding-top:6px;">${escapeHtml(job.disclaimer)}</p>`
              : "";
            appendDocCheckBubble("ai", formatDocCheckAiAnalysisHtml(job.analysis) + discHtml);
          } else if (job.aiStatus === "ai_login" && !isDocCheckLoggedIn()) {
            appendDocCheckLoginPromptBubble(
              "Máy đã kiểm tra sơ bộ xong. Đăng nhập Google để AI đọc nội dung chi tiết, hình ảnh/scan và đối chiếu chuyên sâu."
            );
          } else if (job.aiStatus === "ai_consent") {
            docCheckState.consentUpdateRequired = true;
            appendDocCheckBubble("ai", `<p class="ai-chat-p">Bạn đang ở chế độ máy do chưa đồng ý Điều 6 Chính sách bảo mật mới. Bấm "Đồng ý" ở thanh trên nếu muốn AI phân tích trực tiếp.</p>`);
          } else if (job.aiStatus === "ai_paused") {
            appendDocCheckBubble("ai", `<p class="ai-chat-p">Hệ thống AI đang tạm nghỉ để bảo vệ hạn mức. Đã trả đủ kết quả đối chiếu bằng máy ở trên.</p>`);
          } else if (job.aiStatus === "ai_limit") {
            appendDocCheckBubble("ai", `<p class="ai-chat-p">Hôm nay đã hết lượt AI cho Kho E. Đã trả đầy đủ kết quả kiểm tra bằng máy ở trên.</p>`);
          } else if (job.aiStatus === "ai_error") {
            appendDocCheckBubble("ai", `<p class="ai-chat-p">AI tạm thời gián đoạn nên chưa trả nhận xét chi tiết (lượt AI không bị trừ nếu có tệp). Bạn có thể tham khảo kết quả kiểm tra bằng máy ở trên hoặc gửi bộ chứng từ cho Thúy.</p>`);
          } else if (job.aiStatus === "ai_off") {
            appendDocCheckBubble("ai", `<p class="ai-chat-p">Tính năng AI Kho E đang tạm tắt. Đã hoàn tất kiểm tra bằng máy.</p>`);
          }
          renderDocCheckTopState();
          return;
        }

        if (st === "error") {
          setDocCheckProgress(false, 0, "");
          docCheckState.isSubmitting = false;
          docCheckState.activeJobId = "";
          appendDocCheckBubble("ai", `<p class="ai-chat-p">${escapeHtml(job.error || "Đã xảy ra lỗi khi kiểm tra bộ chứng từ.")}</p>`);
          fetchDocCheckQuota();
          return;
        }

        docCheckState.pollTimer = window.setTimeout(() => pollDocCheckJob(jobId), 1200);
      } catch (err) {
        setDocCheckProgress(false, 0, "");
        docCheckState.isSubmitting = false;
        appendDocCheckBubble("ai", `<p class="ai-chat-p">${escapeHtml(err && err.message ? err.message : "Mất kết nối khi theo dõi kết quả.")}</p>`);
      }
    };

    const submitDocCheckQuery = async (overrideFiles = null) => {
      if (docCheckState.isSubmitting) {
        showToast("Đang xử lý bộ chứng từ trước, vui lòng chờ giây lát.");
        return;
      }
      const notesRaw = popupInp.value.trim();
      if (notesRaw.length > DOCCHECK_MAX_NOTES) {
        showToast(`Ghi chú/câu hỏi ở Kho E tối đa ${DOCCHECK_MAX_NOTES} ký tự.`);
        popupInp.focus();
        return;
      }
      const filesToSend = Array.isArray(overrideFiles) ? overrideFiles : docCheckState.queuedFiles.slice();
      const hasSession = Boolean(docCheckState.sessionId);
      if (!filesToSend.length && !hasSession) {
        showToast("Vui lòng bấm + Tệp để chọn chứng từ (hoặc kéo thả tệp) trước khi kiểm tra.");
        return;
      }
      if (!filesToSend.length && !notesRaw) {
        showToast("Nhập câu hỏi tiếp theo hoặc bấm + Tệp để bổ sung chứng từ cho phiên này.");
        popupInp.focus();
        return;
      }

      docCheckState.isSubmitting = true;
      docCheckState.activeRuleBubbleEl = null;
      docCheckState.renderedRuleForJobId = "";
      docCheckState.renderedDoneForJobId = "";
      setDocCheckProgress(true, 8, filesToSend.length ? "Đang mã hóa tệp tải lên..." : "Đang gửi câu hỏi...");

      const userSummary = [
        filesToSend.length ? `Tệp (${filesToSend.length}): ${filesToSend.map((f) => f.name).join(", ")}` : "",
        notesRaw ? notesRaw : ""
      ].filter(Boolean).join("\n");
      appendDocCheckBubble("user", `<p class="ai-chat-p">${escapeHtml(userSummary).replace(/\n/g, "<br />")}</p>`);
      popupInp.value = "";
      if (typeof popupInp.__resetTextareaHeight === "function") popupInp.__resetTextareaHeight();

      try {
        const encodedFiles = [];
        for (const f of filesToSend) {
          encodedFiles.push({
            name: f.name,
            contentBase64: await fileToBase64(f)
          });
        }
        const payload = {
          session: docCheckState.sessionId || null,
          tradeType: docCheckTradeSelect ? docCheckTradeSelect.value : "Nhập khẩu",
          notes: notesRaw,
          consentProcessing: isDocCheckLoggedIn() && !docCheckState.consentDeferred && !docCheckState.consentUpdateRequired,
          consentVersion: 2,
          files: encodedFiles
        };
        const res = await docCheckPostJsonXhr("/api/doc-check/analyze", payload, (pct) => {
          setDocCheckProgress(true, Math.max(12, Math.min(45, Math.round(pct * 0.45))), `Đang tải lên (${pct}%)...`);
        });
        const data = res.data || {};
        if (res.status !== 200 || !data.ok) {
          setDocCheckProgress(false, 0, "");
          docCheckState.isSubmitting = false;
          const code = data.error_code || "";
          if (code === "doccheck_login_required") {
            if (!isDocCheckLoggedIn()) {
              try {
                localStorage.setItem(STORAGE_KEYS.GUEST_DOCCHECK_COUNT, "2");
              } catch (e) {}
            }
            appendDocCheckLoginPromptBubble(
              data.error || "Bạn đã dùng hết 2 lượt miễn phí hôm nay (tệp vẫn được giữ nguyên trong bộ nhớ trang). Đăng nhập Google để nhận 10 lượt AI mỗi ngày."
            );
          } else if (code === "session_expired") {
            docCheckState.sessionId = "";
            appendDocCheckBubble("ai", `<p class="ai-chat-p">Phiên đã kết thúc. Bấm Bộ mới và gửi lại tệp.</p>`);
          } else if (code === "session_owner") {
            docCheckState.sessionId = "";
            appendDocCheckBubble("ai", `<p class="ai-chat-p">Phiên trước thuộc trạng thái tài khoản khác. Bấm Bộ mới hoặc gửi lại tệp để mở phiên mới.</p>`);
          } else if (code === "session_full") {
            appendDocCheckBubble("ai", `<p class="ai-chat-p">${escapeHtml(data.error || "Phiên đã đầy 8 tệp / 14 MB. Bấm Bộ mới để kiểm tra bộ khác.")}</p>`);
          } else {
            appendDocCheckBubble("ai", `<p class="ai-chat-p">${escapeHtml(data.error || "Không thể gửi yêu cầu kiểm tra chứng từ.")}</p>`);
          }
          fetchDocCheckQuota();
          return;
        }

        docCheckState.sessionId = data.session || docCheckState.sessionId;
        docCheckState.ownerUid = isDocCheckLoggedIn() ? state.learnerUid : "";
        docCheckState.lastMode = data.mode || docCheckState.lastMode;
        docCheckState.modeReason = data.modeReason || "";
        if (typeof data.remaining === "number") docCheckState.quotaRemaining = data.remaining;
        if (typeof data.limit === "number") docCheckState.quotaLimit = data.limit;

        if (filesToSend.length) {
          for (const f of filesToSend) {
            const existsRam = docCheckState.ramFiles.some(
              (r) => r.name === f.name && r.size === f.size && r.lastModified === f.lastModified
            );
            if (!existsRam) docCheckState.ramFiles.push(f);
            docCheckState.sessionFilesCount += 1;
            docCheckState.sessionTotalBytes += (f.size || 0);
            docCheckState.uploadedSummaries.push({
              name: f.name,
              size: f.size || 0,
              isImage: DOCCHECK_IMAGE_EXT.has(getDocFileExt(f.name))
            });
          }
          docCheckState.queuedFiles = docCheckState.queuedFiles.filter(
            (q) => !filesToSend.some((s) => s.name === q.name && s.size === q.size && s.lastModified === q.lastModified)
          );
          if (docCheckFileInput) docCheckFileInput.value = "";
          if (docCheckState.lastMode === "ai") docCheckState.uploadedWithAi = true;
        }
        renderDocCheckChips();
        renderDocCheckTopState();

        docCheckState.activeJobId = data.jobId;
        if (filesToSend.length && data.mode === "ai") {
          docCheckState.activeRuleBubbleEl = appendDocCheckBubble("ai", `<p class="ai-chat-p"><em>Đang đọc tệp và chạy bảng đối chiếu bằng máy...</em></p>`);
        }
        pollDocCheckJob(data.jobId);
      } catch (err) {
        setDocCheckProgress(false, 0, "");
        docCheckState.isSubmitting = false;
        const msg = err && err.code === "api_unavailable"
          ? "Chưa kết nối tới máy chủ API kiểm tra chứng từ."
          : (err && err.message ? err.message : "Đã xảy ra lỗi khi gửi tệp.");
        appendDocCheckBubble("ai", `<p class="ai-chat-p">${escapeHtml(msg)}</p>`);
      }
    };

    const syncInputLockUi = () => {
      const isEn = state.lang === "en";
      const meta = FLOATING_VAULT_META.find((v) => v.routeId === selectedRouteId);
      const hintRight = document.getElementById("popupInputHintRight");
      const isDocE = isDocCheckSelected();
      if (popupCard) popupCard.classList.toggle("is-doc-check", isDocE);
      if (expandLink) expandLink.style.display = isDocE ? "none" : "";
      if (docCheckTopBar) docCheckTopBar.style.display = isDocE ? "flex" : "none";
      if (popupChatMessagesEl) popupChatMessagesEl.style.display = isDocE ? "none" : "flex";
      if (docCheckMsgsEl) docCheckMsgsEl.style.display = isDocE ? "flex" : "none";
      if (docCheckAttachBtn) docCheckAttachBtn.style.display = isDocE ? "inline-flex" : "none";
      if (docCheckSendPanel && !isDocE) docCheckSendPanel.style.display = "none";
      const guestWarn = document.getElementById("popupGuestQuotaWarning");
      if (guestWarn && isDocE) guestWarn.style.display = "none";
      renderDocCheckChips();
      if (!meta) {
        if (step1ReminderBox) step1ReminderBox.style.display = "flex";
        if (popupInputFlex) popupInputFlex.style.display = "none";
        if (popupInputHintRow) popupInputHintRow.style.display = "none";
        if (step1ReminderText) {
          step1ReminderText.textContent = isEn
            ? "Pick a knowledge vault below (Step 1) to open the keyboard and type your question:"
            : "Chạm chọn 1 Kho tri thức bên dưới (Bước 1) để mở bàn phím nhập câu hỏi:";
        }
        if (step1ReminderPills) {
          step1ReminderPills.innerHTML = FLOATING_VAULT_META.map((v) => {
            const label = isEn ? v.shortEn : v.shortVi;
            const title = isEn ? v.titleEn : v.titleVi;
            return `<button type="button" class="ai-popup-step1-pill" data-gate-vault="${escapeHtml(v.routeId)}">${escapeHtml(label)} · ${escapeHtml(title)}</button>`;
          }).join("");
          step1ReminderPills.querySelectorAll("[data-gate-vault]").forEach((btn) => {
            btn.addEventListener("click", () => selectPopupVault(btn.dataset.gateVault, true));
          });
        }
        if (hintRight) {
          hintRight.textContent = isEn ? "No vault selected" : "Chưa chọn kho";
          hintRight.style.color = "var(--orange-700)";
        }
      } else {
        const shortLabel = isEn ? meta.shortEn : meta.shortVi;
        if (step1ReminderBox) step1ReminderBox.style.display = "none";
        if (popupInputFlex) popupInputFlex.style.display = "flex";
        if (popupInputHintRow) popupInputHintRow.style.display = "flex";
        popupInp.removeAttribute("readonly");
        popupInp.disabled = false;
        if (isDocE) {
          popupInp.setAttribute("maxlength", String(DOCCHECK_MAX_NOTES));
          popupInp.placeholder = isEn
            ? "Optional note or follow-up question (max 500 chars)..."
            : "Ghi chú hoặc câu hỏi về bộ chứng từ (tối đa 500 ký tự)...";
          if (hintRight) {
            hintRight.textContent = `${shortLabel} · Tối đa 8 tệp / 14 MB`;
            hintRight.style.color = "var(--jade-800)";
          }
        } else {
          popupInp.removeAttribute("maxlength");
          popupInp.placeholder = isEn
            ? `Step 2: Enter or paste a detailed question into ${shortLabel}...`
            : `Bước 2: Nhập câu hỏi vào ${shortLabel} (có thể dán đoạn văn dài)...`;
          if (hintRight) {
            hintRight.textContent = isEn ? `${shortLabel} · Ready` : `${shortLabel} · Sẵn sàng`;
            hintRight.style.color = "var(--jade-800)";
          }
        }
      }
      if (isDocE) renderDocCheckTopState();
    };

    const renderPopupCopyAndVaults = () => {
      const isEn = state.lang === "en";
      const isDocE = isDocCheckSelected();
      setText("floatingAiFabLabel", isEn ? "Ask AI Customs (5 Vaults)" : "Hỏi AI Hải Quan (5 Kho)");
      setText("aiPopupTitle", isEn ? "ThuysTalk Legal & Customs AI Assistant" : "Trợ Lý AI Tra Cứu Pháp Lý Hải Quan");
      setText("aiPopupSub", isEn ? "2-step lookup & doc check across 5 vaults" : "Hỏi đáp & kiểm tra chứng từ trên 5 kho chuyên ngành");
      setText("aiPopupExpandLink", isEn ? "Full page" : "Toàn trang");
      setText("popupStep1Label", isEn ? "STEP 1 · PICK 1 OF 5 VAULTS (REQUIRED)" : "BƯỚC 1 · CHỌN 1 TRONG 5 CHUYÊN ĐỀ KHO TRI THỨC (BẮT BUỘC)");
      setText("popupStep2Label", isDocE
        ? (isEn ? "STEP 2 · UPLOAD DOCUMENTS & OPTIONAL QUESTION" : "BƯỚC 2 · ĐÍNH KÈM BỘ CHỨNG TỪ & CÂU HỎI")
        : (isEn ? "STEP 2 · ENTER YOUR QUESTION" : "BƯỚC 2 · NHẬP CÂU HỎI ĐÚNG KHO ĐÃ CHỌN"));
      setText("popupInputHintLeft", isDocE
        ? (isEn ? "PDF, XLSX, DOCX, TXT, JPG, PNG, WEBP · max 5 MB/file" : "Hỗ trợ PDF, XLSX, DOCX, TXT, JPG, PNG, WEBP · ≤ 5 MB/tệp")
        : (isEn ? "Supports multi-line paste · Shift+Enter for new line" : "Hỗ trợ dán đoạn văn dài · Shift+Enter xuống dòng"));
      setText(
        "popupWelcomeText",
        isEn
          ? "Hello! Tap 1 of the 5 vaults above (Step 1) before entering your question or checking shipping documents."
          : "Xin chào! Vui lòng chạm chọn 1 trong 5 Kho tri thức ở Bước 1 phía trên trước khi nhập câu hỏi hoặc kiểm tra bộ chứng từ."
      );
      if (popupSendBtn) {
        popupSendBtn.textContent = isDocE ? (isEn ? "Check" : "Kiểm tra") : (isEn ? "Send" : "Gửi");
      }
      const discEl = document.getElementById("aiPopupDisclaimer");
      if (discEl) {
        discEl.innerHTML = isEn
          ? 'AI can make mistakes. Contact Thuy at <a href="tel:0767648862" style="color:var(--orange-600);font-weight:700;">0767.648.862</a> for direct consultation.'
          : 'AI có thể có sai sót, liên hệ Thúy <a href="tel:0767648862" style="color:var(--orange-600);font-weight:700;">0767.648.862</a> để được tư vấn cụ thể.';
      }

      if (vaultGrid) {
        vaultGrid.innerHTML = FLOATING_VAULT_META.map((v) => {
          const isAct = selectedRouteId === v.routeId;
          const tagText = isEn ? v.tagEn : v.tagVi;
          const titleText = isEn ? v.titleEn : v.titleVi;
          return `
            <button type="button" class="ai-vault-pill ${isAct ? "active" : ""}" data-vault-route="${escapeHtml(v.routeId)}">
              <strong>${escapeHtml(tagText)}${isAct ? " [Đã chọn]" : ""}</strong>
              <span>${escapeHtml(titleText)}</span>
            </button>`;
        }).join("");

        vaultGrid.querySelectorAll("[data-vault-route]").forEach((btn) => {
          btn.addEventListener("click", () => {
            selectPopupVault(btn.dataset.vaultRoute, true);
          });
        });
      }

      syncInputLockUi();
    };

    const selectPopupVault = (routeId, shouldFocusInput = false) => {
      const meta = FLOATING_VAULT_META.find((v) => v.routeId === routeId);
      if (!meta) return;
      selectedRouteId = meta.routeId;
      if (meta.routeId !== DOCCHECK_ROUTE_ID) {
        state.activeNotebookBranch = meta.routeId;
      }
      if (topicsWrap) topicsWrap.classList.remove("needs-pick");
      renderPopupCopyAndVaults();
      if (meta.routeId === DOCCHECK_ROUTE_ID && !docCheckState.quotaFetchedOnce) {
        fetchDocCheckQuota();
      }
      if (shouldFocusInput) {
        popupInp.focus();
      }
    };

    const flashVaultRequirement = () => {
      if (topicsWrap) {
        topicsWrap.classList.remove("needs-pick");
        void topicsWrap.offsetWidth;
        topicsWrap.classList.add("needs-pick");
        window.setTimeout(() => topicsWrap.classList.remove("needs-pick"), 1300);
      }
      showToast(
        state.lang === "en"
          ? "Step 1: Please choose 1 of the 5 vaults above first."
          : "Bước 1: Vui lòng chạm chọn 1 trong 5 kho tri thức phía trên trước khi nhập câu hỏi."
      );
    };

    const submitPopupAiQuery = async () => {
      if (!selectedRouteId) {
        flashVaultRequirement();
        return;
      }
      if (isDocCheckSelected()) {
        await submitDocCheckQuery();
        return;
      }
      const route = (window.THUYSTALK_NOTEBOOK_ROUTES || []).find((r) => r.id === selectedRouteId);
      if (!route) {
        flashVaultRequirement();
        return;
      }
      const q = popupInp.value.trim();
      if (!q) {
        showToast(state.lang === "en" ? "Please enter your lookup question." : "Vui lòng nhập câu hỏi cần tra cứu.");
        popupInp.focus();
        return;
      }
      appendChatMessage("user", q, null, null, { chatBoxId: "popupChatMessages" });
      popupInp.value = "";
      if (typeof popupInp.__resetTextareaHeight === "function") popupInp.__resetTextareaHeight();
      await runWithGuestQuotaAndExecute(q, true, route, "popupChatMessages");
    };

    const openAiChatPopup = (preselectRouteId = null) => {
      renderPopupCopyAndVaults();
      if (preselectRouteId) selectPopupVault(preselectRouteId, true);
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
      if (isDocCheckSelected()) fetchDocCheckQuota();
      if (selectedRouteId) {
        window.setTimeout(() => popupInp.focus(), 80);
      }
    };

    const closeAiChatPopup = () => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
    };

    window.__thuystalkSyncPopupLang = renderPopupCopyAndVaults;
    window.__thuystalkOpenAiChatPopup = openAiChatPopup;
    window.__thuystalkRefreshDocCheckAuth = () => {
      if (isDocCheckSelected() && modal.classList.contains("open")) {
        fetchDocCheckQuota();
      } else {
        docCheckState.quotaFetchedOnce = false;
        renderDocCheckTopState();
      }
    };

    if (docCheckAttachBtn && docCheckFileInput) {
      docCheckAttachBtn.addEventListener("click", () => docCheckFileInput.click());
      docCheckFileInput.addEventListener("change", () => {
        if (docCheckFileInput.files && docCheckFileInput.files.length) {
          addDocCheckFiles(docCheckFileInput.files);
          docCheckFileInput.value = "";
        }
      });
    }
    if (popupCard) {
      popupCard.addEventListener("dragover", (e) => {
        if (!isDocCheckSelected()) return;
        e.preventDefault();
      });
      popupCard.addEventListener("drop", (e) => {
        if (!isDocCheckSelected()) return;
        e.preventDefault();
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
          addDocCheckFiles(e.dataTransfer.files);
        }
      });
    }
    if (docCheckNewSessionBtn) {
      docCheckNewSessionBtn.addEventListener("click", () => resetDocCheckSessionUi(true));
    }
    if (docCheckGoogleLoginBtn) {
      docCheckGoogleLoginBtn.addEventListener("click", () => triggerDocCheckGoogleLogin(docCheckGoogleLoginBtn));
    }
    if (docCheckSendLoginBtn) {
      docCheckSendLoginBtn.addEventListener("click", () => triggerDocCheckGoogleLogin(docCheckSendLoginBtn));
    }
    if (docCheckConsentAgreeBtn) {
      docCheckConsentAgreeBtn.addEventListener("click", async () => {
        if (!window.ThuysTalkFirebase || typeof window.ThuysTalkFirebase.recordDocCheckConsent !== "function") {
          showToast("Chức năng lưu đồng ý chưa sẵn sàng.");
          return;
        }
        docCheckConsentAgreeBtn.disabled = true;
        try {
          const ok = await window.ThuysTalkFirebase.recordDocCheckConsent(2);
          if (!ok) {
            showToast("Không lưu được trạng thái đồng ý lên tài khoản.");
            return;
          }
          docCheckState.consentDeferred = false;
          docCheckState.consentUpdateRequired = false;
          await fetchDocCheckQuota();
          showToast("Đã cập nhật đồng ý Điều 6. Chế độ AI đã sẵn sàng.");
        } finally {
          docCheckConsentAgreeBtn.disabled = false;
        }
      });
    }
    if (docCheckConsentDeferBtn) {
      docCheckConsentDeferBtn.addEventListener("click", () => {
        docCheckState.consentDeferred = true;
        docCheckState.lastMode = "machine";
        renderDocCheckTopState();
        showToast("Giữ chế độ kiểm tra bằng máy cho phiên này.");
      });
    }
    if (docCheckRunAiBtn) {
      docCheckRunAiBtn.addEventListener("click", async () => {
        const combined = docCheckState.ramFiles.slice();
        for (const q of docCheckState.queuedFiles) {
          if (!combined.some((r) => r.name === q.name && r.size === q.size && r.lastModified === q.lastModified)) {
            combined.push(q);
          }
        }
        if (!combined.length) {
          showToast("Không có tệp nào trong bộ nhớ để gửi AI.");
          return;
        }
        if (docCheckState.sessionId) {
          endDocCheckSessionOnServer(docCheckState.sessionId);
          docCheckState.sessionId = "";
          docCheckState.sessionFilesCount = 0;
          docCheckState.sessionTotalBytes = 0;
          docCheckState.uploadedSummaries = [];
        }
        await submitDocCheckQuery(combined);
      });
    }
    if (docCheckOpenSendBtn) {
      docCheckOpenSendBtn.addEventListener("click", () => {
        docCheckState.sendPanelOpen = true;
        if (docCheckSendPanel) docCheckSendPanel.style.display = "flex";
        syncDocCheckSendPanelState();
      });
    }
    if (docCheckCloseSendBtn) {
      docCheckCloseSendBtn.addEventListener("click", () => {
        docCheckState.sendPanelOpen = false;
        if (docCheckSendPanel) docCheckSendPanel.style.display = "none";
      });
    }
    if (docCheckSendCancelBtn) {
      docCheckSendCancelBtn.addEventListener("click", () => {
        docCheckState.sendPanelOpen = false;
        if (docCheckSendPanel) docCheckSendPanel.style.display = "none";
      });
    }
    if (docCheckSendConfirmBtn) {
      docCheckSendConfirmBtn.addEventListener("click", async () => {
        if (!isDocCheckLoggedIn()) {
          syncDocCheckSendPanelState();
          return;
        }
        const name = (document.getElementById("docCheckSendName")?.value || "").trim();
        const phone = (document.getElementById("docCheckSendPhone")?.value || "").trim();
        const notes = (document.getElementById("docCheckSendNotes")?.value || "").trim();
        const consentChecked = Boolean(document.getElementById("docCheckSendConsent")?.checked);
        if (name.length < 2 || phone.length < 7) {
          showToast("Vui lòng nhập đầy đủ Họ tên (≥ 2 ký tự) và Số điện thoại / Zalo (≥ 7 số).");
          return;
        }
        if (!consentChecked) {
          showToast("Vui lòng tích đồng ý gửi bộ chứng từ tới chuyên gia ThuysTalk.");
          return;
        }
        const sendFiles = docCheckState.ramFiles.slice();
        for (const q of docCheckState.queuedFiles) {
          if (!sendFiles.some((r) => r.name === q.name && r.size === q.size && r.lastModified === q.lastModified)) {
            sendFiles.push(q);
          }
        }
        if (!sendFiles.length) {
          showToast("Không có tệp nào để gửi cho Thúy.");
          return;
        }
        docCheckSendConfirmBtn.disabled = true;
        docCheckSendConfirmBtn.textContent = "Đang gửi...";
        try {
          const encoded = [];
          for (const f of sendFiles) {
            encoded.push({ name: f.name, contentBase64: await fileToBase64(f) });
          }
          const resp = await docCheckApiFetch("/api/doc-check/send", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name,
              phone,
              notes,
              consent: true,
              consentVersion: 2,
              session: docCheckState.sessionId || "",
              files: encoded
            })
          });
          const data = await resp.json().catch(() => ({}));
          if (!resp.ok || !data.ok) {
            showToast((data && data.error) || "Không thể gửi bộ chứng từ lúc này.");
            return;
          }
          if (docCheckSendPanel) docCheckSendPanel.style.display = "none";
          docCheckState.sendPanelOpen = false;
          const noteAttach = data.attachedSessionResults
            ? "Đã gửi kèm bảng đối chiếu và nhận xét AI của phiên tới thuystalk.official@gmail.com."
            : "Đã gửi bộ chứng từ tới thuystalk.official@gmail.com (không kèm kết quả phiên do tệp thay đổi hoặc phiên đã hết hạn).";
          appendDocCheckBubble("ai", `<p class="ai-chat-p"><strong>Gửi thành công!</strong> ${escapeHtml(noteAttach)}</p>`);
          showToast("Đã gửi bộ chứng từ bảo mật tới Thúy.");
        } catch (err) {
          showToast(err && err.message ? err.message : "Lỗi kết nối khi gửi bộ chứng từ.");
        } finally {
          docCheckSendConfirmBtn.disabled = false;
          docCheckSendConfirmBtn.textContent = "Xác nhận gửi Thúy";
        }
      });
    }

    window.addEventListener("pagehide", () => {
      if (docCheckState.sessionId) {
        endDocCheckSessionOnServer(docCheckState.sessionId);
      }
    });

    fab.addEventListener("click", () => openAiChatPopup());
    if (closeBtn) closeBtn.addEventListener("click", closeAiChatPopup);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeAiChatPopup();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal.classList.contains("open")) closeAiChatPopup();
    });

    popupInp.addEventListener("click", () => {
      if (!selectedRouteId) flashVaultRequirement();
    });
    popupInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submitPopupAiQuery();
      }
    });
    if (popupSendBtn) popupSendBtn.addEventListener("click", submitPopupAiQuery);

    if (isHomePage()) {
      const heroLookupBtn = document.getElementById("heroBtnSecondary");
      if (heroLookupBtn) {
        heroLookupBtn.addEventListener("click", (e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          openAiChatPopup();
        });
      }
      const triageHs = document.querySelector('.triage-card[data-triage-key="hs"]');
      if (triageHs) {
        triageHs.addEventListener("click", (e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          openAiChatPopup();
        });
      }
      const triageDocs = document.querySelector('.triage-card[data-triage-key="docs"]');
      if (triageDocs) {
        triageDocs.addEventListener("click", (e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          openAiChatPopup(DOCCHECK_ROUTE_ID);
        });
      }
    }

    renderPopupCopyAndVaults();

    try {
      const urlObj = new URL(window.location.href);
      if (urlObj.searchParams.get("ai") === "doc-check") {
        openAiChatPopup(DOCCHECK_ROUTE_ID);
        urlObj.searchParams.delete("ai");
        const cleanSearch = urlObj.searchParams.toString();
        const nextUrl = urlObj.pathname + (cleanSearch ? "?" + cleanSearch : "") + (urlObj.hash || "");
        window.history.replaceState(null, "", nextUrl);
      }
    } catch (e) {}
  }

  // ==========================================================================
  // AUTO MINI-TEST & EXERCISE GENERATOR (For Admin Studio Tab 4)
  // ==========================================================================
  function generateMiniTestFromText(titleText, rawBodyText) {
    const cleanText = String(rawBodyText || "")
      .replace(/<[^>]+>/g, ". ")
      .replace(/\s+/g, " ")
      .trim();

    const sentences = cleanText
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 35 && s.length <= 280);

    const questions = [];

    // Question 1: Core Regulatory / Rule Statement
    const s1 =
      sentences.find((s) =>
        /quyết định|nghị định|thông tư|công văn|quy tắc|bắt buộc|nguyên tắc|điều/i.test(s)
      ) ||
      sentences[0] ||
      `Nội dung cốt lõi của chuyên đề "${titleText}" tập trung vào việc tuân thủ đúng quy trình chứng từ và pháp lý hải quan.`;

    questions.push({
      q: {
        vi: `Câu 1: Theo nội dung tài liệu "${titleText}", nhận định nào sau đây là CHÍNH XÁC NHẤT về quy định và nguyên tắc thực hiện?`,
        en: `Q1: According to "${titleText}", which statement below is MOST ACCURATE?`
      },
      options: {
        vi: [
          `A. ${s1}`,
          "B. Doanh nghiệp được tự ý bỏ qua bước đối chiếu chứng từ gốc nếu hàng đi luồng xanh.",
          "C. Không cần lưu trữ hồ sơ sau khi hàng đã thông quan qua khu vực giám sát."
        ],
        en: [
          `A. ${s1}`,
          "B. Importers may skip document verification if granted Green Channel.",
          "C. Post-clearance record keeping is optional after container release."
        ]
      },
      correctIndex: 0,
      explanation: {
        vi: `Chính xác! Căn cứ trực tiếp theo tài liệu: "${s1}"`,
        en: `Correct! Directly from the lesson material: "${s1}"`
      }
    });

    // Question 2: Risk / Mistake Prevention
    const s2 =
      sentences.find(
        (s, idx) =>
          idx > 0 && /bước|kiểm tra|đối soát|lưu ý|ngoại lệ|tránh|rủi ro|hồ sơ/i.test(s)
      ) ||
      sentences[1] ||
      "Cần đối soát chéo giữa Commercial Invoice, Packing List, vận đơn B/L và mã HS 8 chữ số trước khi truyền tờ khai chính thức.";

    questions.push({
      q: {
        vi: `Câu 2: Để phòng ngừa rủi ro phát sinh chi phí hoặc bị ấn định thuế trong chủ đề "${titleText}", doanh nghiệp cần ưu tiên hành động nào?`,
        en: `Q2: To prevent compliance penalties in "${titleText}", which action should be prioritized?`
      },
      options: {
        vi: [
          "A. Chờ đến khi cơ quan hải quan kiểm tra sau thông quan mới bắt đầu rà soát số liệu.",
          `B. ${s2}`,
          "C. Khai báo ước lượng đơn vị tính và chỉnh sửa sau khi hàng đã về kho."
        ],
        en: [
          "A. Wait until a Post-Clearance Audit is announced before reviewing records.",
          `B. ${s2}`,
          "C. Declare estimated weights and amend them after warehousing."
        ]
      },
      correctIndex: 1,
      explanation: {
        vi: `Đúng vậy! Giải pháp thực tế cần áp dụng ngay là: ${s2}`,
        en: `Spot on! The recommended practical safeguard is: ${s2}`
      }
    });

    // Question 3: Practical Application Scenario
    const s3 =
      sentences[2] ||
      "Chuẩn hóa quy trình kiểm soát nội bộ, lưu trữ đầy đủ chứng từ điện tử và đối chiếu căn cứ pháp lý trước khi giao dịch.";

    questions.push({
      q: {
        vi: `Câu 3 (Tình huống thực tế): Khi áp dụng kiến thức bài "${titleText}" vào vận hành doanh nghiệp, bước kiểm soát nào giúp bảo vệ an toàn pháp lý lâu dài?`,
        en: `Q3 (Case Application): When applying "${titleText}" to daily operations, which control ensures long-term legal safety?`
      },
      options: {
        vi: [
          "A. Giao toàn bộ cho đại lý vận chuyển tự khai báo mà không kiểm tra lại bản nháp.",
          "B. Chỉ lưu giữ hóa đơn thương mại, bỏ qua biên bản kiểm kê và phiếu cân thực tế.",
          `C. ${s3}`
        ],
        en: [
          "A. Delegate all filings without reviewing draft declarations.",
          "B. Keep only the commercial invoice and discard physical tally records.",
          `C. ${s3}`
        ]
      },
      correctIndex: 2,
      explanation: {
        vi: `Hoàn toàn chính xác! Nguyên tắc Làm đúng, làm đủ, làm rõ ràng đòi hỏi: ${s3}`,
        en: `Correct! Sustainable compliance requires: ${s3}`
      }
    });

    return questions;
  }

  // ==========================================================================
  // 9. CONSULTATION SECTION & HARDENED LEAD CAPTURE
  // ==========================================================================
  function renderConsultSection(t) {
    setText("consultEyebrow", t.consult.eyebrow);
    setText("consultTitle", t.consult.title);
    setText("consultDesc", t.consult.desc);
    setText("consultHostName", t.consult.hostName);
    setText("consultHostRole", t.consult.hostRole);
    setText("consultSecurityNote", t.consult.securityNote);
    setText("consultFormTitle", t.consult.formTitle);
    setText("consultFormSub", t.consult.formSub);
    setText("lblConsultName", t.consult.lblName);
    setText("lblConsultPhone", t.consult.lblPhone);
    setText("lblConsultEmail", t.consult.lblEmail);
    setText("lblConsultTopic", t.consult.lblTopic);
    setText("lblConsultMsg", t.consult.lblMsg);
    setText("consultConsentText", t.consult.consentText);
    setText("consultSubmitBtn", t.consult.submitBtn);

    const msgInput = document.getElementById("consultMsgInput");
    if (msgInput) msgInput.placeholder = t.consult.msgPlaceholder;

    const topicSel = document.getElementById("consultTopicSelect");
    if (topicSel) {
      topicSel.innerHTML = t.consult.topics
        .map((tp) => `<option value="${escapeHtml(tp)}">${escapeHtml(tp)}</option>`)
        .join("");
    }
  }

  function checkRateLimit() {
    const now = Date.now();
    const oneHour = 3600 * 1000;
    let timestamps = JSON.parse(localStorage.getItem(STORAGE_KEYS.RATE_LIMIT) || "[]");
    timestamps = timestamps.filter((ts) => now - ts < oneHour);
    if (timestamps.length >= 3) return false;
    timestamps.push(now);
    localStorage.setItem(STORAGE_KEYS.RATE_LIMIT, JSON.stringify(timestamps));
    return true;
  }

  function recordLeadOrMaterial(entry) {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEADS) || "[]");
    const item = {
      id: "LD-" + Date.now(),
      timestamp: new Date().toLocaleString("vi-VN"),
      type: entry.type || "Tư vấn 1-1",
      name: entry.name || "",
      phone: entry.phone || "",
      email: entry.email || "",
      topic: entry.topic || "",
      message: entry.message || "",
      consent_nd13: true
    };
    list.unshift(item);
    localStorage.setItem(STORAGE_KEYS.LEADS, JSON.stringify(list));

    // Sync Lead to Cloud Firebase (Project: thuystalk) — never write to learners from public lead forms
    if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.saveLead === "function") {
      window.ThuysTalkFirebase.saveLead(item);
    }
  }

  function updateConsultFormStatus() {
    const loggedBadge = document.getElementById("consultLoggedInBadge");
    const guestGroup = document.getElementById("consultGuestFieldsGroup");
    const submitBtn = document.getElementById("consultSubmitBtn");
    const nameInp = document.getElementById("consultNameInput");
    const phoneInp = document.getElementById("consultPhoneInput");
    const emailInp = document.getElementById("consultEmailInput");
    const nameDisp = document.getElementById("consultLoggedNameDisplay");
    const emailDisp = document.getElementById("consultLoggedEmailDisplay");
    const phoneDisp = document.getElementById("consultLoggedPhoneDisplay");
    const missingPhoneRow = document.getElementById("consultLoggedPhoneMissingRow");
    const loggedPhoneInp = document.getElementById("consultLoggedInPhoneInp");

    if (!loggedBadge || !guestGroup) return;

    if (state.learnerEmail) {
      loggedBadge.style.display = "block";
      guestGroup.style.display = "none";
      if (nameInp) nameInp.removeAttribute("required");
      if (phoneInp) phoneInp.removeAttribute("required");
      if (emailInp) emailInp.removeAttribute("required");

      const displayName = state.learnerName || localStorage.getItem(STORAGE_KEYS.LEARNER_NAME) || state.learnerEmail.split("@")[0];
      const savedPhone = (state.learnerPhone || localStorage.getItem(STORAGE_KEYS.LEARNER_PHONE) || "").trim();

      if (nameDisp) nameDisp.textContent = displayName;
      if (emailDisp) emailDisp.textContent = `(${state.learnerEmail})`;
      if (phoneDisp) phoneDisp.textContent = savedPhone || "Chưa cập nhật";

      if (missingPhoneRow && loggedPhoneInp) {
        if (savedPhone) {
          missingPhoneRow.style.display = "none";
          loggedPhoneInp.removeAttribute("required");
          loggedPhoneInp.value = savedPhone;
        } else {
          missingPhoneRow.style.display = "block";
          loggedPhoneInp.setAttribute("required", "required");
        }
      }

      if (submitBtn) submitBtn.textContent = state.lang === "en" ? "Submit Advisory Request" : "Gửi đăng ký tư vấn";
    } else {
      loggedBadge.style.display = "none";
      guestGroup.style.display = "block";
      if (nameInp) nameInp.setAttribute("required", "required");
      if (phoneInp) phoneInp.setAttribute("required", "required");
      if (emailInp) emailInp.setAttribute("required", "required");
      if (missingPhoneRow && loggedPhoneInp) {
        missingPhoneRow.style.display = "none";
        loggedPhoneInp.removeAttribute("required");
      }

      if (submitBtn) submitBtn.textContent = state.lang === "en" ? "Submit Advisory Request" : "Gửi đăng ký tư vấn";
    }
  }

  function initConsultForm() {
    const form = document.getElementById("consultLeadForm");
    if (!form) return;

    updateConsultFormStatus();

    const pendingConsultQ = getSessionFlag(STORAGE_KEYS.PENDING_CONSULT_QUERY);
    if (pendingConsultQ) {
      setSessionFlag(STORAGE_KEYS.PENDING_CONSULT_QUERY, "");
      const msgInp = document.getElementById("consultMsgInput");
      if (msgInp && !msgInp.value.trim()) {
        msgInp.value = pendingConsultQ;
      }
    }

    const openProfileBtn = document.getElementById("consultOpenProfileBtn");
    if (openProfileBtn) {
      openProfileBtn.addEventListener("click", () => openUserProfileModal("info"));
    }

    const openPrivLink = document.getElementById("consultOpenPrivacyLink");
    if (openPrivLink) {
      openPrivLink.addEventListener("click", (e) => {
        e.preventDefault();
        openPrivacyPolicyModal();
      });
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const hp = document.getElementById("hpWebsiteInput").value;
      if (hp) return;

      if (!checkRateLimit()) {
        showToast(
          state.lang === "vi"
            ? "Bạn đã gửi tối đa 3 yêu cầu trong 1 giờ qua. Vui lòng thử lại sau hoặc nhắn Zalo 0767.648.862."
            : "Rate limit reached (3 requests/hour). Please try again later or message Zalo 0767.648.862."
        );
        return;
      }

      let name, phone, email;
      let shouldSavePhoneToProfile = false;
      if (state.learnerEmail) {
        email = state.learnerEmail;
        name = state.learnerName || localStorage.getItem(STORAGE_KEYS.LEARNER_NAME) || email.split("@")[0];
        const savedPhone = (state.learnerPhone || localStorage.getItem(STORAGE_KEYS.LEARNER_PHONE) || "").trim();
        const loggedPhoneInp = document.getElementById("consultLoggedInPhoneInp");
        const enteredPhone = loggedPhoneInp ? loggedPhoneInp.value.trim() : "";
        phone = savedPhone || enteredPhone;
        if (!phone) {
          showToast(
            state.lang === "vi"
              ? "Vui lòng nhập Số điện thoại / Zalo để Chị Thúy liên hệ tư vấn."
              : "Please enter your Phone / Zalo number."
          );
          if (loggedPhoneInp) loggedPhoneInp.focus();
          return;
        }
        if (!savedPhone && enteredPhone) {
          shouldSavePhoneToProfile = true;
        }
      } else {
        name = document.getElementById("consultNameInput").value.trim();
        phone = document.getElementById("consultPhoneInput").value.trim();
        email = document.getElementById("consultEmailInput").value.trim();
      }

      const topic = document.getElementById("consultTopicSelect").value;
      const message = document.getElementById("consultMsgInput").value.trim();
      const consent = document.getElementById("consultConsentCheck").checked;

      if (!name || !phone || !email || !consent) {
        showToast(
          state.lang === "vi"
            ? "Vui lòng điền đầy đủ thông tin và tích đồng ý Chính sách bảo mật."
            : "Please complete all required fields and accept the privacy policy."
        );
        return;
      }

      if (shouldSavePhoneToProfile) {
        state.learnerPhone = phone;
        localStorage.setItem(STORAGE_KEYS.LEARNER_PHONE, phone);
        if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.updateLearnerProfile === "function") {
          window.ThuysTalkFirebase
            .updateLearnerProfile({ name, phone, email })
            .catch((err) => console.warn("Save phone on consult warning:", err));
        }
        updateConsultFormStatus();
      }

      if (!topic || !message) {
        showToast("Vui lòng chọn chủ đề và mô tả câu hỏi cần tư vấn.");
        return;
      }

      recordLeadOrMaterial({
        type: "Tư vấn 1-1",
        name,
        phone,
        email,
        topic,
        message
      });

      document.getElementById("consultMsgInput").value = "";
      showToast(
        state.lang === "vi"
          ? `Cảm ơn ${name}! Câu hỏi tư vấn đã được gửi thành công. Chị Thúy sẽ phản hồi trong 24h.`
          : `Thank you ${name}! Your consultation inquiry has been submitted.`
      );
    });
  }

  function initDocCheckerPage() {
    const form = document.getElementById("docCheckerForm");
    const fileInput = document.getElementById("docCheckFileInput");
    const dropzone = document.getElementById("docCheckDropzone");
    const fileListEl = document.getElementById("docCheckFileList");
    const submitBtn = document.getElementById("docCheckSubmitBtn");
    const resultBodyEl = document.getElementById("docCheckResultBody");
    const engineBadgeEl = document.getElementById("docCheckEngineBadge");
    const mailStatusEl = document.getElementById("docCheckMailStatus");
    if (!form || !fileInput || !fileListEl) return;

    const MAX_FILES = 8;
    const MAX_SINGLE_BYTES = 8 * 1024 * 1024;
    let selectedFiles = [];

    const formatFileSize = (bytes) => {
      if (bytes < 1024) return `${bytes} B`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    };

    const renderSelectedFiles = () => {
      if (!selectedFiles.length) {
        fileListEl.innerHTML = "";
        return;
      }
      fileListEl.innerHTML = selectedFiles
        .map(
          (f, idx) => `
          <div class="doc-check-file-item">
            <div class="doc-check-file-meta">
              <div class="doc-check-file-name">${escapeHtml(f.name)}</div>
              <div class="doc-check-file-size">${escapeHtml(formatFileSize(f.size))}</div>
            </div>
            <button type="button" class="doc-check-remove-btn" data-remove-doc-idx="${idx}">Bỏ chọn</button>
          </div>`
        )
        .join("");

      fileListEl.querySelectorAll("[data-remove-doc-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const rmIdx = Number(btn.dataset.removeDocIdx);
          if (!Number.isNaN(rmIdx)) {
            selectedFiles.splice(rmIdx, 1);
            renderSelectedFiles();
          }
        });
      });
    };

    const appendFiles = (incoming) => {
      const list = Array.from(incoming || []);
      for (const f of list) {
        if (selectedFiles.length >= MAX_FILES) {
          showToast(`Chỉ hỗ trợ tối đa ${MAX_FILES} tệp chứng từ mỗi lượt kiểm tra.`);
          break;
        }
        if (f.size > MAX_SINGLE_BYTES) {
          showToast(`Tệp "${f.name}" lớn hơn 8 MB, vui lòng nén bớt trước khi tải lên.`);
          continue;
        }
        const dup = selectedFiles.some((x) => x.name === f.name && x.size === f.size);
        if (!dup) selectedFiles.push(f);
      }
      renderSelectedFiles();
    };

    fileInput.addEventListener("change", () => {
      appendFiles(fileInput.files);
      fileInput.value = "";
    });

    if (dropzone) {
      ["dragenter", "dragover"].forEach((evName) => {
        dropzone.addEventListener(evName, (e) => {
          e.preventDefault();
          dropzone.classList.add("is-dragover");
        });
      });
      ["dragleave", "drop"].forEach((evName) => {
        dropzone.addEventListener(evName, (e) => {
          e.preventDefault();
          dropzone.classList.remove("is-dragover");
        });
      });
      dropzone.addEventListener("drop", (e) => {
        if (e.dataTransfer && e.dataTransfer.files) {
          appendFiles(e.dataTransfer.files);
        }
      });
    }

    const readFileAsBase64 = (file) =>
      new Promise((resolve, reject) => {
        const isBigImage = /^image\/(jpeg|jpg|png|webp)$/i.test(file.type) && file.size > 1.2 * 1024 * 1024;
        if (isBigImage) {
          const img = new Image();
          const objUrl = URL.createObjectURL(file);
          img.onload = () => {
            try {
              const maxEdge = 1800;
              const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
              const canvas = document.createElement("canvas");
              canvas.width = Math.max(1, Math.round(img.width * scale));
              canvas.height = Math.max(1, Math.round(img.height * scale));
              const ctx = canvas.getContext("2d");
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
              URL.revokeObjectURL(objUrl);
              resolve(dataUrl.split(",")[1] || "");
            } catch (err) {
              URL.revokeObjectURL(objUrl);
              reject(err);
            }
          };
          img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
            reader.onerror = () => reject(new Error("Không đọc được tệp ảnh."));
            reader.readAsDataURL(file);
          };
          img.src = objUrl;
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const res = String(reader.result || "");
          resolve(res.includes(",") ? res.split(",")[1] : res);
        };
        reader.onerror = () => reject(new Error(`Không đọc được tệp "${file.name}".`));
        reader.readAsDataURL(file);
      });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = (document.getElementById("docCheckName")?.value || "").trim();
      const phone = (document.getElementById("docCheckPhone")?.value || "").trim();
      const email = (document.getElementById("docCheckEmail")?.value || "").trim();
      const tradeType = (document.getElementById("docCheckTradeType")?.value || "").trim();
      const notes = (document.getElementById("docCheckNotes")?.value || "").trim();
      const consentEl = document.getElementById("docCheckConfidentialConsent");

      if (name.length < 2 || phone.length < 7) {
        showToast("Vui lòng nhập đầy đủ Họ tên và Số điện thoại / Zalo.");
        return;
      }
      if (!selectedFiles.length) {
        showToast("Vui lòng chọn ít nhất 1 tệp chứng từ cần đối chiếu.");
        return;
      }
      if (consentEl && !consentEl.checked) {
        showToast("Vui lòng xác nhận đồng ý gửi bảo mật bộ chứng từ để AI và chuyên gia kiểm tra.");
        return;
      }

      const apiUrl = getApiUrl("/api/doc-check");
      if (!apiUrl) {
        if (resultBodyEl) {
          resultBodyEl.innerHTML = sanitizeRichHtml(
            `<p><strong>Kết nối máy chủ phân tích tệp tạm thời chưa sẵn sàng trên bản xem tĩnh.</strong></p>
             <p>Bạn vui lòng gửi bộ chứng từ trực tiếp qua email <a href="mailto:thuystalk.official@gmail.com">thuystalk.official@gmail.com</a> hoặc Zalo <strong>0767.648.862</strong> để chị Thúy rà soát bảo mật ngay.</p>
             <p><em>Lưu ý: AI có thể có sai sót, liên hệ Thúy 0767.648.862 để được tư vấn cụ thể.</em></p>`
          );
        }
        showToast("Chưa kết nối tới API Trung Gian xử lý tệp.");
        return;
      }

      const origBtnText = submitBtn ? submitBtn.textContent : "";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Đang đọc bộ chứng từ & đối chiếu AI...";
      }
      if (engineBadgeEl) engineBadgeEl.textContent = "Đang phân tích...";
      if (mailStatusEl) mailStatusEl.style.display = "none";

      try {
        const encodedFiles = [];
        for (const f of selectedFiles) {
          const contentBase64 = await readFileAsBase64(f);
          encodedFiles.push({ filename: f.name, contentBase64 });
        }

        const resp = await fetch(apiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            phone,
            email,
            tradeType,
            notes,
            files: encodedFiles
          })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || `Lỗi xử lý máy chủ (HTTP ${resp.status}).`);
        }

        if (resultBodyEl) {
          resultBodyEl.innerHTML = sanitizeRichHtml(formatAiResponseHtml(data.analysis || ""));
        }
        if (engineBadgeEl) {
          engineBadgeEl.textContent = data.engine === "fallback" ? "Đã nhận hồ sơ · Chờ rà soát" : "Hoàn tất đối chiếu sơ bộ";
        }
        if (mailStatusEl) {
          mailStatusEl.style.display = "block";
          if (data.confidentialEmailSent) {
            mailStatusEl.style.background = "#ECFDF5";
            mailStatusEl.style.borderColor = "#A7F3D0";
            mailStatusEl.style.color = "#065F46";
            mailStatusEl.textContent =
              `Đã chuyển bảo mật toàn bộ ${(data.fileNames || []).length} chứng từ gốc về hộp thư chuyên gia thuystalk.official để chị Thúy kiểm tra và tư vấn sâu hơn cho bạn.`;
          } else {
            mailStatusEl.style.background = "#FEF2F2";
            mailStatusEl.style.borderColor = "#FECACA";
            mailStatusEl.style.color = "#991B1B";
            mailStatusEl.textContent =
              data.confidentialEmailError ||
              "Không thể tự động chuyển email bảo mật lúc này. Vui lòng nhắn trực tiếp Zalo 0767.648.862 để gửi bộ hồ sơ.";
          }
        }
        showToast("Đã hoàn tất kiểm tra sơ bộ bộ chứng từ!");
      } catch (err) {
        if (engineBadgeEl) engineBadgeEl.textContent = "Cần kiểm tra lại";
        showToast(err && err.message ? err.message : "Không thể kiểm tra chứng từ lúc này.");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origBtnText || "Kiểm Tra Sơ Bộ Bằng AI & Gửi Chuyên Gia Thúy";
        }
      }
    });
  }

  // ==========================================================================
  // 10. DEDICATED INTERNAL ADMIN PAGE (admin.html — Left Sidebar + Workspace)
  // ==========================================================================
  function isVerifiedAdminSession() {
    if (!state.adminMode || !window.ThuysTalkFirebase || typeof window.ThuysTalkFirebase.getCurrentUser !== "function") {
      return false;
    }
    const u = window.ThuysTalkFirebase.getCurrentUser();
    return Boolean(u && typeof window.ThuysTalkFirebase.isAdminUser === "function" && window.ThuysTalkFirebase.isAdminUser(u));
  }

  function syncAdminPhotoControls() {
    const isAdmin = isVerifiedAdminSession();
    document.body.classList.toggle("admin-mode", isAdmin);
    if (!isAdmin) {
      document.querySelectorAll(".photo-change-trigger").forEach((el) => el.remove());
      return;
    }
    document.querySelectorAll(".editable-photo-wrap[data-photo-slot]").forEach((wrap) => {
      const slot = wrap.dataset.photoSlot;
      if (!slot || wrap.querySelector(".photo-change-trigger")) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "photo-change-trigger";
      btn.dataset.slot = slot;
      btn.textContent = state.lang === "en" ? "Change Photo" : "Đổi ảnh";
      wrap.appendChild(btn);
    });
    bindPhotoTriggers(document);
  }

  function bindPhotoTriggers(root = document) {
    if (!isVerifiedAdminSession()) {
      (root || document).querySelectorAll(".photo-change-trigger").forEach((btn) => btn.remove());
      return;
    }
    (root || document).querySelectorAll(".photo-change-trigger").forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const slot = btn.dataset.slot || "heroPortrait";
        window.location.href = `admin.html?tab=photos&slot=${encodeURIComponent(slot)}`;
      };
    });
  }

  function openAdminStudio(highlightSlot = null) {
    const sidebarNav = document.getElementById("adminSidebarNav");
    if (sidebarNav) {
      if (!state.adminMode) return;
      renderAdminStudioModal(highlightSlot);
      return;
    }
    window.location.href = highlightSlot
      ? `admin.html?tab=photos&slot=${encodeURIComponent(highlightSlot)}`
      : "admin.html";
  }

  function getAdminTab06BadgeText() {
    const learnersCount = Array.isArray(state.adminLearners) ? state.adminLearners.length : 0;
    const leadsCount = Array.isArray(state.adminLeads) ? state.adminLeads.length : 0;
    return `${learnersCount} TV · ${leadsCount} lượt`;
  }

  function updateAdminLeadsNavBadge() {
    const badgeEl = document.querySelector('#adminSidebarNav [data-cmstab="leads"] .admin-nav-count');
    if (badgeEl) {
      badgeEl.textContent = getAdminTab06BadgeText();
    }
  }

  function renderAdminStudioModal(highlightSlot = null) {
    if (!state.adminMode) return;
    const sidebarNav = document.getElementById("adminSidebarNav");
    const tabsBar = document.getElementById("adminCmsTabsBar");
    const body = document.getElementById("adminStudioBody");
    if (!body) return;

    const totalLessons = state.courses.reduce((acc, c) => acc + (c.lessons ? c.lessons.length : 0), 0);

    const socialCount = Array.isArray(state.socialLinks) ? state.socialLinks.length : 0;
    const tabs = [
      {
        id: "photos",
        label: "01 · Ảnh & Mạng Xã Hội",
        count: `4 ảnh · ${socialCount} link`,
        title: "01 · Quản Lý Ảnh Profile & Liên Kết Mạng Xã Hội",
        desc: "Thay ảnh, căn khung X / Y / Zoom và thêm, sửa, xóa các nút icon Mạng xã hội trên đầu & chân trang."
      },
      {
        id: "articles",
        label: "02 · Viết Bài Chuyên Sâu",
        count: `${state.articles.length} bài`,
        title: "02 · Soạn Thảo Bài Viết / HTML & Chèn Ảnh / Video Minh Họa",
        desc: "Đăng bài viết toàn văn hoặc tải tệp HTML kèm hình ảnh/video (.jpg, .png, .webp, .webm, .mp4) lên Website."
      },
      {
        id: "videos",
        label: "03 · Nhúng Video YouTube",
        count: `${state.videos.length} video`,
        title: "03 · Nhúng Video YouTube (Dán Mã <iframe...> Hoặc Link)",
        desc: "Hỗ trợ dán nguyên đoạn mã <iframe ...> từ nút Embed của YouTube hoặc dán link watch/youtu.be."
      },
      {
        id: "elearning",
        label: "04 · Tài Liệu & Mini Test",
        count: `${totalLessons} bài`,
        title: "04 · Tạo Bài Giảng (HTML / Ảnh / WebM) & Đẩy File Excel Bộ Mini Test",
        desc: "Soạn bài giảng HTML kèm ảnh/video minh họa (.jpg, .png, .webp, .webm) và đẩy file Excel (.xlsx, .csv) lên để điền nhanh toàn bộ câu hỏi Mini Test."
      },
      {
        id: "aikb",
        label: "05 · Nguồn Tri Thức AI Pháp Lý",
        count: `${state.aiKb.length} nguồn`,
        title: "05 · Quản Lý Kho Nguồn Tri Thức AI Pháp Lý & Kết Nối Máy Chủ Nội Bộ",
        desc: "Nạp văn bản pháp lý, biểu thuế và cấu hình API Trung Gian để Trợ lý AI ThuysTalk trả lời chính xác."
      },
      {
        id: "leads",
        label: "06 · Người Dùng & Sao Lưu",
        count: getAdminTab06BadgeText(),
        title: "06 · Danh Sách Đăng Ký Tài Liệu & Sao Lưu Hệ Thống",
        desc: "Xuất danh sách người dùng đăng ký tải tài liệu / tư vấn ra file Excel CSV hoặc sao lưu toàn bộ cấu hình CMS."
      }
    ];

    const currentMeta = tabs.find((t) => t.id === state.activeCmsTab) || tabs[0];
    setText("adminTopTitle", currentMeta.title);
    setText("adminTopDesc", currentMeta.desc);

    if (sidebarNav) {
      sidebarNav.innerHTML = tabs
        .map(
          (tb) => `
        <button type="button" class="admin-nav-item ${state.activeCmsTab === tb.id ? "active" : ""}" data-cmstab="${tb.id}">
          <span>${tb.label}</span>
          <span class="admin-nav-count">${tb.count}</span>
        </button>`
        )
        .join("");

      sidebarNav.querySelectorAll("[data-cmstab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.activeCmsTab = btn.dataset.cmstab;
          renderAdminStudioModal();
        });
      });
    }

    if (tabsBar) {
      tabsBar.innerHTML = tabs
        .map(
          (tb) => `
        <button type="button" class="cms-tab-btn ${state.activeCmsTab === tb.id ? "active" : ""}" data-cmstab="${tb.id}">
          ${tb.label} (${tb.count})
        </button>`
        )
        .join("");

      tabsBar.querySelectorAll("[data-cmstab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.activeCmsTab = btn.dataset.cmstab;
          renderAdminStudioModal();
        });
      });
    }

    if (state.activeCmsTab === "photos") {
      renderAdminPhotosTab(body, highlightSlot);
    } else if (state.activeCmsTab === "articles") {
      renderAdminArticlesTab(body);
    } else if (state.activeCmsTab === "videos") {
      renderAdminVideosTab(body);
    } else if (state.activeCmsTab === "elearning") {
      renderAdminElearningTab(body);
    } else if (state.activeCmsTab === "aikb") {
      renderAdminAiKbTab(body);
    } else {
      renderAdminLeadsTab(body);
    }
  }

  // --- TAB 1: PHOTO MANAGER ---
  function renderAdminPhotosTab(body, highlightSlot) {
    const slotsHtml = Object.keys(state.media)
      .map((key) => {
        const m = state.media[key];
        const slotImgUrl = getPhotoUrl(key);
        const slotMediaId = getSlotMediaId(key);
        const isHighlighted = highlightSlot === key;
        return `
        <div class="admin-photo-slot" style="${isHighlighted ? "border-color:var(--orange-500); box-shadow:var(--shadow-orange); background:#FFF;" : ""}">
          <div class="admin-photo-preview">
            <img src="${escapeHtml(slotImgUrl)}" ${slotMediaId ? `data-media-id="${escapeHtml(slotMediaId)}"` : ""} id="adminPrev_${key}" alt="${escapeHtml(m.label)}" style="${getPhotoStyle(key)}" />
          </div>
          <div>
            <h4 style="font-size:0.94rem; font-weight:800; color:var(--ink-900); margin-bottom:4px;">${m.label}</h4>
            <p style="font-size:0.78rem; color:var(--ink-600); margin-bottom:10px;">${m.desc}</p>
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
              <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                Chọn ảnh mới từ máy tính
                <input type="file" accept="image/*" data-upload-slot="${key}" style="display:none;" />
              </label>
              <button type="button" class="btn btn-outline btn-sm" data-reset-slot="${key}">
                Khôi phục mặc định
              </button>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px; font-size:0.74rem; color:var(--ink-600);">
              <label>Ngang X (${m.posX}%):
                <input type="range" min="0" max="100" value="${m.posX}" data-pos-slot="${key}" data-axis="posX" style="width:100%;" />
              </label>
              <label>Dọc Y (${m.posY}%):
                <input type="range" min="0" max="100" value="${m.posY}" data-pos-slot="${key}" data-axis="posY" style="width:100%;" />
              </label>
              <label>Zoom (${m.scale || 100}%):
                <input type="range" min="90" max="150" value="${m.scale || 100}" data-pos-slot="${key}" data-axis="scale" style="width:100%;" />
              </label>
            </div>
          </div>
        </div>`;
      })
      .join("");

    const platformOptionsHtml = (selectedPlatform) =>
      Object.entries(SOCIAL_PLATFORM_META)
        .map(
          ([key, meta]) =>
            `<option value="${key}" ${key === selectedPlatform ? "selected" : ""}>${escapeHtml(meta.name)}</option>`
        )
        .join("");

    const socialRowsHtml = (Array.isArray(state.socialLinks) ? state.socialLinks : [])
      .map(
        (item, idx) => `
        <div class="cms-item-card" data-social-row="${idx}" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:12px 14px; background:#fff; border:1px solid var(--border-subtle); border-radius:12px;">
          <span class="social-pill" data-platform="${escapeHtml(item.platform || "website")}" style="flex-shrink:0; pointer-events:none;">
            ${getSocialIconSvg(item.platform)}
          </span>
          <select class="cms-social-platform" data-idx="${idx}" style="min-width:130px; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; font-weight:700;">
            ${platformOptionsHtml(item.platform)}
          </select>
          <input type="text" class="cms-social-label" data-idx="${idx}" value="${escapeHtml(item.label || "")}" placeholder="Tên hiển thị (VD: YouTube ThuysTalk)" style="flex:1; min-width:160px; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;" />
          <input type="text" class="cms-social-url" data-idx="${idx}" value="${escapeHtml(item.url || "")}" placeholder="https://..." style="flex:2; min-width:220px; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;" />
          <div style="display:flex; gap:6px; flex-shrink:0;">
            <button type="button" class="btn btn-jade btn-sm" data-save-social="${idx}">Lưu</button>
            <button type="button" class="btn btn-outline btn-sm" style="color:#b91c1c; border-color:#fecaca;" data-del-social="${idx}">Xóa</button>
          </div>
        </div>`
      )
      .join("");

    body.innerHTML = `
      <div class="cms-panel-box" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
        <div>
          <strong style="color:var(--jade-900);">Quản lý 4 vị trí Ảnh Profile & Thương hiệu trên trang</strong>
          <p style="font-size:0.82rem; color:var(--ink-600);">Chọn ảnh bất kỳ từ máy tính, kéo thanh trượt X / Y / Zoom để căn khung chuẩn xác.</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="resetAllPhotosBtn">Đặt lại toàn bộ ảnh gốc</button>
      </div>
      <div class="admin-photos-grid">${slotsHtml}</div>

      <div class="cms-panel-box" style="margin-top:26px;">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <strong style="color:var(--jade-900); font-size:1rem;">Quản Lý Nút Icon Mạng Xã Hội (Hero &amp; Chân Trang)</strong>
            <p style="font-size:0.82rem; color:var(--ink-600);">Thêm, đổi link hoặc xóa các biểu tượng YouTube, Facebook, Zalo, TikTok, LinkedIn... đồng bộ thời gian thực lên toàn trang.</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="resetDefaultSocialsBtn">Khôi phục mặc định (YT / FB / ZL)</button>
        </div>

        <div id="cmsSocialLinksList" style="display:flex; flex-direction:column; gap:10px; margin-bottom:16px;">
          ${socialRowsHtml || '<p style="font-size:0.86rem; color:var(--ink-500);">Chưa có liên kết mạng xã hội nào.</p>'}
        </div>

        <form id="addSocialLinkForm" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:12px 14px; background:var(--jade-50); border:1px dashed var(--jade-400); border-radius:12px;">
          <select id="newSocialPlatform" style="min-width:130px; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; font-weight:700;">
            ${platformOptionsHtml("tiktok")}
          </select>
          <input type="text" id="newSocialLabel" placeholder="Tên hiển thị (VD: TikTok ThuysTalk)" style="flex:1; min-width:160px; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;" required />
          <input type="text" id="newSocialUrl" placeholder="Đường dẫn URL (VD: https://tiktok.com/@thuystalk)" style="flex:2; min-width:220px; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;" required />
          <button type="submit" class="btn btn-primary btn-sm">+ Thêm Kênh Mới</button>
        </form>
      </div>
    `;

    // Social Links handlers
    body.querySelectorAll("[data-save-social]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.saveSocial, 10);
        const row = body.querySelector(`[data-social-row="${idx}"]`);
        if (!row || !state.socialLinks[idx]) return;
        const platform = row.querySelector(".cms-social-platform").value;
        const label = row.querySelector(".cms-social-label").value.trim() || (SOCIAL_PLATFORM_META[platform] ? SOCIAL_PLATFORM_META[platform].name : "Link");
        const url = row.querySelector(".cms-social-url").value.trim();
        if (!url) {
          showToast("Vui lòng nhập đường dẫn URL hợp lệ!");
          return;
        }
        state.socialLinks[idx] = { ...state.socialLinks[idx], platform, label, url };
        saveSocialLinks();
        renderSocialLinks();
        renderAdminPhotosTab(body);
        showToast(`Đã lưu liên kết ${label}!`);
      });
    });

    body.querySelectorAll("[data-del-social]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.delSocial, 10);
        if (isNaN(idx) || !state.socialLinks[idx]) return;
        const removed = state.socialLinks.splice(idx, 1)[0];
        saveSocialLinks();
        renderSocialLinks();
        renderAdminStudioModal();
        showToast(`Đã xóa liên kết ${removed.label || removed.platform}.`);
      });
    });

    const addSocialForm = document.getElementById("addSocialLinkForm");
    if (addSocialForm) {
      addSocialForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const platform = document.getElementById("newSocialPlatform").value;
        const label = document.getElementById("newSocialLabel").value.trim();
        const url = document.getElementById("newSocialUrl").value.trim();
        if (!label || !url) return;
        state.socialLinks.push({
          id: "social-" + Date.now(),
          platform,
          label,
          url
        });
        saveSocialLinks();
        renderSocialLinks();
        renderAdminStudioModal();
        showToast(`Đã thêm nút icon ${label}!`);
      });
    }

    const resetSocialsBtn = document.getElementById("resetDefaultSocialsBtn");
    if (resetSocialsBtn) {
      resetSocialsBtn.addEventListener("click", () => {
        state.socialLinks = JSON.parse(JSON.stringify(window.THUYSTALK_DEFAULT_SOCIALS || []));
        saveSocialLinks();
        renderSocialLinks();
        renderAdminStudioModal();
        showToast("Đã khôi phục 3 kênh mặc định (YouTube, Facebook, Zalo).");
      });
    }

    body.querySelectorAll("[data-upload-slot]").forEach((inp) => {
      inp.addEventListener("change", async (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const slotKey = inp.dataset.uploadSlot;
        try {
          showToast("Đang nén ảnh và lưu vào thư viện ảnh (media_images)...");
          const uploaded = await uploadAndRegisterImage(file);
          state.media[slotKey].mediaId = uploaded.mediaId;
          state.media[slotKey].url = "";
          const savedOk = await saveCustomMedia();
          if (!savedOk) {
            inp.value = "";
            return;
          }
          renderAll();
          renderAdminStudioModal(slotKey);
          showToast(`Đã cập nhật ${state.media[slotKey].label} (${Math.round(uploaded.bytes / 1024)} KB)`);
        } catch (err) {
          showToast(err && err.message ? err.message : "Không thể tải ảnh lên. Vui lòng thử ảnh nhỏ hơn 600 KB.");
          inp.value = "";
        }
      });
    });

    hydrateMediaImages(body);

    body.querySelectorAll("[data-pos-slot]").forEach((rng) => {
      rng.addEventListener("input", () => {
        const slotKey = rng.dataset.posSlot;
        const axis = rng.dataset.axis;
        state.media[slotKey][axis] = parseInt(rng.value, 10);
        saveCustomMedia();
        renderAll();
        const prev = document.getElementById("adminPrev_" + slotKey);
        if (prev) prev.setAttribute("style", getPhotoStyle(slotKey));
      });
    });

    body.querySelectorAll("[data-reset-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slotKey = btn.dataset.resetSlot;
        state.media[slotKey] = JSON.parse(JSON.stringify(window.THUYSTALK_DEFAULT_MEDIA[slotKey]));
        saveCustomMedia();
        renderAll();
        renderAdminStudioModal(slotKey);
        showToast("Đã khôi phục ảnh mặc định.");
      });
    });

    document.getElementById("resetAllPhotosBtn").addEventListener("click", () => {
      localStorage.removeItem(STORAGE_KEYS.MEDIA);
      state.media = loadMediaState();
      renderAll();
      renderAdminStudioModal();
      showToast("Đã đặt lại toàn bộ 4 ảnh gốc.");
    });
  }

  // --- HELPER: RICH HTML / ARTICLE & MEDIA UPLOADER ---
  function formatRawOrHtmlContent(rawText) {
    const s = String(rawText || "").trim();
    if (!s) return "";
    if (/<(p|h2|h3|h4|ul|ol|div|figure|img|blockquote|table)\b/i.test(s)) {
      return sanitizeRichHtml(s);
    }
    return s
      .split(/\n+/)
      .map((line) => `<p>${escapeHtml(line)}</p>`)
      .join("");
  }

  
  // ==========================================================================
  // WORD-STYLE RICH TEXT EDITOR (WYSIWYG CANVAS WITH INTUITIVE TOOLBAR)
  // Supports: Bold, Italic, Underline, Strikethrough, Headings (H2, H3, P),
  // Text & Highlight Color, Align (Left, Center, Right, Justify),
  // Bullets & Numbers, +Image/Video (Firebase Storage/DataURL), +Link, +Table,
  // +Note Box (Blockquote), Clear Format (Tx), Import HTML/Text file.
  // ==========================================================================

  function renderWordEditorMarkup(editorCanvasId, placeholder = "Nhập nội dung...") {
    return `
      <div class="word-editor-container" data-editor-canvas-id="${editorCanvasId}">
        <div class="word-toolbar">
          <!-- Undo / Redo -->
          <div class="word-tool-group">
            <button type="button" class="word-tool-btn" data-cmd="undo" title="Hoàn tác (Ctrl+Z)">↺</button>
            <button type="button" class="word-tool-btn" data-cmd="redo" title="Làm lại (Ctrl+Y)">↻</button>
          </div>

          <!-- Format / Headings -->
          <div class="word-tool-group">
            <select class="word-tool-select" data-role="format-block" title="Định dạng đoạn">
              <option value="p">Đoạn văn (Normal)</option>
              <option value="h2">Tiêu đề lớn (H2)</option>
              <option value="h3">Tiêu đề phụ (H3)</option>
              <option value="blockquote">Trích dẫn / Lưu ý</option>
            </select>
          </div>

          <!-- Font Styles -->
          <div class="word-tool-group">
            <button type="button" class="word-tool-btn" data-cmd="bold" title="In đậm (Ctrl+B)"><strong>B</strong></button>
            <button type="button" class="word-tool-btn" data-cmd="italic" title="In nghiêng (Ctrl+I)"><em>I</em></button>
            <button type="button" class="word-tool-btn" data-cmd="underline" title="Gạch chân (Ctrl+U)"><u>U</u></button>
            <button type="button" class="word-tool-btn" data-cmd="strikeThrough" title="Gạch ngang"><s>S</s></button>
          </div>

          <!-- Text Color & Highlight -->
          <div class="word-tool-group">
            <label title="Màu chữ" style="display:inline-flex; align-items:center; gap:2px; padding:0 3px; cursor:pointer; font-size:0.75rem; font-weight:800;">
              <span style="border-bottom:2.5px solid #0D4738; padding-bottom:1px;">A</span>
              <input type="color" class="word-tool-color" data-role="foreColor" value="#0F172A" />
            </label>
            <label title="Tô màu nền (Highlight)" style="display:inline-flex; align-items:center; gap:2px; padding:0 3px; cursor:pointer; font-size:0.75rem; font-weight:800;">
              <span style="background:#FEF08A; padding:1px 3px; border-radius:3px;">HL</span>
              <input type="color" class="word-tool-color" data-role="hiliteColor" value="#FEF08A" />
            </label>
          </div>

          <!-- Alignment -->
          <div class="word-tool-group">
            <button type="button" class="word-tool-btn" data-cmd="justifyLeft" title="Căn trái">≡</button>
            <button type="button" class="word-tool-btn" data-cmd="justifyCenter" title="Căn giữa">≣</button>
            <button type="button" class="word-tool-btn" data-cmd="justifyRight" title="Căn phải">≡</button>
            <button type="button" class="word-tool-btn" data-cmd="justifyFull" title="Căn đều hai bên">☰</button>
          </div>

          <!-- Lists -->
          <div class="word-tool-group">
            <button type="button" class="word-tool-btn" data-cmd="insertUnorderedList" title="Danh sách gạch đầu dòng">• List</button>
            <button type="button" class="word-tool-btn" data-cmd="insertOrderedList" title="Danh sách đánh số">1. List</button>
          </div>

          <!-- Inserts (Media, Link, Table, Callout) -->
          <div class="word-tool-group">
            <label class="word-tool-btn" style="cursor:pointer; display:inline-flex; align-items:center; gap:3px;" title="Tải ảnh đã nén lên Cloud Firestore (≤ 300 KB)">
              <span>+ Tải Ảnh</span>
              <input type="file" class="word-media-upload-input" accept="image/*" multiple style="display:none;" />
            </label>
            <button type="button" class="word-tool-btn" data-role="insert-youtube-video" title="Chèn video bằng đường link YouTube">+ Video YouTube</button>
            <button type="button" class="word-tool-btn" data-role="insert-img-url" title="Chèn ảnh từ link web online">+ Link Ảnh</button>
            <button type="button" class="word-tool-btn" data-role="insert-link" title="Gán link vào chữ (Bôi đen chữ rồi bấm nút này)">🔗 Link</button>
            <button type="button" class="word-tool-btn" data-role="insert-table" title="Chèn bảng 3x3">+ Bảng</button>
            <button type="button" class="word-tool-btn" data-role="insert-callout" title="Chèn khung ghi chú pháp lý">+ Khung Lưu Ý</button>
          </div>

          <!-- Clear format & file import -->
          <div class="word-tool-group">
            <button type="button" class="word-tool-btn" data-cmd="removeFormat" title="Xóa toàn bộ định dạng (Tx)">Tx</button>
            <label class="word-tool-btn" style="cursor:pointer;" title="Nạp nhanh bài viết từ tệp HTML/Word có sẵn">
              Nạp tệp .html
              <input type="file" class="word-file-import-input" accept=".html,.htm,.txt,.md" style="display:none;" />
            </label>
          </div>
        </div>

        <!-- Editable Paper Canvas -->
        <div id="${editorCanvasId}" class="word-paper-canvas" contenteditable="true" data-placeholder="${escapeHtml(placeholder)}"></div>

        <!-- Status Bar -->
        <div class="word-status-bar">
          <span>Chế độ soạn thảo kiểu Word · Gõ trực tiếp, bôi đen chữ để gán link, tải ảnh nén tự động hoặc chèn video YouTube</span>
          <span class="word-stat-counter" id="${editorCanvasId}_counter">0 từ · 0 ký tự</span>
        </div>
      </div>
    `;
  }

  function initWordEditor(containerEl, editorCanvasId) {
    if (!containerEl) return null;
    const canvas = containerEl.querySelector("#" + editorCanvasId) || containerEl.querySelector(".word-paper-canvas");
    if (!canvas) return null;
    const counter = containerEl.querySelector(".word-stat-counter");

    let savedRange = null;

    function saveSelection() {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        if (canvas.contains(range.commonAncestorContainer) || canvas === range.commonAncestorContainer) {
          savedRange = range.cloneRange();
        }
      }
    }

    function restoreSelection() {
      if (savedRange) {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(savedRange);
      }
    }

    function updateStats() {
      const text = (canvas.innerText || "").trim();
      const chars = text.length;
      const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
      if (counter) {
        counter.textContent = `${words} từ · ${chars} ký tự`;
      }
    }

    canvas.addEventListener("input", () => {
      saveSelection();
      updateStats();
    });
    canvas.addEventListener("keyup", saveSelection);
    canvas.addEventListener("mouseup", saveSelection);
    canvas.addEventListener("touchend", saveSelection);

    // Prevent toolbar elements from clearing the canvas text selection
    containerEl.querySelectorAll(".word-toolbar button, .word-toolbar select, .word-toolbar label, .word-toolbar input").forEach((el) => {
      el.addEventListener("mousedown", (e) => {
        saveSelection();
        if (el.tagName !== "SELECT" && el.tagName !== "INPUT") {
          e.preventDefault();
        }
      });
    });

    // Formatting commands
    containerEl.querySelectorAll("[data-cmd]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        canvas.focus();
        restoreSelection();
        document.execCommand(btn.dataset.cmd, false, null);
        saveSelection();
        updateStats();
      });
    });

    // Format Block select
    const formatSelect = containerEl.querySelector("[data-role='format-block']");
    if (formatSelect) {
      formatSelect.addEventListener("change", () => {
        canvas.focus();
        restoreSelection();
        const tag = formatSelect.value;
        document.execCommand("formatBlock", false, "<" + tag + ">");
        saveSelection();
        updateStats();
      });
    }

    // Colors
    const foreInput = containerEl.querySelector("[data-role='foreColor']");
    if (foreInput) {
      foreInput.addEventListener("input", () => {
        canvas.focus();
        restoreSelection();
        document.execCommand("foreColor", false, foreInput.value);
        saveSelection();
      });
    }
    const hiliteInput = containerEl.querySelector("[data-role='hiliteColor']");
    if (hiliteInput) {
      hiliteInput.addEventListener("input", () => {
        canvas.focus();
        restoreSelection();
        document.execCommand("hiliteColor", false, hiliteInput.value);
        saveSelection();
      });
    }

    // Insert Link (Robust: Works on highlighted text OR prompts for link title)
    const linkBtn = containerEl.querySelector("[data-role='insert-link']");
    if (linkBtn) {
      linkBtn.addEventListener("click", (e) => {
        e.preventDefault();
        saveSelection();

        let highlightedText = "";
        if (savedRange) {
          highlightedText = savedRange.toString().trim();
        }

        const url = window.prompt("Nhập đường dẫn trang web (URL):", "https://");
        if (!url || url.trim() === "" || url === "https://") return;
        const cleanUrl = url.trim();

        canvas.focus();
        if (highlightedText && savedRange) {
          restoreSelection();
          document.execCommand("createLink", false, cleanUrl);
        } else {
          const linkText = window.prompt("Nhập chữ hiển thị cho đường link:", cleanUrl);
          const displayText = linkText && linkText.trim() ? linkText.trim() : cleanUrl;
          const linkHtml = `<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0D4738; text-decoration:underline; font-weight:700;">${escapeHtml(displayText)}</a>&nbsp;`;
          if (savedRange) {
            restoreSelection();
            document.execCommand("insertHTML", false, linkHtml);
          } else {
            canvas.insertAdjacentHTML("beforeend", linkHtml);
          }
        }
        saveSelection();
        updateStats();
        showToast("Đã chèn liên kết web thành công!");
      });
    }

    // Insert Image from Online URL
    const imgUrlBtn = containerEl.querySelector("[data-role='insert-img-url']");
    if (imgUrlBtn) {
      imgUrlBtn.addEventListener("click", (e) => {
        e.preventDefault();
        saveSelection();
        const url = window.prompt("Dán đường link ảnh trực tuyến (https://...):", "https://");
        if (url && url.trim() && url !== "https://") {
          const imgHtml = `
            <figure style="margin:16px auto; text-align:center; max-width:100%;">
              <img src="${escapeHtml(url.trim())}" style="max-width:100%; border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,0.1); display:block; margin:0 auto;" />
            </figure>
            <p><br></p>
          `;
          canvas.focus();
          if (savedRange) {
            restoreSelection();
            try {
              document.execCommand("insertHTML", false, imgHtml);
            } catch (err) {
              canvas.insertAdjacentHTML("beforeend", imgHtml);
            }
          } else {
            canvas.insertAdjacentHTML("beforeend", imgHtml);
          }
          saveSelection();
          updateStats();
          showToast("Đã chèn ảnh từ link thành công!");
        }
      });
    }

    // Insert Table
    const tableBtn = containerEl.querySelector("[data-role='insert-table']");
    if (tableBtn) {
      tableBtn.addEventListener("click", (e) => {
        e.preventDefault();
        saveSelection();
        const tableHtml = `
          <table style="width:100%; border-collapse:collapse; margin:16px 0; font-size:0.88rem;">
            <thead style="background:#F1F5F9;">
              <tr>
                <th style="border:1px solid #CBD5E1; padding:8px 12px; text-align:left;">Hạng mục</th>
                <th style="border:1px solid #CBD5E1; padding:8px 12px; text-align:left;">Nội dung kiểm tra</th>
                <th style="border:1px solid #CBD5E1; padding:8px 12px; text-align:left;">Lưu ý rủi ro</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="border:1px solid #CBD5E1; padding:8px 12px;">Mục 1</td>
                <td style="border:1px solid #CBD5E1; padding:8px 12px;">Nội dung phân tích...</td>
                <td style="border:1px solid #CBD5E1; padding:8px 12px;">Cần đối soát chứng từ gốc</td>
              </tr>
              <tr>
                <td style="border:1px solid #CBD5E1; padding:8px 12px;">Mục 2</td>
                <td style="border:1px solid #CBD5E1; padding:8px 12px;">Nội dung phân tích...</td>
                <td style="border:1px solid #CBD5E1; padding:8px 12px;">Kiểm tra kỹ trước khi truyền tờ khai</td>
              </tr>
            </tbody>
          </table>
          <p><br></p>
        `;
        canvas.focus();
        if (savedRange) {
          restoreSelection();
          try {
            document.execCommand("insertHTML", false, tableHtml);
          } catch (err) {
            canvas.insertAdjacentHTML("beforeend", tableHtml);
          }
        } else {
          canvas.insertAdjacentHTML("beforeend", tableHtml);
        }
        saveSelection();
        updateStats();
      });
    }

    // Insert Callout Note Box
    const calloutBtn = containerEl.querySelector("[data-role='insert-callout']");
    if (calloutBtn) {
      calloutBtn.addEventListener("click", (e) => {
        e.preventDefault();
        saveSelection();
        const noteHtml = `
          <blockquote style="border-left:4px solid #F97316; background:#FFF7ED; padding:12px 18px; border-radius:0 8px 8px 0; margin:14px 0; color:#9A3412; font-weight:600;">
            <p style="margin:0;">Lưu ý thực tế: [Nhập kinh nghiệm thực tế hoặc quy định pháp lý cần ghi nhớ tại đây...]</p>
          </blockquote>
          <p><br></p>
        `;
        canvas.focus();
        if (savedRange) {
          restoreSelection();
          try {
            document.execCommand("insertHTML", false, noteHtml);
          } catch (err) {
            canvas.insertAdjacentHTML("beforeend", noteHtml);
          }
        } else {
          canvas.insertAdjacentHTML("beforeend", noteHtml);
        }
        saveSelection();
        updateStats();
      });
    }

    function dataUrlToImageFile(dataUrl, baseName = "pasted-image") {
      const parts = String(dataUrl || "").split(",");
      if (parts.length < 2) return null;
      const mimeMatch = parts[0].match(/^data:(image\/[a-zA-Z0-9.+-]+);base64$/i);
      if (!mimeMatch) return null;
      try {
        const mime = mimeMatch[1].toLowerCase();
        const binStr = window.atob(parts[1].trim());
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }
        const ext = mime.split("/")[1].replace("jpeg", "jpg") || "png";
        return new File([bytes], `${baseName}.${ext}`, { type: mime });
      } catch (e) {
        return null;
      }
    }

    function insertHtmlAtSelection(htmlSnippet, useSavedCursor = true) {
      canvas.focus();
      if (useSavedCursor && savedRange) {
        restoreSelection();
        try {
          document.execCommand("insertHTML", false, htmlSnippet);
        } catch (err) {
          canvas.insertAdjacentHTML("beforeend", htmlSnippet);
        }
      } else {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && canvas.contains(sel.getRangeAt(0).commonAncestorContainer)) {
          try {
            document.execCommand("insertHTML", false, htmlSnippet);
          } catch (err) {
            canvas.insertAdjacentHTML("beforeend", htmlSnippet);
          }
        } else {
          canvas.insertAdjacentHTML("beforeend", htmlSnippet);
        }
      }
      saveSelection();
      updateStats();
    }

    async function compressAndInsertImageFiles(rawFiles, useSavedCursor = true) {
      const files = Array.from(rawFiles || []);
      if (!files.length) return 0;
      showToast("Đang nén ảnh và lưu vào thư viện ảnh (media_images)...");
      let insertedCount = 0;
      for (const file of files) {
        const fname = file.name || `anh_${Date.now()}.png`;
        const isVideoFile =
          (file.type && file.type.startsWith("video/")) || /\.(webm|mp4|mov|avi|mkv)$/i.test(fname);
        if (
          isVideoFile ||
          ((!file.type || !file.type.startsWith("image/")) && !/\.(png|jpe?g|webp|gif|bmp)$/i.test(fname))
        ) {
          showToast("Không hỗ trợ chèn tệp video trực tiếp. Vui lòng dùng nút '+ Video YouTube'.");
          continue;
        }
        try {
          const uploaded = await uploadAndRegisterImage(file);
          const mediaHtml = `
            <figure style="margin:16px auto; text-align:center; max-width:100%;">
              <img src="${uploaded.dataUrl}" data-media-id="${escapeHtml(uploaded.mediaId)}" alt="${escapeHtml(fname)}" style="max-width:100%; border-radius:8px; box-shadow:0 2px 8px rgba(0,0,0,0.1); display:block; margin:0 auto;" />
              <figcaption style="font-size:0.8rem; color:#64748B; margin-top:6px;">${escapeHtml(fname)}</figcaption>
            </figure>
            <p><br></p>
          `;
          insertHtmlAtSelection(mediaHtml, useSavedCursor);
          insertedCount++;
        } catch (err) {
          showToast(err && err.message ? err.message : `Lỗi tải ảnh "${fname}".`);
        }
      }
      if (insertedCount > 0) {
        showToast(`Đã nén và chèn ${insertedCount} ảnh vào nội dung!`);
      }
      return insertedCount;
    }

    // Intercept Paste (Ctrl+V) for clipboard image blobs or inline data:image HTML
    canvas.addEventListener("paste", async (e) => {
      const cb = e.clipboardData;
      if (!cb) return;
      saveSelection();

      const clipFiles = [];
      if (cb.items && cb.items.length) {
        Array.from(cb.items).forEach((item) => {
          if (item.kind === "file") {
            const f = item.getAsFile();
            if (f) clipFiles.push(f);
          }
        });
      }
      if (!clipFiles.length && cb.files && cb.files.length) {
        clipFiles.push(...Array.from(cb.files));
      }

      if (clipFiles.length > 0) {
        e.preventDefault();
        await compressAndInsertImageFiles(clipFiles, true);
        return;
      }

      const pastedHtml = cb.getData("text/html") || "";
      if (pastedHtml && /<img\b[^>]*\bsrc=["']data:image\//i.test(pastedHtml)) {
        e.preventDefault();
        const tpl = document.createElement("template");
        tpl.innerHTML = sanitizeRichHtml(pastedHtml);
        const imgs = Array.from(tpl.content.querySelectorAll("img"));
        for (let idx = 0; idx < imgs.length; idx++) {
          const img = imgs[idx];
          const src = String(img.getAttribute("src") || "").trim();
          if (/^data:image\//i.test(src) && !img.getAttribute("data-media-id")) {
            const fileObj = dataUrlToImageFile(src, `pasted-img-${Date.now()}-${idx}`);
            if (fileObj) {
              try {
                const uploaded = await uploadAndRegisterImage(fileObj);
                img.setAttribute("src", uploaded.dataUrl);
                img.setAttribute("data-media-id", uploaded.mediaId);
              } catch (err) {
                showToast(err && err.message ? err.message : "Ảnh dán vượt giới hạn cho phép và đã bị loại bỏ.");
                img.remove();
              }
            } else {
              img.remove();
            }
          }
        }
        insertHtmlAtSelection(tpl.innerHTML, true);
      }
    });

    // Intercept Drag & Drop files onto editor canvas
    canvas.addEventListener("dragover", (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes("Files")) {
        e.preventDefault();
      }
    });

    canvas.addEventListener("drop", async (e) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        await compressAndInsertImageFiles(e.dataTransfer.files, false);
      }
    });

    // Compressed Image Upload -> media_images/{id}
    const mediaInput = containerEl.querySelector(".word-media-upload-input");
    if (mediaInput) {
      mediaInput.addEventListener("change", async (ev) => {
        const files = Array.from(ev.target.files || []);
        if (!files.length) return;
        await compressAndInsertImageFiles(files, true);
        mediaInput.value = "";
      });
    }

    // Insert YouTube Video by Link ONLY
    const ytInsertBtn = containerEl.querySelector("[data-role='insert-youtube-video']");
    if (ytInsertBtn) {
      ytInsertBtn.addEventListener("click", (e) => {
        e.preventDefault();
        saveSelection();
        const rawUrl = prompt("Dán đường link Video YouTube (VD: https://www.youtube.com/watch?v=... hoặc https://youtu.be/...):");
        if (!rawUrl) return;
        const ytId = extractYoutubeId(rawUrl);
        if (!isValidYoutubeId(ytId)) {
          showToast("Link YouTube không hợp lệ. Vui lòng kiểm tra lại đường link (cần có mã video 11 ký tự).");
          return;
        }
        const safeWatch = `https://www.youtube.com/watch?v=${ytId}`;
        const thumbUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
        const ytHtml = `
          <figure class="yt-video-embed" data-yt-id="${escapeHtml(ytId)}" style="margin:16px auto; text-align:center; max-width:640px; border:1px solid #cbd5e1; border-radius:10px; padding:8px; background:#f8fafc;">
            <img src="${thumbUrl}" alt="YouTube Video (${escapeHtml(ytId)})" style="max-width:100%; border-radius:8px; display:block; margin:0 auto;" />
            <figcaption style="font-size:0.8rem; color:#0f766e; font-weight:700; margin-top:6px;">
              Video YouTube: <a href="${safeWatch}" target="_blank" rel="noopener noreferrer">${safeWatch}</a>
            </figcaption>
          </figure>
          <p><br></p>
        `;
        canvas.focus();
        if (savedRange) {
          restoreSelection();
          try {
            document.execCommand("insertHTML", false, ytHtml);
          } catch (err) {
            canvas.insertAdjacentHTML("beforeend", ytHtml);
          }
        } else {
          canvas.insertAdjacentHTML("beforeend", ytHtml);
        }
        saveSelection();
        updateStats();
        showToast(`Đã chèn Video YouTube (ID: ${ytId})!`);
      });
    }

    // Import HTML / Text file
    const fileImportInput = containerEl.querySelector(".word-file-import-input");
    if (fileImportInput) {
      fileImportInput.addEventListener("change", (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (e) => {
          let text = String(e.target.result || "").trim();
          const bodyMatch = text.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
          if (bodyMatch) text = bodyMatch[1].trim();
          if (!/<[a-z][\s\S]*>/i.test(text)) {
            text = text.split(/\n+/).map((line) => `<p>${escapeHtml(line)}</p>`).join("");
          }
          const safeHtml = sanitizeRichHtml(text);
          canvas.innerHTML = canvas.innerHTML ? sanitizeRichHtml(canvas.innerHTML) + "<br />" + safeHtml : safeHtml;
          saveSelection();
          updateStats();
          showToast(`Đã nạp nội dung từ tệp "${file.name}" vào trình soạn thảo!`);
        };
        reader.readAsText(file, "utf-8");
        fileImportInput.value = "";
      });
    }

    return {
      getHtml: () => prepareRichHtmlForStorage(sanitizeRichHtml(canvas.innerHTML.trim())),
      setHtml: (val) => {
        canvas.innerHTML = sanitizeRichHtml(val || "");
        hydrateMediaImages(canvas, { renderYoutubePlaceholders: false });
        updateStats();
      },
      clear: () => {
        canvas.innerHTML = "";
        updateStats();
      },
      focus: () => canvas.focus()
    };
  }

  function ensureGlobalModals() {
    // 1. Learner Auth Modal (Google Sign-In + Email Verification Polling + 6-Digit Device Code + Google First-Time Consent)
    if (!document.getElementById("learnerAuthModal")) {
      const authDiv = document.createElement("div");
      authDiv.className = "modal-backdrop";
      authDiv.id = "learnerAuthModal";
      authDiv.setAttribute("role", "dialog");
      authDiv.setAttribute("aria-modal", "true");
      authDiv.innerHTML = `
        <div class="modal-card" style="max-width:480px; background:#FFFFFF !important; color:#0F172A !important; border-radius:18px; box-shadow:0 30px 70px rgba(0,0,0,0.45); border:1.5px solid #E2E8F0; overflow:hidden;">
          <div class="modal-head" style="padding:18px 24px; background:#FFFFFF !important; border-bottom:1.5px solid #E2E8F0; display:flex; align-items:center; justify-content:space-between;">
            <h3 id="authModalTitle" style="color:#064E3B !important; font-size:1.05rem; font-weight:800; margin:0;">Tài Khoản ThuysTalk</h3>
            <button class="modal-close" data-close-modal="learnerAuthModal" aria-label="Đóng" style="background:#F1F5F9 !important; color:#475569 !important; border:1px solid #CBD5E1; width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:1.25rem; cursor:pointer;">&times;</button>
          </div>
          <div class="modal-body" style="padding:22px 24px; background:#FFFFFF !important; color:#0F172A !important;">
            <div id="authTabsWrapper">
              <div class="auth-tabs-nav" style="display:grid; grid-template-columns:1fr 1fr; background:#F1F5F9; border-radius:10px; padding:4px; margin-bottom:20px; gap:4px;">
                <button type="button" class="auth-tab-btn active" id="authTabRegisterBtn">Đăng Ký Tài Khoản</button>
                <button type="button" class="auth-tab-btn" id="authTabLoginBtn">Đăng Nhập</button>
              </div>

              <!-- Tab 1: Registration Form -->
              <div id="authRegisterPane">
                <button type="button" class="auth-google-btn" id="authRegGoogleBtn">
                  <span style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:#064E3B;color:#FFFFFF;font-size:0.75rem;font-weight:900;">G</span>
                  <span>Đăng nhập bằng Google</span>
                </button>
                <div class="auth-divider">hoặc đăng ký bằng Email</div>

                <div class="auth-notice-box" id="authRegisterNoticeBox" style="background:#FFFBEB; border-left:3.5px solid #F59E0B; padding:12px 14px; border-radius:6px; margin-bottom:16px; font-size:0.83rem; color:#92400E; line-height:1.5;">
                  <strong>Lưu ý:</strong> Mỗi địa chỉ email chỉ được tạo <strong>1 tài khoản duy nhất</strong>. Sau khi đăng ký, bấm link trong email để kích hoạt. Đăng nhập trên máy mới sẽ cần thêm mã gửi qua email.
                </div>

                <form id="authRegisterForm">
                  <div class="form-group">
                    <label>Họ và tên của bạn *</label>
                    <input type="text" id="authRegName" class="form-control" required placeholder="VD: Nguyễn Thị Lan" />
                  </div>
                  <div class="form-group">
                    <label>Địa chỉ Email nhận thư xác thực *</label>
                    <input type="email" id="authRegEmail" class="form-control" required placeholder="VD: lan.nguyen@gmail.com" />
                  </div>
                  <div class="form-row-2">
                    <div class="form-group">
                      <label>Mật khẩu (tối thiểu 6 ký tự) *</label>
                      <input type="password" id="authRegPass" class="form-control" required minlength="6" placeholder="Mật khẩu bảo mật" />
                    </div>
                    <div class="form-group">
                      <label>Số điện thoại / Zalo (không bắt buộc)</label>
                      <input type="tel" id="authRegPhone" class="form-control" placeholder="VD: 0912 345 678" />
                    </div>
                  </div>
                  <div class="form-group" style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:11px 12px; margin-top:4px;">
                    <label style="display:flex; align-items:flex-start; gap:10px; cursor:pointer; font-weight:600; font-size:0.84rem; color:#0F172A; margin-bottom:5px;">
                      <input type="checkbox" id="authRegisterConsentCheck" required style="margin-top:3px; width:16px; height:16px; flex-shrink:0;" />
                      <span>Tôi đồng ý với <a href="#" class="open-privacy-link" style="color:#047857; font-weight:800; text-decoration:underline;">Chính sách bảo mật</a></span>
                    </label>
                    <div style="font-size:0.78rem; color:#475569; line-height:1.45; padding-left:26px;">
                      ThuysTalk lưu tên, email, SĐT (nếu có) và lịch sử tải tài liệu để hỗ trợ tư vấn.
                    </div>
                  </div>
                  <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:16px;">
                    <button type="button" class="btn btn-outline btn-sm" data-close-modal="learnerAuthModal">Hủy</button>
                    <button type="submit" class="btn btn-primary btn-sm" id="authRegSubmitBtn">
                      Tạo Tài Khoản &amp; Gửi Email Xác Thực
                    </button>
                  </div>
                </form>
              </div>

              <!-- Tab 2: Login Form -->
              <div id="authLoginPane" style="display:none;">
                <button type="button" class="auth-google-btn" id="authLogGoogleBtn">
                  <span style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:50%;background:#064E3B;color:#FFFFFF;font-size:0.75rem;font-weight:900;">G</span>
                  <span>Đăng nhập bằng Google</span>
                </button>
                <div class="auth-divider">hoặc đăng nhập bằng Email</div>

                <div id="authLoginNoticeBox" style="display:none;" class="auth-notice-box"></div>

                <form id="authLoginForm">
                  <div class="form-group">
                    <label>Địa chỉ Email *</label>
                    <input type="email" id="authLogEmail" class="form-control" required placeholder="VD: lan.nguyen@gmail.com" />
                  </div>
                  <div class="form-group">
                    <label>Mật khẩu *</label>
                    <input type="password" id="authLogPass" class="form-control" required placeholder="Mật khẩu của bạn" />
                  </div>
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px;">
                    <button type="button" id="authForgotPassBtn" style="border:none; background:transparent; font-size:0.8rem; color:#047857; font-weight:700; cursor:pointer; padding:0; text-decoration:underline;">
                      Quên mật khẩu?
                    </button>
                  </div>
                  <div style="display:flex; justify-content:flex-end; gap:10px;">
                    <button type="button" class="btn btn-outline btn-sm" data-close-modal="learnerAuthModal">Đóng</button>
                    <button type="submit" class="btn btn-primary btn-sm" id="authLogSubmitBtn">
                      Đăng Nhập
                    </button>
                  </div>
                </form>
              </div>
            </div>

            <!-- View 3: Waiting for Email Verification Polling (up to 10m, every 5s) -->
            <div id="authVerifyEmailPane" style="display:none;">
              <div class="auth-success-banner">
                <h4 style="color:#064E3B; margin-bottom:8px; font-weight:800;">Kiểm tra hộp thư và bấm link xác thực</h4>
                <p id="authVerifyEmailDesc" style="font-size:0.86rem; color:#1E293B; line-height:1.55; margin-bottom:10px;"></p>
                <p id="authVerifyStatusText" style="font-size:0.8rem; color:#047857; font-weight:700; margin:0;">
                  Đang chờ xác thực... Tab này tự động đi tiếp ngay khi bạn bấm link.
                </p>
              </div>
              <div id="authVerifyNoticeBox" style="display:none; margin-bottom:12px;" class="auth-notice-box"></div>
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-top:14px;">
                <button type="button" class="btn btn-outline btn-sm" id="authVerifyCancelBtn">Quay lại</button>
                <button type="button" class="btn btn-primary btn-sm" id="authVerifyResendBtn">Gửi lại thư</button>
              </div>
            </div>

            <!-- View 4: 6-Digit New Device Verification Code -->
            <div id="authDeviceCodePane" style="display:none;">
              <div class="auth-notice-box" style="margin-bottom:14px;">
                <strong style="display:block; margin-bottom:4px; color:#064E3B;">Xác nhận đăng nhập trên thiết bị mới</strong>
                <span id="authDeviceCodeDesc" style="font-size:0.84rem; color:#334155; line-height:1.5;">
                  Mã xác nhận 6 số đã được gửi tới email của bạn (hiệu lực 10 phút).
                </span>
              </div>
              <div id="authDeviceNoticeBox" style="display:none; margin-bottom:12px;" class="auth-notice-box"></div>
              <form id="authDeviceCodeForm">
                <div class="form-group">
                  <label>Nhập mã xác nhận 6 số *</label>
                  <input type="text" id="authDeviceCodeInp" class="form-control auth-code-input" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required placeholder="000000" />
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:16px;">
                  <button type="button" class="btn btn-outline btn-sm" id="authDeviceCancelBtn">Hủy &amp; Đăng xuất</button>
                  <div style="display:flex; gap:8px; align-items:center;">
                    <button type="button" class="btn btn-outline btn-sm" id="authDeviceResendBtn">Gửi lại mã</button>
                    <button type="submit" class="btn btn-primary btn-sm" id="authDeviceVerifyBtn">Xác nhận</button>
                  </div>
                </div>
              </form>
            </div>

            <!-- View 5: Google First-Time Profile Completion & Consent -->
            <div id="authGoogleProfilePane" style="display:none;">
              <div class="auth-notice-box" style="margin-bottom:14px;">
                <strong style="display:block; margin-bottom:4px; color:#064E3B;">Hoàn tất hồ sơ</strong>
                <span style="font-size:0.84rem; color:#334155; line-height:1.5;">
                  Vui lòng kiểm tra thông tin và đồng ý Chính sách bảo mật để hoàn tất tài khoản ThuysTalk.
                </span>
              </div>
              <div id="authGoogleProfileNoticeBox" style="display:none; margin-bottom:12px;" class="auth-notice-box"></div>
              <form id="authGoogleProfileForm">
                <div class="form-group">
                  <label>Họ và tên *</label>
                  <input type="text" id="authGoogleNameInp" class="form-control" required placeholder="Họ và tên của bạn" />
                </div>
                <div class="form-group">
                  <label>Số điện thoại / Zalo (không bắt buộc)</label>
                  <input type="tel" id="authGooglePhoneInp" class="form-control" placeholder="VD: 0912 345 678" />
                </div>
                <div class="form-group" style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:12px;">
                  <label style="display:flex; align-items:flex-start; gap:10px; cursor:pointer; font-weight:600; font-size:0.84rem; color:#0F172A; margin-bottom:6px;">
                    <input type="checkbox" id="authGoogleConsentCheck" style="margin-top:3px; width:16px; height:16px; flex-shrink:0;" />
                    <span>Tôi đồng ý với <a href="#" class="open-privacy-link" style="color:#047857; font-weight:800; text-decoration:underline;">Chính sách bảo mật</a></span>
                  </label>
                  <div style="font-size:0.78rem; color:#475569; line-height:1.45; padding-left:26px;">
                    ThuysTalk lưu tên, email, SĐT (nếu có) và lịch sử tải tài liệu để hỗ trợ tư vấn.
                  </div>
                </div>
                <div style="display:flex; justify-content:space-between; gap:10px; margin-top:16px; flex-wrap:wrap;">
                  <button type="button" class="btn btn-outline btn-sm" id="authGoogleDeclineBtn" style="color:#DC2626; border-color:#FCA5A5;">Không đồng ý</button>
                  <button type="submit" class="btn btn-primary btn-sm" id="authGoogleFinishBtn">Hoàn tất &amp; Tiếp tục</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(authDiv);

      const closeAndAbortAuthModal = async () => {
        stopEmailVerificationPolling();
        stopAuthResendCooldown();
        const wasChallenge = activeAuthStep === "device_code" || activeAuthStep === "google_profile" || activeAuthStep === "verify_email";
        activeAuthStep = "";
        pendingAuthSuccessCallback = null;
        pendingConsentContext = null;
        setSessionFlag(STORAGE_KEYS.PENDING_AUTH_CHALLENGE_UID, "");
        setSessionFlag(STORAGE_KEYS.PENDING_GOOGLE_PROFILE_UID, "");
        setSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID, "");
        setSessionFlag(STORAGE_KEYS.PENDING_REDIRECT_REASON, "");
        setSessionFlag(STORAGE_KEYS.PENDING_ACTION, "");
        if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.clearPendingGoogleLink === "function") {
          window.ThuysTalkFirebase.clearPendingGoogleLink();
        }
        authDiv.classList.remove("open");
        if (wasChallenge && window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.logoutLearner === "function") {
          await window.ThuysTalkFirebase.logoutLearner();
        }
      };

      authDiv.querySelectorAll("[data-close-modal]").forEach((b) => {
        b.addEventListener("click", () => {
          closeAndAbortAuthModal();
        });
      });
      authDiv.addEventListener("click", (e) => {
        if (e.target === authDiv) {
          closeAndAbortAuthModal();
        }
      });

      // Tabs switching
      const tabReg = authDiv.querySelector("#authTabRegisterBtn");
      const tabLog = authDiv.querySelector("#authTabLoginBtn");
      const paneReg = authDiv.querySelector("#authRegisterPane");
      const paneLog = authDiv.querySelector("#authLoginPane");

      tabReg.addEventListener("click", () => {
        showAuthSubView("tabs");
        tabReg.classList.add("active");
        tabLog.classList.remove("active");
        paneReg.style.display = "block";
        paneLog.style.display = "none";
      });

      tabLog.addEventListener("click", () => {
        showAuthSubView("tabs");
        tabLog.classList.add("active");
        tabReg.classList.remove("active");
        paneLog.style.display = "block";
        paneReg.style.display = "none";
      });

      // Handle Google Sign-In buttons (Top of both Register & Login tabs)
      const handleGoogleBtnClick = async (btnEl) => {
        if (!window.ThuysTalkFirebase || typeof window.ThuysTalkFirebase.loginLearnerWithGoogle !== "function" || !window.ThuysTalkFirebase.isAuthReady()) {
          alert("Dịch vụ đăng nhập Google chưa sẵn sàng trên trình duyệt.");
          return;
        }
        const origHtml = btnEl.innerHTML;
        const regGoogleBtn = authDiv.querySelector("#authRegGoogleBtn");
        const logGoogleBtn = authDiv.querySelector("#authLogGoogleBtn");
        if (regGoogleBtn) regGoogleBtn.disabled = true;
        if (logGoogleBtn) logGoogleBtn.disabled = true;
        btnEl.textContent = "Đang kết nối Google...";
        activeAuthStep = "google_popup";

        const noticeBox = authDiv.querySelector("#authLoginNoticeBox");
        if (noticeBox) {
          setSessionFlag(STORAGE_KEYS.PENDING_REDIRECT_REASON, noticeBox.style.display !== "none" ? noticeBox.textContent : "");
        }

        try {
          const gRes = await window.ThuysTalkFirebase.loginLearnerWithGoogle();
          if (gRes && gRes.redirected) {
            return;
          }
          await handleGoogleLoginOutcome(gRes, false);
        } catch (err) {
          activeAuthStep = "";
          const code = err && err.code ? err.code : "";
          if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
            return;
          }
          showLoginNotice(
            "Không thể đăng nhập bằng Google: " + (err && err.message ? err.message : err),
            true
          );
        } finally {
          if (regGoogleBtn) regGoogleBtn.disabled = false;
          if (logGoogleBtn) logGoogleBtn.disabled = false;
          btnEl.innerHTML = origHtml;
        }
      };

      authDiv.querySelector("#authRegGoogleBtn").addEventListener("click", (e) => handleGoogleBtnClick(e.currentTarget));
      authDiv.querySelector("#authLogGoogleBtn").addEventListener("click", (e) => handleGoogleBtnClick(e.currentTarget));

      // Handle Register with Firebase Email Verification Polling (1 Account per Email)
      authDiv.querySelector("#authRegisterForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = authDiv.querySelector("#authRegName").value.trim();
        const email = authDiv.querySelector("#authRegEmail").value.trim();
        const pass = authDiv.querySelector("#authRegPass").value;
        const phoneInp = authDiv.querySelector("#authRegPhone");
        const phone = phoneInp ? phoneInp.value.trim() : "";
        const regConsent = authDiv.querySelector("#authRegisterConsentCheck");
        if (regConsent && !regConsent.checked) {
          alert("Vui lòng đánh dấu đồng ý Chính sách bảo mật trước khi tạo tài khoản.");
          regConsent.focus();
          return;
        }

        const btn = authDiv.querySelector("#authRegSubmitBtn");
        btn.disabled = true;
        btn.textContent = "Đang tạo tài khoản & gửi email...";
        activeAuthStep = "registering";

        try {
          if (!window.ThuysTalkFirebase || !window.ThuysTalkFirebase.isAuthReady()) {
            throw new Error("Dịch vụ xác thực tài khoản chưa sẵn sàng trên trình duyệt.");
          }
          const regRes = await window.ThuysTalkFirebase.registerLearnerWithVerification(name, email, pass, phone);
          savePendingRegProfile({
            uid: regRes.uid || "",
            email,
            name,
            phone,
            consent: regConsent ? !!regConsent.checked : true
          });
          authDiv.querySelector("#authLogEmail").value = email;
          enterEmailVerificationView(email, true, true);
          showToast(`Đã gửi email xác thực tới ${email}! Vui lòng bấm link kích hoạt.`);
        } catch (err) {
          activeAuthStep = "";
          if (err && (err.code === "auth/email-already-in-use" || (err.message && err.message.includes("email-already-in-use")))) {
            tabLog.click();
            authDiv.querySelector("#authLogEmail").value = email;
            showLoginNotice(
              "Email này đã được đăng ký tài khoản trên hệ thống! Vui lòng đăng nhập hoặc bấm 'Quên mật khẩu?' nếu bạn quên mật khẩu.",
              true
            );
            return;
          }
          alert("Lỗi đăng ký tài khoản: " + (err && err.message ? err.message : err));
        } finally {
          btn.disabled = false;
          btn.textContent = "Tạo Tài Khoản & Gửi Email Xác Thực";
        }
      });

      // Handle Login with Email & Password (Keep session alive for verification polling & device verification)
      authDiv.querySelector("#authLoginForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = authDiv.querySelector("#authLogEmail").value.trim();
        const pass = authDiv.querySelector("#authLogPass").value;
        const btn = authDiv.querySelector("#authLogSubmitBtn");
        const noticeBox = authDiv.querySelector("#authLoginNoticeBox");

        btn.disabled = true;
        btn.textContent = "Đang kiểm tra đăng nhập...";
        noticeBox.style.display = "none";
        activeAuthStep = "password_login";

        try {
          if (!window.ThuysTalkFirebase || !window.ThuysTalkFirebase.isAuthReady()) {
            throw new Error("Dịch vụ xác thực tài khoản chưa sẵn sàng trên trình duyệt.");
          }
          const userRes = await window.ThuysTalkFirebase.loginLearner(email, pass);
          const fbUser = (window.ThuysTalkFirebase.getCurrentUser && window.ThuysTalkFirebase.getCurrentUser()) || (userRes && userRes.user);
          if (!fbUser) {
            throw new Error("Không thể khởi tạo phiên đăng nhập.");
          }

          if (window.ThuysTalkFirebase.hasPendingGoogleLink && window.ThuysTalkFirebase.hasPendingGoogleLink()) {
            try {
              await window.ThuysTalkFirebase.linkPendingGoogleCredentialToCurrentUser();
              const linkedUser = await window.ThuysTalkFirebase.reloadCurrentUser() || fbUser;
              markTrustedGoogleBrowser(linkedUser.uid);
              showToast("Đã liên kết tài khoản Google thành công!");
              await handleGoogleLoginOutcome({ user: linkedUser, email: linkedUser.email || email, isNewUser: false, provider: "google" }, false);
              return;
            } catch (linkErr) {
              activeAuthStep = "";
              showLoginNotice("Không thể liên kết Google: " + (linkErr && linkErr.message ? linkErr.message : linkErr), true);
              return;
            }
          }

          if (!userRes || userRes.emailVerified === false || fbUser.emailVerified !== true) {
            enterEmailVerificationView(fbUser.email || email, false, false);
            return;
          }

          await handlePostPasswordAuth(fbUser, false);
        } catch (err) {
          activeAuthStep = "";
          noticeBox.style.display = "block";
          noticeBox.innerHTML = `<div style="background:#FEF2F2; border:1.5px solid #F87171; border-radius:8px; padding:12px; color:#991B1B; font-size:0.84rem;">Lỗi đăng nhập: ${escapeHtml(err && err.message ? err.message : "Email hoặc mật khẩu chưa chính xác.")}</div>`;
        } finally {
          btn.disabled = false;
          btn.textContent = "Đăng Nhập";
        }
      });

      // Verify Email pane: Resend button (60s cooldown) & Cancel button
      authDiv.querySelector("#authVerifyResendBtn").addEventListener("click", async () => {
        const resendBtn = authDiv.querySelector("#authVerifyResendBtn");
        const verifyNotice = authDiv.querySelector("#authVerifyNoticeBox");
        if (resendBtn.disabled) return;
        resendBtn.disabled = true;
        if (verifyNotice) verifyNotice.style.display = "none";
        try {
          if (window.ThuysTalkFirebase) {
            await window.ThuysTalkFirebase.resendVerificationEmail();
            startVerifyResendCooldown(60);
            showToast("Đã gửi lại email xác thực thành công!");
          }
        } catch (err) {
          resendBtn.disabled = false;
          if (verifyNotice) {
            verifyNotice.style.display = "block";
            verifyNotice.textContent = "Không thể gửi lại thư lúc này: " + (err && err.message ? err.message : err);
          }
        }
      });

      authDiv.querySelector("#authVerifyCancelBtn").addEventListener("click", async () => {
        stopEmailVerificationPolling();
        stopAuthResendCooldown();
        activeAuthStep = "";
        if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.logoutLearner) {
          await window.ThuysTalkFirebase.logoutLearner();
        }
        showAuthSubView("tabs");
        tabLog.click();
      });

      // 6-Digit Device Code form submit
      authDiv.querySelector("#authDeviceCodeForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const codeInp = authDiv.querySelector("#authDeviceCodeInp");
        const verifyBtn = authDiv.querySelector("#authDeviceVerifyBtn");
        const devNotice = authDiv.querySelector("#authDeviceNoticeBox");
        const code = codeInp.value.replace(/\D/g, "").slice(0, 6);
        if (code.length !== 6) {
          devNotice.style.display = "block";
          devNotice.innerHTML = `<div style="background:#FEF2F2; border:1px solid #F87171; padding:10px 12px; border-radius:8px; color:#991B1B; font-size:0.84rem;">Vui lòng nhập đủ 6 chữ số trong email xác nhận.</div>`;
          codeInp.focus();
          return;
        }
        const curUser = window.ThuysTalkFirebase && window.ThuysTalkFirebase.getCurrentUser ? window.ThuysTalkFirebase.getCurrentUser() : null;
        if (!curUser) {
          await abortDeviceChallengeWithError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", true);
          return;
        }

        verifyBtn.disabled = true;
        verifyBtn.textContent = "Đang xác nhận...";
        devNotice.style.display = "none";

        const deviceId = getOrCreateDeviceId();
        const res = await postDeviceApi("/api/device/verify", { deviceId, code });
        verifyBtn.disabled = false;
        verifyBtn.textContent = "Xác nhận";

        if (res.networkError || res.status === 0 || res.status >= 500) {
          await abortDeviceChallengeWithError(
            "Chưa gửi được mã xác nhận lúc này. Bạn có thể đăng nhập bằng Google hoặc thử lại sau.",
            true
          );
          return;
        }

        if (res.ok && res.data && res.data.ok && res.data.trust && res.data.issuedAt) {
          saveDeviceTrust(curUser.uid, res.data.trust, res.data.issuedAt);
          setSessionFlag(STORAGE_KEYS.PENDING_AUTH_CHALLENGE_UID, "");
          activeAuthStep = "";
          await completeAuthenticatedLearnerEntry(curUser, {
            source: "ThuysTalk Email Device Verify",
            toastMessage: "Xác nhận thiết bị thành công!"
          });
          return;
        }

        const errMsg = (res.data && res.data.error) || "Mã xác nhận không đúng hoặc đã hết hạn.";
        devNotice.style.display = "block";
        devNotice.innerHTML = `<div style="background:#FEF2F2; border:1px solid #F87171; padding:10px 12px; border-radius:8px; color:#991B1B; font-size:0.84rem;">${escapeHtml(errMsg)}</div>`;
      });

      authDiv.querySelector("#authDeviceResendBtn").addEventListener("click", async () => {
        const resendBtn = authDiv.querySelector("#authDeviceResendBtn");
        const devNotice = authDiv.querySelector("#authDeviceNoticeBox");
        if (resendBtn.disabled) return;
        resendBtn.disabled = true;
        resendBtn.textContent = "Đang gửi...";
        devNotice.style.display = "none";
        const deviceId = getOrCreateDeviceId();
        const res = await postDeviceApi("/api/device/send-code", { deviceId });
        if (res.networkError || res.status === 0 || res.status >= 500) {
          resendBtn.disabled = false;
          resendBtn.textContent = "Gửi lại mã";
          await abortDeviceChallengeWithError(
            "Chưa gửi được mã xác nhận lúc này. Bạn có thể đăng nhập bằng Google hoặc thử lại sau.",
            true
          );
          return;
        }
        if (res.ok && res.data && res.data.ok) {
          devNotice.style.display = "block";
          devNotice.innerHTML = `<div style="background:#F0FDF4; border:1px solid #34D399; padding:10px 12px; border-radius:8px; color:#065F46; font-size:0.84rem;">Đã gửi lại mã 6 số mới tới email của bạn.</div>`;
          startDeviceResendCooldown(60);
        } else {
          resendBtn.disabled = false;
          resendBtn.textContent = "Gửi lại mã";
          const errMsg = (res.data && res.data.error) || "Chưa thể gửi lại mã lúc này.";
          devNotice.style.display = "block";
          devNotice.innerHTML = `<div style="background:#FEF2F2; border:1px solid #F87171; padding:10px 12px; border-radius:8px; color:#991B1B; font-size:0.84rem;">${escapeHtml(errMsg)}</div>`;
        }
      });

      authDiv.querySelector("#authDeviceCancelBtn").addEventListener("click", async () => {
        await closeAndAbortAuthModal();
      });

      // Google First-Time Profile Completion & Consent form
      authDiv.querySelector("#authGoogleProfileForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = authDiv.querySelector("#authGoogleNameInp").value.trim();
        const phone = authDiv.querySelector("#authGooglePhoneInp").value.trim();
        const consentCheck = authDiv.querySelector("#authGoogleConsentCheck");
        const gNotice = authDiv.querySelector("#authGoogleProfileNoticeBox");
        if (!consentCheck || !consentCheck.checked) {
          gNotice.style.display = "block";
          gNotice.innerHTML = `<div style="background:#FEF2F2; border:1px solid #F87171; padding:10px 12px; border-radius:8px; color:#991B1B; font-size:0.84rem;">Vui lòng đánh dấu đồng ý Chính sách bảo mật để tiếp tục.</div>`;
          if (consentCheck) consentCheck.focus();
          return;
        }
        const curUser = window.ThuysTalkFirebase && window.ThuysTalkFirebase.getCurrentUser ? window.ThuysTalkFirebase.getCurrentUser() : null;
        if (!curUser) {
          await closeAndAbortAuthModal();
          return;
        }
        const finishBtn = authDiv.querySelector("#authGoogleFinishBtn");
        finishBtn.disabled = true;
        finishBtn.textContent = "Đang lưu hồ sơ...";
        gNotice.style.display = "none";
        try {
          const ctx = pendingConsentContext && pendingConsentContext.uid === curUser.uid ? pendingConsentContext : null;
          let hasExistingDoc = ctx ? !!ctx.hasExistingDoc : false;
          if (!ctx && window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.fetchLearnerDoc === "function") {
            const checkRes = await window.ThuysTalkFirebase.fetchLearnerDoc(curUser.uid);
            hasExistingDoc = !!(checkRes && !checkRes.error && checkRes.exists);
          }
          const providers = Array.isArray(curUser.providerData) ? curUser.providerData : [];
          const hasGoogleProvider = providers.some((p) => p && p.providerId === "google.com");
          const completionSource = (ctx && ctx.source) || (hasGoogleProvider ? "Google Sign-In" : "ThuysTalk Consent Completion");
          const toastMsg = (ctx && ctx.toastMessage) || "Hoàn tất hồ sơ thành công!";
          await window.ThuysTalkFirebase.saveVerifiedLearnerDoc({
            name,
            phone,
            isNew: !hasExistingDoc,
            recordConsent: true,
            consentVersion: 2,
            source: completionSource
          });
          removePendingRegProfile(curUser);
          setSessionFlag(STORAGE_KEYS.PENDING_GOOGLE_PROFILE_UID, "");
          setSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID, "");
          pendingConsentContext = null;
          if (hasGoogleProvider) {
            markTrustedGoogleBrowser(curUser.uid);
          } else {
            markRegVerifiedBrowser(curUser.uid);
          }
          activeAuthStep = "";
          await finalizeLearnerSession(curUser, { name, phone });
          showToast(toastMsg);
        } catch (err) {
          gNotice.style.display = "block";
          gNotice.innerHTML = `<div style="background:#FEF2F2; border:1px solid #F87171; padding:10px 12px; border-radius:8px; color:#991B1B; font-size:0.84rem;">Không thể lưu hồ sơ: ${escapeHtml(err && err.message ? err.message : err)}</div>`;
        } finally {
          finishBtn.disabled = false;
          finishBtn.textContent = "Hoàn tất & Tiếp tục";
        }
      });

      authDiv.querySelector("#authGoogleDeclineBtn").addEventListener("click", async () => {
        const declineBtn = authDiv.querySelector("#authGoogleDeclineBtn");
        declineBtn.disabled = true;
        declineBtn.textContent = "Đang hủy...";
        const curUser = window.ThuysTalkFirebase && window.ThuysTalkFirebase.getCurrentUser ? window.ThuysTalkFirebase.getCurrentUser() : null;
        const shouldDeleteAccount = !!(curUser && curUser.uid && getSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID) === curUser.uid);
        activeAuthStep = "";
        pendingAuthSuccessCallback = null;
        pendingConsentContext = null;
        setSessionFlag(STORAGE_KEYS.PENDING_GOOGLE_PROFILE_UID, "");
        setSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID, "");
        setSessionFlag(STORAGE_KEYS.PENDING_REDIRECT_REASON, "");
        setSessionFlag(STORAGE_KEYS.PENDING_ACTION, "");
        try {
          if (!isVerifiedAdminAccount(curUser)) {
            if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.deleteUnconsentedGoogleUser) {
              await window.ThuysTalkFirebase.deleteUnconsentedGoogleUser(shouldDeleteAccount);
            } else if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.logoutLearner) {
              await window.ThuysTalkFirebase.logoutLearner();
            }
          }
        } finally {
          declineBtn.disabled = false;
          declineBtn.textContent = "Không đồng ý";
          authDiv.classList.remove("open");
          clearLearnerClientState();
          showToast(
            shouldDeleteAccount
              ? "Đã hủy tạo tài khoản Google theo yêu cầu của bạn."
              : "Bạn chưa đồng ý Chính sách bảo mật nên đã đăng xuất."
          );
        }
      });

      // Password reset with neutral non-enumerating feedback
      authDiv.querySelector("#authForgotPassBtn").addEventListener("click", async () => {
        const email = authDiv.querySelector("#authLogEmail").value.trim();
        if (!email || !email.includes("@")) {
          showToast("Vui lòng nhập địa chỉ Email ở ô trên để nhận liên kết đặt lại mật khẩu.");
          authDiv.querySelector("#authLogEmail").focus();
          return;
        }

        const forgotBtn = authDiv.querySelector("#authForgotPassBtn");
        const noticeBox = authDiv.querySelector("#authLoginNoticeBox");
        forgotBtn.textContent = "Đang gửi yêu cầu...";
        forgotBtn.disabled = true;

        try {
          if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.sendPasswordReset === "function") {
            try {
              await window.ThuysTalkFirebase.sendPasswordReset(email);
            } catch (fbErr) {
              if (fbErr && fbErr.code !== "auth/user-not-found") {
                console.warn("Password reset request warning:", fbErr.code || fbErr);
              }
            }
          }

          noticeBox.style.display = "block";
          noticeBox.innerHTML = `
            <div style="background:#F0FDF4; border:1.5px solid #059669; border-radius:8px; padding:12px; margin-bottom:8px;">
              <strong style="color:#065F46; font-size:0.9rem;">Yêu cầu đặt lại mật khẩu đã được ghi nhận</strong><br />
              <span style="color:#047857; font-size:0.84rem; line-height:1.5; display:block; margin-top:4px;">
                Nếu địa chỉ <strong>${escapeHtml(email)}</strong> đã đăng ký trên hệ thống ThuysTalk, một liên kết đặt lại mật khẩu sẽ được gửi tới hộp thư của bạn trong vài phút (vui lòng kiểm tra cả mục Thư rác / Spam).
              </span>
            </div>
          `;
          showToast("Yêu cầu đặt lại mật khẩu đã được ghi nhận.");
        } finally {
          forgotBtn.textContent = "Quên mật khẩu?";
          forgotBtn.disabled = false;
        }
      });
    }

    // 3. User Profile & Cloud Progress Modal
    if (!document.getElementById("userProfileModal")) {
      const profDiv = document.createElement("div");
      profDiv.className = "modal-backdrop";
      profDiv.id = "userProfileModal";
      profDiv.setAttribute("role", "dialog");
      profDiv.setAttribute("aria-modal", "true");
      profDiv.innerHTML = `
        <div class="modal-card" style="max-width:580px; background:#FFFFFF !important; color:#0F172A !important; border-radius:18px; box-shadow:0 30px 70px rgba(0,0,0,0.45); border:1.5px solid #E2E8F0; overflow:hidden;">
          <div class="modal-head" style="padding:18px 24px; background:#FFFFFF !important; border-bottom:1.5px solid #E2E8F0; display:flex; align-items:center; justify-content:space-between;">
            <h3 style="color:#064E3B !important; font-size:1.05rem; font-weight:800; margin:0;">Hồ Sơ Cá Nhân &amp; Tiến Độ Mini Test</h3>
            <button class="modal-close" data-close-modal="userProfileModal" aria-label="Đóng" style="background:#F1F5F9 !important; color:#475569 !important; border:1px solid #CBD5E1; width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:1.25rem; cursor:pointer;">&times;</button>
          </div>
          <div class="modal-body" style="padding:22px 24px; background:#FFFFFF !important; color:#0F172A !important;">
            <div class="auth-tabs-nav profile-tabs-3" style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; background:#F1F5F9; border-radius:10px; padding:4px; margin-bottom:20px;">
              <button type="button" class="auth-tab-btn active" id="profileTabInfoBtn" style="padding:9px 12px; font-size:0.82rem;">Thông Tin Cá Nhân</button>
              <button type="button" class="auth-tab-btn" id="profileTabPassBtn" style="padding:9px 12px; font-size:0.82rem;">Đổi Mật Khẩu</button>
              <button type="button" class="auth-tab-btn" id="profileTabProgressBtn" style="padding:9px 12px; font-size:0.82rem;">Tiến Độ Mini Test &amp; Tài Liệu</button>
            </div>

            <!-- Pane 1: Thông tin cá nhân -->
            <div id="profilePaneInfo">
              <form id="profileInfoForm">
                <div class="form-group" style="margin-bottom:12px;">
                  <label style="font-size:0.82rem; font-weight:700; color:var(--ink-700);">Email tài khoản</label>
                  <input type="email" id="profileEmailInp" class="form-control" readonly style="background:#F1F5F9; color:var(--ink-700); cursor:not-allowed;" />
                </div>
                <div class="form-row-2">
                  <div class="form-group">
                    <label style="font-size:0.82rem; font-weight:700; color:var(--ink-700);">Họ và tên của bạn *</label>
                    <input type="text" id="profileNameInp" class="form-control" required placeholder="VD: Nguyễn Thị Lan" />
                  </div>
                  <div class="form-group">
                    <label style="font-size:0.82rem; font-weight:700; color:var(--ink-700);">Số điện thoại / Zalo</label>
                    <input type="tel" id="profilePhoneInp" class="form-control" placeholder="VD: 0912 345 678" />
                  </div>
                </div>
                <div class="form-group" style="margin-bottom:14px;">
                  <label style="font-size:0.82rem; font-weight:700; color:var(--ink-700);">Đơn vị công tác / Doanh nghiệp</label>
                  <input type="text" id="profileCompanyInp" class="form-control" placeholder="VD: Công ty TNHH Logistics ABC" />
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:16px;">
                  <span id="profileUpdateStatus" style="font-size:0.8rem; color:var(--jade-700); font-weight:700;"></span>
                  <div style="display:flex; gap:10px;">
                    <button type="button" class="btn btn-outline btn-sm" data-close-modal="userProfileModal">Đóng</button>
                    <button type="submit" class="btn btn-primary btn-sm" id="profileSaveInfoBtn">Cập Nhật Thông Tin</button>
                  </div>
                </div>
              </form>
            </div>

            <!-- Pane 2: Đổi mật khẩu -->
            <div id="profilePanePass" style="display:none;">
              <div class="auth-notice-box" style="margin-bottom:14px;">
                Mật khẩu mới cần tối thiểu 6 ký tự để bảo vệ tài khoản và dữ liệu cá nhân.
              </div>
              <form id="profileChangePassForm">
                <div class="form-group">
                  <label style="font-size:0.82rem; font-weight:700; color:var(--ink-700);">Mật khẩu mới (tối thiểu 6 ký tự) *</label>
                  <input type="password" id="profileNewPassInp" class="form-control" required minlength="6" placeholder="Nhập mật khẩu mới" />
                </div>
                <div class="form-group">
                  <label style="font-size:0.82rem; font-weight:700; color:var(--ink-700);">Xác nhận lại mật khẩu mới *</label>
                  <input type="password" id="profileConfirmPassInp" class="form-control" required minlength="6" placeholder="Nhập lại mật khẩu mới" />
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:18px;">
                  <button type="button" id="profileSendResetEmailBtn" style="border:none; background:transparent; font-size:0.8rem; color:var(--jade-700); font-weight:700; text-decoration:underline; cursor:pointer; padding:0;">
                    Gửi link đổi mật khẩu qua Email
                  </button>
                  <div style="display:flex; gap:10px;">
                    <button type="button" class="btn btn-outline btn-sm" data-close-modal="userProfileModal">Đóng</button>
                    <button type="submit" class="btn btn-primary btn-sm" id="profileSavePassBtn">Đổi Mật Khẩu</button>
                  </div>
                </div>
              </form>
            </div>

            <!-- Pane 3: Tiến trình học tập -->
            <div id="profilePaneProgress" style="display:none;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                <div>
                  <strong style="color:var(--jade-900); font-size:0.92rem;">Tiến Độ Mini Test &amp; Tài Liệu Đã Lưu</strong>
                  <p style="font-size:0.8rem; color:var(--ink-600); margin:2px 0 0;">Dữ liệu tự động đồng bộ đám mây an toàn.</p>
                </div>
                <button type="button" class="btn btn-outline btn-xs" id="profileSyncCloudProgressBtn" style="font-size:0.75rem;">
                  Đồng bộ Cloud ngay
                </button>
              </div>
              <div id="profileCoursesProgressList" style="display:flex; flex-direction:column; gap:12px; max-height:280px; overflow-y:auto; padding-right:4px;">
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(profDiv);

      profDiv.querySelectorAll("[data-close-modal]").forEach((b) => {
        b.addEventListener("click", () => profDiv.classList.remove("open"));
      });
      profDiv.addEventListener("click", (e) => {
        if (e.target === profDiv) profDiv.classList.remove("open");
      });

      // Tab switching
      const tabInfo = profDiv.querySelector("#profileTabInfoBtn");
      const tabPass = profDiv.querySelector("#profileTabPassBtn");
      const tabProg = profDiv.querySelector("#profileTabProgressBtn");
      const paneInfo = profDiv.querySelector("#profilePaneInfo");
      const panePass = profDiv.querySelector("#profilePanePass");
      const paneProg = profDiv.querySelector("#profilePaneProgress");

      tabInfo.addEventListener("click", () => {
        tabInfo.classList.add("active");
        tabPass.classList.remove("active");
        tabProg.classList.remove("active");
        paneInfo.style.display = "block";
        panePass.style.display = "none";
        paneProg.style.display = "none";
      });

      tabPass.addEventListener("click", () => {
        tabPass.classList.add("active");
        tabInfo.classList.remove("active");
        tabProg.classList.remove("active");
        panePass.style.display = "block";
        paneInfo.style.display = "none";
        paneProg.style.display = "none";
      });

      tabProg.addEventListener("click", () => {
        tabProg.classList.add("active");
        tabInfo.classList.remove("active");
        tabPass.classList.remove("active");
        paneProg.style.display = "block";
        paneInfo.style.display = "none";
        panePass.style.display = "none";
        renderUserProfileProgress(profDiv);
      });

      // Form 1: Save Info
      profDiv.querySelector("#profileInfoForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const name = profDiv.querySelector("#profileNameInp").value.trim();
        const phone = profDiv.querySelector("#profilePhoneInp").value.trim();
        const company = profDiv.querySelector("#profileCompanyInp").value.trim();
        const email = state.learnerEmail;

        if (!name) {
          showToast("Vui lòng điền Họ và tên của bạn.");
          return;
        }

        state.learnerName = name;
        state.learnerPhone = phone;
        localStorage.setItem(STORAGE_KEYS.LEARNER_NAME, name);
        if (phone) localStorage.setItem(STORAGE_KEYS.LEARNER_PHONE, phone);
        else localStorage.removeItem(STORAGE_KEYS.LEARNER_PHONE);
        if (company) localStorage.setItem("thuystalk_learner_company", company);

        const saveBtn = profDiv.querySelector("#profileSaveInfoBtn");
        saveBtn.disabled = true;
        saveBtn.textContent = "Đang lưu...";

        try {
          if (window.ThuysTalkFirebase) {
            await window.ThuysTalkFirebase.updateLearnerProfile({ name, phone, company, email });
          }
          showToast("Đã cập nhật thông tin cá nhân thành công!");
          updateHeaderLearnerStatus();
          updateConsultFormStatus();
          renderElearningSection(window.THUYSTALK_I18N[state.lang]);
        } catch (err) {
          showToast("Lỗi lưu thông tin: " + (err.message || err));
        } finally {
          saveBtn.disabled = false;
          saveBtn.textContent = "Cập Nhật Thông Tin";
        }
      });

      // Form 2: Change Password
      profDiv.querySelector("#profileChangePassForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const newPass = profDiv.querySelector("#profileNewPassInp").value;
        const confirmPass = profDiv.querySelector("#profileConfirmPassInp").value;

        if (newPass.length < 6) {
          showToast("Mật khẩu mới phải có tối thiểu 6 ký tự.");
          return;
        }
        if (newPass !== confirmPass) {
          showToast("Mật khẩu xác nhận không khớp.");
          return;
        }

        const passBtn = profDiv.querySelector("#profileSavePassBtn");
        passBtn.disabled = true;
        passBtn.textContent = "Đang đổi mật khẩu...";

        try {
          if (window.ThuysTalkFirebase) {
            await window.ThuysTalkFirebase.changeLearnerPassword(newPass, state.learnerEmail);
            showToast("Đổi mật khẩu thành công!");
            profDiv.querySelector("#profileNewPassInp").value = "";
            profDiv.querySelector("#profileConfirmPassInp").value = "";
          } else {
            showToast("Đã lưu mật khẩu.");
          }
        } catch (err) {
          alert("Lỗi đổi mật khẩu: " + (err.message || err));
        } finally {
          passBtn.disabled = false;
          passBtn.textContent = "Đổi Mật Khẩu";
        }
      });

      // Reset email button
      profDiv.querySelector("#profileSendResetEmailBtn").addEventListener("click", async () => {
        if (!state.learnerEmail) return;
        try {
          if (window.ThuysTalkFirebase) {
            await window.ThuysTalkFirebase.sendPasswordReset(state.learnerEmail);
            showToast(`Đã gửi email đặt lại mật khẩu tới: ${state.learnerEmail}`);
          }
        } catch (e) {
          alert("Lỗi gửi link: " + e.message);
        }
      });

      // Sync cloud progress button
      profDiv.querySelector("#profileSyncCloudProgressBtn").addEventListener("click", async () => {
        if (!state.learnerEmail) return;
        if (window.ThuysTalkFirebase) {
          const ok = await window.ThuysTalkFirebase.saveLearnerProgress(state.learnerEmail, state.completedLessons);
          if (ok) {
            showToast("Đã đồng bộ tiến trình thành công!");
          } else {
            showToast("Đã lưu tiến trình cục bộ.");
          }
        }
      });
    }

    // 4. Privacy Policy Modal (Nghị định 13/2023/NĐ-CP)
    if (!document.getElementById("privacyPolicyModal")) {
      const privDiv = document.createElement("div");
      privDiv.className = "modal-backdrop";
      privDiv.id = "privacyPolicyModal";
      privDiv.setAttribute("role", "dialog");
      privDiv.setAttribute("aria-modal", "true");
      privDiv.innerHTML = `
        <div class="modal-card" style="max-width:680px; max-height:90vh; background:#FFFFFF !important; color:#0F172A !important; border-radius:18px; box-shadow:0 30px 70px rgba(0,0,0,0.45); border:1.5px solid #E2E8F0; overflow:hidden; display:flex; flex-direction:column;">
          <div class="modal-head" style="padding:18px 24px; background:#FFFFFF !important; border-bottom:1.5px solid #E2E8F0; display:flex; align-items:center; justify-content:space-between;">
            <h3 style="color:#064E3B !important; font-size:1.05rem; font-weight:800; margin:0;">Chính Sách Bảo Mật &amp; Quyền Riêng Tư (Nghị định 13/2023/NĐ-CP)</h3>
            <button class="modal-close" data-close-modal="privacyPolicyModal" aria-label="Đóng" style="background:#F1F5F9 !important; color:#475569 !important; border:1px solid #CBD5E1; width:32px; height:32px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:1.25rem; cursor:pointer;">&times;</button>
          </div>
          <div class="modal-body" style="padding:22px 24px; overflow-y:auto; font-size:0.88rem; line-height:1.65; color:#1E293B !important; background:#FFFFFF !important;">
            <div style="background:#F0FDF4; border:1.5px solid #86EFAC; border-radius:10px; padding:14px 18px; margin-bottom:18px;">
              <strong style="color:#064E3B;">Cam kết của ThuysTalk:</strong> Hệ thống tôn trọng và bảo vệ tuyệt đối dữ liệu cá nhân của người dùng và doanh nghiệp theo đúng quy định tại <strong>Nghị định số 13/2023/NĐ-CP</strong> của Chính phủ về bảo vệ dữ liệu cá nhân.
            </div>

            <h4 style="color:#064E3B; margin:16px 0 6px; font-size:0.95rem; font-weight:800;">1. Mục Đích Thu Thập Dữ Liệu</h4>
            <p style="margin:0 0 10px; color:#334155;">Chúng tôi chỉ thu thập thông tin cần thiết phục vụ trực tiếp cho các mục đích:</p>
            <ul style="margin:0 0 14px 20px; padding:0; color:#334155;">
              <li>Lưu trữ tiến trình đọc tài liệu chuyên đề, kết quả Mini-test chuyên môn.</li>
              <li>Cung cấp và gửi tài liệu, checklist nghiệp vụ, biểu mẫu hải quan qua email theo yêu cầu.</li>
              <li>Phản hồi và tư vấn chuyên sâu 1-1 về thủ tục hải quan, chính sách XNK, quản trị rủi ro.</li>
              <li>Kiểm tra bộ chứng từ bằng AI theo yêu cầu của bạn.</li>
            </ul>

            <h4 style="color:#064E3B; margin:16px 0 6px; font-size:0.95rem; font-weight:800;">2. Phạm Vi Dữ Liệu Thu Thập</h4>
            <ul style="margin:0 0 14px 20px; padding:0; color:#334155;">
              <li>Thông tin cơ bản: Họ và tên, địa chỉ email, số điện thoại / Zalo.</li>
              <li>Thông tin công việc (tự nguyện): Đơn vị công tác, chức vụ, câu hỏi / tình huống tư vấn.</li>
              <li>Thông tin tiến độ: Lịch sử làm Mini Test và lượt tải tài liệu chuyên đề.</li>
              <li>Chứng từ bạn tải lên (khi dùng tính năng kiểm tra bộ chứng từ lúc đã đăng nhập).</li>
            </ul>

            <h4 style="color:#064E3B; margin:16px 0 6px; font-size:0.95rem; font-weight:800;">3. Tiêu Chuẩn Bảo Mật &amp; Cam Kết Không Chia Sẻ</h4>
            <p style="margin:0 0 12px; color:#334155;">
              Dữ liệu được lưu trữ an toàn trên hạ tầng đám mây đạt tiêu chuẩn an ninh quốc tế (ISO/IEC 27001, SOC 1/2/3). Mã hóa đường truyền SSL/TLS 256-bit. ThuysTalk <strong>tuyệt đối không chia sẻ, mua bán hoặc chuyển giao</strong> thông tin của bạn cho bất kỳ bên thứ ba nào vì mục đích quảng cáo thương mại.
            </p>

            <h4 style="color:#064E3B; margin:16px 0 6px; font-size:0.95rem; font-weight:800;">4. Quyền Của Bạn Đối Với Dữ Liệu Cá Nhân</h4>
            <ul style="margin:0 0 14px 20px; padding:0; color:#334155;">
              <li><strong>Quyền xem &amp; chỉnh sửa:</strong> Bạn có toàn quyền xem và sửa đổi thông tin cá nhân bất kỳ lúc nào tại mục <em>Hồ sơ cá nhân</em>.</li>
              <li><strong>Quyền yêu cầu xóa:</strong> Bạn có quyền yêu cầu xóa vĩnh viễn toàn bộ tài khoản và dữ liệu đã lưu bằng cách gửi email hoặc nhắn tin Hotline / Zalo.</li>
              <li><strong>Quyền rút lại sự đồng ý:</strong> Bạn có quyền hủy nhận email tài liệu bất cứ lúc nào.</li>
            </ul>

            <h4 style="color:#064E3B; margin:16px 0 6px; font-size:0.95rem; font-weight:800;">5. Đầu Mối Tiếp Nhận &amp; Phụ Trách Bảo Vệ Dữ Liệu (DPO)</h4>
            <div style="background:#F8FAFC; border:1px solid #CBD5E1; border-radius:10px; padding:14px 18px; color:#1E293B; line-height:1.6;">
              <div><strong>Người đại diện phụ trách:</strong> Nguyễn Thị Ngọc Thúy (Founder ThuysTalk · Giám đốc Eureka Logistics)</div>
              <div><strong>Email liên hệ:</strong> <a href="mailto:thuystalk.official@gmail.com" style="color:#047857; font-weight:700;">thuystalk.official@gmail.com</a></div>
              <div><strong>Hotline / Zalo hỗ trợ:</strong> <a href="https://zalo.me/84767648862" target="_blank" style="color:#047857; font-weight:700;">0767.648.862</a></div>
            </div>

            <h4 style="color:#064E3B; margin:16px 0 6px; font-size:0.95rem; font-weight:800;">6. Kiểm tra bộ chứng từ bằng AI (khi bạn đã đăng nhập)</h4>
            <ul style="margin:0 0 14px 20px; padding:0; color:#334155;">
              <li>Chứng từ bạn gửi ở mục "Kiểm tra chứng từ" trong khung AI hỏi đáp (có thể có tên, địa chỉ, chữ ký và số liệu kinh doanh) được gửi lên Google NotebookLM, trong tài khoản Google của Thúy, để AI đọc và nhận xét. Máy chủ của Google có thể đặt ở nước ngoài.</li>
              <li>Tệp được giữ tối đa 7 ngày rồi tự xóa; câu hỏi và nhận xét của AI về chứng từ của bạn cũng được xóa trong thời hạn này. Lịch sử trao đổi chỉ hiện đến khi bạn tải lại trang. Bạn có thể yêu cầu xóa sớm qua email hoặc Zalo ở mục 5.</li>
              <li>Chỉ tải lên chứng từ bạn có quyền chia sẻ.</li>
              <li>Khi chưa đăng nhập, tệp chỉ được máy chủ của Thúy đọc trong bộ nhớ và không gửi lên AI.</li>
            </ul>
          </div>
          <div style="padding:14px 24px; border-top:1px solid #E2E8F0; background:#FFFFFF !important; display:flex; justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" data-close-modal="privacyPolicyModal">Đã hiểu &amp; Đóng</button>
          </div>
        </div>
      `;
      document.body.appendChild(privDiv);

      privDiv.querySelectorAll("[data-close-modal]").forEach((b) => {
        b.addEventListener("click", () => privDiv.classList.remove("open"));
      });
      privDiv.addEventListener("click", (e) => {
        if (e.target === privDiv) privDiv.classList.remove("open");
      });
    }
  }

  function renderUserProfileProgress(modalDiv) {
    const container = modalDiv.querySelector("#profileCoursesProgressList");
    if (!container) return;
    if (!state.courses || state.courses.length === 0) {
      container.innerHTML = `<p style="font-size:0.85rem; color:var(--ink-500); text-align:center;">Chưa có dữ liệu tài liệu & chuyên đề.</p>`;
      return;
    }
    container.innerHTML = state.courses.map((course) => {
      const total = (course.lessons && course.lessons.length) || 1;
      let done = 0;
      if (course.lessons) {
        course.lessons.forEach((l) => {
          if (state.completedLessons[l.id]) done++;
        });
      }
      const percent = Math.round((done / total) * 100);
      const nextIdx = getNextUnfinishedLessonIndex(course);
      const nextLesson = course.lessons && course.lessons[nextIdx];
      const nextLessonTitle = nextLesson
        ? (typeof nextLesson.title === "object" ? nextLesson.title[state.lang] || nextLesson.title.vi : nextLesson.title)
        : "";
      const actionLabel = percent === 100 ? "Xem lại ->" : "Tiếp tục làm ->";

      return `
        <button type="button" class="profile-progress-card" data-progress-course-id="${escapeHtml(course.id)}" data-progress-lesson-idx="${nextIdx}" title="Nhấn để mở trực tiếp tài liệu &amp; Mini Test">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; margin-bottom:6px;">
            <strong style="font-size:0.88rem; color:var(--jade-950); line-height:1.35;">${escapeHtml(course.title && (course.title.vi || course.title))}</strong>
            <span style="font-size:0.78rem; font-weight:800; color:${percent === 100 ? '#059669' : 'var(--orange-600)'}; white-space:nowrap;">${done}/${total} tài liệu (${percent}%)</span>
          </div>
          <div style="width:100%; height:8px; background:#E2E8F0; border-radius:4px; overflow:hidden; margin-bottom:8px;">
            <div style="width:${percent}%; height:100%; background:${percent === 100 ? '#059669' : 'var(--orange-500)'}; transition:width 0.3s ease;"></div>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:0.76rem;">
            <span style="color:var(--ink-600); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
              ${percent === 100 ? "Đã hoàn thành toàn bộ chuyên đề" : `Đang dở: Bài ${nextIdx + 1}${nextLessonTitle ? " · " + escapeHtml(nextLessonTitle) : ""}`}
            </span>
            <span style="font-weight:800; color:${percent === 100 ? '#047857' : 'var(--orange-600)'}; white-space:nowrap;">${actionLabel}</span>
          </div>
        </button>
      `;
    }).join("");

    container.querySelectorAll("[data-progress-course-id]").forEach((cardBtn) => {
      cardBtn.addEventListener("click", () => {
        const courseId = cardBtn.dataset.progressCourseId;
        const lessonIdx = parseInt(cardBtn.dataset.progressLessonIdx || "0", 10);
        if (modalDiv) modalDiv.classList.remove("open");
        openCourseClassroom(courseId, lessonIdx);
      });
    });
  }

  function openUserProfileModal(activeTab = "info") {
    ensureGlobalModals();
    const div = document.getElementById("userProfileModal");
    if (!div) return;

    const emailInp = div.querySelector("#profileEmailInp");
    const nameInp = div.querySelector("#profileNameInp");
    const phoneInp = div.querySelector("#profilePhoneInp");
    const companyInp = div.querySelector("#profileCompanyInp");

    if (emailInp) emailInp.value = state.learnerEmail || "";
    if (nameInp) nameInp.value = state.learnerName || localStorage.getItem(STORAGE_KEYS.LEARNER_NAME) || "";
    if (phoneInp) phoneInp.value = state.learnerPhone || localStorage.getItem(STORAGE_KEYS.LEARNER_PHONE) || "";
    if (companyInp) companyInp.value = localStorage.getItem("thuystalk_learner_company") || "";

    renderUserProfileProgress(div);

    if (activeTab === "pass") {
      div.querySelector("#profileTabPassBtn").click();
    } else if (activeTab === "progress") {
      div.querySelector("#profileTabProgressBtn").click();
    } else {
      div.querySelector("#profileTabInfoBtn").click();
    }

    div.classList.add("open");
  }

  function openPrivacyPolicyModal() {
    ensureGlobalModals();
    const div = document.getElementById("privacyPolicyModal");
    if (div) div.classList.add("open");
  }

  let pendingAuthSuccessCallback = null;
  let activeAuthStep = "";
  let pendingConsentContext = null;
  let isHandlingRedirectInit = false;
  let verifyPollIntervalId = null;
  let verifyPollFocusHandler = null;
  let authResendTimerId = null;

  function clearLearnerClientState() {
    state.learnerUid = "";
    state.learnerEmail = "";
    state.learnerName = "";
    state.learnerPhone = "";
    state.adminMode = false;
    localStorage.removeItem(STORAGE_KEYS.LEARNER_EMAIL);
    localStorage.removeItem(STORAGE_KEYS.LEARNER_NAME);
    localStorage.removeItem(STORAGE_KEYS.LEARNER_PHONE);
    updateHeaderLearnerStatus();
    updateConsultFormStatus();
    syncAdminPhotoControls();
    renderAll();
  }

  function stopEmailVerificationPolling() {
    if (verifyPollIntervalId) {
      clearInterval(verifyPollIntervalId);
      verifyPollIntervalId = null;
    }
    if (verifyPollFocusHandler) {
      window.removeEventListener("focus", verifyPollFocusHandler);
      document.removeEventListener("visibilitychange", verifyPollFocusHandler);
      verifyPollFocusHandler = null;
    }
  }

  function stopAuthResendCooldown() {
    if (authResendTimerId) {
      clearInterval(authResendTimerId);
      authResendTimerId = null;
    }
  }

  function startCooldownOnButton(btnId, baseLabel, seconds) {
    stopAuthResendCooldown();
    const btn = document.getElementById(btnId);
    if (!btn) return;
    let remaining = seconds;
    btn.disabled = true;
    btn.textContent = `${baseLabel} (${remaining}s)`;
    authResendTimerId = setInterval(() => {
      remaining -= 1;
      const liveBtn = document.getElementById(btnId);
      if (!liveBtn || remaining <= 0) {
        stopAuthResendCooldown();
        if (liveBtn) {
          liveBtn.disabled = false;
          liveBtn.textContent = baseLabel;
        }
        return;
      }
      liveBtn.textContent = `${baseLabel} (${remaining}s)`;
    }, 1000);
  }

  function startVerifyResendCooldown(seconds) {
    startCooldownOnButton("authVerifyResendBtn", "Gửi lại thư", seconds);
  }

  function startDeviceResendCooldown(seconds) {
    startCooldownOnButton("authDeviceResendBtn", "Gửi lại mã", seconds);
  }

  function showAuthSubView(viewName) {
    const authDiv = document.getElementById("learnerAuthModal");
    if (!authDiv) return;
    const views = {
      tabs: authDiv.querySelector("#authTabsWrapper"),
      verify_email: authDiv.querySelector("#authVerifyEmailPane"),
      device_code: authDiv.querySelector("#authDeviceCodePane"),
      google_profile: authDiv.querySelector("#authGoogleProfilePane")
    };
    Object.keys(views).forEach((k) => {
      if (views[k]) views[k].style.display = k === viewName ? "block" : "none";
    });
  }

  function showLoginNotice(message, isError = false) {
    const authDiv = document.getElementById("learnerAuthModal");
    if (!authDiv) return;
    showAuthSubView("tabs");
    const tabLog = authDiv.querySelector("#authTabLoginBtn");
    if (tabLog) tabLog.click();
    const noticeBox = authDiv.querySelector("#authLoginNoticeBox");
    if (!noticeBox) return;
    if (!message) {
      noticeBox.style.display = "none";
      noticeBox.textContent = "";
      return;
    }
    noticeBox.style.display = "block";
    if (isError) {
      noticeBox.innerHTML = `<div style="background:#FEF2F2; border:1.5px solid #F87171; border-radius:8px; padding:12px; color:#991B1B; font-size:0.84rem; line-height:1.5;">${escapeHtml(message)}</div>`;
    } else {
      noticeBox.textContent = message;
    }
  }

  async function abortDeviceChallengeWithError(message, shouldSignOut) {
    activeAuthStep = "";
    setSessionFlag(STORAGE_KEYS.PENDING_AUTH_CHALLENGE_UID, "");
    const curUser =
      window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getCurrentUser === "function"
        ? window.ThuysTalkFirebase.getCurrentUser()
        : null;
    if (
      shouldSignOut &&
      !isVerifiedAdminAccount(curUser) &&
      window.ThuysTalkFirebase &&
      typeof window.ThuysTalkFirebase.logoutLearner === "function"
    ) {
      try {
        await window.ThuysTalkFirebase.logoutLearner();
      } catch (e) {}
    }
    clearLearnerClientState();
    ensureGlobalModals();
    const authDiv = document.getElementById("learnerAuthModal");
    if (authDiv) authDiv.classList.add("open");
    showLoginNotice(message, true);
  }

  function startEmailVerificationPolling(isFromRegistration) {
    stopEmailVerificationPolling();
    const startedAt = Date.now();
    const MAX_WAIT_MS = 10 * 60 * 1000;
    let isChecking = false;

    const checkOnce = async () => {
      if (activeAuthStep !== "verify_email" || isChecking) return;
      if (Date.now() - startedAt >= MAX_WAIT_MS) {
        stopEmailVerificationPolling();
        const stEl = document.getElementById("authVerifyStatusText");
        if (stEl) {
          stEl.style.color = "#B45309";
          stEl.textContent = "Đã hết 10 phút tự động kiểm tra. Sau khi bấm link trong email, bạn có thể bấm Gửi lại thư hoặc đăng nhập lại.";
        }
        return;
      }
      if (!window.ThuysTalkFirebase || typeof window.ThuysTalkFirebase.reloadCurrentUser !== "function") return;
      isChecking = true;
      try {
        const freshUser = await window.ThuysTalkFirebase.reloadCurrentUser();
        if (!freshUser) {
          stopEmailVerificationPolling();
          return;
        }
        if (freshUser.emailVerified === true) {
          stopEmailVerificationPolling();
          stopAuthResendCooldown();
          await handlePostPasswordAuth(freshUser, isFromRegistration);
        }
      } catch (e) {
      } finally {
        isChecking = false;
      }
    };

    verifyPollFocusHandler = () => {
      if (document.visibilityState === "hidden") return;
      checkOnce();
    };
    window.addEventListener("focus", verifyPollFocusHandler);
    document.addEventListener("visibilitychange", verifyPollFocusHandler);
    verifyPollIntervalId = setInterval(checkOnce, 5000);
  }

  function enterEmailVerificationView(email, isFromRegistration, startResendCooldownNow) {
    ensureGlobalModals();
    const authDiv = document.getElementById("learnerAuthModal");
    if (!authDiv) return;
    activeAuthStep = "verify_email";
    authDiv.classList.add("open");
    showAuthSubView("verify_email");
    const descEl = authDiv.querySelector("#authVerifyEmailDesc");
    if (descEl) {
      descEl.innerHTML = `Một liên kết xác thực đã được gửi tới <strong>${escapeHtml(email)}</strong>. Vui lòng kiểm tra hộp thư đến (hoặc mục Spam) và bấm vào đường link trong email.`;
    }
    const statusEl = authDiv.querySelector("#authVerifyStatusText");
    if (statusEl) {
      statusEl.style.color = "#047857";
      statusEl.textContent = "Đang chờ xác thực... Tab này tự động kiểm tra mỗi 5 giây và sẽ đi tiếp ngay khi bạn bấm link.";
    }
    const noticeEl = authDiv.querySelector("#authVerifyNoticeBox");
    if (noticeEl) noticeEl.style.display = "none";

    const resendBtn = authDiv.querySelector("#authVerifyResendBtn");
    if (startResendCooldownNow) {
      startVerifyResendCooldown(60);
    } else if (resendBtn) {
      stopAuthResendCooldown();
      resendBtn.disabled = false;
      resendBtn.textContent = "Gửi lại thư";
    }
    startEmailVerificationPolling(isFromRegistration);
  }

  function openConsentCompletionPane(user, docData, options = {}) {
    const hasExistingDoc = !!options.hasExistingDoc;
    const isNewGoogleAccount = !!options.isNewGoogleAccount;
    const source = options.source || "Google Sign-In";
    const completionToast = options.completionToast || "Hoàn tất hồ sơ thành công!";
    const pendingReg = options.pendingReg || null;
    setSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID, isNewGoogleAccount ? user.uid : "");
    setSessionFlag(STORAGE_KEYS.PENDING_GOOGLE_PROFILE_UID, user.uid);
    activeAuthStep = "google_profile";
    pendingConsentContext = {
      uid: user.uid,
      hasExistingDoc,
      source,
      toastMessage: completionToast
    };
    ensureGlobalModals();
    const authDiv = document.getElementById("learnerAuthModal");
    if (authDiv) {
      authDiv.classList.add("open");
      showAuthSubView("google_profile");
      const nameInp = authDiv.querySelector("#authGoogleNameInp");
      const phoneInp = authDiv.querySelector("#authGooglePhoneInp");
      const consentChk = authDiv.querySelector("#authGoogleConsentCheck");
      const gNotice = authDiv.querySelector("#authGoogleProfileNoticeBox");
      if (nameInp) {
        nameInp.value =
          (docData && docData.name) ||
          (pendingReg && pendingReg.name) ||
          user.displayName ||
          (user.email ? user.email.split("@")[0] : "");
      }
      if (phoneInp) {
        phoneInp.value =
          (docData && typeof docData.phone === "string" && docData.phone) ||
          (pendingReg && pendingReg.phone) ||
          "";
      }
      if (consentChk) consentChk.checked = false;
      if (gNotice) gNotice.style.display = "none";
    }
  }

  function isVerifiedAdminAccount(user) {
    return !!(
      user &&
      user.emailVerified === true &&
      user.email &&
      window.ThuysTalkFirebase &&
      typeof window.ThuysTalkFirebase.isAdminUser === "function" &&
      window.ThuysTalkFirebase.isAdminUser(user)
    );
  }

  async function completeAuthenticatedLearnerEntry(user, options = {}) {
    if (!user || user.emailVerified !== true || !user.email) return;
    if (isVerifiedAdminAccount(user)) {
      if (getPendingRegProfile(user)) removePendingRegProfile(user);
      setSessionFlag(STORAGE_KEYS.PENDING_GOOGLE_PROFILE_UID, "");
      setSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID, "");
      pendingConsentContext = null;
      markTrustedGoogleBrowser(user.uid);
      activeAuthStep = "";
      await finalizeLearnerSession(user, null);
      if (options.toastMessage) showToast(options.toastMessage);
      return;
    }
    const source = options.source || "ThuysTalk Login";
    const fromSessionRestore = !!options.fromSessionRestore;
    const docRes =
      window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.fetchLearnerDoc === "function"
        ? await window.ThuysTalkFirebase.fetchLearnerDoc(user.uid)
        : { error: false, exists: false, data: null };

    if (docRes.error) {
      activeAuthStep = "";
      pendingConsentContext = null;
      if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.logoutLearner === "function") {
        await window.ThuysTalkFirebase.logoutLearner();
      }
      clearLearnerClientState();
      if (options.onDocFetchErrorNotice) {
        ensureGlobalModals();
        const authDiv = document.getElementById("learnerAuthModal");
        if (authDiv) {
          authDiv.classList.add("open");
          showLoginNotice("Không thể tải hồ sơ người dùng lúc này. Vui lòng thử lại sau.", true);
        }
      } else {
        showToast("Không thể tải hồ sơ người dùng lúc này. Vui lòng thử lại sau.");
      }
      return;
    }

    const docData = docRes.exists && docRes.data && typeof docRes.data === "object" ? docRes.data : null;
    const hasDocConsent = !!(docData && docData.consentAt);
    const pendingReg = getPendingRegProfile(user);

    if (hasDocConsent) {
      if (pendingReg) removePendingRegProfile(user);
      setSessionFlag(STORAGE_KEYS.PENDING_GOOGLE_PROFILE_UID, "");
      setSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID, "");
      pendingConsentContext = null;
      if (options.markGoogleTrust) markTrustedGoogleBrowser(user.uid);
      if (options.markRegTrust) markRegVerifiedBrowser(user.uid);
      activeAuthStep = "";

      if (
        !fromSessionRestore &&
        window.ThuysTalkFirebase &&
        typeof window.ThuysTalkFirebase.saveVerifiedLearnerDoc === "function"
      ) {
        const updatePayload = {
          name: (docData && docData.name) || (pendingReg && pendingReg.name) || user.displayName || "",
          isNew: false,
          recordConsent: false,
          source
        };
        if (
          docData &&
          typeof docData.phone !== "string" &&
          pendingReg &&
          typeof pendingReg.phone === "string" &&
          pendingReg.phone
        ) {
          updatePayload.phone = pendingReg.phone;
        }
        try {
          await window.ThuysTalkFirebase.saveVerifiedLearnerDoc(updatePayload);
        } catch (err) {
          console.warn("saveVerifiedLearnerDoc warning:", err);
        }
      }

      await finalizeLearnerSession(user, docData);
      if (options.toastMessage) showToast(options.toastMessage);
      return;
    }

    if (pendingReg && pendingReg.consent === true) {
      const resolvedName = (pendingReg.name && pendingReg.name.trim()) || (docData && docData.name) || user.displayName || "";
      const resolvedPhone =
        pendingReg.phone !== undefined ? String(pendingReg.phone || "").trim() : ((docData && docData.phone) || "");
      let savedOk = false;
      if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.saveVerifiedLearnerDoc === "function") {
        try {
          await window.ThuysTalkFirebase.saveVerifiedLearnerDoc({
            name: resolvedName,
            phone: resolvedPhone,
            isNew: !docRes.exists,
            recordConsent: true,
            consentVersion: 2,
            source: source || "ThuysTalk Email Registration"
          });
          savedOk = true;
          removePendingRegProfile(user);
        } catch (err) {
          console.warn("saveVerifiedLearnerDoc consent persist warning:", err);
        }
      }
      if (!savedOk) {
        openConsentCompletionPane(user, docData, {
          hasExistingDoc: !!docRes.exists,
          isNewGoogleAccount: !docRes.exists && !!options.maybeNewGoogleAccount,
          source: options.consentSource || source,
          completionToast: options.toastMessage || "Hoàn tất hồ sơ thành công!",
          pendingReg
        });
        return;
      }
      setSessionFlag(STORAGE_KEYS.PENDING_GOOGLE_PROFILE_UID, "");
      setSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID, "");
      pendingConsentContext = null;
      if (options.markGoogleTrust) markTrustedGoogleBrowser(user.uid);
      if (options.markRegTrust) markRegVerifiedBrowser(user.uid);
      activeAuthStep = "";
      await finalizeLearnerSession(user, { name: resolvedName, phone: resolvedPhone });
      if (options.toastMessage) showToast(options.toastMessage);
      return;
    }

    openConsentCompletionPane(user, docData, {
      hasExistingDoc: !!docRes.exists,
      isNewGoogleAccount: !docRes.exists && !!options.maybeNewGoogleAccount,
      source: options.consentSource || source,
      completionToast: options.toastMessage || "Hoàn tất hồ sơ thành công!",
      pendingReg
    });
  }

  async function handlePostPasswordAuth(user, isFromRegistration) {
    if (!user || user.emailVerified !== true) return;

    if (isFromRegistration) {
      await completeAuthenticatedLearnerEntry(user, {
        source: "ThuysTalk Email Registration",
        consentSource: "ThuysTalk Email Registration",
        markRegTrust: true,
        toastMessage: "Xác thực email thành công! Chào mừng bạn đến với ThuysTalk."
      });
      return;
    }

    const deviceTrusted = !!getDeviceTrust(user.uid) || hasRegVerifiedBrowser(user.uid);
    if (deviceTrusted) {
      await completeAuthenticatedLearnerEntry(user, {
        source: "ThuysTalk Email Login",
        consentSource: "ThuysTalk Consent Completion",
        toastMessage: "Chào mừng bạn trở lại! Đăng nhập thành công."
      });
      return;
    }

    // New device for password login -> require 6-digit email verification code
    activeAuthStep = "device_code";
    setSessionFlag(STORAGE_KEYS.PENDING_AUTH_CHALLENGE_UID, user.uid);
    ensureGlobalModals();
    const authDiv = document.getElementById("learnerAuthModal");
    if (!authDiv) return;
    authDiv.classList.add("open");
    showAuthSubView("device_code");

    const codeInp = authDiv.querySelector("#authDeviceCodeInp");
    const devNotice = authDiv.querySelector("#authDeviceNoticeBox");
    const devDesc = authDiv.querySelector("#authDeviceCodeDesc");
    const resendBtn = authDiv.querySelector("#authDeviceResendBtn");
    const verifyBtn = authDiv.querySelector("#authDeviceVerifyBtn");
    if (codeInp) codeInp.value = "";
    if (devNotice) devNotice.style.display = "none";
    if (devDesc) {
      devDesc.innerHTML = `Đang gửi mã xác nhận 6 số tới <strong>${escapeHtml(user.email || "")}</strong>...`;
    }
    if (verifyBtn) verifyBtn.disabled = true;
    if (resendBtn) resendBtn.disabled = true;

    const sendRes = await postDeviceApi("/api/device/send-code", { deviceId: getOrCreateDeviceId() });
    if (verifyBtn) verifyBtn.disabled = false;

    if (sendRes.networkError || sendRes.status === 0 || sendRes.status >= 500) {
      if (resendBtn) resendBtn.disabled = false;
      await abortDeviceChallengeWithError(
        "Chưa gửi được mã xác nhận lúc này. Bạn có thể đăng nhập bằng Google hoặc thử lại sau.",
        true
      );
      return;
    }
    if (!sendRes.ok || !sendRes.data || !sendRes.data.ok) {
      if (resendBtn) resendBtn.disabled = false;
      const errMsg =
        (sendRes.data && sendRes.data.error) ||
        "Chưa gửi được mã xác nhận lúc này. Bạn có thể đăng nhập bằng Google hoặc thử lại sau.";
      await abortDeviceChallengeWithError(errMsg, true);
      return;
    }

    if (devDesc) {
      devDesc.innerHTML = `Mã xác nhận 6 số đã được gửi tới <strong>${escapeHtml(user.email || "")}</strong> (hiệu lực 10 phút).`;
    }
    startDeviceResendCooldown(60);
    if (codeInp) codeInp.focus();
  }

  async function handleGoogleLoginOutcome(gRes, fromRedirect) {
    if (!gRes) {
      activeAuthStep = "";
      return;
    }
    if (gRes.accountExists) {
      activeAuthStep = "";
      ensureGlobalModals();
      const authDiv = document.getElementById("learnerAuthModal");
      if (authDiv) {
        authDiv.classList.add("open");
        showLoginNotice("Email này đã có tài khoản. Đăng nhập bằng mật khẩu một lần để liên kết với Google", false);
        const logEmail = authDiv.querySelector("#authLogEmail");
        if (logEmail && gRes.email) logEmail.value = gRes.email;
      }
      return;
    }
    const user = gRes.user;
    if (!user) {
      activeAuthStep = "";
      return;
    }
    if (isVerifiedAdminAccount(user)) {
      markTrustedGoogleBrowser(user.uid);
      setSessionFlag(STORAGE_KEYS.PENDING_GOOGLE_PROFILE_UID, "");
      setSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID, "");
      pendingConsentContext = null;
      activeAuthStep = "";
      await finalizeLearnerSession(user, null);
      if (!gRes.fromSessionRestore) showToast("Đăng nhập Quản trị viên thành công!");
      return;
    }
    const providers = Array.isArray(user.providerData) ? user.providerData : [];
    const onlyGoogleProvider = providers.length === 1 && providers[0] && providers[0].providerId === "google.com";
    const isAdmin = !!(window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.isAdminUser === "function" && window.ThuysTalkFirebase.isAdminUser(user));
    const createdAt = user.metadata && user.metadata.creationTime ? user.metadata.creationTime : "";
    const lastSignInAt = user.metadata && user.metadata.lastSignInTime ? user.metadata.lastSignInTime : "";
    const maybeNewGoogleAccount =
      !isAdmin &&
      onlyGoogleProvider &&
      (gRes.isNewUser === true ||
        (!gRes.fromSessionRestore && !!createdAt && !!lastSignInAt && createdAt === lastSignInAt) ||
        (!!gRes.fromSessionRestore && getSessionFlag(STORAGE_KEYS.NEW_GOOGLE_AUTH_UID) === user.uid));

    await completeAuthenticatedLearnerEntry(user, {
      source: "Google Sign-In",
      consentSource: "Google Sign-In",
      maybeNewGoogleAccount,
      fromSessionRestore: !!gRes.fromSessionRestore,
      markGoogleTrust: true,
      onDocFetchErrorNotice: !gRes.fromSessionRestore,
      toastMessage: gRes.fromSessionRestore ? "" : "Đăng nhập Google thành công!"
    });
  }

  async function executePendingRedirectAction(user) {
    const pendingAct = readStorageJson(sessionStorage, STORAGE_KEYS.PENDING_ACTION, null);
    if (!pendingAct || !pendingAct.type) return;
    setSessionFlag(STORAGE_KEYS.PENDING_ACTION, "");
    if (typeof window.__thuystalkResumePendingAction === "function") {
      window.__thuystalkResumePendingAction(pendingAct, user);
    }
  }

  async function finalizeLearnerSession(user, profileDoc) {
    if (!user || user.emailVerified !== true || !user.email) return;
    let docData = profileDoc && typeof profileDoc === "object" ? profileDoc : null;
    if (!docData && !isVerifiedAdminAccount(user) && window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.fetchLearnerDoc === "function") {
      const res = await window.ThuysTalkFirebase.fetchLearnerDoc(user.uid);
      if (res && !res.error && res.data) docData = res.data;
    }

    state.learnerUid = user.uid;
    state.learnerEmail = user.email;
    const resolvedName = (docData && docData.name) || user.displayName || user.email.split("@")[0];
    state.learnerName = resolvedName;
    localStorage.setItem(STORAGE_KEYS.LEARNER_NAME, resolvedName);
    if (docData && typeof docData.phone === "string") {
      state.learnerPhone = docData.phone;
      if (docData.phone) localStorage.setItem(STORAGE_KEYS.LEARNER_PHONE, docData.phone);
      else localStorage.removeItem(STORAGE_KEYS.LEARNER_PHONE);
    }
    localStorage.setItem(STORAGE_KEYS.LEARNER_EMAIL, user.email);
    state.adminMode = !!(window.ThuysTalkFirebase && window.ThuysTalkFirebase.isAdminUser(user));
    syncAdminPhotoControls();
    if (isVerifiedAdminSession()) {
      renderAll();
    }

    if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.fetchLearnerProgress === "function") {
      window.ThuysTalkFirebase.fetchLearnerProgress(user.email).then((cloudProg) => {
        if (cloudProg && typeof cloudProg === "object") {
          state.completedLessons = Object.assign({}, state.completedLessons, cloudProg);
          localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(state.completedLessons));
          renderElearningSection(window.THUYSTALK_I18N[state.lang]);
        }
      }).catch(() => {});
    }

    const modal = document.getElementById("learnerAuthModal");
    if (modal) modal.classList.remove("open");
    showAuthSubView("tabs");
    const gate = document.querySelector(".chat-login-gate-card");
    if (gate) gate.remove();

    updateHeaderLearnerStatus();
    updateConsultFormStatus();
    syncAdminPhotoControls();
    renderAll();
    setSessionFlag(STORAGE_KEYS.PENDING_REDIRECT_REASON, "");
    consumePendingAuthCallback(user);
    await executePendingRedirectAction(user);
  }

  function consumePendingAuthCallback(user) {
    if (typeof pendingAuthSuccessCallback === "function") {
      const cb = pendingAuthSuccessCallback;
      pendingAuthSuccessCallback = null;
      const modal = document.getElementById("learnerAuthModal");
      if (modal) modal.classList.remove("open");
      cb(user);
    }
  }

  function requireLearnerLogin(options = {}) {
    const reason = options && options.reason ? String(options.reason) : "";
    const onSuccess = options && typeof options.onSuccess === "function" ? options.onSuccess : null;
    const pendingAction = options && options.pendingAction ? options.pendingAction : null;
    const fbUser = window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getCurrentUser === "function"
      ? window.ThuysTalkFirebase.getCurrentUser()
      : null;

    if (fbUser && fbUser.emailVerified === true && state.learnerUid && state.learnerEmail) {
      if (onSuccess) onSuccess(fbUser);
      return;
    }

    pendingAuthSuccessCallback = onSuccess;
    if (pendingAction) {
      writeStorageJson(sessionStorage, STORAGE_KEYS.PENDING_ACTION, pendingAction);
    }
    ensureGlobalModals();
    const div = document.getElementById("learnerAuthModal");
    if (!div) return;
    showAuthSubView("tabs");
    const tabLog = div.querySelector("#authTabLoginBtn");
    if (tabLog) tabLog.click();
    showLoginNotice(reason, false);
    div.classList.add("open");
  }

  async function syncLearnerStateFromAuthUser(user) {
    if (isHandlingRedirectInit || activeAuthStep) {
      return;
    }
    if (!user || user.emailVerified !== true || !user.email) {
      clearLearnerClientState();
      return;
    }
    if (state.learnerUid === user.uid && state.learnerEmail === user.email) {
      return;
    }
    if (isVerifiedAdminAccount(user)) {
      markTrustedGoogleBrowser(user.uid);
      setSessionFlag(STORAGE_KEYS.PENDING_AUTH_CHALLENGE_UID, "");
      activeAuthStep = "";
      await finalizeLearnerSession(user, null);
      return;
    }

    let isGoogleSession = hasTrustedGoogleBrowser(user.uid);
    try {
      const tokenRes = await user.getIdTokenResult();
      if (tokenRes && tokenRes.signInProvider === "google.com") {
        isGoogleSession = true;
      } else if (tokenRes && tokenRes.signInProvider === "password") {
        isGoogleSession = false;
      }
    } catch (e) {}

    if (isGoogleSession) {
      await handleGoogleLoginOutcome(
        { user, email: user.email, isNewUser: false, fromSessionRestore: true, provider: "google" },
        false
      );
      return;
    }

    // Password session restored on load -> enforce device trust / prevent reload bypass
    const hasDevice = !!getDeviceTrust(user.uid) || hasRegVerifiedBrowser(user.uid);
    if (!hasDevice || getSessionFlag(STORAGE_KEYS.PENDING_AUTH_CHALLENGE_UID) === user.uid) {
      setSessionFlag(STORAGE_KEYS.PENDING_AUTH_CHALLENGE_UID, "");
      if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.logoutLearner === "function") {
        await window.ThuysTalkFirebase.logoutLearner();
      }
      clearLearnerClientState();
      return;
    }

    await completeAuthenticatedLearnerEntry(user, {
      source: "ThuysTalk Session Restore",
      consentSource: "ThuysTalk Consent Completion",
      fromSessionRestore: true,
      toastMessage: ""
    });
  }

  function openLearnerAuthModal(tab = "register") {
    stopEmailVerificationPolling();
    stopAuthResendCooldown();
    activeAuthStep = "";
    pendingAuthSuccessCallback = null;
    setSessionFlag(STORAGE_KEYS.PENDING_ACTION, "");
    ensureGlobalModals();
    const div = document.getElementById("learnerAuthModal");
    if (!div) return;
    showAuthSubView("tabs");
    const noticeBox = div.querySelector("#authLoginNoticeBox");
    if (noticeBox) {
      noticeBox.style.display = "none";
      noticeBox.textContent = "";
    }
    if (tab === "login") {
      div.querySelector("#authTabLoginBtn").click();
    } else {
      div.querySelector("#authTabRegisterBtn").click();
    }
    div.classList.add("open");
  }

  function updateHeaderLearnerStatus() {
    document.querySelectorAll(".header-actions").forEach((container) => {
      let authBtn = container.querySelector("#learnerAuthHeaderBtn");
      if (!authBtn) {
        authBtn = document.createElement("div");
        authBtn.id = "learnerAuthHeaderBtn";
        const adminBtn = container.querySelector("#adminToggleBtn");
        const headerCta = container.querySelector("#headerCtaBtn");
        if (adminBtn) {
          container.insertBefore(authBtn, adminBtn);
        } else if (headerCta) {
          container.insertBefore(authBtn, headerCta);
        } else {
          container.appendChild(authBtn);
        }
      }

      if (state.learnerEmail) {
        const displayName = state.learnerName || localStorage.getItem(STORAGE_KEYS.LEARNER_NAME) || state.learnerEmail.split("@")[0];
        authBtn.innerHTML = `
          <div style="display:inline-flex; align-items:center; gap:6px; background:var(--jade-50); border:1.5px solid var(--jade-400); padding:3px 10px; border-radius:20px; font-size:0.78rem; font-weight:700; color:var(--jade-900);">
            <span style="width:7px; height:7px; border-radius:50%; background:#10B981; display:inline-block;"></span>
            <button type="button" id="headerProfileTriggerBtn" style="border:none; background:transparent; font-size:0.78rem; color:var(--jade-900); font-weight:700; cursor:pointer; padding:0; text-decoration:none;" title="Xem &amp; sửa thông tin cá nhân, đổi mật khẩu">
              <strong style="color:var(--jade-950); text-decoration:underline;">${escapeHtml(displayName)}</strong>
            </button>
            <button type="button" id="headerLogoutLearnerBtn" style="border:none; background:transparent; font-size:0.75rem; color:#EF4444; font-weight:800; cursor:pointer; padding:0 2px; margin-left:4px;" title="Đăng xuất tài khoản">
              Thoát
            </button>
          </div>
        `;
        const profileTrigger = authBtn.querySelector("#headerProfileTriggerBtn");
        if (profileTrigger) {
          profileTrigger.addEventListener("click", () => openUserProfileModal("info"));
        }
        const logoutBtn = authBtn.querySelector("#headerLogoutLearnerBtn");
        if (logoutBtn) {
          logoutBtn.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (window.ThuysTalkFirebase) {
              await window.ThuysTalkFirebase.logoutLearner();
            }
            clearLearnerClientState();
            showToast("Đã đăng xuất tài khoản thành công.");
          });
        }
      } else {
        authBtn.innerHTML = `
          <button type="button" class="btn btn-outline btn-sm" id="headerOpenAuthModalBtn" style="padding:6px 14px; font-size:0.78rem;">
            Tài Khoản
          </button>
        `;
        const openBtn = authBtn.querySelector("#headerOpenAuthModalBtn");
        if (openBtn) {
          openBtn.addEventListener("click", () => {
            openLearnerAuthModal("register");
          });
        }
      }
    });
    if (typeof window.__thuystalkRefreshDocCheckAuth === "function") {
      window.__thuystalkRefreshDocCheckAuth();
    }
  }


  // --- TAB 2: WRITE & MANAGE ARTICLES ---
  function renderAttachmentsEditorMarkup(containerId, title = "Tài liệu tải về (Google Drive / Docs / Sheets / Slides · Tối đa 5 file)") {
    return `
      <div class="cms-attachments-box" id="${escapeHtml(containerId)}" style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:12px; padding:12px 14px; margin:12px 0;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
          <strong style="font-size:0.86rem; color:var(--jade-900);">${escapeHtml(title)}</strong>
          <button type="button" class="btn btn-outline btn-xs cms-att-add-btn" style="padding:4px 10px; font-size:0.76rem;">+ Thêm dòng tài liệu (tối đa 5)</button>
        </div>
        <p style="font-size:0.76rem; color:var(--ink-600); margin:0 0 10px; line-height:1.45;">
          Hướng dẫn Google Drive: Bấm <strong>Chia sẻ (Share)</strong> -&gt; Quyền truy cập chung: <strong>Bất kỳ ai có đường liên kết (Anyone with the link)</strong> · <strong>Người xem (Viewer)</strong>, rồi dán link <code>drive.google.com/file/d/...</code> hoặc <code>docs.google.com/...</code> vào ô Link. Để trống hết nếu mục này không có file tải về (nút tải sẽ tự ẩn trên web).
        </p>
        <div class="cms-att-rows" style="display:flex; flex-direction:column; gap:8px;"></div>
      </div>
    `;
  }

  function initAttachmentsEditor(containerEl) {
    if (!containerEl) return null;
    const rowsWrap = containerEl.querySelector(".cms-att-rows");
    const addBtn = containerEl.querySelector(".cms-att-add-btn");
    let rowsData = [];

    function renderRows() {
      if (!rowsWrap) return;
      if (!rowsData.length) {
        rowsWrap.innerHTML = `<div style="font-size:0.78rem; color:var(--ink-500); padding:4px 0;">Chưa gắn tài liệu tải về. Bấm "+ Thêm dòng tài liệu" nếu muốn đính kèm file Google Drive.</div>`;
        if (addBtn) addBtn.disabled = false;
        return;
      }
      rowsWrap.innerHTML = rowsData
        .map(
          (row, idx) => `
          <div class="cms-att-row" data-att-idx="${idx}" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <input type="text" class="form-control cms-att-name" value="${escapeHtml(row.name || "")}" placeholder="Tên hiển thị (VD: Checklist C/O Form E.pdf)" style="flex:1; min-width:190px; background:#fff;" />
            <input type="url" class="form-control cms-att-url" value="${escapeHtml(row.url || "")}" placeholder="https://drive.google.com/file/d/..." style="flex:1.5; min-width:240px; background:#fff;" />
            <button type="button" class="btn btn-danger btn-xs cms-att-del-btn" data-att-del="${idx}" style="padding:6px 10px; font-size:0.75rem;">Xóa</button>
          </div>`
        )
        .join("");

      rowsWrap.querySelectorAll(".cms-att-del-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          syncDomToMemory();
          const idx = parseInt(btn.dataset.attDel, 10);
          if (!isNaN(idx)) {
            rowsData.splice(idx, 1);
            renderRows();
          }
        });
      });

      if (addBtn) addBtn.disabled = rowsData.length >= 5;
    }

    function syncDomToMemory() {
      if (!rowsWrap) return;
      const domRows = rowsWrap.querySelectorAll(".cms-att-row");
      if (!domRows.length) return;
      rowsData = Array.from(domRows).map((r) => ({
        name: r.querySelector(".cms-att-name").value,
        url: r.querySelector(".cms-att-url").value
      }));
    }

    if (addBtn) {
      addBtn.addEventListener("click", () => {
        syncDomToMemory();
        if (rowsData.length >= 5) {
          showToast("Mỗi mục chỉ hỗ trợ tối đa 5 tài liệu đính kèm.");
          return;
        }
        rowsData.push({ name: "", url: "" });
        renderRows();
      });
    }

    renderRows();

    return {
      setItems: (items = []) => {
        rowsData = Array.isArray(items)
          ? items.slice(0, 5).map((it) => ({
              name: (it && it.name) || "",
              url:
                (it && it.url) ||
                (it && it.fileId ? buildGoogleDriveSharePreviewUrl(it.fileId, it.kind || "drive") : "")
            }))
          : [];
        renderRows();
      },
      clear: () => {
        rowsData = [];
        renderRows();
      },
      validateAndCollect: () => {
        syncDomToMemory();
        const publicAttachments = [];
        const secureLinks = [];
        for (let i = 0; i < rowsData.length; i++) {
          const name = String(rowsData[i].name || "").trim();
          const url = String(rowsData[i].url || "").trim();
          if (!name && !url) continue;
          if (!name) {
            return { ok: false, error: `Dòng tài liệu số ${i + 1}: Vui lòng nhập Tên hiển thị.` };
          }
          const parsed = parseGoogleDriveUrl(url);
          if (!parsed.ok) {
            return { ok: false, error: `Dòng tài liệu "${name}": ${parsed.error}` };
          }
          publicAttachments.push({ name, kind: parsed.kind });
          secureLinks.push({ name, fileId: parsed.fileId, kind: parsed.kind });
        }
        return { ok: true, publicAttachments, secureLinks };
      }
    };
  }

  async function persistCmsDocLinks(itemType, itemId, attResult, hadExisting = false) {
    if (!window.ThuysTalkFirebase || !window.ThuysTalkFirebase.isReady()) {
      return true;
    }
    if (!attResult.secureLinks.length && !hadExisting) {
      return true;
    }
    const ok = await window.ThuysTalkFirebase.saveDocLinks(itemType, itemId, attResult.secureLinks);
    if (!ok) {
      const errDetail =
        typeof window.ThuysTalkFirebase.getLastError === "function"
          ? window.ThuysTalkFirebase.getLastError()
          : "";
      showToast("Lỗi lưu danh sách link tải lên Cloud Firestore (doc_links): " + (errDetail || "Vui lòng kiểm tra quyền Quản trị viên."));
      return false;
    }
    return true;
  }

  function renderAdminArticlesTab(body) {
    let editingArtId = null;

    const rows = state.articles
      .map((a, idx) => {
        const titleVi = typeof a.title === "object" ? a.title.vi : a.title;
        return `
        <tr>
          <td>${idx + 1}</td>
          <td><span class="exp-tag">${escapeHtml(a.pillar)}</span></td>
          <td style="font-weight:700;">${escapeHtml(titleVi)}${getDemoItemTagHtml("articles", a)}</td>
          <td>${escapeHtml(a.date)}</td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn btn-outline btn-xs" data-edit-art="${escapeHtml(a.id)}" style="margin-right:6px; padding:4px 8px; font-size:0.75rem;">Sửa</button>
            <button type="button" class="btn btn-jade btn-xs" data-bulk-email-art="${escapeHtml(a.id)}" style="margin-right:6px; padding:4px 8px; font-size:0.75rem; background:#047857; color:#fff;" title="Gửi tài liệu bài viết này qua email tới tất cả người dùng & khách hàng đã đăng ký">Gửi email hàng loạt</button>
            <button type="button" class="btn btn-danger btn-xs" data-del-art="${escapeHtml(a.id)}" style="padding:4px 8px; font-size:0.75rem;">Xóa</button>
          </td>
        </tr>`;
      })
      .join("");

    body.innerHTML = `
      <div class="cms-panel-box" id="cmsArticleFormCard">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
          <h4 id="cmsArtFormHeading" style="margin:0; color:var(--jade-900);">
            Soạn Bài Viết Chuyên Sâu Mới (Trình Soạn Thảo Kiểu Word Trực Quan)
          </h4>
          <span id="cmsArtEditModeBadge" style="display:none; background:var(--orange-100); color:var(--orange-800); font-size:0.75rem; font-weight:800; padding:4px 10px; border-radius:12px;">
            ĐANG Ở CHẾ ĐỘ CHỈNH SỬA
          </span>
        </div>
        <form id="cmsNewArticleForm">
          <div class="form-row-2">
            <div class="form-group">
              <label>Tiêu đề bài viết (Tiếng Việt) *</label>
              <input type="text" id="cmsArtTitleVi" class="form-control" required placeholder="VD: Lưu ý mới nhất khi kiểm tra sau thông quan mặt hàng..." />
            </div>
            <div class="form-group">
              <label>Tiêu đề Tiếng Anh (Tùy chọn - Để trống hệ thống tự đồng bộ)</label>
              <input type="text" id="cmsArtTitleEn" class="form-control" placeholder="English Title (Optional)" />
            </div>
          </div>
          <div class="form-row-2">
            <div class="form-group">
              <label>Chuyên mục *</label>
              <select id="cmsArtPillar" class="form-control">
                <option value="CS">Case Study · Tình Huống Thực Tế (CS)</option>
                <option value="TN">Tin Ngành &amp; Chính Sách (TN)</option>
                <option value="HT">Kinh Nghiệm Thực Tế (HT)</option>
              </select>
            </div>
            <div class="form-group">
              <label>Chọn khung ảnh bìa mặc định</label>
              <select id="cmsArtPhotoSlot" class="form-control">
                <option value="heroPortrait">Ảnh 1 (Hero Portrait)</option>
                <option value="aboutSpeaker">Ảnh 2 (Diễn giả Chia sẻ)</option>
                <option value="customsAward">Ảnh 3 (Hội nghị Hải quan)</option>
                <option value="consultHost">Ảnh 4 (Chân dung Tư vấn)</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Đoạn tóm tắt ngắn (Hiển thị ngoài thẻ bài viết) *</label>
            <input type="text" id="cmsArtExcerpt" class="form-control" required placeholder="Tóm tắt 1-2 câu về vấn đề cốt lõi và giải pháp trong bài..." />
          </div>
          <div class="form-group">
            <label>Nội dung toàn văn bài viết (Gõ trực tiếp kiểu Word, căn lề, chèn bảng, ảnh nén hoặc link YouTube) *</label>
            ${renderWordEditorMarkup("cmsArtEditor", "Nhập nội dung bài viết trực tiếp tại đây như trong Word, căn lề, bôi màu và chèn ảnh dễ dàng...")}
          </div>
          ${renderLegalFieldsCmsMarkup("cmsArtLegal")}
          ${renderAttachmentsEditorMarkup("cmsArtAttachmentsEditor")}
          <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
            <button type="submit" class="btn btn-primary btn-sm" id="cmsArtSubmitBtn">
              Xuất bản bài viết ngay lên Web
            </button>
            <button type="button" class="btn btn-jade btn-sm" id="cmsArtBulkEmailFormBtn" style="display:none; background:#047857; color:#fff;">
              Gửi email bài viết này cho tất cả người dùng đã đăng ký
            </button>
            <button type="button" class="btn btn-outline btn-sm" id="cmsArtCancelBtn" style="display:none;">
              Hủy Bỏ Sửa
            </button>
          </div>
        </form>
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
        <h4 style="margin:0;">Danh sách Bài viết đang hiển thị (${state.articles.length})</h4>
        ${renderDemoCounterBadge("articles", state.articles)}
      </div>
      <table class="cms-list-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Nhóm</th>
            <th>Tiêu đề bài viết</th>
            <th>Ngày đăng</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;

    const artEditor = initWordEditor(body.querySelector(".word-editor-container"), "cmsArtEditor");
    const artAttEditor = initAttachmentsEditor(document.getElementById("cmsArtAttachmentsEditor"));

    // Bind Edit Button
    body.querySelectorAll("[data-edit-art]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.editArt;
        const target = state.articles.find((a) => a.id === id);
        if (!target) return;
        editingArtId = target.id;

        document.getElementById("cmsArtTitleVi").value = typeof target.title === "object" ? target.title.vi : target.title;
        document.getElementById("cmsArtTitleEn").value = (target.title && target.title.en) || "";
        document.getElementById("cmsArtPillar").value = target.pillar || "CS";
        document.getElementById("cmsArtPhotoSlot").value = target.photoSlot || "heroPortrait";
        document.getElementById("cmsArtExcerpt").value = typeof target.excerpt === "object" ? target.excerpt.vi : target.excerpt || "";

        const bodyContent = typeof target.body === "object" ? (target.body.vi || target.body) : target.body;
        artEditor.setHtml(bodyContent);
        fillLegalFieldsToCms("cmsArtLegal", target);
        if (artAttEditor) {
          const publicAtts = getPublicAttachments(target);
          artAttEditor.setItems(publicAtts);
          if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady() && typeof window.ThuysTalkFirebase.fetchDocLinks === "function") {
            const fetchedLinks = await window.ThuysTalkFirebase.fetchDocLinks("article", target.id);
            if (Array.isArray(fetchedLinks) && fetchedLinks.length && editingArtId === target.id) {
              artAttEditor.setItems(fetchedLinks);
            }
          }
        }

        document.getElementById("cmsArtFormHeading").textContent = "Chỉnh Sửa Bài Viết: " + (typeof target.title === "object" ? target.title.vi : target.title);
        document.getElementById("cmsArtEditModeBadge").style.display = "inline-block";
        const submitBtn = document.getElementById("cmsArtSubmitBtn");
        submitBtn.textContent = "Lưu Thay Đổi Bài Viết";
        submitBtn.className = "btn btn-jade btn-sm";
        document.getElementById("cmsArtBulkEmailFormBtn").style.display = "inline-flex";
        document.getElementById("cmsArtCancelBtn").style.display = "inline-flex";

        document.getElementById("cmsArticleFormCard").scrollIntoView({ behavior: "smooth" });
      });
    });

    // Bind Bulk Email Button in Form
    document.getElementById("cmsArtBulkEmailFormBtn").addEventListener("click", () => {
      if (editingArtId) {
        handleBulkEmailForArticle(editingArtId);
      }
    });

    // Bind Bulk Email Button in Table Rows
    body.querySelectorAll("[data-bulk-email-art]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.bulkEmailArt;
        handleBulkEmailForArticle(id);
      });
    });

    // Bind Cancel Edit Button
    document.getElementById("cmsArtCancelBtn").addEventListener("click", () => {
      editingArtId = null;
      document.getElementById("cmsNewArticleForm").reset();
      artEditor.clear();
      resetLegalFieldsInCms("cmsArtLegal");
      if (artAttEditor) artAttEditor.clear();
      document.getElementById("cmsArtFormHeading").textContent = "Soạn Bài Viết Chuyên Sâu Mới (Trình Soạn Thảo Kiểu Word Trực Quan)";
      document.getElementById("cmsArtEditModeBadge").style.display = "none";
      const submitBtn = document.getElementById("cmsArtSubmitBtn");
      submitBtn.textContent = "Xuất bản bài viết ngay lên Web";
      submitBtn.className = "btn btn-primary btn-sm";
      document.getElementById("cmsArtBulkEmailFormBtn").style.display = "none";
      document.getElementById("cmsArtCancelBtn").style.display = "none";
    });

    // Bind Form Submit (Create or Update)
    document.getElementById("cmsNewArticleForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const titleVi = document.getElementById("cmsArtTitleVi").value.trim();
      const titleEn = document.getElementById("cmsArtTitleEn").value.trim() || titleVi;
      const pillar = document.getElementById("cmsArtPillar").value;
      const photoSlot = document.getElementById("cmsArtPhotoSlot").value;
      const excerpt = document.getElementById("cmsArtExcerpt").value.trim();
      const formattedBody = artEditor.getHtml();

      if (!formattedBody) {
        showToast("Vui lòng nhập nội dung bài viết.");
        return;
      }

      const legalRes = readLegalFieldsFromCms("cmsArtLegal");
      if (!legalRes.ok) {
        showToast(legalRes.error);
        return;
      }

      const attRes = artAttEditor ? artAttEditor.validateAndCollect() : { ok: true, publicAttachments: [], secureLinks: [] };
      if (!attRes.ok) {
        showToast(attRes.error);
        return;
      }

      const pillarMap = {
        CS: { vi: "Case Study · Tình Huống Thực Tế", en: "Case Study · Practical" },
        TN: { vi: "Tin Ngành · Chính Sách", en: "Regulatory News" },
        HT: { vi: "Kinh Nghiệm Thực Tế · Hướng Dẫn", en: "Practical Guide" }
      };

      if (editingArtId) {
        const art = state.articles.find((a) => a.id === editingArtId);
        if (art) {
          const hadAtts = Array.isArray(art.attachments) && art.attachments.length > 0;
          const linksOk = await persistCmsDocLinks("article", art.id, attRes, hadAtts);
          if (!linksOk) return;

          const prevArtSnapshot = JSON.parse(JSON.stringify(art));
          art.title = { vi: titleVi, en: titleEn };
          art.pillar = pillar;
          art.pillarLabel = pillarMap[pillar] || pillarMap.CS;
          art.photoSlot = photoSlot;
          art.excerpt = { vi: excerpt, en: excerpt };
          art.body = { vi: formattedBody, en: formattedBody };
          art.legalBasis = legalRes.legalBasis;
          art.lastUpdated = legalRes.lastUpdated;
          art.validityStatus = legalRes.validityStatus;
          art.attachments = attRes.publicAttachments;
          art.isDemo = false;
          art.updatedAt = new Date().toLocaleDateString("vi-VN");
          const savedOk = await persistCmsDoc("articles", art.id, art);
          if (!savedOk) {
            Object.assign(art, prevArtSnapshot);
            return;
          }
          saveCollection(STORAGE_KEYS.ARTICLES, state.articles);
          renderAll();
          renderAdminStudioModal();
          showToast("Đã cập nhật bài viết thành công!");
        }
      } else {
        const newArt = {
          id: "art-custom-" + Date.now(),
          pillar,
          pillarLabel: pillarMap[pillar] || pillarMap.CS,
          date: new Date().toLocaleDateString("vi-VN"),
          readTime: { vi: "6 phút đọc", en: "6 min read" },
          photoSlot,
          title: { vi: titleVi, en: titleEn },
          excerpt: { vi: excerpt, en: excerpt },
          body: { vi: formattedBody, en: formattedBody },
          legalBasis: legalRes.legalBasis,
          lastUpdated: legalRes.lastUpdated,
          validityStatus: legalRes.validityStatus,
          attachments: attRes.publicAttachments,
          isDemo: false
        };
        const linksOk = await persistCmsDocLinks("article", newArt.id, attRes, false);
        if (!linksOk) return;
        const savedOk = await persistCmsDoc("articles", newArt.id, newArt);
        if (!savedOk) return;
        state.articles.unshift(newArt);
        saveCollection(STORAGE_KEYS.ARTICLES, state.articles);
        renderAll();
        renderAdminStudioModal();
        showToast("Đã xuất bản bài viết mới lên trang chủ!");
      }
    });

    body.querySelectorAll("[data-del-art]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.delArt;
        const ok = await removeCmsDoc("articles", id);
        if (!ok) return;
        if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady() && typeof window.ThuysTalkFirebase.deleteDocLinks === "function") {
          window.ThuysTalkFirebase.deleteDocLinks("article", id);
        }
        state.articles = state.articles.filter((a) => a.id !== id);
        saveCollection(STORAGE_KEYS.ARTICLES, state.articles);
        renderAll();
        renderAdminStudioModal();
        showToast("Đã xóa bài viết.");
      });
    });
  }

  async function handleBulkEmailForArticle(artId) {
    const art = state.articles.find((a) => a.id === artId);
    if (!art) return;
    const artTitle = typeof art.title === "object" ? art.title.vi : art.title;
    const artBody = typeof art.body === "object" ? (art.body.vi || art.body) : art.body;

    showToast("Đang đồng bộ danh sách người nhận từ Cloud Firestore...");
    let learners = [];
    let leads = [];
    try {
      if (window.ThuysTalkFirebase) {
        [learners, leads] = await Promise.all([
          window.ThuysTalkFirebase.fetchLearners(),
          window.ThuysTalkFirebase.fetchLeads()
        ]);
      }
    } catch (e) {
      console.warn("fetch error:", e);
    }

    const localLeads = JSON.parse(localStorage.getItem(STORAGE_KEYS.LEADS) || "[]");
    const all = [...learners, ...leads, ...localLeads];

    const emailMap = new Map();
    all.forEach((item) => {
      const em = (item.email || "").trim().toLowerCase();
      if (em && em.includes("@") && !emailMap.has(em)) {
        emailMap.set(em, {
          email: em,
          name: item.name || item.displayName || item.fullName || em.split("@")[0]
        });
      }
    });

    const recipients = Array.from(emailMap.values());
    if (!recipients.length) {
      alert("Hệ thống chưa tìm thấy tài khoản người dùng hoặc khách hàng nào đã đăng ký trong hệ thống!");
      return;
    }

    const confirmed = window.confirm(
      `Hệ thống tìm thấy ${recipients.length} tài khoản đã đăng ký.\n\n` +
      `Bạn có chắc chắn muốn gửi email hàng loạt tài liệu bài viết:\n"${artTitle}"\n` +
      `tới toàn bộ ${recipients.length} tài khoản này qua thuystalk.official@gmail.com không?`
    );
    if (!confirmed) return;

    showToast(`Đang gửi email hàng loạt tới ${recipients.length} tài khoản...`);
    try {
      const idToken = window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getIdToken === "function"
        ? await window.ThuysTalkFirebase.getIdToken()
        : null;
      if (!idToken) {
        alert("Phiên đăng nhập Quản trị viên đã hết hạn hoặc chưa xác thực. Vui lòng đăng nhập lại bằng Google.");
        return;
      }
      const bulkEmailUrl = getApiUrl("/api/send-bulk-email");
      if (!bulkEmailUrl) {
        alert("Chưa có kết nối máy chủ gửi email. Vui lòng bật máy chủ nội bộ hoặc cấu hình URL HTTPS hợp lệ ở Tab 05.");
        return;
      }
      const cleanText = String(artBody || "").replace(/<[^>]*>/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      const res = await fetch(bulkEmailUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + idToken
        },
        body: JSON.stringify({
          docTitle: artTitle,
          docType: "Bài viết chuyên sâu / Tài liệu",
          content: cleanText,
          recipients: recipients
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        alert(`Phiên đăng nhập Quản trị viên đã hết hạn hoặc không có quyền (${res.status}). Vui lòng đăng xuất và đăng nhập lại bằng Google.`);
        return;
      }
      if (res.status === 503 || data.emailDisabled) {
        alert("Tính năng gửi email đang tắt trên máy chủ (chưa cấu hình THUYSTALK_SMTP_APP_PASSWORD trong .env).");
        showToast("Tính năng gửi email đang tắt trên máy chủ.");
        return;
      }
      if (res.ok && data.ok) {
        alert(`ĐÃ GỬI EMAIL HÀNG LOẠT THÀNH CÔNG!\n\nSố lượng gửi thành công: ${data.sentCount} / ${data.total} tài khoản.\nNgười gửi: thuystalk.official@gmail.com`);
        showToast(`Đã gửi thành công ${data.sentCount} email!`);
      } else {
        alert("Có lỗi khi gửi email hàng loạt: " + (data.error || "Lỗi không xác định"));
      }
    } catch (err) {
      alert("Không thể kết nối tới máy chủ gửi mail: " + err.message);
    }
  }

  // --- TAB 3: YOUTUBE VIDEO EMBED & CM CATEGORIES CMS ---
  function renderAdminVideosTab(body) {
    let editingVidId = null;
    const catList = getVideoCategoryList();

    const catRowsHtml = catList
      .map(
        (cat, idx) => `
      <div class="cms-item-card" data-vcat-row="${idx}" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:10px 12px; background:#fff; border:1px solid var(--border-subtle); border-radius:10px;">
        <span class="exp-tag" style="min-width:60px; text-align:center;">${escapeHtml(cat.id)}</span>
        <input type="text" class="cms-vcat-vi" data-idx="${idx}" value="${escapeHtml(cat.labelVi || "")}" placeholder="Tên tiếng Việt (VD: CM1 · Văn bản nóng)" style="flex:1.4; min-width:200px; padding:7px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; font-weight:600;" />
        <input type="text" class="cms-vcat-en" data-idx="${idx}" value="${escapeHtml(cat.labelEn || "")}" placeholder="Tên tiếng Anh (tùy chọn)" style="flex:1; min-width:160px; padding:7px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.84rem;" />
        <div style="display:flex; gap:6px; flex-shrink:0;">
          <button type="button" class="btn btn-jade btn-sm" data-save-vcat="${idx}">Lưu</button>
          <button type="button" class="btn btn-outline btn-sm" style="color:#b91c1c; border-color:#fecaca;" data-del-vcat="${idx}">Xóa</button>
        </div>
      </div>`
      )
      .join("");

    const cmSelectOptionsHtml = catList
      .map(
        (cat, idx) =>
          `<option value="${escapeHtml(cat.id)}" ${cat.id === "CM3" || idx === 0 ? (cat.id === "CM3" ? "selected" : "") : ""}>${escapeHtml(cat.labelVi || cat.id)}</option>`
      )
      .join("");

    const nextCmNum =
      catList.reduce((mx, c) => {
        const m = String(c.id || "").match(/CM(\d+)/i);
        return m ? Math.max(mx, parseInt(m[1], 10)) : mx;
      }, catList.length) + 1;

    const rows = state.videos
      .map((v, idx) => {
        const vTitle = typeof v.title === "object" ? v.title.vi : v.title;
        const vCatDisplay = getVideoCategoryLabel(v.cm, v.cmLabel, "vi");
        const rawYtId = extractYoutubeId(v.youtubeEmbedId || v.youtubeEmbedSrc || v.youtubeUrl);
        const ytId =
          (!v.youtubeEmbedId || isValidYoutubeId(v.youtubeEmbedId)) && isValidYoutubeId(rawYtId)
            ? rawYtId
            : "";
        return `
        <tr>
          <td>${idx + 1}</td>
          <td><span class="exp-tag">${escapeHtml(vCatDisplay || v.cm)}</span></td>
          <td style="font-weight:700;">${escapeHtml(vTitle)}${getDemoItemTagHtml("videos", v)}</td>
          <td>${
            ytId
              ? `<span style="color:var(--jade-700);font-weight:800;">Đã nhúng YouTube (ID: ${escapeHtml(ytId)})</span>`
              : "Kịch bản Studio"
          }</td>
          <td style="white-space:nowrap;">
            <button type="button" class="btn btn-outline btn-xs" data-edit-vid="${escapeHtml(v.id)}" style="margin-right:6px; padding:4px 8px; font-size:0.75rem;">Sửa</button>
            <button type="button" class="btn btn-danger btn-xs" data-del-vid="${escapeHtml(v.id)}" style="padding:4px 8px; font-size:0.75rem;">Xóa</button>
          </td>
        </tr>`;
      })
      .join("");

    body.innerHTML = `
      <div class="cms-panel-box" style="margin-bottom:20px; border-color:var(--jade-400); background:var(--jade-50);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <div>
            <h4 style="margin:0; color:var(--jade-900);">Quản Lý Chuyên Mục Video (CM1, CM2, CM3, CM4...)</h4>
            <p style="font-size:0.8rem; color:var(--ink-600); margin:3px 0 0;">Đổi tên, thêm chuyên mục mới hoặc xóa bớt — bộ lọc trên Trang Chủ &amp; Trang Video sẽ cập nhật tức thì.</p>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="resetDefaultVideoCatsBtn">Khôi phục 4 CM mặc định</button>
        </div>

        <div id="cmsVideoCatsList" style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px;">
          ${catRowsHtml || '<p style="font-size:0.85rem; color:var(--ink-500);">Chưa có chuyên mục nào.</p>'}
        </div>

        <form id="addVideoCategoryForm" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:10px 12px; background:#fff; border:1px dashed var(--jade-400); border-radius:10px;">
          <input type="text" id="newVcatId" value="CM${nextCmNum}" placeholder="Mã (VD: CM${nextCmNum})" style="width:105px; padding:7px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem; font-weight:800; text-transform:uppercase;" required />
          <input type="text" id="newVcatVi" placeholder="Tên chuyên mục mới (VD: CM${nextCmNum} · Phân tích thực chiến)" style="flex:1.4; min-width:210px; padding:7px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.85rem;" required />
          <input type="text" id="newVcatEn" placeholder="Tên tiếng Anh (tùy chọn)" style="flex:1; min-width:150px; padding:7px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.84rem;" />
          <button type="submit" class="btn btn-primary btn-sm">+ Thêm Chuyên Mục</button>
        </form>
      </div>

      <div class="cms-panel-box" id="cmsVideoFormCard">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:8px;">
          <h4 id="cmsVidFormHeading" style="margin:0; color:var(--jade-900);">
            Nhúng Video YouTube Mới Lên Website (Hỗ Trợ Dán Nguyên Thẻ &lt;iframe&gt; Hoặc Link)
          </h4>
          <span id="cmsVidEditModeBadge" style="display:none; background:var(--orange-100); color:var(--orange-800); font-size:0.75rem; font-weight:800; padding:4px 10px; border-radius:12px;">
            ĐANG Ở CHẾ ĐỘ CHỈNH SỬA
          </span>
        </div>
        <p style="font-size:0.82rem; color:var(--ink-600); margin-bottom:14px;">
          Chị có thể bấm <strong>Share -&gt; Embed</strong> trên YouTube rồi copy toàn bộ đoạn mã <code>&lt;iframe width="560" height="315" src="https://www.youtube.com/embed/..." ...&gt;&lt;/iframe&gt;</code> dán thẳng vào ô bên dưới (giống hệt Ảnh 2), hoặc dán đường link YouTube bình thường.
        </p>

        <div style="display:grid; grid-template-columns: 1.25fr 0.75fr; gap:20px; align-items:start;">
          <form id="cmsNewVideoForm">
            <div class="form-group">
              <label>Dán mã nhúng &lt;iframe ...&gt;&lt;/iframe&gt; từ YouTube HOẶC đường dẫn Video *</label>
              <textarea
                id="cmsVidUrl"
                class="form-control"
                rows="3"
                required
                placeholder='VD: <iframe width="560" height="315" src="https://www.youtube.com/embed/89D3QY2Cjs8?si=eHe_3x-02zA7RUmQ" ...></iframe> hoặc https://www.youtube.com/watch?v=89D3QY2Cjs8'
              ></textarea>
            </div>
            <div class="form-row-2">
              <div class="form-group">
                <label>Tiêu đề Video hiển thị trên Web *</label>
                <input type="text" id="cmsVidTitle" class="form-control" required placeholder="VD: Lịch sử đường sắt thế giới - ThuyTalk" />
              </div>
              <div class="form-group">
                <label>Chuyên mục Video ThuyTalk *</label>
                <select id="cmsVidCm" class="form-control">
                  ${cmSelectOptionsHtml}
                </select>
              </div>
            </div>
            <div class="form-row-2">
              <div class="form-group">
                <label>Mô tả ngắn nội dung video *</label>
                <input type="text" id="cmsVidDesc" class="form-control" required placeholder="Tóm tắt 1-2 câu về nội dung chính của video..." />
              </div>
              <div class="form-group">
                <label>Thời lượng (VD: 10:15 · Để trống nếu chưa phát hành)</label>
                <input type="text" id="cmsVidDuration" class="form-control" value="" placeholder="VD: 10:15" />
              </div>
            </div>
            <div class="form-group">
              <label>Toàn văn kịch bản thuyết minh / Ghi chú tài liệu đi kèm video</label>
              <textarea id="cmsVidScript" class="form-control" rows="3" placeholder="Dán lời thoại thuyết minh hoặc tóm tắt các ý chính để độc giả đọc trực tiếp trên web..."></textarea>
            </div>
            ${renderAttachmentsEditorMarkup("cmsVidAttachmentsEditor")}
            <div style="display:flex; gap:10px; align-items:center;">
              <button type="submit" class="btn btn-primary btn-sm" id="cmsVidSubmitBtn">
                Lưu &amp; Nhúng Video Lên Trang Chủ Ngay
              </button>
              <button type="button" class="btn btn-outline btn-sm" id="cmsVidCancelBtn" style="display:none;">
                Hủy Bỏ Sửa
              </button>
            </div>
          </form>

          <!-- Live Embed Preview Card -->
          <div style="background:#FFFFFF; border:1.5px solid var(--jade-200); border-radius:14px; padding:14px;">
            <div style="font-size:0.8rem; font-weight:800; color:var(--jade-900); margin-bottom:8px;">
              Xem trước trình phát Video YouTube (Live Preview):
            </div>
            <div id="cmsVideoLivePreviewBox" style="position:relative; width:100%; aspect-ratio:16/9; background:var(--jade-950); border-radius:10px; overflow:hidden; display:flex; align-items:center; justify-content:center; color:#FFF; font-size:0.8rem; padding:14px; text-align:center;">
              <iframe
                width="100%"
                height="100%"
                src="https://www.youtube.com/embed/89D3QY2Cjs8?si=eHe_3x-02zA7RUmQ"
                title="YouTube video player"
                frameborder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerpolicy="strict-origin-when-cross-origin"
                allowfullscreen
                style="position:absolute; inset:0; width:100%; height:100%; border:0;"
              ></iframe>
            </div>
            <p id="cmsVideoParseHint" style="font-size:0.75rem; color:var(--jade-700); font-weight:700; margin-top:8px;">
              Đang hiển thị mẫu: Lịch sử đường sắt thế giới (ID: 89D3QY2Cjs8)
            </p>
          </div>
        </div>
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
        <h4 style="margin:0;">Danh sách Video đang hiển thị trên Website (${state.videos.length})</h4>
        ${renderDemoCounterBadge("videos", state.videos)}
      </div>
      <table class="cms-list-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Chuyên mục</th>
            <th>Tiêu đề Video</th>
            <th>Trạng thái Nhúng</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;

    // Bind Video Category (CM) CRUD handlers
    body.querySelectorAll("[data-save-vcat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.saveVcat, 10);
        const row = body.querySelector(`[data-vcat-row="${idx}"]`);
        if (!row || !state.videoCategories[idx]) return;
        const labelVi = row.querySelector(".cms-vcat-vi").value.trim();
        const labelEn = row.querySelector(".cms-vcat-en").value.trim() || labelVi;
        if (!labelVi) {
          showToast("Vui lòng nhập tên chuyên mục!");
          return;
        }
        const catId = state.videoCategories[idx].id;
        state.videoCategories[idx] = { id: catId, labelVi, labelEn };
        const affectedVideos = [];
        state.videos.forEach((v) => {
          if (v.cm === catId) {
            v.cmLabel = { vi: labelVi, en: labelEn };
            affectedVideos.push(v);
          }
        });
        saveVideoCategories();
        saveCollection(STORAGE_KEYS.VIDEOS, state.videos);
        Promise.all(affectedVideos.map((v) => persistCmsDoc("videos", v.id, v))).then(() => {
          renderVideoSection(window.THUYSTALK_I18N[state.lang]);
          renderAdminVideosTab(body);
          showToast(`Đã cập nhật chuyên mục ${labelVi}!`);
        });
      });
    });

    body.querySelectorAll("[data-del-vcat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.delVcat, 10);
        if (isNaN(idx) || !state.videoCategories[idx]) return;
        const removed = state.videoCategories.splice(idx, 1)[0];
        if (state.activeVideoCat === removed.id) {
          state.activeVideoCat = "all";
        }
        saveVideoCategories();
        renderVideoSection(window.THUYSTALK_I18N[state.lang]);
        renderAdminVideosTab(body);
        showToast(`Đã xóa chuyên mục ${removed.labelVi || removed.id}.`);
      });
    });

    const addVcatForm = document.getElementById("addVideoCategoryForm");
    if (addVcatForm) {
      addVcatForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const rawId = document.getElementById("newVcatId").value.trim().toUpperCase().replace(/\s+/g, "_");
        const labelVi = document.getElementById("newVcatVi").value.trim();
        const labelEn = document.getElementById("newVcatEn").value.trim() || labelVi;
        if (!rawId || !labelVi) return;
        if (state.videoCategories.some((c) => String(c.id).toUpperCase() === rawId)) {
          showToast(`Mã chuyên mục "${rawId}" đã tồn tại!`);
          return;
        }
        state.videoCategories.push({ id: rawId, labelVi, labelEn });
        saveVideoCategories();
        renderVideoSection(window.THUYSTALK_I18N[state.lang]);
        renderAdminVideosTab(body);
        showToast(`Đã thêm chuyên mục mới: ${labelVi}!`);
      });
    }

    const resetVcatsBtn = document.getElementById("resetDefaultVideoCatsBtn");
    if (resetVcatsBtn) {
      resetVcatsBtn.addEventListener("click", () => {
        state.videoCategories = JSON.parse(JSON.stringify(window.THUYSTALK_DEFAULT_VIDEO_CATEGORIES || []));
        state.activeVideoCat = "all";
        saveVideoCategories();
        renderVideoSection(window.THUYSTALK_I18N[state.lang]);
        renderAdminVideosTab(body);
        showToast("Đã khôi phục 4 chuyên mục CM1 – CM4 mặc định.");
      });
    }

    const urlInp = document.getElementById("cmsVidUrl");
    const previewBox = document.getElementById("cmsVideoLivePreviewBox");
    const parseHint = document.getElementById("cmsVideoParseHint");
    const vidAttEditor = initAttachmentsEditor(document.getElementById("cmsVidAttachmentsEditor"));

    urlInp.addEventListener("input", () => {
      const val = urlInp.value.trim();
      const ytId = extractYoutubeId(val);
      const embedSrc = ytId ? buildYoutubeEmbedSrc(val) : "";
      if (ytId && embedSrc) {
        previewBox.innerHTML = `<iframe width="100%" height="100%" src="${escapeHtml(embedSrc)}" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen style="position:absolute; inset:0; width:100%; height:100%; border:0;"></iframe>`;
        parseHint.textContent = `Đã nhận diện thành công mã Video YouTube: ${ytId}`;
      } else {
        parseHint.textContent = "Hãy dán thẻ <iframe ...> hoặc đường link YouTube hợp lệ.";
      }
    });

    // Bind Edit Video Button
    body.querySelectorAll("[data-edit-vid]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.editVid;
        const target = state.videos.find((v) => v.id === id);
        if (!target) return;
        editingVidId = target.id;

        const safeEmbedSrc = buildYoutubeEmbedSrc(target);
        const embedCode = safeEmbedSrc
          ? `<iframe width="560" height="315" src="${escapeHtml(safeEmbedSrc)}" title="YouTube video player" frameborder="0" allowfullscreen></iframe>`
          : (sanitizeSafeHref(target.youtubeUrl, false) || "");
        document.getElementById("cmsVidUrl").value = embedCode;
        document.getElementById("cmsVidTitle").value = typeof target.title === "object" ? target.title.vi : target.title;
        document.getElementById("cmsVidCm").value = target.cm || "CM3";
        document.getElementById("cmsVidDesc").value = typeof target.desc === "object" ? target.desc.vi : target.desc || "";
        document.getElementById("cmsVidDuration").value = target.duration || "";

        const scriptVal = target.script && (typeof target.script === "object" ? target.script.vi : target.script);
        document.getElementById("cmsVidScript").value = scriptVal ? scriptVal.replace(/<[^>]+>/g, "\n").trim() : "";

        if (vidAttEditor) {
          vidAttEditor.setItems(getPublicAttachments(target));
          if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady() && typeof window.ThuysTalkFirebase.fetchDocLinks === "function") {
            const fetchedLinks = await window.ThuysTalkFirebase.fetchDocLinks("video", target.id);
            if (Array.isArray(fetchedLinks) && fetchedLinks.length && editingVidId === target.id) {
              vidAttEditor.setItems(fetchedLinks);
            }
          }
        }

        document.getElementById("cmsVidUrl").dispatchEvent(new Event("input"));

        document.getElementById("cmsVidFormHeading").textContent = "Chỉnh Sửa Video: " + (typeof target.title === "object" ? target.title.vi : target.title);
        document.getElementById("cmsVidEditModeBadge").style.display = "inline-block";
        const submitBtn = document.getElementById("cmsVidSubmitBtn");
        submitBtn.textContent = "Lưu Thay Đổi Video";
        submitBtn.className = "btn btn-jade btn-sm";
        document.getElementById("cmsVidCancelBtn").style.display = "inline-flex";

        document.getElementById("cmsVideoFormCard").scrollIntoView({ behavior: "smooth" });
      });
    });

    // Bind Cancel Edit Video
    document.getElementById("cmsVidCancelBtn").addEventListener("click", () => {
      editingVidId = null;
      document.getElementById("cmsNewVideoForm").reset();
      if (vidAttEditor) vidAttEditor.clear();
      document.getElementById("cmsVidFormHeading").textContent = "Nhúng Video YouTube Mới Lên Website (Hỗ Trợ Dán Nguyên Thẻ <iframe> Hoặc Link)";
      document.getElementById("cmsVidEditModeBadge").style.display = "none";
      const submitBtn = document.getElementById("cmsVidSubmitBtn");
      submitBtn.textContent = "Lưu & Nhúng Video Lên Trang Chủ Ngay";
      submitBtn.className = "btn btn-primary btn-sm";
      document.getElementById("cmsVidCancelBtn").style.display = "none";
    });

    // Form Submit (Create or Update)
    document.getElementById("cmsNewVideoForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const rawInput = document.getElementById("cmsVidUrl").value.trim();
      const ytId = extractYoutubeId(rawInput);
      const embedSrc = buildYoutubeEmbedSrc(rawInput);
      const cm = document.getElementById("cmsVidCm").value;
      const title = document.getElementById("cmsVidTitle").value.trim();
      const duration = document.getElementById("cmsVidDuration").value.trim();
      const desc = document.getElementById("cmsVidDesc").value.trim();
      const rawScript = document.getElementById("cmsVidScript").value.trim() || desc;

      const attRes = vidAttEditor ? vidAttEditor.validateAndCollect() : { ok: true, publicAttachments: [], secureLinks: [] };
      if (!attRes.ok) {
        showToast(attRes.error);
        return;
      }

      const activeCatObj = getVideoCategoryList().find((c) => c.id === cm);
      const resolvedCmLabel = activeCatObj
        ? { vi: activeCatObj.labelVi || cm, en: activeCatObj.labelEn || activeCatObj.labelVi || cm }
        : { vi: cm, en: cm };

      const formattedScript = rawScript
        .split(/\n+/)
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join("");

      if (editingVidId) {
        const vid = state.videos.find((v) => v.id === editingVidId);
        if (vid) {
          const hadAtts = Array.isArray(vid.attachments) && vid.attachments.length > 0;
          const linksOk = await persistCmsDocLinks("video", vid.id, attRes, hadAtts);
          if (!linksOk) return;

          const prevVidSnapshot = JSON.parse(JSON.stringify(vid));
          vid.cm = cm;
          vid.cmLabel = resolvedCmLabel;
          vid.duration = duration;
          vid.youtubeUrl = ytId
            ? `https://www.youtube.com/watch?v=${ytId}`
            : sanitizeSafeHref(rawInput, false) || "https://www.youtube.com/@thuystalk";
          vid.youtubeEmbedId = ytId;
          vid.youtubeEmbedSrc = embedSrc;
          vid.title = { vi: title, en: title };
          vid.desc = { vi: desc, en: desc };
          vid.script = { vi: formattedScript, en: formattedScript };
          vid.attachments = attRes.publicAttachments;
          vid.isDemo = false;
          vid.updatedAt = new Date().toLocaleDateString("vi-VN");
          const savedOk = await persistCmsDoc("videos", vid.id, vid);
          if (!savedOk) {
            Object.assign(vid, prevVidSnapshot);
            return;
          }
          saveCollection(STORAGE_KEYS.VIDEOS, state.videos);
          renderAll();
          renderAdminStudioModal();
          showToast("Đã cập nhật video thành công!");
        }
      } else {
        const newVid = {
          id: "vid-custom-" + Date.now(),
          cm,
          cmLabel: resolvedCmLabel,
          duration,
          date: new Date().toLocaleDateString("vi-VN"),
          thumbSlot: "aboutSpeaker",
          youtubeUrl: ytId
            ? `https://www.youtube.com/watch?v=${ytId}`
            : sanitizeSafeHref(rawInput, false) || "https://www.youtube.com/@thuystalk",
          youtubeEmbedId: ytId,
          youtubeEmbedSrc: embedSrc,
          title: { vi: title, en: title },
          desc: { vi: desc, en: desc },
          script: { vi: formattedScript, en: formattedScript },
          attachments: attRes.publicAttachments,
          isDemo: false
        };

        const linksOk = await persistCmsDocLinks("video", newVid.id, attRes, false);
        if (!linksOk) return;
        const savedOk = await persistCmsDoc("videos", newVid.id, newVid);
        if (!savedOk) return;
        state.videos.unshift(newVid);
        state.activeVideoId = newVid.id;
        saveCollection(STORAGE_KEYS.VIDEOS, state.videos);
        renderAll();
        renderAdminStudioModal();
        showToast(
          ytId
            ? `Đã nhúng thành công Video YouTube (ID: ${ytId}) lên trang chủ!`
            : "Đã thêm Video mới vào thư viện!"
        );
      }
    });

    body.querySelectorAll("[data-del-vid]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.delVid;
        const ok = await removeCmsDoc("videos", id);
        if (!ok) return;
        if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady() && typeof window.ThuysTalkFirebase.deleteDocLinks === "function") {
          window.ThuysTalkFirebase.deleteDocLinks("video", id);
        }
        state.videos = state.videos.filter((v) => v.id !== id);
        if (state.videos.length && !state.videos.some((v) => v.id === state.activeVideoId)) {
          state.activeVideoId = state.videos[0].id;
        } else if (!state.videos.length) {
          state.activeVideoId = "";
        }
        saveCollection(STORAGE_KEYS.VIDEOS, state.videos);
        renderAll();
        renderAdminStudioModal();
        showToast("Đã xóa video.");
      });
    });
  }

  // --- TAB 4: VISUAL E-LEARNING & MINI-TEST BUILDER (Solving Image 5!) ---
  function syncMiniTestDomToState(body) {
    const cards = body.querySelectorAll(".minitest-q-card");
    if (!cards.length) return;
    const updated = [];
    cards.forEach((card) => {
      const qText = card.querySelector(".mt-q-input").value.trim();
      const optA = card.querySelector(".mt-opt-a").value.trim();
      const optB = card.querySelector(".mt-opt-b").value.trim();
      const optC = card.querySelector(".mt-opt-c").value.trim();
      const correctIdx = parseInt(card.querySelector(".mt-correct-select").value, 10) || 0;
      const expText = card.querySelector(".mt-exp-input").value.trim();

      updated.push({
        q: { vi: qText, en: qText },
        options: {
          vi: [optA, optB, optC],
          en: [optA, optB, optC]
        },
        correctIndex: correctIdx,
        explanation: { vi: expText, en: expText }
      });
    });
    state.generatedMiniTestDraft = updated;
  }

  function renderAdminElearningTab(body, savedFormValues = null) {
    if (!state.generatedMiniTestDraft || state.generatedMiniTestDraft.length === 0) {
      state.generatedMiniTestDraft = getDefaultMiniTestDraft();
    }

    const courseOptions = state.courses
      .map((c) => {
        const cTitle = typeof c.title === "object" ? c.title.vi : c.title;
        const selected = savedFormValues && savedFormValues.courseId === c.id ? "selected" : "";
        return `<option value="${c.id}" ${selected}>${escapeHtml(cTitle)} (${(c.lessons || []).length} tài liệu)</option>`;
      })
      .join("");

    const questionsBuilderHtml = state.generatedMiniTestDraft
      .map((qObj, idx) => {
        const qVi = typeof qObj.q === "object" ? qObj.q.vi : qObj.q;
        const opts = (qObj.options && qObj.options.vi) || ["A. ", "B. ", "C. "];
        const expVi = (qObj.explanation && qObj.explanation.vi) || "";
        const cIdx = qObj.correctIndex ?? 0;

        return `
        <div class="minitest-q-card" data-qindex="${idx}">
          <div class="minitest-q-card-head">
            <span class="minitest-q-badge">CÂU HỎI MINI TEST SỐ ${idx + 1}</span>
            <button type="button" class="btn btn-danger btn-sm" data-del-qindex="${idx}" style="padding:4px 10px; font-size:0.74rem;">
              Xóa câu ${idx + 1}
            </button>
          </div>

          <div class="form-group" style="margin-bottom:10px;">
            <label>Nội dung Câu hỏi ${idx + 1} *</label>
            <input type="text" class="form-control mt-q-input" required value="${escapeHtml(qVi)}" />
          </div>

          <div class="minitest-options-grid">
            <div class="form-group" style="margin-bottom:0;">
              <label>Phương án A *</label>
              <input type="text" class="form-control mt-opt-a" required value="${escapeHtml(opts[0] || "")}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Phương án B *</label>
              <input type="text" class="form-control mt-opt-b" required value="${escapeHtml(opts[1] || "")}" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Phương án C *</label>
              <input type="text" class="form-control mt-opt-c" required value="${escapeHtml(opts[2] || "")}" />
            </div>
          </div>

          <div class="form-row-2" style="margin-top:10px;">
            <div class="form-group" style="margin-bottom:0;">
              <label style="color:var(--jade-800);">Chọn Đáp Án Đúng cho Câu ${idx + 1} *</label>
              <select class="form-control mt-correct-select" style="font-weight:800; color:var(--jade-800); border-color:var(--jade-500);">
                <option value="0" ${cIdx === 0 ? "selected" : ""}>Đáp án A là đáp án đúng</option>
                <option value="1" ${cIdx === 1 ? "selected" : ""}>Đáp án B là đáp án đúng</option>
                <option value="2" ${cIdx === 2 ? "selected" : ""}>Đáp án C là đáp án đúng</option>
              </select>
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Lời giải thích hiện ra khi chọn đáp án *</label>
              <input type="text" class="form-control mt-exp-input" required value="${escapeHtml(expVi)}" />
            </div>
          </div>
        </div>`;
      })
      .join("");

    // Existing lessons list across all courses
    const existingLessonsRows = [];
    state.courses.forEach((c) => {
      const cTitle = typeof c.title === "object" ? c.title.vi : c.title;
      const demoCourseTag = getDemoItemTagHtml("courses", c);
      (c.lessons || []).forEach((l) => {
        const lTitle = typeof l.title === "object" ? l.title.vi : l.title;
        const qCount = Array.isArray(l.miniTest) ? l.miniTest.length : l.quiz ? 1 : 0;
        existingLessonsRows.push(`
          <tr>
            <td><span class="exp-tag">${escapeHtml(cTitle.slice(0, 28))}...</span>${demoCourseTag}</td>
            <td style="font-weight:700;">${escapeHtml(lTitle)}${demoCourseTag}</td>
            <td style="color:var(--jade-700); font-weight:800;">${qCount} câu hỏi trắc nghiệm</td>
            <td>
              <button type="button" class="btn btn-danger btn-sm" data-del-lesson="${escapeHtml(l.id)}" data-parent-course="${escapeHtml(c.id)}">Xóa bài</button>
            </td>
          </tr>
        `);
      });
    });

    const coursesManageRows = state.courses
      .map((c) => {
        const cTitle = typeof c.title === "object" ? c.title.vi : c.title;
        const lessonCount = Array.isArray(c.lessons) ? c.lessons.length : 0;
        return `
        <tr>
          <td style="font-weight:700;">${escapeHtml(cTitle)}${getDemoItemTagHtml("courses", c)}</td>
          <td>${lessonCount} bài giảng</td>
          <td>
            <button type="button" class="btn btn-danger btn-xs" data-del-course="${escapeHtml(c.id)}" style="padding:4px 8px; font-size:0.75rem;">Xóa chuyên đề</button>
          </td>
        </tr>`;
      })
      .join("");

    body.innerHTML = `
      <div class="cms-panel-box" style="margin-bottom:18px; border-color:var(--jade-300); background:var(--jade-50);">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
          <h4 style="margin:0; color:var(--jade-900);">Quản lý Chuyên đề Tài liệu &amp; Mini Test (${state.courses.length} chuyên đề)</h4>
          ${renderDemoCounterBadge("courses", state.courses)}
        </div>
        <form id="cmsNewCourseForm" style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:12px;">
          <input type="text" id="cmsNewCourseTitle" class="form-control" style="flex:1.5; min-width:220px; background:#fff;" required placeholder="Tên chuyên đề mới (VD: Kiểm tra sau thông quan thực chiến)..." />
          <input type="text" id="cmsNewCourseBadge" class="form-control" style="flex:0.8; min-width:140px; background:#fff;" placeholder="Nhãn (VD: Chuyên đề Thực Chiến)" />
          <input type="text" id="cmsNewCourseDesc" class="form-control" style="flex:1.5; min-width:220px; background:#fff;" placeholder="Mô tả ngắn chuyên đề..." />
          <button type="submit" class="btn btn-jade btn-sm">+ Tạo Chuyên đề</button>
        </form>
        ${
          coursesManageRows
            ? `<table class="cms-list-table" style="margin:0;"><thead><tr><th>Tên chuyên đề</th><th>Số bài</th><th>Thao tác</th></tr></thead><tbody>${coursesManageRows}</tbody></table>`
            : '<p style="font-size:0.84rem; color:var(--ink-600); margin:0;">Chưa có chuyên đề nào. Hãy tạo 1 chuyên đề ở trên trước khi thêm bài giảng.</p>'
        }
        ${
          state.courses.length
            ? `<div style="margin-top:14px; padding-top:12px; border-top:1px dashed var(--jade-300);">
                <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:6px;">
                  <label style="font-size:0.84rem; font-weight:800; color:var(--jade-900); margin:0;">Gắn tài liệu tải về (Google Drive) cho chuyên đề:</label>
                  <select id="cmsCourseAttSelect" class="form-control" style="max-width:340px; background:#fff;">${courseOptions}</select>
                  <button type="button" id="cmsSaveCourseAttsBtn" class="btn btn-jade btn-sm">Lưu Tài Liệu Đính Kèm Cho Chuyên Đề</button>
                </div>
                ${renderAttachmentsEditorMarkup("cmsCourseAttachmentsEditor", "Danh sách file đính kèm của Chuyên đề đang chọn (tối đa 5 file)")}
              </div>`
            : ""
        }
      </div>

      <div class="cms-panel-box">
        <form id="cmsNewLessonForm">
          <!-- BƯỚC 1: THÔNG TIN TÀI LIỆU & MEDIA UPLOADER -->
          <div style="background:var(--surface-alt); border:1px solid var(--jade-200); border-radius:12px; padding:16px 18px; margin-bottom:18px;">
            <h4 style="color:var(--jade-900); margin-bottom:10px;">BƯỚC 1: SOẠN NỘI DUNG BÀI GIẢNG (VIẾT BÀI / TẢI FILE HTML &amp; CHÈN ẢNH JPG, PNG, WEBP, WEBM)</h4>
            <div class="form-row-2">
              <div class="form-group">
                <label>Chọn Chuyên đề tài liệu *</label>
                <select id="cmsLessonCourseId" class="form-control">${courseOptions}</select>
              </div>
              <div class="form-group">
                <label>Tiêu đề Tài liệu mới *</label>
                <input
                  type="text"
                  id="cmsLessonTitle"
                  class="form-control"
                  required
                  value="${escapeHtml((savedFormValues && savedFormValues.title) || "")}"
                  placeholder="VD: Bài 3: Cách kiểm tra C/O Form E ba bên hợp lệ..."
                />
              </div>
            </div>
            <div class="form-group">
              <label>Nội dung kiến thức bài giảng (Gõ trực tiếp kiểu Word, căn lề, chèn bảng, ảnh nén hoặc link YouTube) *</label>
              ${renderWordEditorMarkup("cmsLessonEditor", "Dán nội dung bài giảng, gõ trực tiếp kiểu Word hoặc chèn ảnh/video minh họa...")}
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Đề bài Bài tập tình huống thực tế *</label>
              <input
                type="text"
                id="cmsLessonExercise"
                class="form-control"
                required
                value="${escapeHtml(
                  (savedFormValues && savedFormValues.exercise) ||
                    "Bài tập tình huống: Đối chiếu 3 điểm rủi ro chính trong tài liệu với bộ chứng từ lô hàng thực tế của doanh nghiệp bạn."
                )}"
              />
            </div>
            ${renderLegalFieldsCmsMarkup("cmsLessonLegal")}
          </div>

          <!-- BƯỚC 2: ĐẨY FILE EXCEL / CSV HOẶC CHỈNH SỬA BỘ MINI TEST TRỰC QUAN -->
          <div class="minitest-builder-section" style="margin-top:0; padding-top:0; border-top:none;">
            <div class="excel-import-box">
              <div>
                <h4 style="color:var(--orange-700); font-size:0.95rem; font-weight:900; margin-bottom:2px;">
                  ĐẨY FILE EXCEL (.XLSX / .CSV) LÊN ĐỂ ĐIỀN NHANH BỘ CÂU HỎI MINI TEST
                </h4>
                <p style="font-size:0.8rem; color:var(--ink-700);">
                  Thay vì nhập tay từng câu, Chị chỉ cần đẩy file Excel chuẩn 7 cột (<code>STT, Nội dung câu hỏi, Phương án A, Phương án B, Phương án C, Đáp án đúng (A/B/C), Lời giải thích</code>) lên để hệ thống tự động điền toàn bộ vào các ô bên dưới.
                </p>
                <div id="cmsExcelImportStatus" style="font-size:0.78rem; font-weight:800; color:var(--jade-800); margin-top:4px;"></div>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                  Đẩy File Excel / CSV Lên (.xlsx, .csv)
                  <input type="file" id="cmsUploadMiniTestExcel" accept=".xlsx,.csv" style="display:none;" />
                </label>
                <a href="assets/templates/Mau_Import_Mini_Test_ThuysTalk.xlsx" download="Mau_Import_Mini_Test_ThuysTalk.xlsx" class="btn btn-outline btn-sm">
                  Tải File Excel Mẫu (.xlsx)
                </a>
                <a href="assets/templates/Mau_Import_Mini_Test_ThuysTalk.csv" download="Mau_Import_Mini_Test_ThuysTalk.csv" class="btn btn-outline btn-sm">
                  Tải File CSV Mẫu (.csv)
                </a>
              </div>
            </div>

            <div class="minitest-builder-header">
              <div>
                <h4 style="color:var(--jade-900); font-size:1rem; margin-bottom:2px;">
                  BƯỚC 2: DANH SÁCH CÂU HỎI MINI TEST (${state.generatedMiniTestDraft.length} CÂU HỎI ĐANG HIỂN THỊ BÊN DƯỚI)
                </h4>
                <p style="font-size:0.8rem; color:var(--ink-600);">
                  Chị có thể đẩy file Excel ở khung màu cam bên trên, bấm <strong>"Tự động điền 3 câu hỏi từ Bài giảng"</strong>, hoặc sửa trực tiếp tại từng ô bên dưới.
                </p>
              </div>
              <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn btn-jade btn-sm" id="autoGenMiniTestBtn">
                  Tự động điền 3 câu hỏi từ Bài giảng
                </button>
                <button type="button" class="btn btn-outline-orange btn-sm" id="addManualQuestionBtn">
                  + Thêm 1 câu hỏi mới
                </button>
              </div>
            </div>

            <div id="miniTestCardsContainer">
              ${questionsBuilderHtml}
            </div>
          </div>

          <div style="margin-top:18px; display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">
              Lưu Tài Liệu &amp; Bộ Mini Test (${state.generatedMiniTestDraft.length} câu) Vào Chuyên Đề Ngay
            </button>
          </div>
        </form>
      </div>

      <h4 style="margin:24px 0 10px;">Danh sách Tài Liệu &amp; Bộ Mini Test đang có trên Web (${existingLessonsRows.length} tài liệu)</h4>
      <table class="cms-list-table">
        <thead>
          <tr>
            <th>Chuyên đề</th>
            <th>Tên Tài liệu</th>
            <th>Số câu Mini Test</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>${existingLessonsRows.join("")}</tbody>
      </table>
    `;

    const lessonEditor = initWordEditor(body.querySelector("#cmsLessonEditor") ? body.querySelector("#cmsLessonEditor").closest(".word-editor-container") : null, "cmsLessonEditor");
    if (lessonEditor && savedFormValues && savedFormValues.rawBody) {
      lessonEditor.setHtml(savedFormValues.rawBody);
    }
    if (savedFormValues && savedFormValues.legalMeta) {
      fillLegalFieldsToCms("cmsLessonLegal", savedFormValues.legalMeta);
    }

    function getCurrentLessonFormValues() {
      const legalRes = readLegalFieldsFromCms("cmsLessonLegal");
      return {
        courseId: document.getElementById("cmsLessonCourseId").value,
        title: document.getElementById("cmsLessonTitle").value,
        rawBody: lessonEditor ? lessonEditor.getHtml() : "",
        exercise: document.getElementById("cmsLessonExercise").value,
        legalMeta: {
          legalBasis: legalRes.legalBasis || { refNumber: "", effectiveDate: "", sourceUrl: "" },
          lastUpdated: legalRes.lastUpdated || "",
          validityStatus: legalRes.validityStatus || "Còn hiệu lực"
        }
      };
    }

    function parseCsvTextToQuestions(csvText) {
      const lines = String(csvText || "")
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0);
      if (lines.length < 2) return [];
      function splitCsvRow(rowStr) {
        const result = [];
        let cur = "";
        let inQuotes = false;
        for (let i = 0; i < rowStr.length; i++) {
          const ch = rowStr[i];
          if (ch === '"') {
            if (inQuotes && rowStr[i + 1] === '"') {
              cur += '"';
              i++;
            } else {
              inQuotes = !inQuotes;
            }
          } else if (ch === "," && !inQuotes) {
            result.push(cur.trim());
            cur = "";
          } else {
            cur += ch;
          }
        }
        result.push(cur.trim());
        return result;
      }
      const parsed = [];
      lines.slice(1).forEach((line, idx) => {
        const cols = splitCsvRow(line);
        if (cols.length < 4) return;
        const hasStt = /^\d+$/.test(cols[0]) && cols.length >= 5;
        const qText = hasStt ? cols[1] : cols[0];
        const optA = hasStt ? cols[2] : cols[1];
        const optB = hasStt ? cols[3] : cols[2];
        const optC = hasStt ? cols[4] : cols[3];
        const ansRaw = ((hasStt ? cols[5] : cols[4]) || "A").toUpperCase();
        const expText =
          (hasStt ? cols[6] : cols[5]) ||
          "Chính xác! Căn cứ theo nội dung tài liệu và văn bản pháp lý.";
        if (!qText) return;
        const answerMap = { A: 0, B: 1, C: 2, 1: 0, 2: 1, 3: 2 };
        const normAns = String(ansRaw || "")
          .trim()
          .toUpperCase()
          .replace(/\.0+$/, "")
          .replace(/[.)]+$/, "")
          .trim();
        let cIdx = 0;
        if (Object.prototype.hasOwnProperty.call(answerMap, normAns)) {
          cIdx = answerMap[normAns];
        } else {
          const mAns = normAns.match(/(?:^|\b)([ABC123])(?:\b|$)/);
          cIdx = mAns ? answerMap[mAns[1]] : 0;
        }
        parsed.push({
          q: {
            vi: qText.toLowerCase().startsWith("câu") ? qText : `Câu ${idx + 1}: ${qText}`,
            en: qText
          },
          options: {
            vi: [
              optA.startsWith("A.") ? optA : `A. ${optA}`,
              optB.startsWith("B.") ? optB : `B. ${optB}`,
              optC.startsWith("C.") ? optC : `C. ${optC}`
            ],
            en: [
              optA.startsWith("A.") ? optA : `A. ${optA}`,
              optB.startsWith("B.") ? optB : `B. ${optB}`,
              optC.startsWith("C.") ? optC : `C. ${optC}`
            ]
          },
          correctIndex: cIdx,
          explanation: { vi: expText, en: expText }
        });
      });
      return parsed;
    }

    const excelInp = document.getElementById("cmsUploadMiniTestExcel");
    if (excelInp) {
      excelInp.addEventListener("change", async (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const vals = getCurrentLessonFormValues();
        const statusEl = document.getElementById("cmsExcelImportStatus");
        if (statusEl) statusEl.textContent = `Đang đọc file "${file.name}"...`;

        try {
          const buf = await file.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let binary = "";
          for (let i = 0; i < bytes.byteLength; i++) {
            binary += String.fromCharCode(bytes[i]);
          }
          const b64 = window.btoa(binary);
          const idToken = window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getIdToken === "function"
            ? await window.ThuysTalkFirebase.getIdToken()
            : null;
          if (!idToken) {
            const msg = "Phiên đăng nhập Quản trị viên đã hết hạn. Vui lòng đăng nhập lại bằng Google trước khi nhập file Excel.";
            if (statusEl) statusEl.textContent = msg;
            showToast(msg);
            return;
          }
          const parseExcelUrl = getApiUrl("/api/parse-excel");
          if (parseExcelUrl) {
            const resp = await fetch(parseExcelUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": "Bearer " + idToken
              },
              body: JSON.stringify({
                filename: file.name,
                data_base64: b64
              })
            });
            if (resp.status === 401 || resp.status === 403) {
              const msg = `Phiên đăng nhập Quản trị viên không hợp lệ hoặc đã hết hạn (${resp.status}). Vui lòng đăng nhập lại bằng Google.`;
              if (statusEl) statusEl.textContent = msg;
              showToast(msg);
              alert(msg);
              return;
            }
            if (resp.ok) {
              const data = await resp.json();
              if (data && Array.isArray(data.questions) && data.questions.length > 0) {
                state.generatedMiniTestDraft = data.questions;
                renderAdminElearningTab(body, vals);
                const newStatusEl = document.getElementById("cmsExcelImportStatus");
                if (newStatusEl) {
                  newStatusEl.textContent = `Đã nạp thành công ${data.questions.length} câu hỏi Mini Test từ file "${file.name}"!`;
                }
                showToast(`Đã điền tự động ${data.questions.length} câu hỏi Mini Test từ file "${file.name}"!`);
                return;
              }
            }
          }
        } catch (err) {
          // Fallback to client-side CSV reader if server is offline
        }

        if (file.name.toLowerCase().endsWith(".csv")) {
          const reader = new FileReader();
          reader.onload = (e) => {
            const qs = parseCsvTextToQuestions(e.target.result);
            if (qs.length > 0) {
              state.generatedMiniTestDraft = qs;
              renderAdminElearningTab(body, vals);
              const newStatusEl = document.getElementById("cmsExcelImportStatus");
              if (newStatusEl) {
                newStatusEl.textContent = `Đã nạp thành công ${qs.length} câu hỏi Mini Test từ file "${file.name}"!`;
              }
              showToast(`Đã điền tự động ${qs.length} câu hỏi Mini Test từ file "${file.name}"!`);
            } else {
              showToast("Không tìm thấy dòng câu hỏi hợp lệ trong file CSV.");
            }
          };
          reader.readAsText(file, "utf-8");
        } else {
          showToast("Để đọc trực tiếp file .xlsx, hãy chạy máy chủ ThuysTalk hoặc dùng file .csv.");
        }
      });
    }

    document.getElementById("autoGenMiniTestBtn").addEventListener("click", () => {
      const vals = getCurrentLessonFormValues();
      if (!vals.rawBody.trim()) {
        showToast("Hãy dán nội dung bài giảng ở Bước 1 trước, hệ thống sẽ tự động trích xuất thành 3 câu hỏi ở Bước 2!");
        document.getElementById("cmsLessonBody").focus();
        return;
      }
      state.generatedMiniTestDraft = generateMiniTestFromText(
        vals.title.trim() || "Chuyên đề Xuất nhập khẩu",
        vals.rawBody.trim()
      );
      renderAdminElearningTab(body, vals);
      showToast("Đã tự động trích xuất 3 câu hỏi Mini Test vào các ô ở Bước 2! Chị có thể xem hoặc sửa tùy ý.");
    });

    document.getElementById("addManualQuestionBtn").addEventListener("click", () => {
      syncMiniTestDomToState(body);
      const vals = getCurrentLessonFormValues();
      const nextNum = state.generatedMiniTestDraft.length + 1;
      state.generatedMiniTestDraft.push({
        q: {
          vi: `Câu ${nextNum}: Nhập nội dung câu hỏi trắc nghiệm số ${nextNum}...`,
          en: `Q${nextNum}: Enter question ${nextNum}...`
        },
        options: {
          vi: ["A. Phương án A", "B. Phương án B", "C. Phương án C"],
          en: ["A. Option A", "B. Option B", "C. Option C"]
        },
        correctIndex: 0,
        explanation: {
          vi: "Giải thích căn cứ pháp lý và thực tế cho đáp án đúng.",
          en: "Explanation for the correct answer."
        }
      });
      renderAdminElearningTab(body, vals);
      showToast(`Đã thêm khung Câu hỏi số ${nextNum}!`);
    });

    body.querySelectorAll("[data-del-qindex]").forEach((btn) => {
      btn.addEventListener("click", () => {
        syncMiniTestDomToState(body);
        const vals = getCurrentLessonFormValues();
        const idx = parseInt(btn.dataset.delQindex, 10);
        if (state.generatedMiniTestDraft.length <= 1) {
          showToast("Mỗi chuyên đề cần có ít nhất 1 câu hỏi Mini Test.");
          return;
        }
        state.generatedMiniTestDraft.splice(idx, 1);
        renderAdminElearningTab(body, vals);
      });
    });

    const newCourseForm = document.getElementById("cmsNewCourseForm");
    if (newCourseForm) {
      newCourseForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const title = document.getElementById("cmsNewCourseTitle").value.trim();
        const badge = document.getElementById("cmsNewCourseBadge").value.trim() || "Chuyên đề ThuysTalk";
        const desc = document.getElementById("cmsNewCourseDesc").value.trim() || "Tài liệu chuyên sâu & bài tập tình huống thực tế.";
        if (!title) return;
        const newCourse = {
          id: "course-custom-" + Date.now(),
          badge: { vi: badge, en: badge },
          meta: { vi: "0 Bài giảng · Đang cập nhật", en: "0 Lessons · Updating" },
          title: { vi: title, en: title },
          desc: { vi: desc, en: desc },
          deliverable: { vi: "Tài liệu chuyên đề thực chiến", en: "Practical course module" },
          photoSlot: "aboutSpeaker",
          lessons: [],
          isDemo: false
        };
        const ok = await persistCmsDoc("courses", newCourse.id, newCourse);
        if (!ok) return;
        state.courses.unshift(newCourse);
        saveCollection(STORAGE_KEYS.COURSES, state.courses);
        renderAll();
        renderAdminStudioModal();
        showToast(`Đã tạo chuyên đề "${title}" thành công!`);
      });
    }

    const courseAttEditor = initAttachmentsEditor(document.getElementById("cmsCourseAttachmentsEditor"));
    const courseAttSel = document.getElementById("cmsCourseAttSelect");
    async function loadCourseAttachmentsToEditor(courseId) {
      if (!courseAttEditor || !courseId) return;
      const targetCourse = state.courses.find((c) => c.id === courseId);
      courseAttEditor.setItems(getPublicAttachments(targetCourse));
      if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady() && typeof window.ThuysTalkFirebase.fetchDocLinks === "function") {
        const fetched = await window.ThuysTalkFirebase.fetchDocLinks("course", courseId);
        if (Array.isArray(fetched) && fetched.length && courseAttSel && courseAttSel.value === courseId) {
          courseAttEditor.setItems(fetched);
        }
      }
    }
    if (courseAttSel && courseAttEditor) {
      loadCourseAttachmentsToEditor(courseAttSel.value);
      courseAttSel.addEventListener("change", () => loadCourseAttachmentsToEditor(courseAttSel.value));
    }
    const saveCourseAttsBtn = document.getElementById("cmsSaveCourseAttsBtn");
    if (saveCourseAttsBtn && courseAttSel && courseAttEditor) {
      saveCourseAttsBtn.addEventListener("click", async () => {
        const cid = courseAttSel.value;
        const course = state.courses.find((c) => c.id === cid);
        if (!course) return;
        const attRes = courseAttEditor.validateAndCollect();
        if (!attRes.ok) {
          showToast(attRes.error);
          return;
        }
        const hadAtts = Array.isArray(course.attachments) && course.attachments.length > 0;
        const linksOk = await persistCmsDocLinks("course", cid, attRes, hadAtts);
        if (!linksOk) return;
        const prevAtts = course.attachments ? course.attachments.slice() : [];
        course.attachments = attRes.publicAttachments;
        course.isDemo = false;
        const savedOk = await persistCmsDoc("courses", course.id, course);
        if (!savedOk) {
          course.attachments = prevAtts;
          return;
        }
        saveCollection(STORAGE_KEYS.COURSES, state.courses);
        renderAll();
        showToast(`Đã lưu ${attRes.publicAttachments.length} tài liệu tải về cho chuyên đề!`);
      });
    }

    body.querySelectorAll("[data-del-course]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const cid = btn.dataset.delCourse;
        const ok = await removeCmsDoc("courses", cid);
        if (!ok) return;
        if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady() && typeof window.ThuysTalkFirebase.deleteDocLinks === "function") {
          window.ThuysTalkFirebase.deleteDocLinks("course", cid);
        }
        state.courses = state.courses.filter((c) => c.id !== cid);
        saveCollection(STORAGE_KEYS.COURSES, state.courses);
        renderAll();
        renderAdminStudioModal();
        showToast("Đã xóa chuyên đề.");
      });
    });

    document.getElementById("cmsNewLessonForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      syncMiniTestDomToState(body);
      const courseId = document.getElementById("cmsLessonCourseId").value;
      const title = document.getElementById("cmsLessonTitle").value.trim();
      const rawBody = lessonEditor ? lessonEditor.getHtml() : "";
      const exercise = document.getElementById("cmsLessonExercise").value.trim();

      const course = state.courses.find((c) => c.id === courseId);
      if (!course) {
        showToast("Vui lòng tạo hoặc chọn một chuyên đề trước khi lưu tài liệu.");
        return;
      }

      const legalRes = readLegalFieldsFromCms("cmsLessonLegal");
      if (!legalRes.ok) {
        showToast(legalRes.error);
        return;
      }

      const miniTest = JSON.parse(JSON.stringify(state.generatedMiniTestDraft));
      const formattedBody = sanitizeRichHtml(formatRawOrHtmlContent(rawBody));
      const plainSummary = rawBody.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

      if (!Array.isArray(course.lessons)) course.lessons = [];
      course.lessons.push({
        id: "lesson-" + Date.now(),
        title: { vi: title, en: title },
        duration: "",
        summary: { vi: plainSummary.slice(0, 140) + "...", en: plainSummary.slice(0, 140) + "..." },
        content: { vi: formattedBody, en: formattedBody },
        miniTest,
        exercise: { vi: exercise, en: exercise },
        legalBasis: legalRes.legalBasis,
        lastUpdated: legalRes.lastUpdated,
        validityStatus: legalRes.validityStatus
      });

      course.isDemo = false;
      course.meta = {
        vi: `Tài liệu chuyên đề · Bộ Mini Test ${miniTest.length} câu · Thực hành`,
        en: `${course.lessons.length} Lessons · ${miniTest.length}-Question Mini Test · Practical`
      };

      const ok = await persistCmsDoc("courses", course.id, course);
      if (!ok) {
        course.lessons.pop();
        return;
      }

      state.generatedMiniTestDraft = getDefaultMiniTestDraft();
      saveCollection(STORAGE_KEYS.COURSES, state.courses);
      renderAll();
      renderAdminStudioModal();
      showToast(`Đã lưu tài liệu "${title}" kèm Bộ Mini Test (${miniTest.length} câu) thành công!`);
    });

    body.querySelectorAll("[data-del-lesson]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const lid = btn.dataset.delLesson;
        const cid = btn.dataset.parentCourse;
        const course = state.courses.find((c) => c.id === cid);
        if (!course) return;
        const prevLessons = course.lessons ? course.lessons.slice() : [];
        course.lessons = prevLessons.filter((l) => l.id !== lid);
        const ok = await persistCmsDoc("courses", course.id, course);
        if (!ok) {
          course.lessons = prevLessons;
          return;
        }
        saveCollection(STORAGE_KEYS.COURSES, state.courses);
        renderAll();
        renderAdminStudioModal();
        showToast("Đã xóa tài liệu.");
      });
    });
  }

  // --- TAB 5: AI KNOWLEDGE BASE & INTERNAL BRIDGE SOURCES ---
  function renderAdminAiKbTab(body) {
    const kbRows = state.aiKb
      .map(
        (item, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td style="font-weight:700; color:var(--jade-800);">${escapeHtml(item.topic)}${getDemoItemTagHtml("ai_kb", item)}</td>
        <td style="font-size:0.76rem; color:var(--ink-600);">${escapeHtml(item.keywords)}</td>
        <td style="font-size:0.78rem;">${escapeHtml((item.answer || "").slice(0, 110))}...</td>
        <td>
          <button type="button" class="btn btn-danger btn-sm" data-del-kb="${escapeHtml(item.id)}">Xóa</button>
        </td>
      </tr>`
      )
      .join("");

    body.innerHTML = `
      <div class="cms-panel-box" style="margin-bottom:18px; border-color:var(--jade-500); background:var(--jade-50);">
        <h4 style="color:var(--jade-900); margin-bottom:6px;">Cấu Hình API Trung Gian Kết Nối Kho Dữ Liệu Pháp Lý Nội Bộ</h4>
        <p style="font-size:0.8rem; color:var(--ink-600); margin-bottom:10px;">
          Trình duyệt Web truyền câu hỏi qua <strong>API Trung Gian</strong> này để tra cứu trực tiếp kho văn bản gốc của Chị (ẩn hoàn toàn nguồn kỹ thuật phía sau đối với người dùng bên ngoài).
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
          <input
            type="text"
            id="cmsBridgeUrlInput"
            class="form-control"
            style="flex:1; min-width:280px; background:#FFFFFF;"
            value="${escapeHtml(state.notebookBridgeUrl)}"
            placeholder="https://your-tunnel-url.trycloudflare.com"
          />
          <button type="button" class="btn btn-jade btn-sm" id="cmsSaveBridgeUrlBtn">
            Lưu URL API Trung Gian
          </button>
          <button type="button" class="btn btn-outline-orange btn-sm" id="cmsTestBridgeBtn">
            Kiểm tra kết nối API
          </button>
        </div>
        <div id="cmsBridgeStatusMsg" style="font-size:0.78rem; font-weight:700; color:var(--jade-800); margin-top:8px;"></div>
      </div>

      <div class="cms-panel-box" style="margin-bottom:18px; border-color:var(--orange-400); background:#FFFBF7;">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
          <div>
            <h4 style="color:var(--jade-900); margin-bottom:4px;">Tài Liệu Huấn Luyện AI Kiểm Tra Bộ Chứng Từ (Card 04)</h4>
            <p style="font-size:0.8rem; color:var(--ink-600); margin:0;">
              Cung cấp quy tắc đối chiếu chéo &amp; tài liệu mẫu để AI học trước khi đánh giá Hợp đồng, Invoice, Packing List, B/L, C/O cho khách hàng.
            </p>
          </div>
          <label class="btn btn-jade btn-sm" style="cursor:pointer;">
            Tải lên tài liệu huấn luyện (.pdf / .docx / .xlsx / .txt)
            <input type="file" id="cmsDocTrainingUploadInput" accept=".txt,.md,.csv,.xlsx,.docx,.pdf" style="display:none;" />
          </label>
        </div>
        <div class="form-group" style="margin-bottom:10px;">
          <label for="cmsDocCheckRulesInput">Bộ quy tắc kiểm tra chứng từ cốt lõi (AI ưu tiên áp dụng trước tiên)</label>
          <textarea
            id="cmsDocCheckRulesInput"
            class="form-control"
            rows="4"
            style="background:#FFFFFF;"
            placeholder="Ví dụ: 1. Đối chiếu tên Shipper/Consignee và số Invoice giữa B/L - Invoice - Packing List...&#10;2. Kiểm tra điều kiện Incoterms 2020 khớp với cước vận tải và bảo hiểm..."
          ></textarea>
        </div>
        <div id="cmsDocTrainingList" style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px;"></div>
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="cmsSaveDocRulesBtn">
            Lưu Quy Tắc &amp; Tài Liệu Huấn Luyện AI Chứng Từ
          </button>
          <span id="cmsDocRulesStatusMsg" style="font-size:0.78rem; font-weight:700; color:var(--jade-800);"></span>
        </div>
      </div>

      <div class="cms-panel-box">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <div>
            <h4 style="color:var(--jade-900);">Nạp Nguồn Dữ Liệu Mới Cho Trợ Lý AI Pháp Lý ThuysTalk</h4>
            <p style="font-size:0.8rem; color:var(--ink-600);">Mọi kiến thức hoặc văn bản pháp lý Chị thêm vào đây sẽ được AI học ngay lập tức để trả lời khách truy cập trong 0.1 giây.</p>
          </div>
          <label class="btn btn-jade btn-sm" style="cursor:pointer;">
            Nạp từ file (.txt / .md / .json)
            <input type="file" id="cmsImportKbFileInput" accept=".txt,.md,.json" style="display:none;" />
          </label>
        </div>

        <form id="cmsNewKbForm">
          <div class="form-row-2">
            <div class="form-group">
              <label>Chủ đề / Tên văn bản pháp lý hoặc câu hỏi thường gặp *</label>
              <input type="text" id="cmsKbTopic" class="form-control" required placeholder="VD: Quy định kiểm tra chuyên ngành mặt hàng thực phẩm bảo vệ sức khỏe..." />
            </div>
            <div class="form-group">
              <label>Phân nhóm Chuyên đề Pháp lý ThuysTalk</label>
              <select id="cmsKbBranch" class="form-control">
                <option value="Cẩm Nang Pháp Lý ThuysTalk · Chuyên đề A (Tra Mã HS Code Theo 6 Quy Tắc)">Chuyên đề A: Hướng Dẫn Tra Mã HS Code Theo 6 Quy Tắc</option>
                <option value="Cẩm Nang Pháp Lý ThuysTalk · Chuyên đề B (Kiểm Soát Xuất Khẩu Trung Quốc 2026)">Chuyên đề B: Hàng Hóa Kiểm Soát Xuất Khẩu Trung Quốc 2026</option>
                <option value="Cẩm Nang Pháp Lý ThuysTalk · Chuyên đề C (Thủ Tục Kiểm Soát Chuyên Ngành)">Chuyên đề C: Thủ Tục Kiểm Soát Hàng Hóa Chuyên Ngành</option>
                <option value="Cẩm Nang Pháp Lý ThuysTalk · Chuyên đề D (Hàng Rủi Ro & Quyết Định 31/2026)">Chuyên đề D: Cẩm Nang Hàng Rủi Ro Từ 1/7/2026</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Các từ khóa nhận diện (Cách nhau bằng dấu phẩy) *</label>
            <input type="text" id="cmsKbKeywords" class="form-control" required placeholder="VD: thực phẩm chức năng, an toàn thực phẩm, công bố, nghị định 15" />
          </div>
          <div class="form-group">
            <label>Nội dung câu trả lời chuẩn xác để AI phản hồi *</label>
            <textarea id="cmsKbAnswer" class="form-control" rows="4" required placeholder="Nhập kết luận, căn cứ pháp lý và lưu ý thực tế để AI trả lời người dùng..."></textarea>
          </div>
          ${renderLegalFieldsCmsMarkup("cmsKbLegal")}
          <button type="submit" class="btn btn-primary btn-sm">Lưu vào Kho Nguồn Tri Thức AI</button>
        </form>
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
        <h4 style="margin:0;">Kho Nguồn Tri Thức AI Pháp Lý hiện tại (${state.aiKb.length} nguồn)</h4>
        ${renderDemoCounterBadge("ai_kb", state.aiKb)}
      </div>
      <table class="cms-list-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Chủ đề tri thức</th>
            <th>Từ khóa</th>
            <th>Trích đoạn câu trả lời</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>${kbRows}</tbody>
      </table>
    `;

    document.getElementById("cmsSaveBridgeUrlBtn").addEventListener("click", () => {
      const val = document.getElementById("cmsBridgeUrlInput").value.trim();
      if (!val) return;
      state.notebookBridgeUrl = val;
      localStorage.setItem(STORAGE_KEYS.BRIDGE_URL, val);
      if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady()) {
        window.ThuysTalkFirebase.saveSiteSettings("ai_bridge", { url: val }).catch((err) => {
          console.warn("Cloud Firestore auto-sync error for ai_bridge:", err);
        });
      }
      showToast("Đã lưu & đồng bộ địa chỉ URL API Trung Gian!");
    });

    document.getElementById("cmsTestBridgeBtn").addEventListener("click", async () => {
      const val = document.getElementById("cmsBridgeUrlInput").value.trim();
      const customBase = normalizeBridgeBaseUrl(val);
      const statusUrl = customBase ? `${customBase}/api/notebook-status` : getApiUrl("/api/notebook-status");
      const msgEl = document.getElementById("cmsBridgeStatusMsg");
      if (!statusUrl) {
        msgEl.textContent = "Chưa có địa chỉ API Trung Gian HTTPS hợp lệ để kiểm tra.";
        return;
      }
      msgEl.textContent = "Đang kiểm tra kết nối tới API Trung Gian (" + statusUrl + ")...";
      try {
        const res = await fetch(statusUrl);
        if (res.ok) {
          const info = await res.json();
          msgEl.textContent = `Kết nối THÀNH CÔNG: ${info.service} | Trạng thái động cơ tra cứu: Sẵn sàng.`;
        } else {
          msgEl.textContent = "API Trung Gian phản hồi mã lỗi HTTP " + res.status;
        }
      } catch (e) {
        msgEl.textContent = "Chưa kết nối được API Trung Gian. Hãy mở file chay_web_thuystalk.bat để bật server_thuystalk.py tại cổng 8099.";
      }
    });

    document.getElementById("cmsNewKbForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const topic = document.getElementById("cmsKbTopic").value.trim();
      const notebookBranch = document.getElementById("cmsKbBranch").value;
      const keywords = document.getElementById("cmsKbKeywords").value.trim();
      const answer = document.getElementById("cmsKbAnswer").value.trim();

      const legalRes = readLegalFieldsFromCms("cmsKbLegal");
      if (!legalRes.ok) {
        showToast(legalRes.error);
        return;
      }

      const newKb = {
        id: "kb-" + Date.now(),
        notebookBranch,
        topic,
        keywords,
        answer,
        legalBasis: legalRes.legalBasis,
        lastUpdated: legalRes.lastUpdated,
        validityStatus: legalRes.validityStatus,
        isDemo: false
      };
      const ok = await persistCmsDoc("ai_kb", newKb.id, newKb);
      if (!ok) return;

      state.aiKb.unshift(newKb);
      saveCollection(STORAGE_KEYS.AI_KB, state.aiKb);
      renderAdminStudioModal();
      showToast("Đã nạp nguồn tri thức mới vào Trợ lý AI ThuysTalk!");
    });

    document.getElementById("cmsImportKbFileInput").addEventListener("change", (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (e) => {
        const text = String(e.target.result || "").trim();
        if (!text) return;
        const newKb = {
          id: "kb-file-" + Date.now(),
          notebookBranch: "Kho Tri Thức Pháp Lý ThuysTalk · " + file.name,
          topic: file.name.replace(/\.[^.]+$/, ""),
          keywords: file.name.toLowerCase() + ", " + text.slice(0, 120).toLowerCase(),
          answer: text.slice(0, 2500),
          isDemo: false
        };
        const ok = await persistCmsDoc("ai_kb", newKb.id, newKb);
        if (!ok) return;
        state.aiKb.unshift(newKb);
        saveCollection(STORAGE_KEYS.AI_KB, state.aiKb);
        renderAdminStudioModal();
        showToast(`Đã nạp tệp "${file.name}" vào Nguồn dữ liệu AI!`);
      };
      reader.readAsText(file, "utf-8");
    });

    body.querySelectorAll("[data-del-kb]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.delKb;
        const ok = await removeCmsDoc("ai_kb", id);
        if (!ok) return;
        state.aiKb = state.aiKb.filter((k) => k.id !== id);
        saveCollection(STORAGE_KEYS.AI_KB, state.aiKb);
        renderAdminStudioModal();
        showToast("Đã xóa mục dữ liệu AI.");
      });
    });

    // Document Checker Training Rules & Uploaded Docs (Firestore site_settings/doc_checker_rules)
    (function initAdminDocCheckerTraining() {
      const DOC_RULES_STORAGE_KEY = "thuystalk_doc_checker_rules_v1";
      const rulesInput = document.getElementById("cmsDocCheckRulesInput");
      const listEl = document.getElementById("cmsDocTrainingList");
      const uploadInp = document.getElementById("cmsDocTrainingUploadInput");
      const saveBtn = document.getElementById("cmsSaveDocRulesBtn");
      const statusMsg = document.getElementById("cmsDocRulesStatusMsg");
      if (!rulesInput || !listEl || !saveBtn) return;

      let trainingDocs = [];

      const renderTrainingDocs = () => {
        if (!trainingDocs.length) {
          listEl.innerHTML =
            '<div style="font-size:0.78rem; color:var(--ink-500); font-style:italic;">Chưa có tài liệu huấn luyện đính kèm thêm (AI vẫn dùng quy tắc bạn nhập ở trên và bộ quy tắc chuẩn XNK).</div>';
          return;
        }
        listEl.innerHTML = trainingDocs
          .map(
            (doc, idx) => `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 12px; border-radius:10px; background:#FFFFFF; border:1px solid var(--ink-200);">
            <div style="min-width:0; flex:1;">
              <div style="font-size:0.82rem; font-weight:700; color:var(--jade-900);">${escapeHtml(doc.title || "Tài liệu " + (idx + 1))}</div>
              <div style="font-size:0.72rem; color:var(--ink-500);">${escapeHtml(String((doc.content || "").length))} ký tự · ${escapeHtml(String(doc.updatedAt || "").slice(0, 10))}</div>
            </div>
            <button type="button" class="btn btn-danger btn-sm" data-del-doc-training="${idx}">Xóa</button>
          </div>`
          )
          .join("");

        listEl.querySelectorAll("[data-del-doc-training]").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const idx = Number(btn.dataset.delDocTraining);
            if (Number.isNaN(idx)) return;
            trainingDocs.splice(idx, 1);
            renderTrainingDocs();
            await persistDocRules();
          });
        });
      };

      const persistDocRules = async () => {
        const payload = {
          rulesText: rulesInput.value.trim(),
          trainingDocs: trainingDocs.slice(0, 12),
          updatedAt: new Date().toISOString()
        };
        try {
          localStorage.setItem(DOC_RULES_STORAGE_KEY, JSON.stringify(payload));
        } catch (err) {
          console.warn("localStorage save warning:", err);
        }
        if (window.ThuysTalkFirebase && window.ThuysTalkFirebase.isReady() && typeof window.ThuysTalkFirebase.saveSiteSettings === "function") {
          try {
            await window.ThuysTalkFirebase.saveSiteSettings("doc_checker_rules", payload);
            if (statusMsg) statusMsg.textContent = "Đã lưu & đồng bộ quy tắc huấn luyện AI lên Cloud!";
            showToast("Đã cập nhật tài liệu huấn luyện AI Kiểm tra Chứng từ!");
            return;
          } catch (err) {
            if (statusMsg) statusMsg.textContent = "Lỗi đồng bộ Cloud: " + (err && err.message ? err.message : err);
            showToast("Không lưu được lên Cloud Firestore.");
            return;
          }
        }
        if (statusMsg) statusMsg.textContent = "Đã lưu quy tắc cục bộ (Local Mode).";
        showToast("Đã lưu quy tắc AI Kiểm tra Chứng từ!");
      };

      const loadDocRules = async () => {
        try {
          const cached = JSON.parse(localStorage.getItem(DOC_RULES_STORAGE_KEY) || "null");
          if (cached && typeof cached === "object") {
            rulesInput.value = cached.rulesText || "";
            trainingDocs = Array.isArray(cached.trainingDocs) ? cached.trainingDocs : [];
          }
        } catch (e) {
          // ignore local cache parse error
        }
        if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.fetchSiteSettings === "function") {
          try {
            const remote = await window.ThuysTalkFirebase.fetchSiteSettings("doc_checker_rules");
            if (remote && typeof remote === "object") {
              rulesInput.value = remote.rulesText || "";
              trainingDocs = Array.isArray(remote.trainingDocs) ? remote.trainingDocs : [];
              if (statusMsg) statusMsg.textContent = "Đã tải quy tắc mới nhất từ Cloud.";
            }
          } catch (e) {
            // keep cached data
          }
        }
        renderTrainingDocs();
      };

      saveBtn.addEventListener("click", persistDocRules);

      if (uploadInp) {
        uploadInp.addEventListener("change", async (ev) => {
          const file = ev.target.files && ev.target.files[0];
          ev.target.value = "";
          if (!file) return;
          const ext = (file.name.split(".").pop() || "").toLowerCase();
          if (statusMsg) statusMsg.textContent = `Đang đọc tài liệu "${file.name}"...`;

          try {
            let parsedTitle = file.name.replace(/\.[^.]+$/, "");
            let parsedContent = "";

            if (["txt", "md", "csv"].includes(ext)) {
              parsedContent = await file.text();
            } else {
              const parseApi = getApiUrl("/api/parse-doc-training");
              if (!parseApi) {
                throw new Error("Cần bật Server Local / API Trung Gian để đọc file PDF, DOCX, XLSX (hoặc tải lên .txt/.md).");
              }
              const base64Str = await new Promise((resolve, reject) => {
                const rd = new FileReader();
                rd.onload = () => {
                  const res = String(rd.result || "");
                  resolve(res.includes(",") ? res.split(",")[1] : res);
                };
                rd.onerror = () => reject(new Error("Không đọc được tệp đã chọn."));
                rd.readAsDataURL(file);
              });
              const headers = { "Content-Type": "application/json" };
              if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getIdToken === "function") {
                const tok = await window.ThuysTalkFirebase.getIdToken(false).catch(() => null);
                if (tok) headers.Authorization = "Bearer " + tok;
              }
              const resp = await fetch(parseApi, {
                method: "POST",
                headers,
                body: JSON.stringify({ filename: file.name, contentBase64: base64Str })
              });
              const data = await resp.json().catch(() => ({}));
              if (!resp.ok || !data.ok) {
                throw new Error(data.error || `Không trích xuất được nội dung (HTTP ${resp.status}).`);
              }
              parsedTitle = data.title || parsedTitle;
              parsedContent = data.content || "";
            }

            parsedContent = String(parsedContent || "").trim().slice(0, 8000);
            if (!parsedContent) {
              throw new Error("Tài liệu không có nội dung chữ để AI học.");
            }
            trainingDocs.unshift({
              id: "doc-rule-" + Date.now(),
              title: parsedTitle,
              content: parsedContent,
              updatedAt: new Date().toISOString()
            });
            trainingDocs = trainingDocs.slice(0, 12);
            renderTrainingDocs();
            await persistDocRules();
          } catch (err) {
            if (statusMsg) statusMsg.textContent = err && err.message ? err.message : "Lỗi đọc tài liệu.";
            showToast(err && err.message ? err.message : "Lỗi đọc tài liệu huấn luyện.");
          }
        });
      }

      loadDocRules();
    })();
  }

  function csvSafeCell(v) {
    const raw = v === null || v === undefined ? "" : String(v);
    const safe = /^[=+\-@\t\r]/.test(raw) ? "'" + raw : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function buildCsvFromRows(rows) {
    return (
      "\uFEFF" +
      rows
        .map((r) => (Array.isArray(r) ? r : []).map((cell) => csvSafeCell(cell)).join(","))
        .join("\r\n")
    );
  }

  // --- TAB 6: LEADS & FULL CMS BACKUP (POWERED DIRECTLY BY CLOUD FIRESTORE) ---
  function renderAdminLeadsTab(body) {
    let currentLearners = Array.isArray(state.adminLearners) ? [...state.adminLearners] : [];
    let currentLeads = Array.isArray(state.adminLeads) ? [...state.adminLeads] : [];

    function buildLearnersTableHtml(learners) {
      if (!learners || learners.length === 0) {
        return `<tr><td colspan="8" style="padding:18px; text-align:center; color:var(--ink-500);">Chưa có tài khoản người dùng đăng ký mới trên Cloud Firestore. Bấm 'Làm mới từ Cloud Firestore' để tải dữ liệu.</td></tr>`;
      }
      return learners
        .map((l, i) => {
          const name = l.name || l.displayName || "Người dùng";
          const email = l.email || "-";
          const phone = l.phone || "-";
          const company = l.company || l.role || "ThuysTalk Member";
          const dateStr =
            l.registeredAt ||
            (l.createdAt
              ? typeof l.createdAt.toDate === "function"
                ? l.createdAt.toDate().toLocaleString("vi-VN")
                : String(l.createdAt)
              : "Mới");
          const verifiedBadge =
            l.emailVerified === true
              ? `<span class="badge" style="background:#059669; color:#fff; font-weight:700; font-size:0.75rem;">Đã xác thực</span>`
              : `<span class="badge" style="background:#6B7280; color:#fff; font-weight:700; font-size:0.75rem;">Chưa kích hoạt</span>`;

          let progressDisplay = `<span style="color:var(--ink-600); font-size:0.8rem;">0% (Mới)</span>`;
          if (l.progress && typeof l.progress === "object") {
            const completedCount = Object.keys(l.progress).filter((k) => l.progress[k]).length;
            if (completedCount > 0) {
              progressDisplay = `<span style="color:#059669; font-weight:700; font-size:0.8rem;">Đã học ${completedCount} bài</span>`;
            }
          }

          return `
            <tr>
              <td style="text-align:center;">${i + 1}</td>
              <td style="font-weight:700; color:var(--ink-900);">${escapeHtml(name)}</td>
              <td style="color:var(--jade-700); font-weight:700;">${escapeHtml(email)}</td>
              <td>${escapeHtml(phone)}</td>
              <td>${escapeHtml(company)}</td>
              <td style="font-size:0.8rem; color:var(--ink-600);">${escapeHtml(dateStr)}</td>
              <td>${verifiedBadge}</td>
              <td>${progressDisplay}</td>
            </tr>
          `;
        })
        .join("");
    }

    function buildLeadsTableHtml(leads) {
      if (!leads || leads.length === 0) {
        return `<tr><td colspan="8" style="padding:18px; text-align:center; color:var(--ink-500);">Chưa có lịch sử lưu hoặc tải tài liệu nào được ghi nhận.</td></tr>`;
      }
      return leads
        .map((ld, i) => {
          const name = ld.name || "Khách hàng";
          const email = ld.email || "-";
          const phone = ld.phone || "-";
          const topicBase = ld.itemTitle || ld.docTitle || ld.topic || "Tài liệu chuyên môn";
          const topic = ld.fileName ? `${topicBase} (${ld.fileName})` : topicBase;
          const rawType = String(ld.type || (ld.itemTitle || ld.docTitle ? "download" : "Tư vấn 1-1"));
          const isConsult = rawType.includes("Tư vấn");
          const typeBadge = isConsult
            ? `<span class="badge" style="background:#EA580C; color:#fff; font-weight:700; font-size:0.75rem;">Tư Vấn 1-1</span>`
            : `<span class="badge" style="background:#0284C7; color:#fff; font-weight:700; font-size:0.75rem;">Tải Tài Liệu</span>`;
          let timeStr = ld.requestedAt || ld.timestamp || "";
          if (!timeStr && ld.createdAt) {
            timeStr =
              typeof ld.createdAt.toDate === "function"
                ? ld.createdAt.toDate().toLocaleString("vi-VN")
                : String(ld.createdAt);
          }
          if (!timeStr) timeStr = "-";
          const status =
            ld.status ||
            (ld.type === "download"
              ? ld.fileName
                ? `Đã tải: ${ld.fileName}`
                : "Đã ghi nhận lượt tải"
              : "Đã ghi nhận");

          return `
            <tr>
              <td style="text-align:center;">${i + 1}</td>
              <td style="font-weight:700; color:var(--ink-900);">${escapeHtml(name)}</td>
              <td style="color:var(--jade-700); font-weight:700;">${escapeHtml(email)}</td>
              <td>${escapeHtml(phone)}</td>
              <td>${escapeHtml(topic)}</td>
              <td>${typeBadge}</td>
              <td style="font-size:0.8rem; color:var(--ink-600);">${escapeHtml(timeStr)}</td>
              <td style="color:#059669; font-weight:700; font-size:0.82rem;">${escapeHtml(status)}</td>
            </tr>
          `;
        })
        .join("");
    }

    body.innerHTML = `
      <div class="cms-panel-box" style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px;">
        <div>
          <strong style="color:var(--jade-900);">Sao lưu &amp; Khôi phục Toàn bộ Dữ liệu Quản trị Website (Full CMS JSON)</strong>
          <p style="font-size:0.8rem; color:var(--ink-600);">Xuất toàn bộ Ảnh, Bài viết, Video YouTube, Tài liệu & Mini Test và Nguồn dữ liệu AI ra 1 tệp JSON duy nhất.</p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-jade btn-sm" id="exportFullCmsBtn">Xuất toàn bộ cấu hình CMS (.json)</button>
          <button type="button" class="btn btn-primary btn-sm" id="exportLearnersCsvBtn">Xuất danh sách Người dùng mới (.csv)</button>
          <button type="button" class="btn btn-outline btn-sm" id="exportLeadsCsvBtn">Xuất lịch sử Học tập / Tải tài liệu (.csv)</button>
        </div>
      </div>

      <!-- Firebase Cloud Integration Card (Project: thuystalk) -->
      <div class="cms-panel-box" style="margin-top:14px; border:1.5px solid var(--jade-400); background:linear-gradient(135deg, #F0FDF4 0%, #FFFFFF 100%);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px;">
          <div>
            <div style="display:flex; align-items:center; gap:8px;">
              <span class="badge badge-jade" style="background:var(--jade-800); color:#FFF; font-weight:800;">Firebase Cloud Active</span>
              <strong style="color:var(--jade-900); font-size:0.95rem;">Cơ Sở Dữ Liệu Cloud Firestore (Bảng Trực Tuyến Đã Kích Hoạt)</strong>
            </div>
            <p style="font-size:0.82rem; color:var(--ink-700); margin-top:4px;">
              Dự án: <code style="background:rgba(0,0,0,0.06); padding:2px 6px; border-radius:4px; font-weight:700;">thuystalk</code> · 
              Khu vực máy chủ: <code style="background:rgba(0,0,0,0.06); padding:2px 6px; border-radius:4px; font-weight:700;">asia-southeast1 (Singapore)</code>
            </p>
            <p style="font-size:0.78rem; color:var(--ink-600); margin-top:2px;">
              Khóa API chính thức đã kích hoạt: <code style="background:rgba(0,0,0,0.06); padding:2px 6px; border-radius:4px; font-weight:700;">AIzaSyA3PZ3...DaEw8</code>. Tự động tách bạch Danh sách Người dùng mới và Lịch sử lưu/tải tài liệu.
            </p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-jade btn-sm" id="reloadFirestoreLeadsBtn">
              Làm mới từ Cloud Firestore
            </button>
            <a href="https://console.firebase.google.com/project/thuystalk/firestore/databases/-default-/data" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm" style="color:var(--jade-800); border-color:var(--jade-600); font-weight:700;">
              Mở Cloud Firestore Console
            </a>
          </div>
        </div>
      </div>

      <!-- PHẦN 1: DANH SÁCH NGƯỜI DÙNG ĐĂNG KÝ MỚI -->
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:24px; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
        <div>
          <h4 style="margin:0; color:var(--jade-950);" id="learnersTableHeading">
            1. Danh Sách Tài Khoản Người Dùng Đăng Ký Mới (0)
          </h4>
          <span style="font-size:0.8rem; color:var(--ink-600);">Tài khoản chính thức đăng ký qua hệ thống.</span>
        </div>
        <span id="firestoreLearnersStatus" style="font-size:0.8rem; color:var(--jade-700); font-weight:700;">Đang kết nối Cloud Firestore...</span>
      </div>

      <table class="cms-list-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Họ tên</th>
            <th>Email tài khoản</th>
            <th>SĐT / Zalo</th>
            <th>Doanh nghiệp / Vai trò</th>
            <th>Ngày đăng ký</th>
            <th>Xác thực Email</th>
            <th>Tiến độ học tập</th>
          </tr>
        </thead>
        <tbody id="adminLearnersTableBody">${buildLearnersTableHtml(currentLearners)}</tbody>
      </table>

      <!-- PHẦN 2: LỊCH SỬ NGƯỜI HỌC TẬP HAY LƯU / TẢI TÀI LIỆU -->
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:32px; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
        <div>
          <h4 style="margin:0; color:var(--orange-800);" id="leadsTableHeading">
            2. Lịch Sử Người Học Tập Hay Lưu / Tải Tài Liệu Của Người Dùng (${currentLeads.length})
          </h4>
          <span style="font-size:0.8rem; color:var(--ink-600);">Nhật ký tương tác: Người dùng / khách hàng tải tài liệu chuyên môn hoặc gửi yêu cầu tư vấn 1-1.</span>
        </div>
        <span id="firestoreLeadsStatus" style="font-size:0.8rem; color:var(--orange-700); font-weight:700;">Đồng bộ thời gian thực</span>
      </div>

      <table class="cms-list-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Họ tên người dùng</th>
            <th>Email</th>
            <th>SĐT / Zalo</th>
            <th>Nội dung tài liệu / Chủ đề tư vấn</th>
            <th>Phân loại</th>
            <th>Thời gian</th>
            <th>Trạng thái</th>
          </tr>
        </thead>
        <tbody id="adminLeadsTableBody">${buildLeadsTableHtml(currentLeads)}</tbody>
      </table>
    `;

    function refreshTablesFromData() {
      const learnersTbody = document.getElementById("adminLearnersTableBody");
      const leadsTbody = document.getElementById("adminLeadsTableBody");
      const learnersHeading = document.getElementById("learnersTableHeading");
      const leadsHeading = document.getElementById("leadsTableHeading");
      const learnersStatus = document.getElementById("firestoreLearnersStatus");
      const leadsStatus = document.getElementById("firestoreLeadsStatus");

      if (learnersTbody) learnersTbody.innerHTML = buildLearnersTableHtml(currentLearners);
      if (leadsTbody) leadsTbody.innerHTML = buildLeadsTableHtml(currentLeads);
      if (learnersHeading) learnersHeading.textContent = `1. Danh Sách Tài Khoản Người Dùng Đăng Ký Mới (${currentLearners.length})`;
      if (leadsHeading) leadsHeading.textContent = `2. Lịch Sử Người Học Tập Hay Lưu / Tải Tài Liệu Của Người Dùng (${currentLeads.length})`;
      if (learnersStatus) learnersStatus.textContent = `Đã đồng bộ (${currentLearners.length} tài khoản)`;
      if (leadsStatus) leadsStatus.textContent = `Đã đồng bộ (${currentLeads.length} lượt tải/tư vấn)`;
    }

    onAdminLeadsUpdated = (kind, list) => {
      if (kind === "learners" && Array.isArray(list)) {
        currentLearners = list;
      } else if (kind === "leads" && Array.isArray(list)) {
        currentLeads = list;
      }
      updateAdminLeadsNavBadge();
      refreshTablesFromData();
    };

    async function loadFirestoreData() {
      const learnersStatus = document.getElementById("firestoreLearnersStatus");
      if (!state.adminMode || !window.ThuysTalkFirebase || !window.ThuysTalkFirebase.isCurrentUserAdmin()) {
        return;
      }
      try {
        const [learners, leads] = await Promise.all([
          window.ThuysTalkFirebase.fetchLearners(),
          window.ThuysTalkFirebase.fetchLeads()
        ]);
        currentLearners = Array.isArray(learners) ? learners : [];
        currentLeads = Array.isArray(leads) ? leads : [];
        state.adminLearners = currentLearners;
        state.adminLeads = currentLeads;
        updateAdminLeadsNavBadge();
        refreshTablesFromData();
        initAdminProtectedListeners();
      } catch (err) {
        console.warn("loadFirestoreData notice:", err);
        if (learnersStatus) learnersStatus.textContent = "Không tải được dữ liệu Cloud Firestore.";
      }
    }

    loadFirestoreData();
    if (!window.ThuysTalkFirebase || !window.ThuysTalkFirebase.isReady()) {
      setTimeout(loadFirestoreData, 600);
      setTimeout(loadFirestoreData, 1500);
    }

    const reloadBtn = document.getElementById("reloadFirestoreLeadsBtn");
    if (reloadBtn) {
      reloadBtn.addEventListener("click", () => {
        showToast("Đang làm mới dữ liệu từ Cloud Firestore...");
        loadFirestoreData();
      });
    }

    document.getElementById("exportFullCmsBtn").addEventListener("click", () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        media: state.media,
        articles: state.articles,
        videos: state.videos,
        courses: state.courses,
        aiKb: state.aiKb
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "thuystalk-full-cms-config.json";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Đã tải xuống tệp thuystalk-full-cms-config.json!");
    });

    document.getElementById("exportLearnersCsvBtn").addEventListener("click", () => {
      const rows = [
        ["STT", "Ho ten hoc vien", "Email tai khoan", "SDT/Zalo", "Doanh nghiep / Vai tro", "Ngay dang ky", "Xac thuc Email", "Tien do hoc tap"],
        ...currentLearners.map((l, idx) => [
          idx + 1,
          l.name || l.displayName || "",
          l.email || "",
          l.phone || "",
          l.company || l.role || "",
          l.registeredAt || (l.createdAt ? (typeof l.createdAt.toDate === "function" ? l.createdAt.toDate().toLocaleString("vi-VN") : String(l.createdAt)) : ""),
          l.emailVerified ? "Da xac thuc" : "Chua kich hoat",
          l.progress ? Object.keys(l.progress).filter((k) => l.progress[k]).length + " bai" : "0%"
        ])
      ];
      const csv = buildCsvFromRows(rows);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `thuystalk-danh-sach-nguoi-dung-moi-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Đã tải xuống danh sách người dùng đăng ký mới (.csv)!");
    });

    document.getElementById("exportLeadsCsvBtn").addEventListener("click", () => {
      const rows = [
        ["STT", "Ho ten nguoi dung", "Email", "SDT/Zalo", "Noi dung tai lieu / Chu de tu van", "Ten file", "Loai muc", "Ma muc", "Phan loai", "Thoi gian", "Trang thai"],
        ...currentLeads.map((ld, idx) => {
          const timeVal =
            ld.requestedAt ||
            ld.timestamp ||
            (ld.createdAt
              ? typeof ld.createdAt.toDate === "function"
                ? ld.createdAt.toDate().toLocaleString("vi-VN")
                : String(ld.createdAt)
              : "");
          return [
            idx + 1,
            ld.name || "",
            ld.email || "",
            ld.phone || "",
            ld.itemTitle || ld.docTitle || ld.topic || "",
            ld.fileName || "",
            ld.itemType || "",
            ld.itemId || "",
            ld.type || "download",
            timeVal,
            ld.status || (ld.type === "download" ? "Da ghi nhan luot tai" : "Da ghi nhan")
          ];
        })
      ];
      const csv = buildCsvFromRows(rows);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `thuystalk-lich-su-tai-lieu-tu-van-${Date.now()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Đã tải xuống lịch sử học tập & tải tài liệu (.csv)!");
    });
  }

  function estimateDataUrlBytes(dataUrl) {
    const s = String(dataUrl || "");
    const commaIdx = s.indexOf(",");
    if (commaIdx < 0) return s.length;
    const b64 = s.slice(commaIdx + 1).trim();
    const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.ceil((b64.length * 3) / 4) - pad);
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error("Chưa chọn tệp ảnh."));
        return;
      }
      const isImg =
        (file.type && file.type.startsWith("image/")) ||
        /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name || "");
      if (!isImg) {
        reject(new Error("Chỉ hỗ trợ tệp hình ảnh (JPG, PNG, WEBP)."));
        return;
      }

      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Không đọc được tệp ảnh."));
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = () => reject(new Error("Tệp ảnh không hợp lệ hoặc bị hỏng."));
        img.onload = () => {
          const maxWidth = 1600;
          let targetW = img.width || 800;
          let targetH = img.height || 600;
          if (targetW > maxWidth) {
            targetH = Math.max(1, Math.round((targetH * maxWidth) / targetW));
            targetW = maxWidth;
          }

          function encodeAt(w, h, mime, q) {
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0, w, h);
            let out = canvas.toDataURL(mime, q);
            if (mime === "image/webp" && !out.startsWith("data:image/webp")) {
              out = canvas.toDataURL("image/jpeg", q);
            }
            return {
              dataUrl: out,
              width: w,
              height: h,
              bytes: estimateDataUrlBytes(out)
            };
          }

          const targetBytes = 300 * 1024;
          const hardLimitBytes = 600 * 1024;
          let best = encodeAt(targetW, targetH, "image/webp", 0.8);

          const attempts = [
            [1.0, 0.68],
            [1.0, 0.55],
            [1.0, 0.42],
            [0.75, 0.72],
            [0.75, 0.55],
            [0.55, 0.65],
            [0.55, 0.45]
          ];
          for (const [scaleFactor, quality] of attempts) {
            if (best.bytes <= targetBytes) break;
            const w = Math.max(120, Math.round(targetW * scaleFactor));
            const h = Math.max(120, Math.round(targetH * scaleFactor));
            best = encodeAt(w, h, "image/webp", quality);
          }

          if (best.bytes > hardLimitBytes) {
            reject(
              new Error(
                `Ảnh sau khi nén vẫn còn ${Math.round(best.bytes / 1024)} KB (vượt quá giới hạn 600 KB). Vui lòng cắt nhỏ ảnh hoặc giảm độ phân giải trước khi tải lên.`
              )
            );
            return;
          }

          resolve(best);
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadAndRegisterImage(file) {
    const compressed = await compressImageFile(file);
    const mediaId =
      "med_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    cacheMediaDataUrl(mediaId, compressed.dataUrl);
    if (
      window.ThuysTalkFirebase &&
      window.ThuysTalkFirebase.isReady() &&
      typeof window.ThuysTalkFirebase.saveMediaImage === "function"
    ) {
      const ok = await window.ThuysTalkFirebase.saveMediaImage(mediaId, compressed);
      if (!ok) {
        const errDetail =
          typeof window.ThuysTalkFirebase.getLastError === "function"
            ? window.ThuysTalkFirebase.getLastError()
            : "";
        throw new Error(
          "Lỗi lưu ảnh lên Cloud Firestore (media_images): " +
            (errDetail || "Vui lòng kiểm tra quyền Quản trị viên và kết nối mạng.")
        );
      }
    }
    return {
      mediaId,
      dataUrl: compressed.dataUrl,
      width: compressed.width,
      height: compressed.height,
      bytes: compressed.bytes
    };
  }

  function compressAndLoadImage(file, callback, onError = null) {
    compressImageFile(file)
      .then((res) => {
        if (typeof callback === "function") callback(res.dataUrl, res);
      })
      .catch((err) => {
        const msg = err && err.message ? err.message : "Không thể nén ảnh.";
        showToast(msg);
        if (typeof onError === "function") onError(err);
      });
  }

  let isAdminProtectedListening = false;
  let adminLearnersUnsub = null;
  let adminLeadsUnsub = null;
  let onAdminLeadsUpdated = null;

  function stopAdminProtectedListeners() {
    if (typeof adminLearnersUnsub === "function") {
      try { adminLearnersUnsub(); } catch (e) {}
    }
    if (typeof adminLeadsUnsub === "function") {
      try { adminLeadsUnsub(); } catch (e) {}
    }
    adminLearnersUnsub = null;
    adminLeadsUnsub = null;
    onAdminLeadsUpdated = null;
    isAdminProtectedListening = false;
  }

  function initAdminProtectedListeners() {
    if (
      isAdminProtectedListening ||
      !state.adminMode ||
      !document.getElementById("adminSidebarNav") ||
      !window.ThuysTalkFirebase ||
      !window.ThuysTalkFirebase.isReady() ||
      !window.ThuysTalkFirebase.isCurrentUserAdmin()
    ) {
      return;
    }
    isAdminProtectedListening = true;
    Promise.all([
      typeof window.ThuysTalkFirebase.fetchLearners === "function"
        ? window.ThuysTalkFirebase.fetchLearners().catch(() => null)
        : Promise.resolve(null),
      typeof window.ThuysTalkFirebase.fetchLeads === "function"
        ? window.ThuysTalkFirebase.fetchLeads().catch(() => null)
        : Promise.resolve(null)
    ]).then(([learners, leads]) => {
      if (!state.adminMode) return;
      if (Array.isArray(learners)) state.adminLearners = learners;
      if (Array.isArray(leads)) state.adminLeads = leads;
      updateAdminLeadsNavBadge();
    });

    if (typeof window.ThuysTalkFirebase.listenCollection === "function") {
      adminLearnersUnsub = window.ThuysTalkFirebase.listenCollection("learners", (list) => {
        if (Array.isArray(list)) {
          state.adminLearners = list;
          updateAdminLeadsNavBadge();
          if (state.activeCmsTab === "leads" && typeof onAdminLeadsUpdated === "function") {
            onAdminLeadsUpdated("learners", list);
          }
        }
      });
      adminLeadsUnsub = window.ThuysTalkFirebase.listenCollection("leads", (list) => {
        if (Array.isArray(list)) {
          state.adminLeads = list;
          updateAdminLeadsNavBadge();
          if (state.activeCmsTab === "leads" && typeof onAdminLeadsUpdated === "function") {
            onAdminLeadsUpdated("leads", list);
          }
        }
      });
    }
  }

  function initAdminAuthGate(requestedSlot = null) {
    const gateEl = document.getElementById("adminAuthGate");
    const layoutEl = document.getElementById("adminPageLayout");
    const statusEl = document.getElementById("adminAuthStatus");
    const errorEl = document.getElementById("adminAuthError");
    const loginBtn = document.getElementById("adminGoogleLoginBtn");
    const logoutBtn = document.getElementById("adminLogoutBtn");
    const emailBadge = document.getElementById("adminCurrentEmailBadge");
    const studioBody = document.getElementById("adminStudioBody");

    let adminCmsBooted = false;

    function showGateError(msg) {
      if (errorEl) {
        errorEl.textContent = msg;
        errorEl.style.display = "block";
      }
      if (statusEl) {
        statusEl.textContent = "Chưa xác thực quyền Quản trị viên.";
      }
    }

    function showGate(statusText) {
      state.adminMode = false;
      adminCmsBooted = false;
      stopAdminProtectedListeners();
      if (layoutEl) layoutEl.style.display = "none";
      if (gateEl) gateEl.style.display = "flex";
      if (studioBody) studioBody.innerHTML = "";
      if (statusEl && statusText) statusEl.textContent = statusText;
    }

    function showAdminWorkspace(user) {
      state.adminMode = true;
      if (user && user.uid) markTrustedGoogleBrowser(user.uid);
      if (errorEl) {
        errorEl.style.display = "none";
        errorEl.textContent = "";
      }
      if (gateEl) gateEl.style.display = "none";
      if (layoutEl) layoutEl.style.display = "";
      if (emailBadge) {
        emailBadge.textContent = "Admin: " + (user.email || "");
      }
      if (!adminCmsBooted) {
        adminCmsBooted = true;
        renderAdminStudioModal(requestedSlot || null);
        hydrateAllFromFirestore(true);
        initAdminProtectedListeners();
      }
    }

    if (!window.ThuysTalkFirebase || typeof window.ThuysTalkFirebase.onAuthStateChanged !== "function") {
      showGate("Không thể khởi tạo dịch vụ xác thực.");
      showGateError("Dịch vụ xác thực Firebase chưa được tải trên trang này.");
      return;
    }

    if (loginBtn) {
      loginBtn.addEventListener("click", async () => {
        if (errorEl) {
          errorEl.style.display = "none";
          errorEl.textContent = "";
        }
        loginBtn.disabled = true;
        loginBtn.textContent = "Đang mở cửa sổ đăng nhập Google...";
        try {
          await window.ThuysTalkFirebase.loginAdminWithGoogle();
        } catch (err) {
          let msg = (err && err.message) ? err.message : "Đăng nhập Google thất bại.";
          if (err && err.code === "auth/popup-closed-by-user") {
            msg = "Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.";
          } else if (err && err.code === "auth/unauthorized-domain") {
            msg = "Tên miền hiện tại chưa được cấp phép trong Firebase Authorized Domains.";
          } else if (err && err.code === "auth/operation-not-allowed") {
            msg = "Đăng nhập Google chưa được bật trên Firebase Console (Authentication -> Sign-in method).";
          }
          showGateError(msg);
        } finally {
          loginBtn.disabled = false;
          loginBtn.textContent = "Đăng nhập bằng Google";
        }
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener("click", async () => {
        try {
          await window.ThuysTalkFirebase.logoutAdmin();
          if (errorEl) {
            errorEl.style.display = "none";
            errorEl.textContent = "";
          }
          showGate("Bạn đã đăng xuất khỏi Hệ thống Quản trị.");
          showToast("Đã đăng xuất tài khoản Quản trị viên.");
        } catch (err) {
          showToast("Lỗi khi đăng xuất: " + ((err && err.message) || err));
        }
      });
    }

    if (typeof window.ThuysTalkFirebase.checkAdminRedirectResult === "function") {
      window.ThuysTalkFirebase.checkAdminRedirectResult().catch((err) => {
        if (err && err.message) showGateError(err.message);
      });
    }

    window.ThuysTalkFirebase.onAuthStateChanged((user) => {
      if (window.ThuysTalkFirebase.isAdminUser(user)) {
        showAdminWorkspace(user);
      } else if (user) {
        const deniedEmail = user.email || "không xác định";
        showGate("Truy cập bị từ chối.");
        showGateError(
          `Tài khoản "${deniedEmail}" không thuộc danh sách Quản trị viên ThuysTalk (hoặc chưa xác thực email). Hệ thống đã tự động đăng xuất.`
        );
        window.ThuysTalkFirebase.logoutAdmin().catch(() => {});
      } else {
        showGate("Vui lòng đăng nhập bằng tài khoản Google Quản trị viên để tiếp tục.");
      }
    });
  }

  // ==========================================================================
  // INITIALIZE EVENT LISTENERS ON DOM READY (Supports both index.html & admin.html)
  // ==========================================================================
  document.addEventListener("DOMContentLoaded", () => {
    readCleanedPendingRegMap();
    const params = new URLSearchParams(window.location.search);
    if (params.get("lang") === "en" || params.get("lang") === "vi") {
      state.lang = params.get("lang");
      localStorage.setItem(STORAGE_KEYS.LANG, state.lang);
    }
    const requestedArtCat = (params.get("cat") || "").trim();
    if (requestedArtCat && document.getElementById("articleFilterTabs")) {
      state.activeArticleCat = requestedArtCat;
    }

    // Check API server status only when running on localhost/file: or valid HTTPS bridge URL
    const apiBase = getApiBase();
    const statusEndpoint = getApiUrl("/api/notebook-status");
    if (statusEndpoint) {
      fetch(statusEndpoint)
        .then((r) => (r.ok ? r.json() : null))
        .then((info) => {
          if (!info) return;
          const sideStatus = document.getElementById("adminSidebarBridgeStatus");
          if (sideStatus) {
            sideStatus.textContent = "Động cơ AI Pháp lý: ĐANG KẾT NỐI TRỰC TIẾP (4 Chuyên đề Pháp lý sẵn sàng)";
          }
          // Only auto-redirect human file:// browsers (not headless screenshot verifiers)
          if (window.location.protocol === "file:" && !navigator.webdriver && apiBase) {
            const parts = window.location.pathname.split(/[\\/]/);
            const pageName = parts[parts.length - 1] || "index.html";
            window.location.replace(`${apiBase}/${pageName}${window.location.search}${window.location.hash}`);
          }
        })
        .catch(() => {
          const sideStatus = document.getElementById("adminSidebarBridgeStatus");
          if (sideStatus) {
            sideStatus.textContent = "Động cơ AI Pháp lý: Chế độ Kho AI Nội bộ (Mở chay_web_thuystalk.bat để bật Live API)";
          }
        });
    } else {
      const sideStatus = document.getElementById("adminSidebarBridgeStatus");
      if (sideStatus) {
        sideStatus.textContent = "Động cơ AI Pháp lý: Chế độ Kho AI Nội bộ (Chưa cấu hình URL API HTTPS)";
      }
    }

    // If we are on the dedicated internal Admin Page (admin.html) — Fail-closed until Google Admin verified:
    if (document.getElementById("adminSidebarNav")) {
      const requestedTab = params.get("tab");
      const requestedSlot = params.get("slot");
      if (requestedTab) state.activeCmsTab = requestedTab;
      initAdminAuthGate(requestedSlot || null);
      return;
    }

    ensureGlobalModals();
    initMobileNavigation();
    if (((document.body && document.body.dataset.page) || "") !== "lookup") {
      initFloatingAiChatPopup();
    }
    updateHeaderLearnerStatus();
    renderAll();
    initConsultForm();
    initDocCheckerPage();
    bindPhotoTriggers(document);
    hydrateAllFromFirestore();
    if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.onAuthStateChanged === "function") {
      window.ThuysTalkFirebase.onAuthStateChanged(syncLearnerStateFromAuthUser);
    }
    (async function initLearnerAuthStartup() {
      isHandlingRedirectInit = true;
      let redirectOutcome = null;
      try {
        if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.checkLearnerRedirectResult === "function") {
          redirectOutcome = await window.ThuysTalkFirebase.checkLearnerRedirectResult();
        }
      } catch (err) {
        console.warn("Google redirect login warning:", err && err.message ? err.message : err);
        showToast("Không thể hoàn tất đăng nhập Google: " + (err && err.message ? err.message : err));
      } finally {
        isHandlingRedirectInit = false;
      }

      if (redirectOutcome) {
        await handleGoogleLoginOutcome(redirectOutcome, true);
      } else if (window.ThuysTalkFirebase && typeof window.ThuysTalkFirebase.getCurrentUser === "function") {
        await syncLearnerStateFromAuthUser(window.ThuysTalkFirebase.getCurrentUser());
      }
    })();

    // Auto-open unfinished tài liệu / Mini Test if redirected via ?openCourse=...&lesson=...
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const openCourseId = urlParams.get("openCourse");
      const openLessonParam = urlParams.get("lesson");
      if (openCourseId && document.getElementById("classroomModal")) {
        openCourseClassroom(openCourseId, openLessonParam !== null ? parseInt(openLessonParam, 10) : null);
      }
    } catch (e) {}

    // Hidden Admin CMS shortcut (Ctrl+Shift+A)
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "A" || e.key === "a")) {
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : "";
        if (tag === "input" || tag === "textarea" || tag === "select") return;
        e.preventDefault();
        window.location.href = "admin.html";
      }
    });

    // Global click listener for Privacy Policy Modal (Nghị định 13/2023/NĐ-CP)
    document.addEventListener("click", (e) => {
      const privTarget = e.target.closest("#openPrivacyPolicyLink, .open-privacy-link, #consultOpenPrivacyLink");
      if (privTarget) {
        e.preventDefault();
        openPrivacyPolicyModal();
      }
    });

    // Language Switcher
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.lang = btn.dataset.lang;
        localStorage.setItem(STORAGE_KEYS.LANG, state.lang);
        renderAll();
        if (typeof window.__thuystalkSyncPopupLang === "function") {
          window.__thuystalkSyncPopupLang();
        }
        showToast(
          state.lang === "vi"
            ? "Đã chuyển sang Tiếng Việt"
            : "Switched to English"
        );
      });
    });

    // NotebookLM & AI Search Events
    const homeQuickForm = document.getElementById("homeQuickSearchForm");
    if (homeQuickForm) {
      homeQuickForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const inp = document.getElementById("homeQuickQueryInput");
        const q = inp ? inp.value.trim() : "";
        if (!q) {
          showToast(state.lang === "en" ? "Please enter a lookup question." : "Vui lòng nhập câu hỏi cần tra cứu.");
          if (inp) inp.focus();
          return;
        }
        window.location.href = "tra-cuu.html?q=" + encodeURIComponent(q);
      });
    }

    document.querySelectorAll("[data-home-quick-prompt]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const q = (chip.dataset.homeQuickPrompt || "").trim();
        if (!q) return;
        window.location.href = "tra-cuu.html?q=" + encodeURIComponent(q);
      });
    });

    const nbForm = document.getElementById("notebookSearchForm");
    if (nbForm) {
      nbForm.addEventListener("submit", (e) => {
        e.preventDefault();
        handleNotebookSearch(true);
      });
    }

    const nbLiveBtn = document.getElementById("nbLiveQueryBtn");
    if (nbLiveBtn) {
      nbLiveBtn.addEventListener("click", (e) => {
        if (nbLiveBtn.type !== "submit") {
          e.preventDefault();
          handleNotebookSearch(true);
        }
      });
    }

    document.querySelectorAll("[data-quick-prompt]").forEach((chip) => {
      chip.addEventListener("click", () => {
        const inp = document.getElementById("notebookQueryInput");
        if (inp) {
          inp.value = chip.dataset.quickPrompt;
          handleNotebookSearch(true);
        }
      });
    });

    const nbInput = document.getElementById("notebookQueryInput");
    if (nbInput) {
      bindAutoExpandTextarea(nbInput, 148, 44);
      nbInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          handleNotebookSearch(true);
        }
      });
    }

    // Execute ?q=... query ONCE on tra-cuu.html (cache -> local KB -> quota AI), then clear URL search param
    const initialLookupQuery = (params.get("q") || "").trim();
    if (initialLookupQuery && nbInput && document.getElementById("notebookChatMessages")) {
      nbInput.value = initialLookupQuery;
      if (typeof nbInput.__resizeTextarea === "function") nbInput.__resizeTextarea();
      if (window.history && typeof window.history.replaceState === "function") {
        window.history.replaceState(null, "", window.location.pathname + window.location.hash);
      }
      handleNotebookSearch(false);
    }

    // Close Modals
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = document.getElementById(btn.dataset.closeModal);
        if (target) target.classList.remove("open");
      });
    });

    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.classList.remove("open");
      });
    });
  });
})();
