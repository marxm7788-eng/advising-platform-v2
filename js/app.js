/**
 * نقطة الدخول: تشغيل الموجّه والجلسة، وتعبئة البيانات الأولية، وربط كل صفحة بوظيفتها،
 * وأول تشغيل (تعيين كلمة مرور المدير)، والخروج التلقائي بعد مدة الخمول.
 * لا توجد أي كلمة مرور في هذا الملف.
 */
import { h, toast, announce, emptyState } from './core/dom.js';
import { db, newId } from './core/db.js';
import { register, setMount, setGuard, setOnRoute, start, go, query, render as renderRoute } from './core/router.js';
import { startSession, currentUserId, endSession } from './core/session.js';
import { canPage, allowedPages, roleName } from './core/rbac.js';
import { unreadCount } from './core/notify.js';
import { renderAuthTabs } from './features/auth.js';
import { renderStudentDashboard, renderDeanDashboard, renderNotifications } from './features/dashboard.js';
import { renderStudyPlan, renderGpaCalc } from './features/study.js';
import { renderFormsList, renderMyRequests } from './features/forms.js';
import { renderTranscript, renderTranscriptCenter } from './features/transcripts.js';
import { renderServices, renderServiceTrack, renderServiceDesk } from './features/services.js';
import { renderTalentProgram, renderTalentAdmin } from './features/talent.js';
import { renderStudentVoice, renderVoiceAdmin, renderVoiceDean } from './features/voice.js';
import { renderConversations, renderSupportCases } from './features/support.js';
import { renderProfile } from './features/profile.js';
import { renderStaffInbox } from './features/approvals.js';
import { renderStudentsSearch, renderStudentsMgmt, renderFacultyManagement } from './features/students.js';
import { renderExportPrint } from './features/export.js';
import { renderAssignments, renderPeriods, renderUsersMgmt, renderRolesMgmt, renderSiteContent } from './features/admin.js';
import { renderLocalBackup } from './features/backup.js';

const $ = id => document.getElementById(id);
const FOS_CFG = window.FOS.config;

/* كل صفحة في الدور تقابل وظيفة عرض واحدة */
const VIEWS = {
  'student-dashboard': renderStudentDashboard,
  'study-plan': renderStudyPlan,
  'gpa-calc': renderGpaCalc,
  'forms-list': renderFormsList,
  'my-requests': renderMyRequests,
  'transcript': renderTranscript,
  'services': renderServices,
  'service-track': renderServiceTrack,
  'talent-program': renderTalentProgram,
  'student-voice': renderStudentVoice,
  'conversations': renderConversations,
  'profile': renderProfile,
  'notifications': renderNotifications,
  'staff-inbox': renderStaffInbox,
  'service-desk': renderServiceDesk,
  'students-search': renderStudentsSearch,
  'transcript-center': renderTranscriptCenter,
  'support-cases': renderSupportCases,
  'export-print': renderExportPrint,
  'students-mgmt': renderStudentsMgmt,
  'assignments': renderAssignments,
  'periods': renderPeriods,
  'dean-dashboard': renderDeanDashboard,
  'voice-dean': renderVoiceDean,
  'voice-admin': renderVoiceAdmin,
  'talent-admin': renderTalentAdmin,
  'faculty-management': renderFacultyManagement,
  'users-mgmt': renderUsersMgmt,
  'roles-mgmt': renderRolesMgmt,
  'site-content': renderSiteContent,
  'local-backup': renderLocalBackup
};

let currentUser = null;

/* ما تراه الوظائف: المستخدم الحالي والتنقل والنوافذ */
const ctx = {
  user: null,
  refresh: () => renderRoute(),
  go,
  query,
  openSheet,
  closeSheet
};

/* أول صفحة مسموحة للمستخدم (وإلا صفحة "لا توجد صلاحيات") */
function firstPageId(user = currentUser) {
  const list = user ? allowedPages(user) : [];
  return list.length ? list[0].id : 'no-access';
}

function allowRoute(id) {
  if (!currentUser) return false;
  return id === 'no-access' || canPage(currentUser, id);
}

function pageTitle(id) {
  const page = window.FOS_ROLES.pages.find(p => p.id === id);
  return page ? page.title : '';
}

