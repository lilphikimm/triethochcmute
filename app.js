/* Ôn thi Triết học Mác - Lênin — Học từng chương & Học vẹt cấp tốc */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { CHAPTER_SUMMARIES } from './summaries.js?v=20261229-2';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  setDoc,
  updateDoc,
  collection,
  onSnapshot,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: "AIzaSyAOYMiT3XfPmSbcYr7_V04v7G4UgTTUsmw",
  authDomain: "triethochcmute.firebaseapp.com",
  projectId: "triethochcmute",
  storageBucket: "triethochcmute.firebasestorage.app",
  messagingSenderId: "350122776590",
  appId: "1:350122776590:web:2af0c8e076ac060bd7845f",
  measurementId: "G-16SSYG8F1S"
};

const ADMIN_EMAIL = 'farleyevans0505@gmail.com';
const STUDENT_DOMAIN = '@student.hcmute.edu.vn';
const ONLINE_WINDOW_MS = 7 * 60 * 1000;
const HEARTBEAT_INTERVAL_MS = 300_000;
const PRESENCE_THROTTLE_MS = 15_000;
const ADMIN_RENDER_DEBOUNCE_MS = 1500;

// Cấu hình EmailJS (để trống nếu chưa dùng — điền serviceId, templateId, publicKey khi cần gửi mail tự động)
const EMAILJS_CONFIG = {
  serviceId: '',
  templateId: '',
  publicKey: '',
  adminEmail: ADMIN_EMAIL,
};

const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const CHAPTER_META = {
  focus: { title: 'Bộ 100 câu tủ', subtitle: 'Có 15 câu thi — Ưu tiên học thuộc đầu tiên' },
  1: { title: 'Chương 1', subtitle: 'Triết học và vai trò của triết học trong đời sống xã hội' },
  2: { title: 'Chương 2', subtitle: 'Chủ nghĩa duy vật biện chứng' },
  3: { title: 'Chương 3', subtitle: 'Chủ nghĩa duy vật lịch sử' },
};

const STAGE_SIZE = 30;
const STORAGE_KEY = 'triethoc_mln_progress_v1';
const ACTIVE_SESSION_KEY = 'triethoc_active_quiz_session_v1';
const DATASETS_CACHE_KEY = 'triethoc_datasets_cache_v1';
const THEME_KEY = 'triethoc_theme_v1';
const ADMIN_SOUND_KEY = 'triethoc_admin_sound_v1';
const TRIAL_KEY = 'trialStartedAt';
const TRIAL_SECONDS = 300;
const BASE_TITLE = document.title;

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  const btn = document.getElementById('btnThemeToggle');
  if (btn) btn.textContent = isDark ? '☀️' : '🌙';
}
applyTheme(localStorage.getItem(THEME_KEY) || 'light');

function launchConfetti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:999';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  ctx.scale(dpr, dpr);

  const colors = ['#4353ff', '#10b981', '#f59e0b', '#ec4899', '#22d3ee'];
  const pieces = Array.from({ length: 65 }, () => ({
    x: Math.random() * window.innerWidth,
    y: -20 - Math.random() * 140,
    vx: (Math.random() - 0.5) * 4,
    vy: 3 + Math.random() * 4.5,
    size: 5 + Math.random() * 5,
    rot: Math.random() * Math.PI * 2,
    vr: (Math.random() - 0.5) * 0.2,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  const start = performance.now();
  function frame(now) {
    const elapsed = now - start;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const alpha = elapsed > 1900 ? Math.max(0, 1 - (elapsed - 1900) / 600) : 1;
    ctx.globalAlpha = alpha;
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.06;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
      ctx.restore();
    }
    if (elapsed < 2500) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}

// Mẫu nhận diện lựa chọn tham chiếu (KHÔNG đảo đáp án)
const REF_OPT_REGEX = /(cả\s*[a-d0-9]|tất\s*cả|cả\s*hai|cả\s*ba|cả\s*3|cả\s*2|[a-d]\s*và\s*[a-d]|[a-d]\s*,\s*[a-d]|không\s*có\s*(câu|đáp\s*án|phương\s*án)|ý\s*kiến\s*khác|các\s*(ý|phương\s*án|đáp\s*án|câu)\s*trên|^khác\.?$)/i;

const CHEAT_STANCES = [
  { stance: 'Chủ nghĩa duy vật biện chứng (ĐÚNG CHUẨN)', cues: 'Vật chất quyết định ý thức, ý thức tác động trở lại qua thực tiễn; liên hệ phổ biến, vận động, phát triển thông qua mâu thuẫn nội tại; thực tiễn là tiêu chuẩn chân lý.', example: 'Vật chất có trước, ý thức là hình ảnh chủ quan của thế giới khách quan.' },
  { stance: 'Chủ nghĩa duy vật cổ đại (chất phác, tự phát)', cues: 'Đồng nhất vật chất với 1 hay vài dạng cụ thể (nước, lửa, không khí, nguyên tử, ngũ hành); mang tính trực quan, ngây thơ, cảm tính.', example: 'Talét (nước), Hêraclít (lửa), Đêmôcrít (nguyên tử).' },
  { stance: 'Chủ nghĩa duy vật siêu hình (cận đại TK XVII–XVIII)', cues: 'Đồng nhất vật chất với khối lượng; xem xét sự vật cô lập, tĩnh tại, bất biến; giải thích vận động bằng cơ học (đẩy từ bên ngoài); duy tâm về lịch sử.', example: 'Xã hội là tổ hợp ngẫu nhiên; con người như cỗ máy.' },
  { stance: 'Chủ nghĩa duy vật tầm thường (duy vật kinh tế)', cues: 'Tuyệt đối hóa nhân tố kinh tế là nhân tố quyết định DUY NHẤT; phủ nhận tác động trở lại của kiến trúc thượng tầng / ý thức xã hội; coi óc tiết ra ý thức như gan tiết ra mật.', example: '"Nhân tố kinh tế là nhân tố quyết định duy nhất trong lịch sử."' },
  { stance: 'Chủ nghĩa duy tâm chủ quan', cues: 'Thừa nhận tính thứ nhất của ý thức CON NGƯỜI; phủ nhận tồn tại khách quan; sự vật chỉ là "phức hợp những cảm giác".', example: 'G. Berkeley ("Tồn tại tức là được tri giác"), D. Hume.' },
  { stance: 'Chủ nghĩa duy tâm khách quan', cues: 'Thừa nhận tính thứ nhất của tinh thần KHÁCH QUAN có trước, độc lập con người ("Ý niệm", "Ý niệm tuyệt đối", "Tinh thần thế giới", "Đạo", "Trời").', example: 'Platôn (ý niệm), Hêghen (ý niệm tuyệt đối tha hóa thành tự nhiên).' },
  { stance: 'Chủ nghĩa duy tâm lịch sử', cues: 'Động lực sâu xa của lịch sử nằm trong tư tưởng, ý chí con người, vĩ nhân hoặc thượng đế; ý thức xã hội quyết định tồn tại xã hội.', example: '"Mọi biến đổi xã hội suy đến cùng do tư tưởng con người quyết định."' },
  { stance: 'Phương pháp siêu hình', cues: 'Cô lập, tách rời, tĩnh tại, bất biến; chỉ thấy biến đổi về lượng thuần túy; nguyên nhân biến đổi nằm BÊN NGOÀI sự vật; phủ định sạch trơn.', example: '"Hoặc là... hoặc là...", không thấy sự chuyển hóa lẫn nhau.' },
  { stance: 'Thuyết bất khả tri (Không thể biết)', cues: 'Phủ nhận khả năng nhận thức thế giới / bản chất sự vật của con người ("vật tự nó" không thể biết được).', example: 'D. Hume, I. Kant ("vật tự nó").' },
  { stance: 'Chiết trung & Ngụy biện', cues: 'Chiết trung: lắp ghép vô nguyên tắc các mối liên hệ rời rạc. Ngụy biện: đánh tráo mối liên hệ cơ bản với không cơ bản, cái tất nhiên với ngẫu nhiên.', example: 'Đều là sai lầm trái với nguyên tắc toàn diện & lịch sử - cụ thể.' },
];

const CHEAT_WORKS = [
  { author: 'C. Mác & Ph. Ăngghen', work: 'Hệ tư tưởng Đức (1845–1846)', key: 'Trình bày hệ thống quan niệm duy vật lịch sử; lần đầu dùng khái niệm "hình thức giao tiếp" (quan hệ sản xuất).' },
  { author: 'C. Mác', work: 'Luận cương về Phoiơbắc (1845)', key: 'Câu trích kinh điển: "Các nhà triết học chỉ giải thích thế giới... vấn đề là cải tạo thế giới"; "Bản chất con người là tổng hòa những quan hệ xã hội."' },
  { author: 'C. Mác & Ph. Ăngghen', work: 'Tuyên ngôn của Đảng Cộng sản (2/1848)', key: 'Đánh dấu sự ra đời chính thức của Chủ nghĩa Mác như thế giới quan cách mạng của giai cấp vô sản.' },
  { author: 'C. Mác', work: 'Góp phần phê phán khoa kinh tế chính trị (Lời tựa, 1859)', key: 'Khẳng định: "Phương thức sản xuất đời sống vật chất quyết định các quá trình sinh hoạt xã hội, chính trị và tinh thần nói chung."' },
  { author: 'C. Mác', work: 'Bộ Tư bản (Tập 1, 1867)', key: 'Khẳng định sự phát triển của các hình thái kinh tế - xã hội là một quá trình lịch sử - tự nhiên; phép biện chứng của Mác đối lập với Hêghen.' },
  { author: 'Ph. Ăngghen', work: 'Lútvích Phoiơbắc và sự cáo chung của triết học cổ điển Đức (1886)', key: 'Nêu rõ Vấn đề cơ bản lớn của mọi triết học (mối quan hệ giữa tư duy và tồn tại) với 2 mặt.' },
  { author: 'Ph. Ăngghen', work: 'Chống Đuyrinh (1878) & Biện chứng của tự nhiên', key: 'Định nghĩa vận động là phương thức tồn tại của vật chất (5 hình thức vận động); tính thống nhất vật chất của thế giới; phép biện chứng là khoa học về những quy luật phổ biến nhất.' },
  { author: 'Ph. Ăngghen', work: 'Nguồn gốc của gia đình, của chế độ tư hữu và của nhà nước (1884)', key: 'Nguồn gốc kinh tế - xã hội của nhà nước (chế độ tư hữu và mâu thuẫn giai cấp không thể điều hòa).' },
  { author: 'V.I. Lênin', work: 'Chủ nghĩa duy vật và chủ nghĩa kinh nghiệm phê phán (1909)', key: 'Đưa ra ĐỊNH NGHĨA KINH ĐIỂN VỀ VẬT CHẤT ("Vật chất là một phạm trù triết học dùng để chỉ thực tại khách quan...").' },
  { author: 'V.I. Lênin', work: 'Bút ký triết học (1914–1916)', key: 'Con đường biện chứng của nhận thức ("Từ trực quan sinh động đến tư duy trừu tượng, và từ tư duy trừu tượng đến thực tiễn"); quy luật mâu thuẫn là HẠT NHÂN của phép biện chứng.' },
  { author: 'V.I. Lênin', work: 'Sáng kiến vĩ đại (1919)', key: 'Đưa ra định nghĩa kinh điển về GIAI CẤP (4 dấu hiệu; khác nhau về sở hữu TLSX là cơ bản nhất).' },
  { author: 'V.I. Lênin', work: 'Nhà nước và cách mạng (1917)', key: 'Bản chất giai cấp của nhà nước; đập tan bộ máy nhà nước tư sản, thiết lập chuyên chính vô sản.' },
  { author: 'I. Kant (Cantơ)', work: 'Phê phán năng lực phán đoán (1790)', key: 'Người đầu tiên sử dụng khái niệm "Thế giới quan" (Weltanschauung); đại biểu thuyết bất khả tri ("vật tự nó").' },
];

const CHEAT_FORMULAS = [
  { group: 'Vấn đề cơ bản của triết học (2 mặt)', content: 'Mặt 1 (Bản thể luận): Vật chất hay Ý thức có trước? -> CNDV / CNDT / Nhị nguyên. Mặt 2 (Nhận thức luận): Con người có nhận thức được thế giới không? -> Khả tri / Bất khả tri.' },
  { group: '3 nguồn gốc lý luận của Triết học Mác', content: 'Triết học cổ điển Đức (trực tiếp: Hêghen + Phoiơbắc) + Kinh tế chính trị cổ điển Anh + Chủ nghĩa xã hội không tưởng Pháp.' },
  { group: '3 tiền đề khoa học tự nhiên (TK XIX)', content: 'Định luật bảo toàn và chuyển hóa năng lượng + Học thuyết tế bào + Học thuyết tiến hóa của Đácuyn.' },
  { group: '5 hình thức vận động (Ăngghen)', content: 'Cơ học -> Vật lý -> Hóa học -> Sinh học -> Xã hội (thấp lên cao; hình thức cao bao hàm hình thức thấp nhưng không quy về thấp).' },
  { group: 'Nguồn gốc của Ý thức', content: 'Nguồn gốc TỰ NHIÊN (bộ óc người + sự phản ánh thế giới khách quan) + Nguồn gốc XÃ HỘI (Lao động + Ngôn ngữ — quyết định trực tiếp).' },
  { group: '2 Nguyên lý — 6 Cặp phạm trù — 3 Quy luật', content: '2 Nguyên lý: Mối liên hệ phổ biến, Sự phát triển. 3 Quy luật: Lượng–Chất (CÁCH THỨC), Mâu thuẫn (NGUỒN GỐC, ĐỘNG LỰC — hạt nhân), Phủ định của phủ định (KHUYNH HƯỚNG — đường xoáy ốc).' },
  { group: '3 hình thức cơ bản của Thực tiễn', content: 'Hoạt động sản xuất vật chất (cơ bản, quyết định nhất) + Hoạt động chính trị - xã hội + Thực nghiệm khoa học.' },
  { group: '2 giai đoạn của Nhận thức', content: 'Nhận thức cảm tính (Cảm giác -> Tri giác -> Biểu tượng) -> Nhận thức lý tính (Khái niệm -> Phán đoán -> Suy lý) -> Quay về Thực tiễn.' },
  { group: 'Phương thức sản xuất (LLSX + QHSX)', content: 'LLSX = Người lao động (quyết định nhất) + Tư liệu sản xuất (Công cụ lao động là động nhất, cách mạng nhất). QHSX = 3 mặt (Sở hữu TLSX — quyết định nhất, Tổ chức quản lý, Phân phối).' },
  { group: 'Cơ sở hạ tầng (CSHT) & Kiến trúc thượng tầng (KTTT)', content: 'CSHT = Toàn bộ các QHSX hợp thành cơ cấu kinh tế (thống trị, tàn dư, mầm mống). KTTT = Quan điểm tư tưởng + Thiết chế tương ứng (NHÀ NƯỚC là bộ phận quyền lực mạnh nhất).' },
  { group: 'Tồn tại xã hội & Ý thức xã hội', content: 'TTXH = Phương thức sản xuất (quyết định nhất) + Điều kiện tự nhiên + Dân số. 5 biểu hiện tính độc lập tương đối của YTXH: Lạc hậu hơn, Vượt trước, Kế thừa, Tác động qua lại lẫn nhau, Tác động trở lại TTXH.' },
];

function createEmptyQuizState() {
  return {
    list: [],
    index: 0,
    answered: new Map(), // qid -> { chosen: [], isCorrect: bool, opts: [{origLetter, text}] }
    multiTemp: new Set(),
    isWrongOnly: false,
    title: '',
    streak: 0,
    bestStreak: 0,
    confettiFired: false,
    justAnsweredQid: null,
    scopeKey: '',
    meta: null,
  };
}

// App State
const state = {
  questions: [],
  focus100: [],
  byId: new Map(),
  progress: loadProgress(),
  view: 'home',
  tierFilter: 'core', // 'core' | 'all'
  examSource: 'core_focus', // 'core_focus' | 'all'
  // Chapter workspace
  chapter: 1,
  focusChapter: 'all', // 'all' | 1 | 2 | 3
  mode: 'cram', // 'cram' | 'quiz'
  scope: 'all', // 'all' | 'stage' | 'topic'
  selectedStage: 1,
  selectedTopic: '',
  flashcardMode: false,
  fcIndex: 0,
  fcRevealed: false,
  // Quiz session (chapter / focus_100) & Global wrong session
  quiz: createEmptyQuizState(),
  wrongQuiz: createEmptyQuizState(),
  activeSessionMode: null, // 'chapter' | 'focus_100' | 'wrong' | 'mock' | null
  // Global wrong view
  wrongAsCram: false,
  // Exam
  exam: {
    active: false,
    list: [],
    optsMap: new Map(),
    index: 0,
    answers: new Map(), // qid -> Set(origLetters)
    flags: new Set(),
    secondsLeft: 45 * 60,
    timerId: null,
  },
  // Cheat sheet
  cheatMode: 'lookup', // 'lookup' | 'summary'
  cheatTab: 'stances',
  summaryChapter: 1,
  summaryOpenIds: new Set(['c1-concept', 'c2-matter', 'c3-production']),
  // Auth & Realtime
  user: null,
  userProfile: null,
  isAdmin: false,
  trial: false,
  trialTimerId: null,
  datasetsLoaded: false,
  datasetsChecked: false,
  datasetsLoading: false,
  userUnsub: null,
  adminUnsub: null,
  heartbeatId: null,
  lastPresenceAt: 0,
  presenceTimerId: null,
  adminRenderTimerId: null,
  adminHasLoadedOnce: false,
  adminUsers: [],
  adminFilter: 'all',
  adminSearch: '',
  adminInitialSnap: true,
  notifiedPendingUids: new Set(),
  pendingBannerDismissed: false,
  lastPendingCount: 0,
  adminSoundEnabled: localStorage.getItem(ADMIN_SOUND_KEY) !== 'off',
};

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const correctIds = new Set(p.correctIds || []);
      const wrongIds = new Set(p.wrongIds || []);
      const memorizedIds = new Set(p.memorizedIds || []);
      if (!p.memorizedSynced) {
        // Backfill legacy correctIds into memorizedIds once so pills match header counts
        for (const id of correctIds) {
          if (!wrongIds.has(id)) memorizedIds.add(id);
        }
      }
      return {
        correctIds,
        wrongIds,
        memorizedIds,
        examHistory: Array.isArray(p.examHistory) ? p.examHistory : [],
      };
    }
  } catch (_) {}
  return { correctIds: new Set(), wrongIds: new Set(), memorizedIds: new Set(), examHistory: [] };
}

function saveProgress() {
  try {
    // Trial guests never write progress: keeps existing users' localStorage untouched.
    if (!state.trial) localStorage.setItem(STORAGE_KEY, JSON.stringify({
      correctIds: [...state.progress.correctIds],
      wrongIds: [...state.progress.wrongIds],
      memorizedIds: [...state.progress.memorizedIds],
      memorizedSynced: true,
      examHistory: state.progress.examHistory.slice(0, 15),
    }));
  } catch (_) {}
  updateWrongBadges();
}

function recordResult(qid, isCorrect) {
  if (isCorrect) {
    state.progress.correctIds.add(qid);
    state.progress.wrongIds.delete(qid);
    state.progress.memorizedIds.add(qid);
  } else {
    state.progress.wrongIds.add(qid);
    state.progress.correctIds.delete(qid);
    state.progress.memorizedIds.delete(qid);
  }
  saveProgress();
}

function hasReferenceOption(options) {
  return options.some(o => REF_OPT_REGEX.test(o.trim()));
}

function isPinLastOption(q) {
  if (q.pinLastOption) return true;
  if (q.options.length !== 4) return false;
  return REF_OPT_REGEX.test(q.options[3].trim()) && !hasReferenceOption(q.options.slice(0, 3));
}

function buildOptionsForQuestion(q, smartShuffle) {
  const items = q.options.map((text, idx) => ({ origLetter: String.fromCharCode(65 + idx), text }));
  if (!smartShuffle) return items;
  if (isPinLastOption(q)) {
    const head = items.slice(0, 3);
    for (let i = head.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [head[i], head[j]] = [head[j], head[i]];
    }
    return [...head, items[3]];
  }
  if (hasReferenceOption(q.options)) return items;
  // Fisher-Yates shuffle
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

// Giải thích chi tiết theo id câu. {X} = chữ cái GỐC của phương án X, được đổi thành chữ đang hiển thị khi render
// (nên không bao giờ lệch sau khi đảo đáp án). w[X] = vì sao phương án X sai.
const EXPLAIN_DETAIL = {
  R0988: {
    e: "Đáp án gốc {C} (Quan hệ giao tiếp) sai; giáo trình C1/tr.23 ghi rõ trong Hệ tư tưởng Đức Mác gọi quan hệ sản xuất là 'hình thức giao tiếp' ({D}).",
    w: {
      A: "Nhầm khái niệm: 'lao động' là hoạt động tạo ra của cải, không phải tên gọi ban đầu Mác dùng cho quan hệ sản xuất.",
      B: "Bẫy khái niệm rộng–hẹp: 'quan hệ xã hội' bao trùm mọi quan hệ; quan hệ sản xuất chỉ là một loại, không phải tên gọi ban đầu.",
      C: "Bẫy gần nghĩa: Mác dùng cụm 'hình thức giao tiếp' chứ không phải 'quan hệ giao tiếp' (đáp án gốc của PDF đã bị đính chính).",
    },
  },
  R0027: {
    e: "Đáp án gốc {A},{B} sai vì giáo trình chỉ khẳng định tính đúng đắn ở việc xuất phát từ bản thân giới tự nhiên vật chất để giải thích thế giới ({A}); duy vật trước Mác chưa có quan điểm đúng đắn về thực tiễn.",
    w: {
      B: "Nhầm trường phái: coi trọng kinh nghiệm thực tiễn là điểm của duy vật biện chứng (Mác); duy vật cổ đại chưa có quan điểm đúng đắn về thực tiễn.",
      C: "Nhầm lập trường: xuất phát từ tư duy là cách tiếp cận của chủ nghĩa duy tâm, đối lập với duy vật.",
      D: "'Ý kiến khác' chỉ đúng khi không phương án nào đúng, trong khi {A} đã đúng.",
    },
  },
  R0042: {
    e: "Đáp án gốc {D} sai vì tồn tại khách quan chỉ là tồn tại bên ngoài, độc lập, không phụ thuộc vào ý thức ({A}); nhiều đối tượng chưa được ý thức phản ánh vẫn tồn tại khách quan (C2/tr.48).",
    w: {
      B: "Nhầm điều kiện tồn tại với quan hệ nhận thức: được ý thức phản ánh hay chưa không quyết định sự tồn tại; nhiều đối tượng chưa được phản ánh vẫn tồn tại khách quan.",
      C: "Nhầm với bất khả tri luận ('vật tự nó'): khách quan không có nghĩa là không thể nhận thức được.",
      D: "Gộp thêm {B} vào {A} nên sai; {B} không phải đặc trưng của tồn tại khách quan.",
    },
  },
  R0328: {
    e: "Đáp án gốc {C} sai theo giáo trình; giáo trình xếp Điđơrô vào phái Vật hoạt luận quan niệm ý thức là thuộc tính phổ biến của mọi dạng vật chất ({B}).",
    w: {
      A: "Nhầm lập trường: nguồn gốc thần thánh là quan điểm tôn giáo/duy tâm; Điđơrô là nhà duy vật.",
      C: "Bẫy nhầm trường phái: đây là quan điểm duy vật biện chứng (ý thức là thuộc tính của vật chất có tổ chức cao), không phải của Điđơrô — ông (Vật hoạt luận) cho rằng ý thức là thuộc tính của mọi dạng vật chất.",
      D: "Ý thức 'vốn có' trong bộ não là thuyết bẩm sinh, không đúng với quan điểm duy vật của Điđơrô.",
    },
  },
  R0414: {
    e: "Đáp án gốc {C} (A-ri-xtốt) sai; theo giáo trình (C2/tr.56, tr.44), Pla-tôn ({B}) mới là nhà duy tâm khách quan coi thế giới 'ý niệm' sinh ra sự vật cảm tính.",
    w: {
      A: "Nhầm vai trò: Đê-mô-crít là nhà duy vật (thuyết nguyên tử), đối lập với Pla-tôn; ông không nói sự vật là 'cái bóng của ý niệm'.",
      C: "Nhầm thầy–trò: A-ri-xtốt (học trò Pla-tôn) phê phán thuyết ý niệm của thầy; 'cái bóng của ý niệm' là hình ảnh của Pla-tôn.",
      D: "Nhầm thời kỳ: Hêghen là nhà duy tâm khách quan thời cận đại (ý niệm tuyệt đối), không phải triết gia cổ đại đưa ra hình ảnh 'cái bóng của ý niệm'.",
    },
  },
  R0104: {
    e: "Đáp án gốc {C} thiếu ý {B}; cả {B} (vốn có của sự vật, cơ sở là tính thống nhất vật chất) và {C} (tồn tại khách quan bên ngoài ý thức) đều đúng theo giáo trình, nên đáp án đúng là {D}.",
    w: {
      A: "Nhầm lập trường: 'thế giới các ý niệm' là quan điểm duy tâm khách quan, trái với tính vật chất của mối liên hệ.",
      B: "Đúng nhưng chưa đủ: thiếu ý {C} (tồn tại khách quan bên ngoài ý thức) nên không phải đáp án đầy đủ.",
      C: "Đúng nhưng chưa đủ: thiếu ý {B} (vốn có của sự vật, cơ sở là tính thống nhất vật chất) nên không phải đáp án đầy đủ.",
    },
  },
  R0538: {
    e: "Đáp án gốc {B} sai vì đề hỏi nhận định KHÔNG ĐÚNG; theo giáo trình, phát triển chỉ là vận động đi lên ({B} đúng), không bao quát toàn bộ sự vận động nói chung ({A} sai).",
    w: {
      B: "Bẫy đọc đề: đề hỏi nhận định KHÔNG ĐÚNG, còn đây là nhận định đúng (phát triển chỉ khái quát xu hướng đi lên).",
      C: "Bẫy đọc đề: đề hỏi nhận định KHÔNG ĐÚNG, còn đây là nhận định đúng (phát triển chỉ là một trường hợp đặc biệt của vận động).",
      D: "Bẫy đọc đề: đề hỏi nhận định KHÔNG ĐÚNG, còn đây là nhận định đúng (phát triển gắn với cái mới tiến bộ ra đời thay cái cũ).",
    },
  },
  R0568: {
    e: "Đáp án gốc {B} (Phái chiết trung) sai; theo giáo trình C2/tr.73, phái Duy Danh ({C}) mới cho rằng chỉ có cái riêng tồn tại thực, cái chung chỉ là tên gọi.",
    w: {
      A: "Nhầm hai phái đối lập: Duy Thực cho rằng cái chung tồn tại thực, độc lập; còn Duy Danh mới coi cái chung chỉ là tên gọi.",
      B: "Nhầm vai trò: chiết trung là pha trộn quan điểm khác nhau thiếu nhất quán, không phải trường phái bàn về quan hệ cái riêng–cái chung.",
      D: "Nhầm trường phái: nguỵ biện là lạm dụng lập luận để đánh tráo đúng–sai, không phải quan điểm 'chỉ có cái riêng tồn tại thực'.",
    },
  },
  R1108: {
    e: "Đáp án {D} sai vì cho rằng không đi từ phân tích ngẫu nhiên mà đi thẳng vào tất nhiên; theo giáo trình (C2/tr.76) phải nghiên cứu ngẫu nhiên để tìm tất nhiên và dự phòng ngẫu nhiên (đáp án {A}).",
    w: {
      B: "Rơi vào bất khả tri luận: coi cái tất nhiên là 'vật tự nó' nên con người không nắm được, trái với giáo trình.",
      C: "Chỉ nêu mục đích mà bỏ phương pháp (đi từ nghiên cứu ngẫu nhiên để tìm tất nhiên), lại đòi 'chi phối, điều khiển' ngẫu nhiên; thực tế chỉ có thể dự phòng, xử lý kịp thời.",
      D: "Phủ nhận việc phân tích ngẫu nhiên: nhận thức phải đi từ nhiều cái ngẫu nhiên để phát hiện cái tất nhiên, không thể đi thẳng vào tất nhiên.",
    },
  },
  R0934: {
    e: "Đáp án gốc {C} sai vì theo giáo trình C3/tr.105-106, sự thay thế quan hệ sản xuất (sở hữu TLSX) phụ thuộc vào trình độ phát triển của LLSX ({D}); phân công lao động xã hội chỉ là một biểu hiện của trình độ LLSX.",
    w: {
      A: "Nhầm bộ phận với toàn thể: công cụ sản xuất chỉ là một yếu tố của LLSX, không phản ánh đầy đủ trình độ phát triển LLSX.",
      B: "Nhầm bộ phận với toàn thể: kỹ thuật sản xuất chỉ là một mặt của LLSX, không phải toàn bộ trình độ phát triển LLSX.",
      C: "Phân công lao động xã hội chỉ là một biểu hiện của trình độ LLSX, không phải nhân tố quyết định cuối cùng việc thay thế hình thức sở hữu.",
    },
  },
  R0899: {
    e: "Đáp án gốc {D} sai vì theo C3/tr.148-149 chỉ tình thế cách mạng thuộc điều kiện khách quan ({C}), còn thời cơ cách mạng gồm cả điều kiện khách quan và nhân tố chủ quan.",
    w: {
      A: "Nhầm khách quan–chủ quan: phương pháp cách mạng là cách thức do chủ thể lựa chọn, không phải điều kiện khách quan.",
      B: "Bẫy khái niệm: thời cơ cách mạng gồm cả điều kiện khách quan lẫn nhân tố chủ quan; chỉ tình thế cách mạng thuộc điều kiện khách quan.",
      D: "Gộp {B} vào {C} nên sai, vì {B} (thời cơ) không thuần là điều kiện khách quan.",
    },
  },
  R0903: {
    e: "Đáp án gốc {B} sai vì tính tích cực quần chúng thuộc dấu hiệu tình thế cách mạng (C3/tr.148); yếu tố quan trọng nhất của nhân tố chủ quan trong CMVS là Đảng có đường lối đúng đắn ({A}).",
    w: {
      B: "Nhầm khách quan–chủ quan: tính tích cực chính trị của quần chúng thuộc dấu hiệu của tình thế cách mạng (C3/tr.148), không phải yếu tố quan trọng nhất của nhân tố chủ quan.",
      C: "Lực lượng tham gia là điều kiện cần nhưng không giữ vai trò quan trọng nhất; chỉ phát huy khi có Đảng lãnh đạo bằng đường lối đúng đắn.",
      D: "Khối đoàn kết là kết quả của đường lối đúng đắn của Đảng, nên không phải yếu tố quan trọng nhất.",
    },
  },
};

// Đổi {X} (chữ gốc) thành chữ đang hiển thị; opts = thứ tự đang hiển thị (null = giữ thứ tự gốc).
function mapLetters(text, opts) {
  return String(text).replace(/\{([A-D])\}/g, (_, L) => {
    const i = opts ? opts.findIndex(o => o.origLetter === L) : -1;
    return i >= 0 ? String.fromCharCode(65 + i) : L;
  });
}

function explainText(q, opts) {
  const e = (EXPLAIN_DETAIL[q.id] && EXPLAIN_DETAIL[q.id].e) || q.explanation;
  return e ? mapLetters(e, opts) : '';
}

// Câu hỏi kiểu "chỉ ra ý sai / ngoại trừ / thiếu": đáp án cần tìm là ý KHÔNG đúng, các phương án còn lại mới đúng giáo trình.
const NEGATION_RE = /(^|[^\p{L}])(sai|trừ|thiếu|không phải|không đúng|ngoại trừ)(?![\p{L}])/iu;
function isNegationQuestion(q) {
  return NEGATION_RE.test(q.question.replace(/đúng\s*(hay|hoặc)?\s*sai/gi, ''));
}

// Khối giải thích khi chọn sai (chữ cái = chữ đang hiển thị):
// dòng 1 "Ý đúng theo giáo trình", rồi mỗi phương án sai đã chọn một dòng "Vì sao đáp án X sai".
function wrongWhyHtml(q, opts, chosen) {
  const disp = L => String.fromCharCode(65 + opts.findIndex(o => o.origLetter === L));
  const textOf = L => opts.find(o => o.origLetter === L).text;
  const neg = isNegationQuestion(q);
  const keys = q.answer.map(a => `${disp(a)} (${textOf(a)})`).join('; ');
  const quote = q.curriculumQuote || q.textbookRef || q.evidence || q.chapterNote;
  const where = [q.chapter ? `Chương ${q.chapter}` : '', q.topicId || ''].filter(Boolean).join(' · ');
  // Số trang chỉ lấy từ q.page có sẵn trong dữ liệu, không tự suy ra.
  const ref = `${where}${q.page ? ` (${q.page})` : ''}`;
  const line1 = quote ? `${ref ? ref + ' — ' : ''}${quote}`
    : `${ref ? ref + ' — ' : ''}${neg ? `Đề hỏi ý sai/ngoại trừ nên đáp án cần tìm là ${keys}; các phương án còn lại mới là ý đúng theo giáo trình` : `Ý đúng: ${keys}`}`;
  const detail = EXPLAIN_DETAIL[q.id] || {};
  const lines = opts.filter(o => chosen.includes(o.origLetter) && !q.answer.includes(o.origLetter)).map(o => {
    const why = (q.wrongExplanations && q.wrongExplanations[o.origLetter]) || (detail.w && detail.w[o.origLetter]);
    const body = why ? mapLetters(why, opts)
      : neg ? `“${o.text}” là ý đúng theo giáo trình nên không phải đáp án cần tìm (đề hỏi ý sai/ngoại trừ).`
      : `“${o.text}” lệch so với ý đúng ở trên (sai khái niệm, đảo chiều quan hệ hoặc nhầm trường phái); đối chiếu lại với ${keys}.`;
    return `<div style="margin-top:6px"><strong>Vì sao đáp án ${disp(o.origLetter)} sai:</strong> ${esc(body)}</div>`;
  }).join('');
  return `<div style="margin-top:6px"><strong>Ý đúng theo giáo trình:</strong> ${esc(mapLetters(line1, opts))}</div>${lines}`;
}

function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function chapterQuestions(ch, tierOverride = null) {
  if (ch === 'focus') {
    return state.focusChapter === 'all'
      ? state.focus100
      : state.focus100.filter(q => q.chapter === state.focusChapter);
  }
  const tier = tierOverride || state.tierFilter;
  return state.questions.filter(q => q.chapter === ch && (tier === 'all' || q.tier === 'core'));
}

function getScopedChapterQuestions() {
  const all = chapterQuestions(state.chapter);
  if (state.scope === 'stage') {
    const start = (state.selectedStage - 1) * STAGE_SIZE;
    return all.slice(start, start + STAGE_SIZE);
  }
  if (state.scope === 'topic' && state.selectedTopic) {
    return all.filter(q => q.topicId === state.selectedTopic);
  }
  return all;
}

function updateWrongBadges() {
  const n = state.progress.wrongIds.size;
  document.getElementById('navWrongCount').textContent = n;
  document.getElementById('mWrongCount').textContent = n;
}

// Navigation
function showGateView(viewId) {
  document.getElementById('loadingBox').classList.add('hidden');
  document.getElementById('topNav').classList.add('hidden');
  document.getElementById('mobileNav').classList.add('hidden');
  document.querySelectorAll('.view').forEach(el => el.classList.add('hidden'));
  document.getElementById(viewId).classList.remove('hidden');
}

function getChapterQuizScopeKey(src = state) {
  const tier = src.chapter === 'focus' ? 'focus' : src.tierFilter;
  const fc = src.chapter === 'focus' ? src.focusChapter : '';
  const sub = src.scope === 'stage' ? src.selectedStage
    : src.scope === 'topic' ? src.selectedTopic
    : '';
  return `${src.chapter}|${fc}|${tier}|${src.scope}|${sub}`;
}

function clearActiveSessionStorage() {
  try {
    sessionStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch (_) {}
}

function resetAllActiveSessions() {
  state.quiz = createEmptyQuizState();
  state.wrongQuiz = createEmptyQuizState();
  if (state.exam.timerId) clearInterval(state.exam.timerId);
  state.exam = {
    active: false,
    list: [],
    optsMap: new Map(),
    index: 0,
    answers: new Map(),
    flags: new Set(),
    secondsLeft: 45 * 60,
    timerId: null,
  };
  state.activeSessionMode = null;
  clearActiveSessionStorage();
}

function saveActiveSessionSnapshot() {
  const mode = state.activeSessionMode;
  if (!mode) {
    clearActiveSessionStorage();
    return;
  }
  let payload = null;
  if (mode === 'mock') {
    if (!state.exam.active || !state.exam.list.length) {
      clearActiveSessionStorage();
      return;
    }
    const answered = {};
    let answeredCount = 0;
    for (const [qid, set] of state.exam.answers.entries()) {
      const arr = [...set];
      if (arr.length > 0) answeredCount++;
      answered[qid] = arr;
    }
    const optsByQid = {};
    for (const [qid, opts] of state.exam.optsMap.entries()) {
      optsByQid[qid] = opts.map(o => o.origLetter);
    }
    payload = {
      mode: 'mock',
      examSource: state.examSource,
      questionIds: state.exam.list.map(q => q.id),
      currentIndex: state.exam.index,
      answered,
      flags: [...state.exam.flags],
      optsByQid,
      secondsLeft: state.exam.secondsLeft,
      answeredCount,
      correctCount: 0,
      streak: 0,
      bestStreak: 0,
    };
  } else {
    const quiz = mode === 'wrong' ? state.wrongQuiz : state.quiz;
    if (!quiz.list.length || quiz.index >= quiz.list.length || (quiz.answered.size === 0 && quiz.index === 0)) {
      clearActiveSessionStorage();
      return;
    }
    const answered = {};
    let correctCount = 0;
    for (const [qid, val] of quiz.answered.entries()) {
      if (val.isCorrect) correctCount++;
      answered[qid] = {
        chosen: val.chosen,
        isCorrect: val.isCorrect,
        optOrder: (val.opts || []).map(o => o.origLetter),
      };
    }
    const meta = quiz.meta || {};
    payload = {
      mode,
      chapter: meta.chapter ?? null,
      focusChapter: meta.focusChapter ?? 'all',
      scope: meta.scope ?? 'all',
      selectedStage: meta.selectedStage ?? 1,
      selectedTopic: meta.selectedTopic ?? '',
      tierFilter: meta.tierFilter ?? 'core',
      shuffleQ: Boolean(meta.shuffleQ),
      shuffleOpts: meta.shuffleOpts !== false,
      isWrongOnly: Boolean(quiz.isWrongOnly),
      title: quiz.title || '',
      questionIds: quiz.list.map(q => q.id),
      currentIndex: quiz.index,
      answered,
      correctCount,
      answeredCount: quiz.answered.size,
      streak: quiz.streak || 0,
      bestStreak: quiz.bestStreak || 0,
    };
  }
  try {
    sessionStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(payload));
  } catch (_) {}
}

function rebuildOptionsFromOrder(q, orderLetters) {
  if (!Array.isArray(orderLetters) || !orderLetters.length) return buildOptionsForQuestion(q, false);
  const built = [];
  for (const letter of orderLetters) {
    const idx = letter.charCodeAt(0) - 65;
    if (idx >= 0 && idx < q.options.length) {
      built.push({ origLetter: letter, text: q.options[idx] });
    }
  }
  return built.length === q.options.length ? built : buildOptionsForQuestion(q, false);
}

function restoreActiveSessionFromStorage() {
  let snap = null;
  try {
    const raw = sessionStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return;
    snap = JSON.parse(raw);
  } catch (_) {
    return;
  }
  if (!snap || !Array.isArray(snap.questionIds) || !snap.questionIds.length) return;
  const list = snap.questionIds.map(id => state.byId.get(id)).filter(Boolean);
  if (!list.length) {
    clearActiveSessionStorage();
    return;
  }

  if (snap.mode === 'mock') {
    const optsMap = new Map();
    for (const q of list) {
      optsMap.set(q.id, rebuildOptionsFromOrder(q, snap.optsByQid?.[q.id]));
    }
    const answers = new Map();
    for (const [qid, arr] of Object.entries(snap.answered || {})) {
      if (Array.isArray(arr) && arr.length) answers.set(qid, new Set(arr));
    }
    if (snap.examSource) state.examSource = snap.examSource;
    if (state.exam.timerId) clearInterval(state.exam.timerId);
    state.exam = {
      active: true,
      list,
      optsMap,
      index: Math.max(0, Math.min(snap.currentIndex || 0, list.length - 1)),
      answers,
      flags: new Set(snap.flags || []),
      secondsLeft: Math.max(1, Number(snap.secondsLeft) || 45 * 60),
      timerId: setInterval(tickExamTimer, 1000),
    };
    state.activeSessionMode = 'mock';
    return;
  }

  const idx = Math.max(0, snap.currentIndex || 0);
  if (idx >= list.length) {
    clearActiveSessionStorage();
    return;
  }
  const answered = new Map();
  for (const [qid, val] of Object.entries(snap.answered || {})) {
    const q = state.byId.get(qid);
    if (!q || !val) continue;
    answered.set(qid, {
      chosen: Array.isArray(val.chosen) ? val.chosen : [],
      isCorrect: Boolean(val.isCorrect),
      opts: rebuildOptionsFromOrder(q, val.optOrder),
    });
  }
  const meta = {
    chapter: snap.chapter ?? 1,
    focusChapter: snap.focusChapter ?? 'all',
    tierFilter: snap.tierFilter ?? 'core',
    scope: snap.scope ?? 'all',
    selectedStage: snap.selectedStage ?? 1,
    selectedTopic: snap.selectedTopic ?? '',
    shuffleQ: Boolean(snap.shuffleQ),
    shuffleOpts: snap.shuffleOpts !== false,
  };
  const restored = {
    list,
    index: idx,
    answered,
    multiTemp: new Set(),
    isWrongOnly: Boolean(snap.isWrongOnly),
    title: snap.title || '',
    streak: snap.streak || 0,
    bestStreak: snap.bestStreak || 0,
    confettiFired: false,
    justAnsweredQid: null,
    scopeKey: snap.mode === 'wrong' ? '' : getChapterQuizScopeKey(meta),
    meta,
  };
  if (snap.mode === 'wrong') {
    state.wrongQuiz = restored;
    state.activeSessionMode = 'wrong';
  } else {
    state.quiz = restored;
    state.activeSessionMode = snap.mode === 'focus_100' ? 'focus_100' : 'chapter';
  }
}

function formatChapterSessionLabel(meta) {
  if (!meta) return 'Luyện trắc nghiệm';
  const base = meta.chapter === 'focus'
    ? (meta.focusChapter === 'all' ? 'Bộ 100 câu tủ' : `Bộ 100 câu tủ · Chương ${meta.focusChapter}`)
    : `Chương ${meta.chapter}`;
  if (meta.scope === 'stage') return `${base} · Chặng ${meta.selectedStage}`;
  if (meta.scope === 'topic' && meta.selectedTopic) return `${base} · Mục ${meta.selectedTopic}`;
  return base;
}

function getActiveSessionSummary() {
  const candidates = [];
  if (state.activeSessionMode) candidates.push(state.activeSessionMode);
  candidates.push('chapter', 'focus_100', 'wrong', 'mock');

  for (const mode of candidates) {
    if (mode === 'mock' && state.exam.active && state.exam.list.length) {
      let answeredCount = 0;
      for (const s of state.exam.answers.values()) if (s.size > 0) answeredCount++;
      return {
        mode: 'mock',
        label: `Thi thử 50 câu · Đã chọn ${answeredCount}/${state.exam.list.length}`,
        currentNum: state.exam.index + 1,
        total: state.exam.list.length,
        answeredCount,
        correctCount: 0,
      };
    }
    if (mode === 'wrong' && state.wrongQuiz.list.length && state.wrongQuiz.index < state.wrongQuiz.list.length) {
      let ok = 0;
      for (const v of state.wrongQuiz.answered.values()) if (v.isCorrect) ok++;
      return {
        mode: 'wrong',
        label: `Làm lại câu sai · ${ok}/${state.wrongQuiz.answered.size} đúng`,
        currentNum: state.wrongQuiz.index + 1,
        total: state.wrongQuiz.list.length,
        answeredCount: state.wrongQuiz.answered.size,
        correctCount: ok,
      };
    }
    if ((mode === 'chapter' || mode === 'focus_100') && state.quiz.list.length && state.quiz.index < state.quiz.list.length) {
      let ok = 0;
      for (const v of state.quiz.answered.values()) if (v.isCorrect) ok++;
      const actualMode = state.quiz.meta?.chapter === 'focus' ? 'focus_100' : 'chapter';
      return {
        mode: actualMode,
        label: `${formatChapterSessionLabel(state.quiz.meta)} · ${ok}/${state.quiz.answered.size} đúng`,
        currentNum: state.quiz.index + 1,
        total: state.quiz.list.length,
        answeredCount: state.quiz.answered.size,
        correctCount: ok,
      };
    }
  }
  return null;
}

function resumeActiveSession(preferredMode = null) {
  const mode = preferredMode || getActiveSessionSummary()?.mode;
  if (!mode) return;
  if (mode === 'mock' && state.exam.active) {
    switchView('exam');
    return;
  }
  if (mode === 'wrong' && state.wrongQuiz.list.length && state.wrongQuiz.index < state.wrongQuiz.list.length) {
    state.wrongAsCram = false;
    state.activeSessionMode = 'wrong';
    switchView('wrong');
    return;
  }
  if ((mode === 'chapter' || mode === 'focus_100') && state.quiz.list.length && state.quiz.index < state.quiz.list.length) {
    const meta = state.quiz.meta || {};
    state.chapter = meta.chapter ?? 1;
    state.focusChapter = meta.focusChapter ?? 'all';
    state.tierFilter = meta.tierFilter ?? 'core';
    state.scope = meta.scope ?? 'all';
    state.selectedStage = meta.selectedStage ?? 1;
    state.selectedTopic = meta.selectedTopic ?? '';
    state.mode = 'quiz';
    state.flashcardMode = false;
    const sqEl = document.getElementById('optShuffleQ');
    const soEl = document.getElementById('optShuffleOpts');
    if (sqEl) sqEl.checked = Boolean(meta.shuffleQ);
    if (soEl) soEl.checked = meta.shuffleOpts !== false;
    state.activeSessionMode = state.chapter === 'focus' ? 'focus_100' : 'chapter';
    switchView('chapter');
  }
}

function hasInProgressChapterSession(ch) {
  return state.quiz.list.length > 0
    && state.quiz.index < state.quiz.list.length
    && state.quiz.meta?.chapter === ch
    && (state.quiz.answered.size > 0 || state.quiz.index > 0);
}

function switchView(view) {
  if (!state.trial && (!state.userProfile || (state.userProfile.status !== 'approved' && !state.isAdmin))) return;
  if (state.trial && view === 'leaderboard') view = 'home';
  if (isTrialExpired() && view !== 'cheatsheet') { showTrialEnd(); return; }
  if (view === 'admin' && !state.isAdmin) view = 'home';
  if (view !== 'admin' && !state.datasetsLoaded) {
    if (state.isAdmin) view = 'admin';
    else return;
  }
  if (state.view === 'exam' && view !== 'exam' && state.exam.active) {
    saveActiveSessionSnapshot();
  }

  state.view = view;
  document.querySelectorAll('.view').forEach(el => el.classList.add('hidden'));
  document.getElementById(`view-${view}`).classList.remove('hidden');

  document.querySelectorAll('.nav-btn, .mnav-btn').forEach(btn => {
    const match = btn.dataset.view === view || (view === 'chapter' && btn.dataset.view === 'home');
    btn.classList.toggle('active', match);
  });

  if (view === 'home') renderHome();
  else if (view === 'chapter') renderChapterView();
  else if (view === 'wrong') renderWrongView();
  else if (view === 'exam') renderExamView();
  else if (view === 'cheatsheet') renderCheatSheet();
  else if (view === 'admin') renderAdminView();
  else if (view === 'leaderboard') renderLeaderboardView();

  touchPresence();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// ==========================================
// VIEW 1: HOME
// ==========================================
function renderHome() {
  const activePool = state.tierFilter === 'core'
    ? state.questions.filter(q => q.tier === 'core')
    : state.questions;
  const total = activePool.length;
  const ok = state.progress.correctIds.size;
  const err = state.progress.wrongIds.size;
  const mem = state.progress.memorizedIds.size;

  document.getElementById('globalStats').innerHTML = `
    <div class="stat-box"><strong>${total}</strong><span>${state.tierFilter === 'core' ? 'Câu cốt lõi' : 'Tổng kho câu'}</span></div>
    <div class="stat-box st-ok"><strong>${ok}</strong><span>Đã làm đúng</span></div>
    <div class="stat-box st-err"><strong>${err}</strong><span>Đang sai</span></div>
    <div class="stat-box"><strong>${mem}</strong><span>Đã thuộc vẹt</span></div>
  `;

  // Pinned Focus 100 card
  const f100 = state.focus100;
  const fOk = f100.filter(q => state.progress.correctIds.has(q.id)).length;
  const fErr = f100.filter(q => state.progress.wrongIds.has(q.id)).length;
  const fPct = f100.length ? Math.round((fOk / f100.length) * 100) : 0;
  const hasFocusResume = hasInProgressChapterSession('focus');
  document.getElementById('focusPinnedCard').innerHTML = `
    <div class="focus-pinned-card">
      <div class="focus-pinned-main">
        <span class="focus-pin-badge">★ GHIM ĐẦU TRANG · ƯU TIÊN SỐ 1</span>
        <h3>Bộ 100 câu tủ (Có 15 câu thi)</h3>
        <p>Bộ đề trọng tâm thầy phát — chia theo Chương 1–2–3, chặng 30 câu hoặc trọn 100 câu, mặc định đảo đáp án thông minh.</p>
        <div class="progress-bar-wrap">
          <div class="progress-bar"><div class="progress-fill" style="width:${fPct}%"></div></div>
          <span class="progress-label">${fOk}/${f100.length} (${fPct}%) · Sai: ${fErr}</span>
        </div>
      </div>
      <div class="focus-pinned-actions">
        ${hasFocusResume ? `<button class="resume-pill-btn" id="btnResumeFocusQuiz" type="button">▶ Tiếp tục làm dở (Câu ${state.quiz.index + 1}/${state.quiz.list.length})</button>` : ''}
        <div class="ch-actions-row">
          <button class="mini-cta" type="button" id="btnFocusCram">⚡ Học vẹt</button>
          <button class="mini-cta primary" type="button" id="btnFocusQuiz">✍️ Trắc nghiệm</button>
        </div>
      </div>
    </div>
  `;
  const btnResumeFocus = document.getElementById('btnResumeFocusQuiz');
  if (btnResumeFocus) btnResumeFocus.addEventListener('click', () => resumeActiveSession('focus_100'));
  document.getElementById('btnFocusCram').addEventListener('click', () => openChapter('focus', 'cram'));
  document.getElementById('btnFocusQuiz').addEventListener('click', () => openChapter('focus', 'quiz'));

  document.querySelectorAll('#homeTierToggle .tier-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.tier === state.tierFilter);
  });

  const grid = document.getElementById('chapterGrid');
  grid.innerHTML = [1, 2, 3].map(ch => {
    const qs = chapterQuestions(ch);
    const chOk = qs.filter(q => state.progress.correctIds.has(q.id)).length;
    const chErr = qs.filter(q => state.progress.wrongIds.has(q.id)).length;
    const pct = qs.length ? Math.round((chOk / qs.length) * 100) : 0;
    const stages = Math.ceil(qs.length / STAGE_SIZE);
    const hasResume = hasInProgressChapterSession(ch);
    return `
      <div class="chapter-card" data-open-ch="${ch}">
        <div class="ch-top">
          <span class="ch-badge">${CHAPTER_META[ch].title}</span>
          <span class="ch-total">${qs.length} câu · ${stages} chặng</span>
        </div>
        <h3>${CHAPTER_META[ch].subtitle}</h3>
        <div class="progress-bar-wrap">
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="progress-label">${pct}%</span>
        </div>
        <div class="ch-metrics">
          <span class="ok-txt">Đúng: ${chOk}/${qs.length}</span>
          <span class="err-txt">Đang sai: ${chErr}</span>
        </div>
        ${hasResume ? `<button class="resume-pill-btn" type="button" data-resume-ch="${ch}">▶ Tiếp tục làm dở (Câu ${state.quiz.index + 1}/${state.quiz.list.length})</button>` : ''}
        <div class="ch-actions-row">
          <button class="mini-cta" type="button" data-ch-mode="${ch}:cram">⚡ Học vẹt</button>
          <button class="mini-cta primary" type="button" data-ch-mode="${ch}:quiz">✍️ Trắc nghiệm</button>
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('[data-resume-ch]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      resumeActiveSession('chapter');
    });
  });
  grid.querySelectorAll('[data-ch-mode]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const [ch, mode] = btn.dataset.chMode.split(':');
      openChapter(Number(ch), mode);
    });
  });
  grid.querySelectorAll('.chapter-card').forEach(card => {
    card.addEventListener('click', () => openChapter(Number(card.dataset.openCh), 'cram'));
  });

  const wrongResume = state.wrongQuiz.list.length > 0 && state.wrongQuiz.index < state.wrongQuiz.list.length
    && (state.wrongQuiz.answered.size > 0 || state.wrongQuiz.index > 0);
  const wrongSummaryEl = document.getElementById('homeWrongSummary');
  wrongSummaryEl.innerHTML = (err > 0
    ? esc(`Hiện có ${err} câu làm sai cần ôn lại đến khi đúng.`)
    : 'Tuyệt vời! Chưa có câu nào đang sai.')
    + (wrongResume ? `<br><span class="resume-tag">Tiếp tục làm dở (Câu ${state.wrongQuiz.index + 1}/${state.wrongQuiz.list.length})</span>` : '');

  const examDescEl = document.querySelector('.quick-card[data-goto="exam"] .quick-body p');
  if (examDescEl) {
    examDescEl.innerHTML = state.exam.active && state.exam.list.length
      ? `Trộn đều cả 3 chương, bấm giờ &amp; chấm điểm chi tiết<br><span class="resume-tag">Tiếp tục làm dở (Câu ${state.exam.index + 1}/${state.exam.list.length})</span>`
      : 'Trộn đều cả 3 chương, bấm giờ &amp; chấm điểm chi tiết';
  }
}

function getCurrentScopeMeta() {
  const list = getScopedChapterQuestions();
  const ch = state.chapter;
  let label = '';
  if (ch === 'focus') {
    const base = state.focusChapter === 'all'
      ? `Tất cả · Bộ 100 câu tủ`
      : `Chương ${state.focusChapter} · Bộ 100 câu tủ`;
    label = state.scope === 'stage' ? `${base} · Chặng ${state.selectedStage} (${list.length} câu)` : `${base} (${list.length} câu)`;
  } else if (state.scope === 'stage') {
    label = `Chương ${ch} · Chặng ${state.selectedStage} (${list.length} câu)`;
  } else if (state.scope === 'topic') {
    label = `Chương ${ch} · Mục ${state.selectedTopic} (${list.length} câu)`;
  } else {
    label = `Chương ${ch} (${state.tierFilter === 'core' ? 'cốt lõi' : 'toàn bộ'}, ${list.length} câu)`;
  }
  return { list, label };
}

function resetProgressForScope(resetAll = false) {
  const { list, label } = getCurrentScopeMeta();
  if (resetAll) {
    state.progress.correctIds.clear();
    state.progress.wrongIds.clear();
    state.progress.memorizedIds.clear();
    resetAllActiveSessions();
  } else {
    for (const q of list) {
      state.progress.correctIds.delete(q.id);
      state.progress.wrongIds.delete(q.id);
      state.progress.memorizedIds.delete(q.id);
    }
    state.quiz = createEmptyQuizState();
    if (state.activeSessionMode === 'chapter' || state.activeSessionMode === 'focus_100') {
      state.activeSessionMode = null;
      clearActiveSessionStorage();
    }
  }
  saveProgress();
  state.fcIndex = 0;
  renderChapterView();
  showToast(resetAll ? 'Đã đặt lại tiến độ toàn bộ mọi chương.' : `Đã đặt lại tiến độ ${label}.`);
}

function openResetModal() {
  const modal = document.getElementById('resetModal');
  const desc = document.getElementById('resetModalDesc');
  const allChk = document.getElementById('resetAllChaptersCheck');
  const { label } = getCurrentScopeMeta();
  allChk.checked = false;
  desc.innerHTML = `Bạn sắp xóa tiến độ (đã làm đúng, đang sai, đã thuộc) của <strong>${esc(label)}</strong>. Các câu ngoài phạm vi này vẫn được giữ nguyên.`;
  modal.classList.remove('hidden');
}

function closeResetModal() {
  document.getElementById('resetModal').classList.add('hidden');
}
function openChapter(ch, mode = 'cram') {
  if (
    mode === 'quiz'
    && state.quiz.list.length > 0
    && state.quiz.index < state.quiz.list.length
    && state.quiz.meta?.chapter === ch
  ) {
    resumeActiveSession(ch === 'focus' ? 'focus_100' : 'chapter');
    return;
  }
  state.chapter = ch;
  if (ch === 'focus') state.focusChapter = 'all';
  state.mode = mode;
  state.scope = 'all';
  state.selectedStage = 1;
  state.selectedTopic = '';
  state.flashcardMode = false;
  if (mode === 'quiz' && (state.quiz.meta?.chapter !== ch || state.quiz.index >= state.quiz.list.length)) {
    state.quiz = createEmptyQuizState();
  }
  switchView('chapter');
}

// ==========================================
// VIEW 2: CHAPTER WORKSPACE
// ==========================================
function renderFocusChapterPicker() {
  const focusPicker = document.getElementById('focusChapterPicker');
  if (!focusPicker) return;
  const isFocus = state.chapter === 'focus';
  focusPicker.classList.toggle('hidden', !isFocus);
  if (!isFocus) return;
  const fScopes = ['all', 1, 2, 3];
  focusPicker.innerHTML = fScopes.map(fc => {
    const list = fc === 'all' ? state.focus100 : state.focus100.filter(q => q.chapter === fc);
    const mem = list.filter(q => state.progress.memorizedIds.has(q.id)).length;
    const label = fc === 'all' ? `Tất cả (${list.length} câu)` : `Chương ${fc} (${list.length} câu)`;
    return `<button class="pick-chip ${state.focusChapter === fc ? 'active' : ''}" data-focus-ch="${fc}" type="button">${label} <small>${mem}/${list.length} thuộc</small></button>`;
  }).join('');
  focusPicker.querySelectorAll('[data-focus-ch]').forEach(b => {
    b.addEventListener('click', () => {
      const val = b.dataset.focusCh;
      state.focusChapter = val === 'all' ? 'all' : Number(val);
      state.selectedStage = 1;
      state.fcIndex = 0;
      state.quiz.isWrongOnly = false;
      renderChapterView();
    });
  });
}

function updateChapterHeaderProgress() {
  const ch = state.chapter;
  const isFocus = ch === 'focus';
  const all = chapterQuestions(ch);
  const ok = all.filter(q => state.progress.correctIds.has(q.id)).length;
  const errQs = all.filter(q => state.progress.wrongIds.has(q.id));
  const pct = all.length ? Math.round((ok / all.length) * 100) : 0;

  const focusScopeLabel = state.focusChapter === 'all' ? 'Tất cả 100 câu tủ' : `Chương ${state.focusChapter} (${all.length} câu tủ)`;
  document.getElementById('chMeta').textContent = isFocus
    ? `${focusScopeLabel} · Đã làm đúng ${ok}/${all.length} · Đang sai ${errQs.length} câu`
    : `${state.tierFilter === 'core' ? 'Chế độ Cốt lõi' : 'Tất cả câu'}: ${all.length} câu · Đã làm đúng ${ok}/${all.length} · Đang sai ${errQs.length} câu`;
  document.getElementById('chProgressFill').style.width = `${pct}%`;
  document.getElementById('chProgressText').textContent =
    `Độ thành thạo chương: ${ok}/${all.length} câu đúng (${pct}%)${errQs.length > 0 ? ` · Còn ${errQs.length} câu sai để đạt 100%` : ''}`;

  const btnWrong = document.getElementById('btnChapterWrong');
  document.getElementById('chWrongCount').textContent = errQs.length;
  btnWrong.disabled = errQs.length === 0;
  if (isFocus) renderFocusChapterPicker();
  return all;
}

function renderChapterView() {
  const ch = state.chapter;
  const isFocus = ch === 'focus';
  document.getElementById('chTitle').textContent = `${CHAPTER_META[ch].title}: ${CHAPTER_META[ch].subtitle}`;
  const all = updateChapterHeaderProgress();

  // Chapter switch pills
  const pillKeys = ['focus', 1, 2, 3];
  document.getElementById('chapterSwitchPills').innerHTML = pillKeys.map(c => `
    <button class="ch-pill ${c === ch ? 'active' : ''}" data-sw-ch="${c}" type="button">${c === 'focus' ? '★ 100 câu tủ' : `Chương ${c}`}</button>
  `).join('');
  document.querySelectorAll('[data-sw-ch]').forEach(b => {
    b.addEventListener('click', () => {
      const val = b.dataset.swCh;
      openChapter(val === 'focus' ? 'focus' : Number(val), state.mode);
    });
  });

  // Focus 100 chapter filter picker
  renderFocusChapterPicker();

  // Hide tier toggle and topic scope when inside Focus 97
  const tierToggle = document.getElementById('chapterTierToggle');
  tierToggle.classList.toggle('hidden', isFocus);
  tierToggle.querySelectorAll('.tier-btn').forEach(b => b.classList.toggle('active', b.dataset.tier === state.tierFilter));
  const topicBtn = document.querySelector('.scope-btn[data-scope="topic"]');
  if (topicBtn) topicBtn.classList.toggle('hidden', isFocus);
  if (isFocus && state.scope === 'topic') state.scope = 'all';

  // Mode & Scope buttons
  document.querySelectorAll('.mode-tab').forEach(t => t.classList.toggle('active', t.dataset.mode === state.mode));
  document.querySelectorAll('.scope-btn').forEach(b => b.classList.toggle('active', b.dataset.scope === state.scope));

  renderScopePicker(all);

  if (state.mode === 'cram') {
    document.getElementById('cramArea').classList.remove('hidden');
    document.getElementById('quizArea').classList.add('hidden');
    renderCramArea();
  } else {
    document.getElementById('cramArea').classList.add('hidden');
    document.getElementById('quizArea').classList.remove('hidden');
    const curScopeKey = getChapterQuizScopeKey();
    if (state.quiz.list.length > 0 && (state.quiz.isWrongOnly || state.quiz.scopeKey === curScopeKey)) {
      const sqEl = document.getElementById('optShuffleQ');
      const soEl = document.getElementById('optShuffleOpts');
      if (state.quiz.meta) {
        if (sqEl) sqEl.checked = Boolean(state.quiz.meta.shuffleQ);
        if (soEl) soEl.checked = state.quiz.meta.shuffleOpts !== false;
      }
      renderQuizCard(document.getElementById('quizContainer'), null, state.quiz);
    } else {
      startChapterQuiz();
    }
  }
}

function renderScopePicker(all) {
  const picker = document.getElementById('scopePicker');
  if (state.scope === 'all') {
    picker.classList.add('hidden');
    return;
  }
  picker.classList.remove('hidden');

  if (state.scope === 'stage') {
    const nStages = Math.ceil(all.length / STAGE_SIZE);
    if (state.selectedStage > nStages) state.selectedStage = 1;
    picker.innerHTML = Array.from({ length: nStages }, (_, i) => {
      const s = i + 1;
      const slice = all.slice(i * STAGE_SIZE, (i + 1) * STAGE_SIZE);
      const done = slice.filter(q => state.progress.correctIds.has(q.id)).length;
      return `<button class="pick-chip ${s === state.selectedStage ? 'active' : ''}" data-pick-stage="${s}" type="button">
        Chặng ${s} (${i * STAGE_SIZE + 1}–${i * STAGE_SIZE + slice.length}) <small>${done}/${slice.length}</small>
      </button>`;
    }).join('');
    picker.querySelectorAll('[data-pick-stage]').forEach(b => {
      b.addEventListener('click', () => {
        state.selectedStage = Number(b.dataset.pickStage);
        state.quiz.isWrongOnly = false;
        state.fcIndex = 0;
        renderChapterView();
      });
    });
  } else if (state.scope === 'topic') {
    const topicMap = new Map();
    for (const q of all) {
      if (!topicMap.has(q.topicId)) topicMap.set(q.topicId, { id: q.topicId, name: q.topic, count: 0, ok: 0 });
      const t = topicMap.get(q.topicId);
      t.count++;
      if (state.progress.correctIds.has(q.id)) t.ok++;
    }
    const topics = [...topicMap.values()];
    if (!state.selectedTopic || !topicMap.has(state.selectedTopic)) state.selectedTopic = topics[0]?.id || '';
    picker.innerHTML = topics.map(t => `
      <button class="pick-chip ${t.id === state.selectedTopic ? 'active' : ''}" data-pick-topic="${t.id}" type="button">
        ${esc(t.id)} ${esc(t.name)} <small>${t.ok}/${t.count}</small>
      </button>
    `).join('');
    picker.querySelectorAll('[data-pick-topic]').forEach(b => {
      b.addEventListener('click', () => {
        state.selectedTopic = b.dataset.pickTopic;
        state.quiz.isWrongOnly = false;
        state.fcIndex = 0;
        renderChapterView();
      });
    });
  }
}

// CRAM MODE (HỌC VẸT)
function getFilteredCramList(baseList) {
  const kw = document.getElementById('cramSearch').value.trim().toLowerCase();
  const onlyCorr = document.getElementById('cramOnlyCorrected').checked;
  const hideMem = document.getElementById('cramHideMemorized').checked;
  return baseList.filter(q => {
    if (onlyCorr && !q.corrected) return false;
    if (hideMem && state.progress.memorizedIds.has(q.id)) return false;
    if (kw) {
      const ansText = q.answer.map(a => q.options[a.charCodeAt(0) - 65] || '').join(' ');
      const hay = `${q.question} ${ansText} ${(q.keywords || []).join(' ')} ${q.topic || ''}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
}

function renderCramArea() {
  const base = getScopedChapterQuestions();
  const list = getFilteredCramList(base);
  document.getElementById('cramCountInfo').textContent = `Hiển thị ${list.length} / ${base.length} câu (chỉ hiện câu hỏi + đáp án đúng + từ khóa neo trí nhớ)`;
  document.getElementById('btnToggleFlashcard').textContent = state.flashcardMode ? 'Xem dạng Danh sách' : 'Chế độ Thẻ lật';

  const listEl = document.getElementById('cramList');
  const fcEl = document.getElementById('flashcardBox');

  if (!list.length) {
    listEl.classList.remove('hidden');
    fcEl.classList.add('hidden');
    listEl.innerHTML = `<div class="empty-state">Không có câu nào khớp bộ lọc hiện tại.</div>`;
    return;
  }

  if (state.flashcardMode) {
    listEl.classList.add('hidden');
    fcEl.classList.remove('hidden');
    renderFlashcard(list, fcEl);
  } else {
    fcEl.classList.add('hidden');
    listEl.classList.remove('hidden');
    listEl.innerHTML = list.map((q, idx) => renderCramCardHTML(q, idx + 1)).join('');
    bindMemorizeButtons(listEl, () => renderCramArea());
  }
}

function renderCramCardHTML(q, num) {
  const isMem = state.progress.memorizedIds.has(q.id);
  const ansTexts = q.answer.map(a => q.options[a.charCodeAt(0) - 65] || a);
  const kws = (q.keywords || []).map(k => `<span class="kw-pill">🔑 ${esc(k)}</span>`).join('');
  const metaTag = q.topicId
    ? `<span class="tag">#${num} · ${esc(q.topicId)}</span><span class="tag">${esc(q.topic)}</span>`
    : `<span class="tag">#${num} · Câu tủ ${esc(q.origNum)}</span><span class="tag">Chương ${esc(q.chapter)}</span>`;
  return `
    <article class="cram-card ${isMem ? 'memorized' : ''}">
      <div class="cram-meta">
        <div>
          ${metaTag}
          ${q.page ? `<span class="tag tag-page">${esc(q.page)}</span>` : ''}
          ${q.corrected ? `<span class="tag tag-corrected">Đã đính chính từ PDF gốc</span>` : ''}
        </div>
        <button class="btn-mem ${isMem ? 'done' : ''}" data-mem="${q.id}" type="button">
          ${isMem ? '✓ Đã thuộc' : 'Đánh dấu thuộc'}
        </button>
      </div>
      <p class="cram-q">${esc(q.question)}</p>
      <div class="cram-ans">✓ ${ansTexts.map(esc).join(' &nbsp;|&nbsp; ')}</div>
      <div class="kw-row">${kws}</div>
      ${q.corrected && q.explanation ? `<div class="corr-note"><strong>Lưu ý đính chính:</strong> ${esc(explainText(q))}</div>` : ''}
      ${q.note ? `<div class="corr-note">${esc(q.note)}</div>` : ''}
    </article>
  `;
}

function bindMemorizeButtons(container, onUpdate) {
  container.querySelectorAll('[data-mem]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.mem;
      if (state.progress.memorizedIds.has(id)) state.progress.memorizedIds.delete(id);
      else state.progress.memorizedIds.add(id);
      saveProgress();
      if (state.view === 'chapter' && state.chapter === 'focus') renderFocusChapterPicker();
      onUpdate();
    });
  });
}