/* تغليف الصفحات: لا تُرسم بدون مستخدم، والخطأ يظهر رسالة عامة بدل تعطل الشاشة */
function bind(fn) {
  return () => {
    if (!currentUser) return null;
    try {
      return fn(ctx);
    } catch (err) {
      console.error(err);
      return h('section', { class: 'view' },
        h('h1', { tabindex: '-1' }, 'تعذر فتح هذه الصفحة'),
        h('p', { class: 'lead' }, 'حدث خطأ مؤقت. حدّث الصفحة أو ارجع إلى الرئيسية.'),
        h('a', { class: 'btn ghost', href: `#/${firstPageId()}` }, 'الرئيسية'));
    }
  };
}

function registerRoutes() {
  Object.entries(VIEWS).forEach(([id, fn]) => register(id, bind(fn)));
  register('no-access', () => currentUser
    ? h('section', { class: 'view' }, h('h1', { tabindex: '-1' }, 'لا توجد صفحات متاحة'),
      emptyState('حسابك لا يملك صلاحية لأي صفحة. تواصل مع مدير المنصة.'))
    : null);
}

/* ---------- الشريط الجانبي والقائمة ---------- */
const sidebar = $('sidebar');
const scrim = $('scrim');
const menuBtn = $('menu-btn');
const wideQuery = window.matchMedia('(min-width: 900px)');

function syncSidebar() {
  const wide = wideQuery.matches;
  const open = sidebar.classList.contains('open');
  sidebar.inert = !wide && !open;
  scrim.hidden = wide || !open;
  menuBtn.setAttribute('aria-expanded', String(open && !wide));
}

function openSidebar() {
  sidebar.classList.add('open');
  syncSidebar();
}

function closeSidebar() {
  sidebar.classList.remove('open');
  syncSidebar();
}

function buildNav(user) {
  const nav = $('nav');
  const groups = new Map();
  allowedPages(user).forEach(page => {
    if (!groups.has(page.group)) groups.set(page.group, []);
    groups.get(page.group).push(page);
  });
  nav.replaceChildren(...[...groups].flatMap(([group, pages]) => [
    h('h2', { text: group }),
    h('ul', { class: 'nav-list' }, pages.map(page => h('li', null,
      h('a', { href: `#/${page.id}`, dataset: { page: page.id }, text: page.title }))))
  ]));
}