function renderFlashcard(list, container) {
  if (state.fcIndex >= list.length) state.fcIndex = 0;
  if (state.fcIndex < 0) state.fcIndex = list.length - 1;
  const q = list[state.fcIndex];
  const ansTexts = q.answer.map(a => q.options[a.charCodeAt(0) - 65] || a);
  const isMem = state.progress.memorizedIds.has(q.id);

  container.innerHTML = `
    <div class="fc-scene">
      <div class="fc-inner ${state.fcRevealed ? 'flipped' : ''}" id="fcInner">
        <div class="fc-face fc-front">
          <div>
            <div class="cram-meta">
              <span class="tag">Thẻ ${state.fcIndex + 1} / ${list.length} · ${esc(q.topicId || `Câu tủ #${q.origNum}`)}</span>
              <button class="btn-mem ${isMem ? 'done' : ''}" data-mem="${q.id}" type="button">
                ${isMem ? '✓ Đã thuộc' : 'Đánh dấu thuộc'}
              </button>
            </div>
            <p class="quiz-stem">${esc(q.question)}</p>
          </div>
          <div>
            <button class="btn-primary" id="btnRevealFc" type="button" style="width:100%">Lật xem đáp án &amp; Từ khóa</button>
          </div>
        </div>
        <div class="fc-face fc-back">
          <div>
            <div class="cram-meta">
              <span class="tag">Đáp án · Thẻ ${state.fcIndex + 1} / ${list.length}</span>
              <button class="btn-mem ${isMem ? 'done' : ''}" data-mem="${q.id}" type="button">
                ${isMem ? '✓ Đã thuộc' : 'Đánh dấu thuộc'}
              </button>
            </div>
            <div class="cram-ans">✓ ${ansTexts.map(esc).join(' | ')}</div>
            <div class="kw-row">${(q.keywords || []).map(k => `<span class="kw-pill">🔑 ${esc(k)}</span>`).join('')}</div>
            ${q.corrected && q.explanation ? `<div class="corr-note">${esc(explainText(q))}</div>` : ''}
            ${q.note ? `<div class="corr-note">${esc(q.note)}</div>` : ''}
          </div>
          <div>
            <button class="btn-outline" id="btnUnflipFc" type="button" style="width:100%">↺ Lật lại câu hỏi</button>
          </div>
        </div>
      </div>
    </div>
    <div class="fc-controls">
      <button class="btn-outline" id="btnFcPrev" type="button">← Thẻ trước</button>
      <button class="btn-primary" id="btnFcNext" type="button">Thẻ tiếp →</button>
    </div>
  `;

  bindMemorizeButtons(container, () => renderFlashcard(list, container));
  const inner = document.getElementById('fcInner');
  document.getElementById('btnRevealFc').addEventListener('click', () => {
    state.fcRevealed = true;
    inner.classList.add('flipped');
  });
  document.getElementById('btnUnflipFc').addEventListener('click', () => {
    state.fcRevealed = false;
    inner.classList.remove('flipped');
  });
  document.getElementById('btnFcPrev').addEventListener('click', () => { state.fcIndex--; state.fcRevealed = false; renderFlashcard(list, container); });
  document.getElementById('btnFcNext').addEventListener('click', () => { state.fcIndex++; state.fcRevealed = false; renderFlashcard(list, container); });
}

// QUIZ MODE (LUYỆN TRẮC NGHIỆM)
function startChapterQuiz(customList = null, title = '') {
  const base = customList || getScopedChapterQuestions();
  const shuffleQ = document.getElementById('optShuffleQ').checked;
  const shuffleOpts = document.getElementById('optShuffleOpts') ? document.getElementById('optShuffleOpts').checked : true;
  state.quiz = {
    list: shuffleQ ? shuffleArray(base) : base.slice(),
    index: 0,
    answered: new Map(),
    multiTemp: new Set(),
    isWrongOnly: Boolean(customList),
    title,
    streak: 0,
    bestStreak: 0,
    confettiFired: false,
    justAnsweredQid: null,
    scopeKey: customList ? '' : getChapterQuizScopeKey(),
    meta: {
      chapter: state.chapter,
      focusChapter: state.focusChapter,
      tierFilter: state.tierFilter,
      scope: state.scope,
      selectedStage: state.selectedStage,
      selectedTopic: state.selectedTopic,
      shuffleQ,
      shuffleOpts,
    },
  };
  state.activeSessionMode = state.chapter === 'focus' ? 'focus_100' : 'chapter';
  saveActiveSessionSnapshot();
  renderQuizCard(document.getElementById('quizContainer'), null, state.quiz);
}

function updateQuizScoreBadge(quiz = state.quiz) {
  if (quiz !== state.quiz) return;
  const total = quiz.answered.size;
  let ok = 0;
  for (const v of quiz.answered.values()) if (v.isCorrect) ok++;
  const badge = document.getElementById('quizScoreBadge');
  if (badge) badge.textContent = `${ok}/${total} đúng`;
  const streakBadge = document.getElementById('quizStreakBadge');
  if (streakBadge) {
    const s = quiz.streak || 0;
    streakBadge.textContent = `🔥 x${s}`;
    streakBadge.classList.toggle('hidden', s < 2);
  }
}

function getNextQuizAction() {
  if (state.view !== 'chapter') {
    return { label: 'Về danh sách chương', run: () => switchView('home') };
  }
  if (state.quiz.isWrongOnly) {
    return {
      label: 'Về chế độ học chương',
      run: () => { state.quiz.isWrongOnly = false; renderChapterView(); },
    };
  }
  const all = chapterQuestions(state.chapter);
  if (state.scope === 'stage') {
    const nStages = Math.ceil(all.length / STAGE_SIZE);
    if (state.selectedStage < nStages) {
      return {
        label: `Sang chặng ${state.selectedStage + 1} →`,
        run: () => { state.selectedStage++; renderChapterView(); },
      };
    }
  }
  if (state.scope === 'topic') {
    const topics = [...new Set(all.map(q => q.topicId).filter(Boolean))];
    const idx = topics.indexOf(state.selectedTopic);
    if (idx >= 0 && idx < topics.length - 1) {
      return {
        label: 'Sang mục tiếp theo →',
        run: () => { state.selectedTopic = topics[idx + 1]; renderChapterView(); },
      };
    }
  }
  if (state.chapter === 'focus') {
    if (state.focusChapter !== 'all' && state.focusChapter < 3) {
      const nextFc = state.focusChapter + 1;
      return {
        label: `Sang Chương ${nextFc} (tủ) →`,
        run: () => { state.focusChapter = nextFc; state.selectedStage = 1; renderChapterView(); },
      };
    }
    return { label: 'Sang Chương 1 →', run: () => openChapter(1, 'quiz') };
  }
  if (state.chapter < 3) {
    return {
      label: `Sang Chương ${state.chapter + 1} →`,
      run: () => openChapter(state.chapter + 1, 'quiz'),
    };
  }
  return { label: 'Về danh sách chương', run: () => switchView('home') };
}

function renderQuizCard(container, onFinishCustom = null, quiz = state.quiz) {
  updateQuizScoreBadge(quiz);
  const list = quiz.list;
  if (!list.length) {
    container.innerHTML = `<div class="empty-state">Không có câu hỏi nào trong phạm vi đã chọn.</div>`;
    return;
  }

  if (quiz.index >= list.length) {
    if (
      (quiz === state.wrongQuiz && state.activeSessionMode === 'wrong')
      || (quiz === state.quiz && (state.activeSessionMode === 'chapter' || state.activeSessionMode === 'focus_100'))
    ) {
      state.activeSessionMode = null;
      clearActiveSessionStorage();
    }
    let ok = 0;
    for (const v of quiz.answered.values()) if (v.isCorrect) ok++;
    const pct = Math.round((ok / list.length) * 100);
    const bestStreak = quiz.bestStreak || 0;
    const wrongInRound = list.filter(q => quiz.answered.get(q.id)?.isCorrect === false);
    const nextAction = getNextQuizAction();

    if (pct >= 80 && !quiz.confettiFired) {
      quiz.confettiFired = true;
      launchConfetti();
    }

    container.innerHTML = `
      <div class="exam-hero-card quiz-summary-card">
        <span class="badge-pill">${pct >= 80 ? 'XUẤT SẮC' : 'TỔNG KẾT LƯỢT'}</span>
        <h2>Hoàn thành lượt luyện tập!</h2>
        <p class="muted"><strong>${ok} / ${list.length} câu đúng</strong> · <strong>${pct}%</strong></p>
        <div class="quiz-summary-stats">
          <div><strong>${ok}/${list.length}</strong><span>Số câu đúng (${pct}%)</span></div>
          <div><strong>🔥 ${bestStreak}</strong><span>Chuỗi đúng dài nhất</span></div>
          <div><strong>${wrongInRound.length} câu</strong><span>Làm sai trong lượt</span></div>
        </div>
        ${wrongInRound.length ? `
          <div class="quiz-summary-wrong">
            <h4>Các câu làm sai (${wrongInRound.length} câu):</h4>
            <ul>
              ${wrongInRound.map(wq => {
                const ans = wq.answer.map(a => wq.options[a.charCodeAt(0) - 65] || a).join(' | ');
                return `<li><strong>${esc(wq.question)}</strong><span>Đáp án đúng: ${esc(ans)}</span></li>`;
              }).join('')}
            </ul>
          </div>
        ` : `<p class="quiz-summary-perfect">Tuyệt vời! Bạn không làm sai câu nào trong lượt này.</p>`}
        <div class="quiz-summary-actions">
          ${wrongInRound.length ? `<button class="btn-danger-outline" id="btnQuizRetryWrong" type="button">Làm lại các câu sai (${wrongInRound.length} câu)</button>` : ''}
          <button class="btn-outline" id="btnQuizDoneRestart" type="button">Làm lại lượt này</button>
          <button class="btn-primary" id="btnQuizDoneNext" type="button">${esc(nextAction.label)}</button>
        </div>
      </div>
    `;
    if (wrongInRound.length) {
      document.getElementById('btnQuizRetryWrong').addEventListener('click', () => {
        if (state.view === 'chapter') {
          startChapterQuiz(wrongInRound, 'Làm lại câu sai lượt vừa rồi');
        } else {
          state.wrongQuiz = {
            ...createEmptyQuizState(),
            list: shuffleArray(wrongInRound),
            isWrongOnly: true,
            title: quiz.title,
          };
          state.activeSessionMode = 'wrong';
          saveActiveSessionSnapshot();
          renderQuizCard(container, onFinishCustom, state.wrongQuiz);
        }
      });
    }
    document.getElementById('btnQuizDoneRestart').addEventListener('click', () => {
      if (onFinishCustom) {
        if (quiz === state.wrongQuiz) state.wrongQuiz = createEmptyQuizState();
        onFinishCustom();
      } else {
        startChapterQuiz();
      }
    });
    document.getElementById('btnQuizDoneNext').addEventListener('click', nextAction.run);
    return;
  }

  const q = list[quiz.index];
  const smartShuffle = document.getElementById('optShuffleOpts') ? document.getElementById('optShuffleOpts').checked : true;
  const prev = quiz.answered.get(q.id);
  const opts = prev ? prev.opts : buildOptionsForQuestion(q, smartShuffle);
  if (!prev) {
    // cache displayed option order while user interacts with this question
    if (!q._cachedOptsKey || q._cachedOptsKey !== `${quiz.index}-${smartShuffle}`) {
      q._cachedOpts = opts;
      q._cachedOptsKey = `${quiz.index}-${smartShuffle}`;
    }
  }
  const displayOpts = prev ? prev.opts : q._cachedOpts;
  const isMulti = q.answer.length > 1;
  const pinnedD = smartShuffle && isPinLastOption(q);
  const lockedNoShuffle = smartShuffle && !pinnedD && hasReferenceOption(q.options);
  const answeredCount = quiz.answered.size;
  const roundPct = list.length ? Math.round((answeredCount / list.length) * 100) : 0;

  container.innerHTML = `
    <div class="quiz-card">
      <div class="quiz-top">
        <div>
          <strong>Câu ${quiz.index + 1} / ${list.length}</strong>
          <span class="tag">${q.topicId ? `${esc(q.topicId)} · ${esc(q.topic)}` : `Câu tủ #${esc(q.origNum)} · Chương ${esc(q.chapter)}`}</span>
          ${q.corrected ? `<span class="tag tag-corrected">Đã đính chính</span>` : ''}
          ${pinnedD ? `<span class="tag">Đảo A–C, giữ D</span>` : (lockedNoShuffle ? `<span class="tag">Giữ thứ tự đáp án</span>` : '')}
        </div>
        <span class="tag tag-page">${esc(q.page || '')}</span>
      </div>
      <div class="quiz-round-progress">
        <div class="progress-bar"><div class="progress-fill quiz-round-fill" style="width:${roundPct}%"></div></div>
        <span class="progress-label">Đã làm ${answeredCount}/${list.length} câu trong lượt này (${roundPct}%)</span>
      </div>

      ${isMulti ? `<div class="multi-hint">Câu có ${q.answer.length} đáp án đúng — chọn đủ rồi bấm Kiểm tra</div>` : ''}
      <p class="quiz-stem">${esc(q.question)}</p>

      <div class="options-list">
        ${displayOpts.map((o, idx) => {
          const dispLetter = String.fromCharCode(65 + idx);
          let cls = 'opt-btn';
          const animateNow = quiz.justAnsweredQid === q.id;
          if (prev) {
            const isRight = q.answer.includes(o.origLetter);
            const isPicked = prev.chosen.includes(o.origLetter);
            if (isRight) cls += animateNow ? ' correct just-correct' : ' correct';
            else if (isPicked) cls += animateNow ? ' wrong just-wrong' : ' wrong';
          } else if (isMulti && quiz.multiTemp.has(o.origLetter)) {
            cls += ' selected';
          }
          return `
            <button class="${cls}" data-orig="${o.origLetter}" ${prev ? 'disabled' : ''} type="button">
              <span class="opt-letter">${dispLetter}</span>
              <span>${esc(o.text)}</span>
            </button>
          `;
        }).join('')}
      </div>

      ${isMulti && !prev ? `
        <div style="margin-top:12px">
          <button class="btn-primary" id="btnCheckMulti" type="button" ${quiz.multiTemp.size === 0 ? 'disabled' : ''}>Kiểm tra đáp án</button>
        </div>
      ` : ''}

      ${prev ? `
        <div class="feedback-box ${prev.isCorrect ? 'ok' : 'err'}">
          <strong>${prev.isCorrect ? '✓ Chính xác!' : '✗ Chưa đúng — Đã lưu vào danh sách Câu sai.'}</strong>
          ${prev.isCorrect ? '' : wrongWhyHtml(q, prev.opts, prev.chosen)}
          ${explainText(q, prev.opts) ? `<div style="margin-top:6px"><em>Giải thích:</em> ${esc(explainText(q, prev.opts))}</div>` : ''}
          ${q.note ? `<div style="margin-top:6px"><em>Ghi chú:</em> ${esc(q.note)}</div>` : ''}
          <div class="kw-row" style="margin-top:8px">
            ${(q.keywords || []).map(k => `<span class="kw-pill">🔑 ${esc(k)}</span>`).join('')}
          </div>
        </div>
      ` : ''}

      <div class="quiz-nav-row">
        <button class="btn-outline btn-sm" id="btnQuizPrev" ${quiz.index === 0 ? 'disabled' : ''} type="button">← Câu trước</button>
        <button class="btn-primary btn-sm" id="btnQuizNext" type="button">${quiz.index === list.length - 1 ? 'Hoàn thành & Xem tổng kết' : 'Câu tiếp →'}</button>
      </div>
    </div>
  `;

  if (!prev) {
    container.querySelectorAll('.opt-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const orig = btn.dataset.orig;
        if (isMulti) {
          if (quiz.multiTemp.has(orig)) quiz.multiTemp.delete(orig);
          else quiz.multiTemp.add(orig);
          renderQuizCard(container, onFinishCustom, quiz);
        } else {
          submitQuizAnswer(q, [orig], displayOpts, container, onFinishCustom, quiz);
        }
      });
    });
    const chk = document.getElementById('btnCheckMulti');
    if (chk) {
      chk.addEventListener('click', () => {
        submitQuizAnswer(q, [...quiz.multiTemp], displayOpts, container, onFinishCustom, quiz);
      });
    }
  }

  document.getElementById('btnQuizPrev').addEventListener('click', () => {
    if (quiz.index > 0) {
      quiz.index--;
      quiz.multiTemp.clear();
      state.activeSessionMode = quiz === state.wrongQuiz ? 'wrong' : (state.chapter === 'focus' ? 'focus_100' : 'chapter');
      saveActiveSessionSnapshot();
      renderQuizCard(container, onFinishCustom, quiz);
    }
  });
  document.getElementById('btnQuizNext').addEventListener('click', () => {
    quiz.index++;
    quiz.multiTemp.clear();
    state.activeSessionMode = quiz === state.wrongQuiz ? 'wrong' : (state.chapter === 'focus' ? 'focus_100' : 'chapter');
    saveActiveSessionSnapshot();
    renderQuizCard(container, onFinishCustom, quiz);
  });
  quiz.justAnsweredQid = null;
}

function submitQuizAnswer(q, chosen, displayOpts, container, onFinishCustom, quiz = state.quiz) {
  const a = chosen.slice().sort().join(',');
  const b = q.answer.slice().sort().join(',');
  const isCorrect = a === b;
  quiz.answered.set(q.id, { chosen, isCorrect, opts: displayOpts });
  quiz.streak = isCorrect ? (quiz.streak || 0) + 1 : 0;
  quiz.bestStreak = Math.max(quiz.bestStreak || 0, quiz.streak);
  quiz.justAnsweredQid = q.id;
  quiz.multiTemp.clear();
  recordResult(q.id, isCorrect);
  state.activeSessionMode = quiz === state.wrongQuiz ? 'wrong' : (state.chapter === 'focus' ? 'focus_100' : 'chapter');
  saveActiveSessionSnapshot();
  // Update chapter header progress live if in chapter view
  if (state.view === 'chapter') {
    const all = updateChapterHeaderProgress();
    renderScopePicker(all);
  }
  renderQuizCard(container, onFinishCustom, quiz);
}

// ==========================================
// VIEW 3: GLOBAL WRONG REVIEW
// ==========================================
function renderWrongView() {
  const wrongQs = state.questions.filter(q => state.progress.wrongIds.has(q.id));
  const box = document.getElementById('wrongContent');
  document.getElementById('btnWrongModeToggle').textContent = state.wrongAsCram ? '✍️ Chuyển sang Làm lại trắc nghiệm' : '⚡ Xem dạng Học vẹt';

  const hasSavedWrong = state.wrongQuiz.list.length > 0 && state.wrongQuiz.index < state.wrongQuiz.list.length;
  if (!wrongQs.length && !hasSavedWrong) {
    box.innerHTML = `<div class="empty-state"><h3>Danh sách câu sai đang trống!</h3><p>Các câu bạn trả lời sai khi luyện tập hoặc thi thử sẽ tự động xuất hiện ở đây.</p></div>`;
    return;
  }

  if (state.wrongAsCram) {
    box.innerHTML = `<div class="cram-list">${wrongQs.map((q, i) => renderCramCardHTML(q, i + 1)).join('')}</div>`;
    bindMemorizeButtons(box, () => renderWrongView());
  } else {
    if (!hasSavedWrong) {
      state.wrongQuiz = {
        ...createEmptyQuizState(),
        list: shuffleArray(wrongQs),
        isWrongOnly: true,
        title: 'Ôn câu sai tổng hợp',
      };
      if (!state.activeSessionMode) {
        state.activeSessionMode = 'wrong';
        saveActiveSessionSnapshot();
      }
    }
    renderQuizCard(box, () => renderWrongView(), state.wrongQuiz);
  }
}

// ==========================================
// VIEW 4: MOCK EXAM 50Q / 45M
// ==========================================
function renderExamView() {
  if (state.exam.active) {
    document.getElementById('examLobby').classList.add('hidden');
    document.getElementById('examResult').classList.add('hidden');
    document.getElementById('examRunning').classList.remove('hidden');
    updateExamTimerUI();
    renderExamQuestion();
    return;
  }
  document.getElementById('examLobby').classList.remove('hidden');
  document.getElementById('examRunning').classList.add('hidden');
  document.getElementById('examResult').classList.add('hidden');

  const hist = state.progress.examHistory;
  const hBox = document.getElementById('examHistoryBox');
  if (!hist.length) {
    hBox.innerHTML = '';
  } else {
    hBox.innerHTML = `
      <h3 style="margin:0 0 8px;font-size:15px">Lịch sử thi thử gần đây</h3>
      ${hist.map(h => `
        <div class="history-item">
          <span>${esc(h.date)} · Thời gian: ${esc(h.duration)}</span>
          <strong>${h.score.toFixed(1)} điểm (${h.correct}/${h.total})</strong>
        </div>
      `).join('')}
    `;
  }
}

function pickUniqueQuestions(pool, count, seenStems) {
  const picked = [];
  for (const q of shuffleArray(pool)) {
    if (picked.length >= count) break;
    const stem = q.question.trim().toLowerCase().replace(/\s+/g, ' ');
    if (seenStems.has(stem)) continue;
    seenStems.add(stem);
    picked.push(q);
  }
  return picked;
}

function getExamChapterPool(ch) {
  if (state.examSource === 'all') {
    return state.questions.filter(q => q.chapter === ch);
  }
  const core = state.questions.filter(q => q.chapter === ch && q.tier === 'core');
  const foc = state.focus100.filter(q => q.chapter === ch);
  return [...core, ...foc];
}

function startMockExam() {
  const seenStems = new Set();
  const c1 = pickUniqueQuestions(getExamChapterPool(1), 10, seenStems);
  const c2 = pickUniqueQuestions(getExamChapterPool(2), 26, seenStems);
  const c3 = pickUniqueQuestions(getExamChapterPool(3), 14, seenStems);
  const list = shuffleArray([...c1, ...c2, ...c3]);

  const optsMap = new Map();
  for (const q of list) optsMap.set(q.id, buildOptionsForQuestion(q, true));

  if (state.exam.timerId) clearInterval(state.exam.timerId);
  state.exam = {
    active: true,
    list,
    optsMap,
    index: 0,
    answers: new Map(),
    flags: new Set(),
    secondsLeft: 45 * 60,
    timerId: setInterval(tickExamTimer, 1000),
  };

  document.getElementById('examLobby').classList.add('hidden');
  document.getElementById('examResult').classList.add('hidden');
  document.getElementById('examRunning').classList.remove('hidden');
  state.activeSessionMode = 'mock';
  saveActiveSessionSnapshot();
  updateExamTimerUI();
  renderExamQuestion();
}

function tickExamTimer() {
  state.exam.secondsLeft--;
  updateExamTimerUI();
  if (state.exam.secondsLeft <= 0) {
    finishMockExam();
  }
}

function updateExamTimerUI() {
  const m = Math.floor(Math.max(0, state.exam.secondsLeft) / 60);
  const s = Math.max(0, state.exam.secondsLeft) % 60;
  const el = document.getElementById('examTimer');
  el.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  el.classList.toggle('urgent', state.exam.secondsLeft < 300);
}

function renderExamQuestion() {
  const { list, index, answers, flags, optsMap } = state.exam;
  const q = list[index];
  const opts = optsMap.get(q.id);
  const picked = answers.get(q.id) || new Set();
  const isMulti = q.answer.length > 1;
  const isFlagged = flags.has(q.id);

  let answeredCount = 0;
  for (const s of answers.values()) if (s.size > 0) answeredCount++;
  document.getElementById('examAnsweredText').textContent = `Đã làm: ${answeredCount} / ${list.length}`;

  const box = document.getElementById('examQuestionBox');
  box.innerHTML = `
    <div class="quiz-card">
      <div class="quiz-top">
        <div>
          <strong>Câu ${index + 1} / ${list.length}</strong>
        </div>
        <button class="btn-outline btn-sm" id="btnExamFlag" type="button">
          ${isFlagged ? '🚩 Đã gắn cờ' : '🏳 Gắn cờ xem lại'}
        </button>
      </div>
      ${isMulti ? `<div class="multi-hint">Chọn ${q.answer.length} đáp án đúng</div>` : ''}
      <p class="quiz-stem">${esc(q.question)}</p>
      <div class="options-list">
        ${opts.map((o, idx) => {
          const dispLetter = String.fromCharCode(65 + idx);
          const sel = picked.has(o.origLetter);
          return `
            <button class="opt-btn ${sel ? 'selected' : ''}" data-eopt="${o.origLetter}" type="button">
              <span class="opt-letter">${dispLetter}</span>
              <span>${esc(o.text)}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div class="quiz-nav-row">
        <button class="btn-outline btn-sm" id="btnExamPrev" ${index === 0 ? 'disabled' : ''} type="button">← Câu trước</button>
        <button class="btn-primary btn-sm" id="btnExamNext" ${index === list.length - 1 ? 'disabled' : ''} type="button">Câu tiếp →</button>
      </div>
    </div>
  `;

  box.querySelectorAll('[data-eopt]').forEach(btn => {
    btn.addEventListener('click', () => {
      const lettr = btn.dataset.eopt;
      const cur = new Set(answers.get(q.id) || []);
      if (isMulti) {
        if (cur.has(lettr)) cur.delete(lettr);
        else cur.add(lettr);
      } else {
        cur.clear();
        cur.add(lettr);
      }
      answers.set(q.id, cur);
      state.activeSessionMode = 'mock';
      saveActiveSessionSnapshot();
      renderExamQuestion();
    });
  });

  document.getElementById('btnExamFlag').addEventListener('click', () => {
    if (flags.has(q.id)) flags.delete(q.id);
    else flags.add(q.id);
    state.activeSessionMode = 'mock';
    saveActiveSessionSnapshot();
    renderExamQuestion();
  });
  document.getElementById('btnExamPrev').addEventListener('click', () => { state.exam.index--; state.activeSessionMode = 'mock'; saveActiveSessionSnapshot(); renderExamQuestion(); });
  document.getElementById('btnExamNext').addEventListener('click', () => { state.exam.index++; state.activeSessionMode = 'mock'; saveActiveSessionSnapshot(); renderExamQuestion(); });

  // Sidebar grid
  const nav = document.getElementById('examNavGrid');
  nav.innerHTML = list.map((item, i) => {
    const done = (answers.get(item.id)?.size || 0) > 0;
    const flg = flags.has(item.id);
    const cls = ['enav-btn', done ? 'done' : '', i === index ? 'cur' : '', flg ? 'flagged' : ''].join(' ');
    return `<button class="${cls}" data-jump="${i}" type="button">${i + 1}</button>`;
  }).join('');
  nav.querySelectorAll('[data-jump]').forEach(b => {
    b.addEventListener('click', () => { state.exam.index = Number(b.dataset.jump); state.activeSessionMode = 'mock'; saveActiveSessionSnapshot(); renderExamQuestion(); });
  });
}

function finishMockExam() {
  if (state.exam.timerId) clearInterval(state.exam.timerId);
  state.exam.active = false;
  if (state.activeSessionMode === 'mock') {
    state.activeSessionMode = null;
    clearActiveSessionStorage();
  }
  const { list, answers, optsMap, secondsLeft } = state.exam;

  const used = 45 * 60 - Math.max(0, secondsLeft);
  const durStr = `${Math.floor(used / 60)}p ${used % 60}s`;

  let correct = 0;
  const chStats = { 1: { ok: 0, n: 0 }, 2: { ok: 0, n: 0 }, 3: { ok: 0, n: 0 } };
  const wrongItems = [];

  for (const q of list) {
    chStats[q.chapter].n++;
    const picked = [...(answers.get(q.id) || [])].sort().join(',');
    const expected = q.answer.slice().sort().join(',');
    const ok = picked === expected;
    recordResult(q.id, ok);
    if (ok) {
      correct++;
      chStats[q.chapter].ok++;
    } else {
      wrongItems.push({ q, picked: [...(answers.get(q.id) || [])], opts: optsMap.get(q.id) });
    }
  }

  const score = (correct / list.length) * 10;
  state.progress.examHistory.unshift({
    date: new Date().toLocaleString('vi-VN'),
    duration: durStr,
    correct,
    total: list.length,
    score,
  });
  saveProgress();
  submitLeaderboardScore(correct, list.length, score);

  document.getElementById('examRunning').classList.add('hidden');
  const res = document.getElementById('examResult');
  res.classList.remove('hidden');
  if (correct / list.length >= 0.8) launchConfetti();

  res.innerHTML = `
    <div class="exam-hero-card" style="margin-bottom:18px">
      <span class="badge-pill">KẾT QUẢ THI THỬ</span>
      <h1 style="font-size:34px;color:var(--primary)">${score.toFixed(1)} / 10</h1>
      <p class="muted">Đúng <strong>${correct}/${list.length}</strong> câu · Thời gian làm bài: <strong>${durStr}</strong></p>
      <div class="exam-specs">
        <div><strong>${chStats[1].ok}/${chStats[1].n}</strong><span>Chương 1</span></div>
        <div><strong>${chStats[2].ok}/${chStats[2].n}</strong><span>Chương 2</span></div>
        <div><strong>${chStats[3].ok}/${chStats[3].n}</strong><span>Chương 3</span></div>
      </div>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <button class="btn-primary" id="btnExamAgain" type="button">Thi đề mới (50 câu)</button>
        <button class="btn-outline" id="btnExamToWrong" type="button">Ôn lại các câu sai</button>
      </div>
    </div>

    <h3 style="margin:0 0 10px">Chi tiết ${wrongItems.length} câu làm sai / bỏ trống</h3>
    <div class="cram-list">
      ${wrongItems.length === 0 ? `<div class="empty-state">Xuất sắc! Bạn đúng tuyệt đối 50/50 câu!</div>` :
        wrongItems.map(({ q, picked }, i) => {
          const rightTexts = q.answer.map(a => q.options[a.charCodeAt(0) - 65]);
          const pickedTexts = picked.length ? picked.map(a => q.options[a.charCodeAt(0) - 65]) : ['(Bỏ trống)'];
          return `
            <article class="cram-card">
              <div class="cram-meta"><span class="tag">Sai #${i + 1} · Chương ${q.chapter} · ${esc(q.topicId)}</span><span class="tag tag-page">${esc(q.page || '')}</span></div>
              <p class="cram-q">${esc(q.question)}</p>
              <div class="feedback-box err" style="margin:0 0 8px"><strong>Bạn chọn:</strong> ${pickedTexts.map(esc).join(' | ')}</div>
              <div class="cram-ans">✓ Đáp án đúng: ${rightTexts.map(esc).join(' | ')}</div>
              <div class="kw-row">${(q.keywords || []).map(k => `<span class="kw-pill">🔑 ${esc(k)}</span>`).join('')}</div>
            </article>
          `;
        }).join('')
      }
    </div>
  `;

  document.getElementById('btnExamAgain').addEventListener('click', startMockExam);
  document.getElementById('btnExamToWrong').addEventListener('click', () => switchView('wrong'));
}

// ==========================================
// VIEW 5: CHEAT SHEET
// ==========================================
function renderCheatResumeBanner() {
  const banner = document.getElementById('cheatResumeBanner');
  if (!banner) return;
  const summary = getActiveSessionSummary();
  if (!summary) {
    banner.classList.add('hidden');
    banner.innerHTML = '';
    return;
  }
  banner.classList.remove('hidden');
  banner.innerHTML = `
    <div class="resume-banner-info">
      <strong>Phiên trắc nghiệm đang làm dở</strong>
      <span>${esc(summary.label)}</span>
    </div>
    <button class="btn-primary btn-sm" id="btnCheatResumeQuiz" type="button">← Quay lại câu đang làm (Câu ${summary.currentNum}/${summary.total})</button>
  `;
  document.getElementById('btnCheatResumeQuiz').addEventListener('click', () => resumeActiveSession(summary.mode));
}

function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[-–—.,:/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSummarySearchItems(kw) {
  if (!kw) {
    const chData = CHAPTER_SUMMARIES[state.summaryChapter] || CHAPTER_SUMMARIES[1];
    return chData.sections.map(sec => ({ ...sec, chapter: chData.chapter }));
  }
  const tokens = normalizeSearchText(kw).split(' ').filter(Boolean);
  const matches = [];
  for (const ch of [1, 2, 3]) {
    const chData = CHAPTER_SUMMARIES[ch];
    if (!chData) continue;
    for (const sec of chData.sections) {
      const pts = (sec.points || []).map(p => `${p.label || ''} ${p.text || ''}`).join(' ');
      const hay = normalizeSearchText(`${sec.title} ${sec.definition} ${(sec.keywords || []).join(' ')} ${pts} ${sec.methodology || ''}`);
      if (tokens.every(t => hay.includes(t))) matches.push({ ...sec, chapter: ch });
    }
  }
  return matches;
}

function updateSummaryToggleAllBtn(items) {
  const btn = document.getElementById('btnSummaryToggleAll');
  if (!btn) return;
  const allOpen = items.length > 0 && items.every(sec => state.summaryOpenIds.has(sec.id));
  btn.textContent = allOpen ? 'Thu gọn tất cả' : 'Mở tất cả';
  btn.disabled = items.length === 0;
}

function renderSummaryPane() {
  const kwEl = document.getElementById('summarySearch');
  const kw = kwEl ? kwEl.value.trim().toLowerCase() : '';
  document.querySelectorAll('[data-sum-ch]').forEach(b => {
    b.classList.toggle('active', !kw && Number(b.dataset.sumCh) === state.summaryChapter);
  });

  const items = getSummarySearchItems(kw);
  const metaEl = document.getElementById('summaryMetaInfo');
  const bodyEl = document.getElementById('summaryBody');
  if (!bodyEl) return;

  if (kw) {
    metaEl.textContent = `Tìm thấy ${items.length} mục khớp "${kwEl.value.trim()}" trên cả 3 chương`;
  } else {
    const chData = CHAPTER_SUMMARIES[state.summaryChapter];
    metaEl.textContent = `${chData.title} — ${items.length} mục trọng tâm`;
  }

  if (!items.length) {
    bodyEl.innerHTML = `<div class="empty-state">Không tìm thấy mục kiến thức nào khớp "${esc(kwEl ? kwEl.value.trim() : '')}".</div>`;
    updateSummaryToggleAllBtn([]);
    return;
  }

  bodyEl.innerHTML = items.map(sec => {
    const isOpen = state.summaryOpenIds.has(sec.id);
    return `
      <details class="sum-card" data-sum-id="${esc(sec.id)}" ${isOpen ? 'open' : ''}>
        <summary class="sum-head">
          <span class="sum-head-title">
            ${kw ? `<span class="tag">Chương ${sec.chapter}</span>` : ''}
            <span>${esc(sec.title)}</span>
          </span>
          <span class="sum-chevron" aria-hidden="true">▼</span>
        </summary>
        <div class="sum-content">
          ${(sec.keywords || []).length ? `<div class="sum-kw-row">${sec.keywords.map(k => `<span class="kw-pill">🔑 ${esc(k)}</span>`).join('')}</div>` : ''}
          ${sec.definition ? `<div class="sum-def"><strong>Khái niệm / Ý chính:</strong> ${esc(sec.definition)}</div>` : ''}
          ${(sec.points || []).length ? `
            <ul class="sum-points">
              ${sec.points.map(p => `<li>${p.label ? `<strong>${esc(p.label)}:</strong> ` : ''}${esc(p.text)}</li>`).join('')}
            </ul>
          ` : ''}
          ${sec.methodology ? `<div class="sum-method"><strong>💡 Ý nghĩa phương pháp luận:</strong> ${esc(sec.methodology)}</div>` : ''}
        </div>
      </details>
    `;
  }).join('');

  bodyEl.querySelectorAll('details.sum-card').forEach(det => {
    det.addEventListener('toggle', () => {
      const id = det.dataset.sumId;
      if (det.open) state.summaryOpenIds.add(id);
      else state.summaryOpenIds.delete(id);
      updateSummaryToggleAllBtn(items);
    });
  });

  updateSummaryToggleAllBtn(items);
}

function renderCheatSheet() {
  renderCheatResumeBanner();
  document.querySelectorAll('[data-cheat-mode]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.cheatMode === state.cheatMode);
  });
  const lookupPane = document.getElementById('cheatLookupPane');
  const summaryPane = document.getElementById('cheatSummaryPane');
  if (lookupPane) lookupPane.classList.toggle('hidden', state.cheatMode !== 'lookup');
  if (summaryPane) summaryPane.classList.toggle('hidden', state.cheatMode !== 'summary');

  if (state.cheatMode === 'summary') {
    renderSummaryPane();
    return;
  }

  document.querySelectorAll('.cheat-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === state.cheatTab));
  const kw = document.getElementById('cheatSearch').value.trim().toLowerCase();
  const body = document.getElementById('cheatBody');

  if (state.cheatTab === 'stances') {
    const rows = CHEAT_STANCES.filter(r => !kw || `${r.stance} ${r.cues} ${r.example}`.toLowerCase().includes(kw));
    body.innerHTML = `
      <div class="cheat-table-wrap">
        <table class="cheat-table">
          <thead><tr><th>Lập trường triết học</th><th>Dấu hiệu nhận diện (Từ khóa)</th><th>Ví dụ / Đại biểu</th></tr></thead>
          <tbody>
            ${rows.map(r => `<tr><td><strong>${esc(r.stance)}</strong></td><td>${esc(r.cues)}</td><td>${esc(r.example)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  } else if (state.cheatTab === 'works') {
    const rows = CHEAT_WORKS.filter(r => !kw || `${r.author} ${r.work} ${r.key}`.toLowerCase().includes(kw));
    body.innerHTML = `
      <div class="cheat-table-wrap">
        <table class="cheat-table">
          <thead><tr><th>Tác giả</th><th>Tác phẩm kinh điển</th><th>Nội dung / Câu trích cốt lõi</th></tr></thead>
          <tbody>
            ${rows.map(r => `<tr><td><strong>${esc(r.author)}</strong></td><td>${esc(r.work)}</td><td>${esc(r.key)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  } else if (state.cheatTab === 'formulas') {
    const rows = CHEAT_FORMULAS.filter(r => !kw || `${r.group} ${r.content}`.toLowerCase().includes(kw));
    body.innerHTML = `
      <div class="cheat-table-wrap">
        <table class="cheat-table">
          <thead><tr><th>Mục kiến thức cốt lõi</th><th>Tóm tắt ghi nhớ nhanh</th></tr></thead>
          <tbody>
            ${rows.map(r => `<tr><td><strong>${esc(r.group)}</strong></td><td>${esc(r.content)}</td></tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  } else if (state.cheatTab === 'corrected') {
    const corr = state.questions.filter(q => q.corrected && (!kw || `${q.question} ${q.explanation || ''}`.toLowerCase().includes(kw)));
    body.innerHTML = `
      <div class="cram-list">
        ${corr.map((q, i) => {
          const right = q.answer.map(a => `${a}. ${q.options[a.charCodeAt(0) - 65]}`).join(' | ');
          const orig = (q.originalAnswer || []).map(a => `${a}. ${q.options[a.charCodeAt(0) - 65]}`).join(' | ');
          return `
            <article class="cram-card">
              <div class="cram-meta">
                <span class="tag">#${i + 1} · Chương ${q.chapter} · ${esc(q.topicId)} · Câu gốc ${q.rawNum}</span>
                <span class="tag tag-page">${esc(q.page || '')}</span>
              </div>
              <p class="cram-q">${esc(q.question)}</p>
              <div class="feedback-box err" style="margin:0 0 8px"><strong>PDF gốc sai:</strong> ${esc(orig)}</div>
              <div class="cram-ans">✓ Đáp án chuẩn giáo trình: ${esc(right)}</div>
              ${q.explanation ? `<div class="corr-note">${esc(explainText(q))}</div>` : ''}
            </article>
          `;
        }).join('')}
      </div>`;
  }
}

// ==========================================
// LEADERBOARD (Top 10) — leaderboard/{uid}, getDocs limit(10), cache 30 phút
// ==========================================
const LB_CACHE_KEY = 'triethoc_lb_cache_v1';
const LB_SELF_KEY = 'triethoc_lb_self_v1';
const LB_REFRESH_KEY = 'triethoc_lb_refresh_v1';
const LB_TTL_MS = 30 * 60 * 1000;
const LB_COOLDOWN_MS = 3 * 60 * 1000;
const LB_MIN_CORRECT = 40;
const LB_MIN_RANKED = 3;
let lbLoading = false;

function lbReadJson(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { return null; }
}

async function submitLeaderboardScore(correct, total, score) {
  if (!state.user || total !== 50 || correct < LB_MIN_CORRECT) return;
  try {
    const ref = doc(db, 'leaderboard', state.user.uid);
    const old = await getDoc(ref);
    const prev = old.exists() ? old.data() : {};
    const prevScores = Array.isArray(prev.recentScores) ? prev.recentScores : [];
    const recentScores = [Number(score.toFixed(1)), ...prevScores].slice(0, 10);
    const examCount = (Number(prev.examCount) || 0) + 1;
    const avgRecent = Number((recentScores.reduce((a, b) => a + b, 0) / recentScores.length).toFixed(2));
    const mssv = state.userProfile?.mssv || '';
    const data = {
      displayName: String(state.userProfile?.displayName || state.user.displayName || 'Ẩn danh').slice(0, 40),
      mssvTail: mssv ? mssv.slice(-3) : '',
      examCount,
      recentScores,
      avgRecent,
      updatedAt: serverTimestamp(),
    };
    if (recentScores.length >= LB_MIN_RANKED) data.avgRank = avgRecent;
    await setDoc(ref, data);
    localStorage.setItem(LB_SELF_KEY, JSON.stringify({ uid: state.user.uid, examCount, recentScores, avgRecent }));
    localStorage.removeItem(LB_CACHE_KEY);
  } catch (_) {}
}

function lbPublicName(r) {
  return `${esc(r.displayName || 'Ẩn danh')}${r.mssvTail ? ` <span class="muted">· ***${esc(r.mssvTail)}</span>` : ''}`;
}

function lbRenderTable(rows, valueFn) {
  if (!rows.length) return '<p class="muted lb-empty">Chưa có dữ liệu.</p>';
  const medals = ['🥇', '🥈', '🥉'];
  return `<ol class="lb-list">${rows.map((r, i) => `
    <li class="${r.uid === state.user?.uid ? 'lb-me' : ''}">
      <span class="lb-rank">${medals[i] || i + 1}</span>
      <span class="lb-name">${lbPublicName(r)}</span>
      <strong class="lb-val">${valueFn(r)}</strong>
    </li>`).join('')}</ol>`;
}

function lbRenderAll(c) {
  const uid = state.user?.uid;
  const self = (c.a.concat(c.b).find(r => r.uid === uid)) || lbReadJson(LB_SELF_KEY);
  const mine = self && (!self.uid || self.uid === uid) ? self : null;
  let msg;
  if (!mine || !mine.examCount) {
    msg = `Bạn chưa có lượt thi hợp lệ (cần ≥ ${LB_MIN_CORRECT}/50 câu đúng).`;
  } else {
    const ia = c.a.findIndex(r => r.uid === uid);
    const ib = c.b.findIndex(r => r.uid === uid);
    const rankedOk = (mine.recentScores || []).length >= LB_MIN_RANKED;
    const parts = [`🔥 ${mine.examCount} lượt thi: ${ia >= 0 ? `hạng #${ia + 1}` : 'ngoài Top 10'}`];
    parts.push(rankedOk
      ? `🏆 ĐTB ${Number(mine.avgRecent).toFixed(2)}: ${ib >= 0 ? `hạng #${ib + 1}` : 'ngoài Top 10'}`
      : `🏆 cần thêm ${LB_MIN_RANKED - (mine.recentScores || []).length} lượt hợp lệ để xếp hạng ĐTB`);
    msg = parts.join(' · ');
  }
  document.getElementById('lbSelf').innerHTML = `<strong>Vị trí của bạn</strong><span>${msg}</span>`;
  document.getElementById('lbExamCount').innerHTML = lbRenderTable(c.a, r => `${r.examCount} lượt`);
  document.getElementById('lbAvg').innerHTML = lbRenderTable(c.b, r => `${Number(r.avgRecent).toFixed(2)}`);
  const upd = new Date(c.t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  document.getElementById('lbUpdated').textContent = `Cập nhật lúc ${upd}`;
}

async function loadLeaderboard(force) {
  if (lbLoading) return;
  const cache = lbReadJson(LB_CACHE_KEY);
  const fresh = cache && Date.now() - cache.t < LB_TTL_MS;
  if (fresh && !force) { lbRenderAll(cache); return; }
  if (force) {
    const wait = Number(localStorage.getItem(LB_REFRESH_KEY) || 0) + LB_COOLDOWN_MS - Date.now();
    if (wait > 0) {
      showToast(`Vui lòng đợi ${Math.ceil(wait / 1000)}s để làm mới.`);
      if (cache) lbRenderAll(cache);
      return;
    }
  }
  lbLoading = true;
  const btn = document.getElementById('btnLbRefresh');
  btn.disabled = true;
  try {
    const col = collection(db, 'leaderboard');
    const [sa, sb] = await Promise.all([
      getDocs(query(col, orderBy('examCount', 'desc'), limit(10))),
      getDocs(query(col, orderBy('avgRank', 'desc'), limit(10))),
    ]);
    const map = s => s.docs.map(d => ({ uid: d.id, ...d.data(), updatedAt: undefined }));
    const c = { t: Date.now(), a: map(sa), b: map(sb) };
    localStorage.setItem(LB_CACHE_KEY, JSON.stringify(c));
    localStorage.setItem(LB_REFRESH_KEY, String(Date.now()));
    lbRenderAll(c);
  } catch (_) {
    showToast('Không tải được bảng xếp hạng.');
    if (cache) lbRenderAll(cache);
  } finally {
    lbLoading = false;
    btn.disabled = false;
  }
}

function renderLeaderboardView() {
  loadLeaderboard(false);
}
// ==========================================
// INIT & EVENT BINDING
// ==========================================
function bindEvents() {
  document.getElementById('btnLbRefresh').addEventListener('click', () => loadLeaderboard(true));
  document.getElementById('btnHomeLogo').addEventListener('click', () => switchView('home'));
  document.querySelectorAll('.nav-btn, .mnav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  document.querySelectorAll('[data-goto]').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.goto));
  });
  document.getElementById('btnBackHome').addEventListener('click', () => switchView('home'));

  document.getElementById('btnResetProgress').addEventListener('click', () => {
    if (confirm('Xóa toàn bộ tiến độ đúng/sai và danh sách đã thuộc?')) {
      state.progress = { correctIds: new Set(), wrongIds: new Set(), memorizedIds: new Set(), examHistory: [] };
      resetAllActiveSessions();
      saveProgress();
      renderHome();
    }
  });

  document.querySelectorAll('.mode-tab').forEach(t => {
    t.addEventListener('click', () => {
      state.mode = t.dataset.mode;
      state.quiz.isWrongOnly = false;
      renderChapterView();
    });
  });

  document.querySelectorAll('.scope-btn').forEach(b => {
    b.addEventListener('click', () => {
      state.scope = b.dataset.scope;
      state.quiz.isWrongOnly = false;
      state.fcIndex = 0;
      renderChapterView();
    });
  });

  document.getElementById('btnChapterWrong').addEventListener('click', () => {
    const errQs = chapterQuestions(state.chapter).filter(q => state.progress.wrongIds.has(q.id));
    if (!errQs.length) return;
    state.mode = 'quiz';
    document.querySelectorAll('.mode-tab').forEach(t => t.classList.toggle('active', t.dataset.mode === 'quiz'));
    document.getElementById('cramArea').classList.add('hidden');
    document.getElementById('quizArea').classList.remove('hidden');
    startChapterQuiz(errQs, state.chapter === 'focus' ? 'Câu sai Bộ 100 câu tủ' : `Câu sai Chương ${state.chapter}`);
  });

  document.getElementById('btnChapterReset').addEventListener('click', openResetModal);
  document.getElementById('btnResetCancel').addEventListener('click', closeResetModal);
  document.getElementById('resetModal').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeResetModal();
  });
  document.getElementById('btnResetConfirm').addEventListener('click', () => {
    const resetAll = document.getElementById('resetAllChaptersCheck').checked;
    closeResetModal();
    resetProgressForScope(resetAll);
  });

  document.querySelectorAll('[data-tier]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.tierFilter = btn.dataset.tier;
      state.selectedStage = 1;
      state.fcIndex = 0;
      state.quiz.isWrongOnly = false;
      if (state.view === 'home') renderHome();
      else if (state.view === 'chapter') renderChapterView();
    });
  });

  document.querySelectorAll('[data-exam-src]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.examSource = btn.dataset.examSrc;
      document.querySelectorAll('#examSourceToggle .tier-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.examSrc === state.examSource);
      });
    });
  });

  document.getElementById('cramSearch').addEventListener('input', () => { state.fcIndex = 0; renderCramArea(); });
  document.getElementById('cramOnlyCorrected').addEventListener('change', () => { state.fcIndex = 0; renderCramArea(); });
  document.getElementById('cramHideMemorized').addEventListener('change', () => { state.fcIndex = 0; renderCramArea(); });
  document.getElementById('btnToggleFlashcard').addEventListener('click', () => {
    state.flashcardMode = !state.flashcardMode;
    state.fcIndex = 0;
    state.fcRevealed = false;
    renderCramArea();
  });

  document.getElementById('optShuffleQ').addEventListener('change', () => startChapterQuiz());
  document.getElementById('optShuffleOpts').addEventListener('change', () => {
    if (state.quiz.meta) {
      state.quiz.meta.shuffleOpts = document.getElementById('optShuffleOpts').checked;
      saveActiveSessionSnapshot();
    }
    renderQuizCard(document.getElementById('quizContainer'), null, state.quiz);
  });
  document.getElementById('btnRestartQuiz').addEventListener('click', () => startChapterQuiz());

  document.getElementById('btnWrongModeToggle').addEventListener('click', () => {
    state.wrongAsCram = !state.wrongAsCram;
    renderWrongView();
  });
  document.getElementById('btnClearWrong').addEventListener('click', () => {
    if (confirm('Xóa toàn bộ danh sách câu sai?')) {
      state.progress.wrongIds.clear();
      state.wrongQuiz = createEmptyQuizState();
      if (state.activeSessionMode === 'wrong') {
        state.activeSessionMode = null;
        clearActiveSessionStorage();
      }
      saveProgress();
      renderWrongView();
    }
  });

  document.getElementById('btnStartExam').addEventListener('click', startMockExam);
  document.getElementById('btnSubmitExam').addEventListener('click', () => {
    if (confirm('Bạn chắc chắn muốn nộp bài thi thử ngay bây giờ?')) finishMockExam();
  });

  document.querySelectorAll('[data-cheat-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.cheatMode = btn.dataset.cheatMode;
      renderCheatSheet();
    });
  });
  document.querySelectorAll('[data-sum-ch]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.summaryChapter = Number(btn.dataset.sumCh);
      const sInput = document.getElementById('summarySearch');
      if (sInput) sInput.value = '';
      renderSummaryPane();
    });
  });
  const sumSearchEl = document.getElementById('summarySearch');
  if (sumSearchEl) {
    sumSearchEl.addEventListener('input', () => {
      const kw = sumSearchEl.value.trim().toLowerCase();
      if (kw) {
        for (const sec of getSummarySearchItems(kw)) state.summaryOpenIds.add(sec.id);
      }
      renderSummaryPane();
    });
  }
  const btnToggleAll = document.getElementById('btnSummaryToggleAll');
  if (btnToggleAll) {
    btnToggleAll.addEventListener('click', () => {
      const kw = sumSearchEl ? sumSearchEl.value.trim().toLowerCase() : '';
      const items = getSummarySearchItems(kw);
      const allOpen = items.length > 0 && items.every(sec => state.summaryOpenIds.has(sec.id));
      for (const sec of items) {
        if (allOpen) state.summaryOpenIds.delete(sec.id);
        else state.summaryOpenIds.add(sec.id);
      }
      renderSummaryPane();
    });
  }
  document.querySelectorAll('.cheat-tab').forEach(t => {
    t.addEventListener('click', () => { state.cheatTab = t.dataset.tab; renderCheatSheet(); });
  });
  document.getElementById('cheatSearch').addEventListener('input', renderCheatSheet);

  // Auth & Admin events
  document.getElementById('btnThemeToggle').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    applyTheme(next);
  });
  document.getElementById('btnGoogleLogin').addEventListener('click', handleGoogleLogin);
  document.getElementById('btnTrialLogin').addEventListener('click', handleGoogleLogin);
  document.getElementById('btnTrialEndLogin').addEventListener('click', handleGoogleLogin);
  document.getElementById('btnStartTrial').addEventListener('click', startTrial);
  document.getElementById('btnTrialReview').addEventListener('click', () => {
    document.getElementById('trialEndModal').classList.add('hidden');
    switchView('cheatsheet');
  });
  document.getElementById('btnLogout').addEventListener('click', handleLogout);
  document.getElementById('btnPendingLogout').addEventListener('click', handleLogout);
  document.getElementById('btnRejectedLogout').addEventListener('click', handleLogout);

  document.getElementById('btnToggleAdminSound').addEventListener('click', () => {
    state.adminSoundEnabled = !state.adminSoundEnabled;
    localStorage.setItem(ADMIN_SOUND_KEY, state.adminSoundEnabled ? 'on' : 'off');
    updateAdminSoundButton();
    if (state.adminSoundEnabled) playAdminChime();
  });
  document.getElementById('btnPendingGoAdmin').addEventListener('click', () => {
    state.adminFilter = 'pending';
    document.querySelectorAll('[data-admin-filter]').forEach(b => {
      b.classList.toggle('active', b.dataset.adminFilter === 'pending');
    });
    switchView('admin');
    const listEl = document.getElementById('adminFilterTabs');
    if (listEl) listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.getElementById('btnPendingDismiss').addEventListener('click', () => {
    state.pendingBannerDismissed = true;
    const banner = document.getElementById('pendingBanner');
    if (banner) banner.classList.add('hidden');
  });
  document.getElementById('btnEnableNotif').addEventListener('click', requestBrowserNotification);
  document.getElementById('btnPickDatasets').addEventListener('click', () => {
    document.getElementById('adminDatasetFiles').click();
  });
  document.getElementById('adminDatasetFiles').addEventListener('change', handleDatasetUpload);
  document.addEventListener('visibilitychange', syncAdminListenerVisibility);
  document.getElementById('adminSearch').addEventListener('input', e => {
    state.adminSearch = e.target.value;
    renderAdminUserList();
  });
  document.querySelectorAll('[data-admin-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.adminFilter = btn.dataset.adminFilter;
      document.querySelectorAll('[data-admin-filter]').forEach(b => {
        b.classList.toggle('active', b.dataset.adminFilter === state.adminFilter);
      });
      renderAdminUserList();
    });
  });
}

// ==========================================
// AUTH, PRESENCE & FIRESTORE DATASETS
// ==========================================
function isAllowedEmail(email) {
  const e = (email || '').toLowerCase();
  return e === ADMIN_EMAIL || e.endsWith(STUDENT_DOMAIN);
}

function extractMssv(email) {
  const e = (email || '').toLowerCase();
  if (!e.endsWith(STUDENT_DOMAIN)) return '';
  return e.slice(0, -STUDENT_DOMAIN.length);
}

function showAuthError(msg) {
  const box = document.getElementById('authErrorBox');
  if (!msg) {
    box.classList.add('hidden');
    box.textContent = '';
    return;
  }
  box.textContent = msg;
  box.classList.remove('hidden');
}

function showToast(msg) {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  if ([...stack.children].some(el => el.textContent === msg)) return;
  while (stack.children.length >= 2) stack.firstElementChild.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

async function handleGoogleLogin() {
  showAuthError('');
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    if (err?.code !== 'auth/popup-closed-by-user') {
      showAuthError(`Đăng nhập thất bại: ${err.message}`);
      if (state.trial) showToast(`Đăng nhập thất bại: ${err.message}`);
    }
  }
}

async function handleLogout() {
  resetAllActiveSessions();
  cleanupRealtime();
  await signOut(auth);
}