function markNav(target) {
  $('nav').querySelectorAll('a').forEach(a => {
    if (a.dataset.page === target) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

/* ---------- النافذة الجانبية (تفاصيل وإجراءات) ---------- */
const sheet = $('sheet');

function openSheet(title, node) {
  $('sheet-title').textContent = title;
  $('sheet-body').replaceChildren(node);
  if (!sheet.open) sheet.showModal();
  $('sheet-close').focus();
}

function closeSheet() {
  if (sheet.open) sheet.close();
}

/* ---------- الشريط العلوي ---------- */
function tick() {
  $('clock').textContent = new Date().toLocaleString('ar-EG-u-ca-gregory', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

/* الوضع الفاتح أو الداكن، ويُحفظ اختيار المستخدم في المتصفح */
const THEME_KEY = 'fos3:theme';

function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelectorAll('.theme-toggle').forEach(btn => {
    btn.textContent = dark ? 'الوضع الفاتح' : 'الوضع الداكن';
    btn.setAttribute('aria-pressed', String(dark));
  });
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); } catch (err) { /* التخزين غير متاح: يبقى الاختيار لهذه الجلسة فقط */ }
}

function updateTopbar() {
  if (!currentUser) return;
  const count = unreadCount(currentUser.id);
  const badge = $('bell-count');
  badge.textContent = String(count);
  badge.hidden = count === 0;
  $('user-chip').replaceChildren(
    h('span', { class: 'avatar', 'aria-hidden': 'true', text: currentUser.name.slice(0, 1) }),
    h('span', null, currentUser.name, h('small', { text: roleName(currentUser.role) })));
}

/* ---------- الواجهة قبل الدخول: الشعارات والصورة والنصوص ---------- */
function mountBrand() {
  const images = FOS_CFG.images || {};
  document.querySelectorAll('[data-slot]').forEach(slot => {
    const spec = images[slot.dataset.slot];
    if (!spec) return;
    slot.querySelectorAll('.slot-label').forEach(el => el.remove());
    slot.append(h('span', { class: 'slot-label', text: spec.placeholder }));
    const img = h('img', {
      src: spec.src,
      alt: spec.placeholder,
      decoding: 'async',
      onload: () => {
        slot.querySelectorAll('.slot-label').forEach(el => el.remove());
        slot.prepend(img);
        slot.classList.add('has-image');
      }
    });
  });
}

function heroText() {
  const content = db.get('siteContent') || {};
  $('hero-title').textContent = content.heroTitle || FOS_CFG.appName;
  $('hero-sub').textContent = content.heroSubtitle || FOS_CFG.collegeName;
  $('hero-desc').textContent = content.heroDesc || '';
  $('app-name').textContent = content.portalTitle || FOS_CFG.appName;
  document.title = FOS_CFG.appName;
}

function showAuth() {
  $('shell').hidden = true;
  $('hero-screen').hidden = false;
  heroText();
  $('auth-root').replaceChildren(renderAuthTabs(enterApp));
}

/* ---------- الدخول والخروج ---------- */
function enterApp(user) {
  currentUser = user;
  ctx.user = user;
  startSession(user.id, onIdleExpired);
  setGuard(allowRoute, firstPageId(user));
  buildNav(user);
  $('hero-screen').hidden = true;
  $('shell').hidden = false;
  updateTopbar();
  renderRoute();
  announce(`أهلاً ${user.name}`);
}

function logout(reason) {
  endSession();
  currentUser = null;
  ctx.user = null;
  closeSheet();
  closeSidebar();
  history.replaceState(null, '', window.location.pathname + window.location.search);
  showAuth();
  if (reason === 'idle') {
    toast(`انتهت الجلسة بعد ${FOS_CFG.idleMinutes} دقيقة من عدم النشاط. سجّل الدخول مرة أخرى.`);
  } else {
    toast('تم تسجيل الخروج');
  }
}

function onIdleExpired() {
  logout('idle');
}

/* ---------- تعبئة البيانات الأولية (بدون أي حساب أو كلمة مرور) ---------- */
function toIso(date) {
  const t = Date.parse(date);
  return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
}

function seedDatabase() {
  const seed = window.FOS_SEED || {};
  const meta = db.get('meta') || {};
  if (!db.list('roles').length) {
    db.replace('roles', window.FOS_ROLES.defaultRoles.map(role => ({ ...role })));
  }
  if (!db.list('students').length) {
    db.replace('students', (seed.demoStudents || []).map(s => ({ id: `stu-${s.code}`, ...s })));
  }
  if (!db.list('announcements').length) {
    db.replace('announcements', (seed.announcements || []).map(a => ({
      ...a, id: newId('ann-'), createdAt: toIso(a.date)
    })));
  }
  if (!Object.keys(db.get('periods') || {}).length) db.set('periods', { ...(seed.periods || {}) });
  if (!Object.keys(db.get('assignments') || {}).length) db.set('assignments', { ...(seed.assignments || {}) });
  if (!Object.keys(db.get('siteContent') || {}).length) db.set('siteContent', { ...(seed.siteContent || {}) });
  if (!meta.seeded) {
    db.set('meta', { ...meta, seeded: true, schema: db.SCHEMA, seededAt: new Date().toISOString() });
  }
}

/* ---------- الإقلاع ---------- */
function boot() {
  seedDatabase();
  mountBrand();
  registerRoutes();
  setGuard(allowRoute, 'student-dashboard');
  setMount((node, target) => {
    $('view-root').replaceChildren(node);
    markNav(target);
    document.title = `${pageTitle(target)} | ${FOS_CFG.appName}`;
    window.scrollTo({ top: 0 });
    const heading = node.querySelector('h1');
    if (heading) heading.focus({ preventScroll: true });
    closeSidebar();
  });
  setOnRoute(target => {
    updateTopbar();
    markNav(target);
  });

  $('menu-btn').addEventListener('click', () => (sidebar.classList.contains('open') ? closeSidebar() : openSidebar()));
  scrim.addEventListener('click', closeSidebar);
  $('sheet-close').addEventListener('click', closeSheet);
  sheet.addEventListener('close', () => $('sheet-body').replaceChildren());
  $('logout-btn').addEventListener('click', () => logout('manual'));
  let savedTheme = null;
  try { savedTheme = localStorage.getItem(THEME_KEY); } catch (err) { savedTheme = null; }
  applyTheme(savedTheme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  document.querySelectorAll('.theme-toggle').forEach(btn => btn.addEventListener('click', toggleTheme));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && sidebar.classList.contains('open')) closeSidebar();
  });
  wideQuery.addEventListener('change', syncSidebar);
  syncSidebar();

  tick();
  window.setInterval(() => { tick(); updateTopbar(); }, 30000);

  const userId = currentUserId();
  const existing = userId ? db.byId('users', userId) : null;
  if (existing && existing.status !== 'suspended') {
    enterApp(existing);
  } else {
    endSession();
    showAuth();
  }
  start();
}

boot();