function cleanupRealtime() {
  if (state.userUnsub) { state.userUnsub(); state.userUnsub = null; }
  stopAdminListener();
  if (state.heartbeatId) { clearInterval(state.heartbeatId); state.heartbeatId = null; }
  if (state.presenceTimerId) { clearTimeout(state.presenceTimerId); state.presenceTimerId = null; }
  state.lastPresenceAt = 0;
  state.adminHasLoadedOnce = false;
  state.notifiedPendingUids.clear();
  state.pendingBannerDismissed = false;
  state.lastPendingCount = 0;
  updatePendingAlertUI([], false);
}

function describeCurrentActivity() {
  if (state.view === 'home') return 'Trang chủ';
  if (state.view === 'chapter') {
    const chTitle = CHAPTER_META[state.chapter]?.title || `Chương ${state.chapter}`;
    return `${chTitle} · ${state.mode === 'cram' ? 'Học vẹt' : 'Trắc nghiệm'}`;
  }
  if (state.view === 'wrong') return 'Làm lại câu sai';
  if (state.view === 'exam') return state.exam.active ? 'Đang thi thử 50 câu' : 'Thi thử 50 câu';
  if (state.view === 'cheatsheet') return 'Bảng tra nhanh';
  if (state.view === 'admin') return 'Bảng quản trị';
  return 'Đang học';
}

async function touchPresence() {
  if (document.visibilityState !== 'visible') return;
  if (!state.user || !state.userProfile) return;
  if (state.userProfile.status !== 'approved' && !state.isAdmin) return;
  const now = Date.now();
  const elapsed = now - state.lastPresenceAt;
  if (elapsed < PRESENCE_THROTTLE_MS) {
    if (!state.presenceTimerId) {
      state.presenceTimerId = setTimeout(() => {
        state.presenceTimerId = null;
        touchPresence();
      }, PRESENCE_THROTTLE_MS - elapsed);
    }
    return;
  }
  if (state.presenceTimerId) {
    clearTimeout(state.presenceTimerId);
    state.presenceTimerId = null;
  }
  state.lastPresenceAt = now;
  try {
    await updateDoc(doc(db, 'users', state.user.uid), {
      lastActiveAt: serverTimestamp(),
      currentView: describeCurrentActivity(),
    });
  } catch (_) {}
}

function startHeartbeat() {
  if (state.heartbeatId) return;
  state.heartbeatId = setInterval(() => {
    if (document.visibilityState === 'visible') touchPresence();
  }, HEARTBEAT_INTERVAL_MS);
}

async function ensureUserDoc(user) {
  const email = (user.email || '').toLowerCase();
  const isAdmin = email === ADMIN_EMAIL;
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    await setDoc(ref, {
      uid: user.uid,
      email,
      displayName: user.displayName || email.split('@')[0],
      photoURL: user.photoURL || '',
      mssv: extractMssv(email),
      role: isAdmin ? 'admin' : 'student',
      status: isAdmin ? 'approved' : 'pending',
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
      currentView: 'Vừa đăng nhập',
    });
  } else {
    await updateDoc(ref, {
      displayName: user.displayName || snap.data().displayName || email.split('@')[0],
      photoURL: user.photoURL || snap.data().photoURL || '',
      lastLoginAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    });
  }
}

function readDatasetsCache(expectedVersion) {
  if (expectedVersion == null || expectedVersion === '') return null;
  try {
    const raw = localStorage.getItem(DATASETS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed
      && parsed.version === expectedVersion
      && Array.isArray(parsed.questions)
      && parsed.questions.length > 0
      && Array.isArray(parsed.focus100)
      && parsed.focus100.length > 0
    ) {
      return { questions: parsed.questions, focus100: parsed.focus100 };
    }
  } catch (_) {}
  return null;
}

function writeDatasetsCache(version, questions, focus100) {
  if (version == null || version === '') return;
  try {
    localStorage.setItem(DATASETS_CACHE_KEY, JSON.stringify({ version, questions, focus100 }));
  } catch (_) {}
}

async function loadDatasetsFromFirestore(force = false) {
  if (state.datasetsLoading || (!force && (state.datasetsLoaded || state.datasetsChecked))) return;
  state.datasetsLoading = true;
  state.datasetsChecked = true;
  try {
    let metaVersion = null;
    try {
      const metaSnap = await getDoc(doc(db, 'datasets', 'meta'));
      if (metaSnap.exists()) {
        const v = metaSnap.data()?.version;
        if (v !== undefined && v !== null && v !== '') metaVersion = v;
      }
    } catch (_) {}

    const cached = !force ? readDatasetsCache(metaVersion) : null;
    let data = cached?.questions || null;
    let focusData = cached?.focus100 || null;

    if (!data || !focusData) {
      const [s1, s2, s3, sf] = await Promise.all([
        getDoc(doc(db, 'datasets', 'questions_1')),
        getDoc(doc(db, 'datasets', 'questions_2')),
        getDoc(doc(db, 'datasets', 'questions_3')),
        getDoc(doc(db, 'datasets', 'focus_100')),
      ]);

      if (!s1.exists() || !s2.exists() || !s3.exists() || !sf.exists()) {
        state.datasetsLoaded = false;
        if (state.isAdmin) {
          document.getElementById('loadingBox').classList.add('hidden');
          document.getElementById('headerSubtitle').textContent = 'Chưa có đề trên Firestore';
          switchView('admin');
          showToast('Chưa có dữ liệu đề trên Firestore. Hãy upload 2 file JSON.');
        } else {
          document.getElementById('loadingBox').classList.remove('hidden');
          document.getElementById('loadingBox').innerHTML = `
            <div class="empty-state">
              <h3>Chưa có dữ liệu đề trên hệ thống</h3>
              <p>Admin chưa đồng bộ bộ câu hỏi lên Firestore. Vui lòng quay lại sau.</p>
            </div>
          `;
        }
        return;
      }

      data = [...(s1.data().items || []), ...(s2.data().items || []), ...(s3.data().items || [])];
      focusData = sf.data().items || [];
      if (metaVersion !== null) writeDatasetsCache(metaVersion, data, focusData);
    }

    applyDatasets(data, focusData);
  } catch (err) {
    document.getElementById('loadingBox').classList.remove('hidden');
    document.getElementById('loadingBox').innerHTML = `
      <div class="empty-state">
        <h3>Không tải được dữ liệu từ Firestore</h3>
        <p>Lỗi: ${esc(err.message)}</p>
      </div>
    `;
  } finally {
    state.datasetsLoading = false;
  }
}

function applyDatasets(data, focusData) {
  state.questions = data;
  state.focus100 = focusData;
  state.byId.clear();
  for (const q of data) state.byId.set(q.id, q);
  for (const q of focusData) state.byId.set(q.id, q);

  const coreCount = data.filter(q => q.tier === 'core').length;
  const homeCoreBtn = document.querySelector('#homeTierToggle [data-tier="core"]');
  const homeAllBtn = document.querySelector('#homeTierToggle [data-tier="all"]');
  if (homeCoreBtn) homeCoreBtn.textContent = `Cốt lõi (${coreCount})`;
  if (homeAllBtn) homeAllBtn.textContent = `Tất cả (${data.length})`;
  const examCoreBtn = document.querySelector('#examSourceToggle [data-exam-src="core_focus"]');
  if (examCoreBtn) examCoreBtn.textContent = `Cốt lõi + Tủ (${coreCount + focusData.length} câu)`;

  document.getElementById('headerSubtitle').textContent = `${focusData.length} câu tủ · ${coreCount} cốt lõi / ${data.length} kho`;
  document.getElementById('loadingBox').classList.add('hidden');
  state.datasetsLoaded = true;
  restoreActiveSessionFromStorage();
  updateWrongBadges();
  switchView(state.view === 'admin' && state.isAdmin ? 'admin' : 'home');
}

// ==========================================
// FREE TRIAL: guests, 5 minutes, localStorage only (no Firestore)
// ==========================================
// shortcut: wall-clock from localStorage, clearing storage restarts the trial; upgrade = server-side check.
function trialSecondsLeft() {
  const start = Number(localStorage.getItem(TRIAL_KEY)) || 0;
  return Math.max(0, TRIAL_SECONDS - Math.floor((Date.now() - start) / 1000));
}

function isTrialExpired() {
  return state.trial && trialSecondsLeft() <= 0;
}

function showTrialEnd() {
  document.getElementById('trialEndModal').classList.remove('hidden');
}

function renderTrialTimer() {
  const s = trialSecondsLeft();
  document.getElementById('trialTimer').textContent =
    `⏱ ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  if (s > 0) return;
  clearInterval(state.trialTimerId);
  state.trialTimerId = null;
  showTrialEnd();
}

async function startTrial() {
  if (state.trial) return;
  state.trial = true;
  if (!localStorage.getItem(TRIAL_KEY)) localStorage.setItem(TRIAL_KEY, String(Date.now()));
  document.body.classList.add('is-trial');
  document.getElementById('trialBar').classList.remove('hidden');
  document.getElementById('topNav').classList.remove('hidden');
  document.getElementById('mobileNav').classList.remove('hidden');
  try {
    const res = await fetch('./trial.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { questions, focus100 } = await res.json();
    if (!state.trial) return; // user logged in while loading
    applyDatasets(questions, focus100);
    document.getElementById('headerSubtitle').textContent = 'Học thử 5 phút';
  } catch (err) {
    if (!state.trial) return;
    const box = document.getElementById('loadingBox');
    box.classList.remove('hidden');
    box.innerHTML = `<div class="empty-state"><h3>Không tải được bộ đề học thử</h3><p>Lỗi: ${esc(err.message)}</p></div>`;
    return;
  }
  clearInterval(state.trialTimerId);
  state.trialTimerId = setInterval(renderTrialTimer, 1000);
  renderTrialTimer();
}

function stopTrial() {
  if (!state.trial) return;
  state.trial = false;
  clearInterval(state.trialTimerId);
  state.trialTimerId = null;
  document.body.classList.remove('is-trial');
  document.getElementById('trialBar').classList.add('hidden');
  document.getElementById('trialEndModal').classList.add('hidden');
  resetAllActiveSessions();
  state.datasetsLoaded = false;
  state.datasetsChecked = false;
}

// ==========================================
// ADMIN PANEL & REALTIME NOTIFICATIONS
// ==========================================
function updateNotifButton() {
  const btn = document.getElementById('btnEnableNotif');
  if (!btn) return;
  if (!('Notification' in window)) {
    btn.textContent = 'Trình duyệt không hỗ trợ thông báo';
    btn.disabled = true;
    return;
  }
  if (Notification.permission === 'granted') {
    btn.textContent = '🔔 Đã bật thông báo';
  } else if (Notification.permission === 'denied') {
    btn.textContent = '🔕 Đã chặn thông báo';
  } else {
    btn.textContent = '🔔 Bật thông báo';
  }
}

async function requestBrowserNotification() {
  if (!('Notification' in window)) return;
  const perm = await Notification.requestPermission();
  updateNotifButton();
  if (perm === 'granted') showToast('Đã bật thông báo trình duyệt khi có sinh viên mới xin duyệt.');
}

async function notifyAdminViaEmailJS(student) {
  if (!EMAILJS_CONFIG.serviceId || !EMAILJS_CONFIG.templateId || !EMAILJS_CONFIG.publicKey) return;
  try {
    await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service_id: EMAILJS_CONFIG.serviceId,
        template_id: EMAILJS_CONFIG.templateId,
        user_id: EMAILJS_CONFIG.publicKey,
        template_params: {
          to_email: EMAILJS_CONFIG.adminEmail,
          student_name: student.displayName || '',
          student_email: student.email || '',
          student_mssv: student.mssv || '',
        },
      }),
    });
  } catch (_) {}
}

function updateAdminSoundButton() {
  const btn = document.getElementById('btnToggleAdminSound');
  if (!btn) return;
  btn.textContent = state.adminSoundEnabled ? '🔊 Tiếng chuông: Bật' : '🔇 Tiếng chuông: Tắt';
}

function playAdminChime() {
  if (!state.adminSoundEnabled) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1318.5, now + 0.11);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
    osc.onended = () => ctx.close().catch(() => {});
  } catch (_) {}
}

function updatePendingAlertUI(pendingUsers, hasNewPending, latestNewPending = null) {
  const pendingCount = state.isAdmin ? pendingUsers.length : 0;
  const navBadge = document.getElementById('navPendingCount');
  const mBadge = document.getElementById('mPendingCount');
  if (navBadge) {
    navBadge.textContent = pendingCount;
    navBadge.classList.toggle('hidden', pendingCount === 0);
    navBadge.classList.toggle('pending-badge-pulse', pendingCount > 0);
  }
  if (mBadge) mBadge.textContent = pendingCount;

  document.title = pendingCount > 0
    ? `(${pendingCount}) Có người xin duyệt! · Triết Học HCMUTE`
    : BASE_TITLE;

  if (hasNewPending) {
    state.pendingBannerDismissed = false;
    playAdminChime();
  }

  const banner = document.getElementById('pendingBanner');
  if (!banner) return;
  if (pendingCount > 0 && !state.pendingBannerDismissed) {
    const sorted = pendingUsers.slice().sort((a, b) => toMillis(b.createdAt || b.lastLoginAt) - toMillis(a.createdAt || a.lastLoginAt));
    const latest = latestNewPending || sorted[0];
    document.getElementById('pendingBannerTitle').textContent = `Có ${pendingCount} sinh viên mới đang chờ duyệt!`;
    document.getElementById('pendingBannerDetail').textContent =
      `Mới nhất: ${latest.displayName || latest.email} (${latest.email})`;
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

function stopAdminListener() {
  if (state.adminUnsub) { state.adminUnsub(); state.adminUnsub = null; }
  if (state.adminRenderTimerId) { clearTimeout(state.adminRenderTimerId); state.adminRenderTimerId = null; }
}

function syncAdminListenerVisibility() {
  if (!state.isAdmin || !state.user || !state.userProfile) return;
  if (document.visibilityState === 'visible') startAdminListener();
  else stopAdminListener();
}

function scheduleAdminRender() {
  if (state.adminRenderTimerId) clearTimeout(state.adminRenderTimerId);
  state.adminRenderTimerId = setTimeout(() => {
    state.adminRenderTimerId = null;
    if (state.view === 'admin') renderAdminView();
  }, ADMIN_RENDER_DEBOUNCE_MS);
}

function startAdminListener() {
  if (state.adminUnsub || document.visibilityState !== 'visible') return;
  state.adminInitialSnap = true;
  state.adminUnsub = onSnapshot(collection(db, 'users'), snap => {
    const users = [];
    snap.forEach(d => users.push(d.data()));
    state.adminUsers = users;
    let hasNewPending = false;
    let latestNewPending = null;
    const wasInitialSnap = state.adminInitialSnap;

    if (!state.adminHasLoadedOnce) {
      users.filter(u => u.status === 'pending').forEach(u => state.notifiedPendingUids.add(u.uid));
      state.adminHasLoadedOnce = true;
      state.adminInitialSnap = false;
    } else {
      for (const change of snap.docChanges()) {
        if (change.type === 'added' || change.type === 'modified') {
          const u = change.doc.data();
          if (u.status === 'pending' && !state.notifiedPendingUids.has(u.uid)) {
            state.notifiedPendingUids.add(u.uid);
            hasNewPending = true;
            latestNewPending = u;
            const label = `${u.displayName || u.email} (${u.email})`;
            showToast(`Sinh viên mới xin duyệt: ${label}`);
            if ('Notification' in window && Notification.permission === 'granted') {
              new Notification('Yêu cầu duyệt tài khoản HCMUTE', { body: label });
            }
            notifyAdminViaEmailJS(u);
          }
        }
      }
      state.adminInitialSnap = false;
    }

    const pendingUsers = users.filter(u => u.status === 'pending');
    if (pendingUsers.length > state.lastPendingCount && state.lastPendingCount > 0) {
      hasNewPending = true;
    }
    state.lastPendingCount = pendingUsers.length;
    updatePendingAlertUI(pendingUsers, hasNewPending, latestNewPending);

    if (state.view === 'admin') {
      if (wasInitialSnap) renderAdminView();
      else scheduleAdminRender();
    }
  }, err => {
    showToast(`Lỗi tải danh sách người dùng: ${err.message}`);
  });
}

function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

function isUserOnline(u) {
  const ms = toMillis(u.lastActiveAt);
  return ms > 0 && (Date.now() - ms) <= ONLINE_WINDOW_MS;
}

function formatTimeVi(ts) {
  const ms = toMillis(ts);
  if (!ms) return 'Chưa rõ';
  return new Date(ms).toLocaleString('vi-VN', {
    hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit',
  });
}

function renderAdminView() {
  if (state.adminRenderTimerId) {
    clearTimeout(state.adminRenderTimerId);
    state.adminRenderTimerId = null;
  }
  updateNotifButton();
  updateAdminSoundButton();
  const users = state.adminUsers;
  const onlineCount = users.filter(isUserOnline).length;
  const pendingCount = users.filter(u => u.status === 'pending').length;
  const approvedCount = users.filter(u => u.status === 'approved').length;
  const rejectedCount = users.filter(u => u.status === 'rejected').length;

  document.getElementById('adminStats').innerHTML = `
    <div class="admin-stat"><strong>${users.length}</strong><span>Tổng tài khoản</span></div>
    <div class="admin-stat"><strong>${onlineCount}</strong><span>Đang học (&lt;7p)</span></div>
    <div class="admin-stat"><strong>${pendingCount}</strong><span>Chờ duyệt</span></div>
    <div class="admin-stat"><strong>${approvedCount}</strong><span>Đã duyệt</span></div>
    <div class="admin-stat"><strong>${rejectedCount}</strong><span>Đã khóa</span></div>
  `;

  if (state.datasetsLoaded) {
    document.getElementById('adminSyncStatus').textContent =
      `Đang có ${state.questions.length} câu kho chính + ${state.focus100.length} câu tủ trên Firestore.`;
  }
  renderAdminUserList();
}

function renderAdminUserList() {
  const q = state.adminSearch.trim().toLowerCase();
  const rank = { pending: 0, approved: 1, rejected: 2 };

  const filtered = state.adminUsers
    .filter(u => {
      if (state.adminFilter === 'online' && !isUserOnline(u)) return false;
      if (['pending', 'approved', 'rejected'].includes(state.adminFilter) && u.status !== state.adminFilter) return false;
      if (!q) return true;
      return (u.displayName || '').toLowerCase().includes(q)
        || (u.mssv || '').toLowerCase().includes(q)
        || (u.email || '').toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const ra = rank[a.status] ?? 9;
      const rb = rank[b.status] ?? 9;
      if (ra !== rb) return ra - rb;
      return toMillis(b.lastActiveAt) - toMillis(a.lastActiveAt);
    });

  const container = document.getElementById('adminUserList');
  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state"><p>Không có tài khoản nào khớp bộ lọc.</p></div>`;
    return;
  }

  container.innerHTML = filtered.map(u => {
    const online = isUserOnline(u);
    const statusLabel = u.status === 'pending' ? 'Chờ duyệt' : u.status === 'approved' ? 'Đã duyệt' : 'Đã khóa';
    const isSelfAdmin = (u.email || '').toLowerCase() === ADMIN_EMAIL;

    return `
      <div class="admin-user-card">
        <div class="admin-user-main">
          <div class="admin-user-title">
            <strong>${esc(u.displayName || 'Sinh viên')}</strong>
            ${u.mssv ? `<code>${esc(u.mssv)}</code>` : ''}
            <span class="status-pill status-${esc(u.status)}">${statusLabel}</span>
            ${online ? '<span class="status-pill status-online">● Đang học</span>' : ''}
          </div>
          <div class="admin-user-meta">
            <span>${esc(u.email)}</span>
            <span>Mục: <strong>${esc(u.currentView || 'Chưa rõ')}</strong></span>
            <span>Hoạt động: ${formatTimeVi(u.lastActiveAt || u.lastLoginAt)}</span>
          </div>
        </div>
        <div class="admin-user-actions">
          ${isSelfAdmin ? '<span class="muted">Admin</span>' : `
            ${u.status !== 'approved' ? `<button class="btn-primary btn-sm" data-set-status="approved" data-uid="${esc(u.uid)}" type="button">Duyệt</button>` : ''}
            ${u.status !== 'rejected' ? `<button class="btn-danger-outline btn-sm" data-set-status="rejected" data-uid="${esc(u.uid)}" type="button">${u.status === 'pending' ? 'Từ chối' : 'Khóa'}</button>` : ''}
          `}
        </div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('[data-set-status]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid = btn.dataset.uid;
      const status = btn.dataset.setStatus;
      btn.disabled = true;
      try {
        await updateDoc(doc(db, 'users', uid), { status });
        showToast(status === 'approved' ? 'Đã duyệt tài khoản.' : 'Đã khóa tài khoản.');
      } catch (err) {
        showToast(`Lỗi cập nhật: ${err.message}`);
        btn.disabled = false;
      }
    });
  });
}

async function handleDatasetUpload(e) {
  const files = [...(e.target.files || [])];
  e.target.value = '';
  if (!files.length) return;

  const statusEl = document.getElementById('adminSyncStatus');
  statusEl.textContent = 'Đang đọc và kiểm tra file JSON...';

  try {
    let mainQuestions = null;
    let focusQuestions = null;

    for (const file of files) {
      const parsed = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) continue;
      if (file.name.includes('focus') || parsed.length <= 150) {
        focusQuestions = parsed;
      } else {
        mainQuestions = parsed;
      }
    }

    if (!mainQuestions || !focusQuestions) {
      statusEl.textContent = 'Cần chọn đủ cả 2 file: questions.json và focus_100.json.';
      return;
    }

    statusEl.textContent = 'Đang tải bộ đề lên Firestore...';
    const version = Date.now();
    await Promise.all([
      setDoc(doc(db, 'datasets', 'questions_1'), { items: mainQuestions.filter(q => q.chapter === 1), updatedAt: serverTimestamp() }),
      setDoc(doc(db, 'datasets', 'questions_2'), { items: mainQuestions.filter(q => q.chapter === 2), updatedAt: serverTimestamp() }),
      setDoc(doc(db, 'datasets', 'questions_3'), { items: mainQuestions.filter(q => q.chapter === 3), updatedAt: serverTimestamp() }),
      setDoc(doc(db, 'datasets', 'focus_100'), { items: focusQuestions, updatedAt: serverTimestamp() }),
      setDoc(doc(db, 'datasets', 'meta'), { version, updatedAt: serverTimestamp() }),
    ]);

    showToast(`Đã đồng bộ ${mainQuestions.length} câu + ${focusQuestions.length} câu tủ lên Firestore.`);
    await loadDatasetsFromFirestore(true);
  } catch (err) {
    statusEl.textContent = `Lỗi upload: ${err.message}`;
  }
}

function init() {
  bindEvents();
  onAuthStateChanged(auth, async user => {
    cleanupRealtime();
    state.user = user;
    state.userProfile = null;
    state.isAdmin = false;

    if (!user) {
      resetAllActiveSessions();
      state.datasetsLoaded = false;
      state.datasetsChecked = false;
      document.getElementById('userBar').classList.add('hidden');
      document.getElementById('navAdminBtn').classList.add('hidden');
      document.getElementById('mNavAdminBtn').classList.add('hidden');
      document.getElementById('headerSubtitle').textContent = 'Cổng ôn thi sinh viên HCMUTE';
      startTrial();
      return;
    }
    stopTrial();

    const email = (user.email || '').toLowerCase();
    if (!isAllowedEmail(email)) {
      await signOut(auth);
      showAuthError(`Email "${email}" không hợp lệ. Chỉ chấp nhận @student.hcmute.edu.vn.`);
      stopTrial(); // signOut above re-entered trial mode; show the login error instead
      showGateView('view-auth');
      return;
    }

    state.isAdmin = email === ADMIN_EMAIL;
    document.getElementById('userChip').textContent = user.displayName || email;
    document.getElementById('userBar').classList.remove('hidden');

    try {
      await ensureUserDoc(user);
    } catch (err) {
      showAuthError(`Không thể khởi tạo hồ sơ: ${err.message}`);
      showGateView('view-auth');
      return;
    }

    state.userUnsub = onSnapshot(doc(db, 'users', user.uid), snap => {
      if (!snap.exists()) return;
      const profile = snap.data();
      state.userProfile = profile;

      if (profile.status === 'pending' && !state.isAdmin) {
        document.getElementById('pendingUserInfo').textContent = `${profile.displayName} (${profile.email})`;
        showGateView('view-pending');
        return;
      }
      if (profile.status === 'rejected' && !state.isAdmin) {
        document.getElementById('rejectedUserInfo').textContent = `${profile.displayName} (${profile.email})`;
        showGateView('view-rejected');
        return;
      }

      document.getElementById('topNav').classList.remove('hidden');
      document.getElementById('mobileNav').classList.remove('hidden');
      document.getElementById('navAdminBtn').classList.toggle('hidden', !state.isAdmin);
      document.getElementById('mNavAdminBtn').classList.toggle('hidden', !state.isAdmin);

      startHeartbeat();
      if (state.isAdmin) syncAdminListenerVisibility();
      loadDatasetsFromFirestore();
    }, err => {
      showAuthError(`Lỗi kết nối Firestore: ${err.message}`);
      showGateView('view-auth');
    });
  });
}

init();
