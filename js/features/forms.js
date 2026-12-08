/**
 * النماذج الإرشادية الأربعة: تعبئة وإرسال، ومتابعة "طلباتي" مع الحالة.
 * النموذج لا يُرسل إذا كانت فترته مغلقة، وحذف/إضافة المقررات يحتاج سجلاً دراسياً مرفوعاً.
 *
 * v2 — نوعان مميزان للطلبات، و"طلباتي" موحدة:
 * - طلبات الإرشاد الأكاديمي هنا: kind = 'advising' (شارة خضراء مائلة للأزرق).
 * - طلبات شؤون الطلاب (في js/features/services.js): kind = 'affairs' (شارة كهرمانية).
 * - صفحة "طلباتي" أدناه تجمع النوعين في قائمة واحدة مرتبة بالتاريخ، مع فلتر
 *   (الكل / إرشاد أكاديمي / شؤون طلاب) وتتبع موحد برقم الطلب لأي نوع.
 * - إضافة نموذج إرشادي جديد تتم من البيانات فقط (FOS_SEED.formTypes) من غير كود جديد.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, table, emptyState, badge, fmtDate } from '../core/dom.js';
import { db } from '../core/db.js';
import { firstStep, statusText } from '../core/workflow.js';
import { notify } from '../core/notify.js';

const formTypes = () => (window.FOS_SEED && FOS_SEED.formTypes) || [];

/* نوع طلبات الإرشاد — يُستخدم في «طلباتي» الموحدة للتمييز عن طلبات شؤون الطلاب */
export const ADVISING_KIND = { kind: 'advising', kindLabel: 'إرشاد أكاديمي', badgeClass: 'b-advising' };

/* حالة طلبات شؤون الطلاب (نفس القيم في services.js) — لعرضها في القائمة الموحدة */
const AFFAIRS_STATUS_LABEL = { new: 'جديد', review: 'قيد المراجعة', done: 'تم التنفيذ', rejected: 'مرفوض' };

/* فلتر «طلباتي» الموحدة — يُحفظ في الوحدة ويبقى بعد إعادة الرسم */
let myRequestsFilter = 'all';

export function periodOpen(formId) {
  const periods = db.get('periods');
  return periods[formId] !== false;
}

export function renderFormsList(ctx) {
  const user = ctx.user;
  const cards = formTypes().map(f => {
    const open = periodOpen(f.id);
    const card = h('article', { class: 'card form-card glass' },
      h('h2', { text: f.nameAr }),
      h('p', { class: 'muted', text: f.desc }),
      h('p', null, badge('إرشاد أكاديمي', 'b-advising'), ' ', badge(open ? 'النموذج مفتوح' : 'النموذج مغلق', open ? 'b-ok' : 'b-bad')),
      h('button', {
        class: 'btn small', type: 'button', disabled: !open,
        onclick: () => openForm(ctx, f)
      }, open ? 'تعبئة النموذج' : 'مغلق حالياً'));
    return card;
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'النماذج الإرشادية'),
    h('p', { class: 'lead' }, 'دي نماذج الإرشاد الأكاديمي بس. لطلبات شؤون الطلاب (شهادات، بيانات، سحب ملف — للطلاب والخريجين) روح صفحة الخدمات الإلكترونية، ومتابعة النوعين مع بعض من صفحة «طلباتي».'),
    h('div', { class: 'row', style: 'margin-bottom: 1rem' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => ctx.go('services') }, 'طلبات شؤون الطلاب'),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => ctx.go('my-requests') }, 'طلباتي (النوعان)')),
    h('div', { class: 'grid cards' }, cards));
}

function openForm(ctx, f) {
  const transcripts = db.list('transcripts', t => t.userId === ctx.user.id);
  const courses = field({ id: 'f-courses', label: 'المقررات (كل مقرر في سطر: الكود - الاسم)', multiline: true, rows: 5, required: f.needsCourses, maxlength: 1500, hint: 'مثال: CHEM101 - كيمياء عامة' });
  const reason = field({ id: 'f-reason', label: 'ملاحظات أو سبب الطلب', multiline: true, rows: 3, maxlength: 800 });
  const hours = field({ id: 'f-hours', label: 'عدد الساعات المطلوبة', type: 'number', min: 1, max: 30, inputmode: 'numeric' });
  const gpa = field({ id: 'f-gpa', label: 'المعدل المستهدف', type: 'number', min: 0, max: 4, step: '0.01', inputmode: 'decimal' });
  const transcriptOpts = [{ value: '', label: 'اختر السجل المرفوع' }].concat(
    transcripts.map(t => ({ value: t.id, label: `${t.name} (${fmtDate(t.createdAt, false)})` })));
  const transcript = field({ id: 'f-transcript', label: 'السجل الدراسي المرفوع', options: transcriptOpts, required: f.needsTranscript });
  const status = h('p', { class: 'field-error', role: 'alert' });

  const extras = [];
  if (f.id === 'adddrop' || f.id === 'concurrent') extras.push(courses);
  if (f.id === 'increase') extras.push(hours);
  if (f.id === 'gpa') extras.push(gpa);
  if (f.needsTranscript) extras.push(transcript);
  extras.push(reason);

  const form = h('form', { class: 'stack', novalidate: true },
    h('p', { class: 'lead', text: `${f.nameAr}: ${f.desc}` }),
    ...extras, status,
    h('button', { class: 'btn', type: 'submit' }, 'إرسال النموذج'));

  form.addEventListener('submit', e => {
    e.preventDefault();
    clearErrors(form);
    status.textContent = '';
    if (!periodOpen(f.id)) { status.textContent = 'هذا النموذج مغلق حالياً.'; return; }
    let ok = true;
    if (f.needsCourses && !ctrl(courses).value.trim()) ok = setFieldError(courses, 'اكتب المقررات المطلوبة') && false;
    if (f.id === 'increase' && !(Number(ctrl(hours).value) > 0)) ok = setFieldError(hours, 'اكتب عدد الساعات') && false;
    if (f.id === 'gpa' && ctrl(gpa).value === '') ok = setFieldError(gpa, 'اكتب المعدل المستهدف') && false;
    if (f.needsTranscript && !ctrl(transcript).value) ok = setFieldError(transcript, 'ارفع السجل الدراسي أولاً من صفحة السجل') && false;
    if (!ok) return;
    db.insert('requests', {
      formType: f.id,
      formName: f.nameAr,
      userId: ctx.user.id,
      studentCode: ctx.user.code || '',
      studentName: ctx.user.name,
      status: firstStep(),
      kind: ADVISING_KIND.kind,
      kindLabel: ADVISING_KIND.kindLabel,
      data: {
        courses: ctrl(courses).value.trim(),
        hours: ctrl(hours).value,
        targetGpa: ctrl(gpa).value,
        reason: ctrl(reason).value.trim()
      },
      transcriptId: f.needsTranscript ? ctrl(transcript).value : '',
      history: []
    });
    notify(ctx.user.id, 'تم استلام طلبك وهو الآن عند المرشد الأكاديمي', 'my-requests');
    toast('تم إرسال النموذج');
    ctx.go('my-requests');
  });

  ctx.openSheet(f.nameAr, form);
}

/* ---------- «طلباتي» الموحدة: إرشاد أكاديمي + شؤون طلاب في قائمة واحدة ---------- */

function advisingRows(user) {
  return db.list('requests', r => r.userId === user.id).map(r => ({
    ref: r.id || '',
    title: r.formName || r.formType || 'طلب إرشاد أكاديمي',
    kind: 'advising',
    kindLabel: 'إرشاد أكاديمي',
    kindBadge: 'b-advising',
    date: r.createdAt || '',
    statusLabel: statusText(r.status),
    tone: r.status === 'done' ? 'b-ok' : r.status === 'rejected' ? 'b-bad' : 'b-info',
    detail: statusText(r.status)
  }));
}

function affairsRows(user) {
  return db.list('serviceRequests', r => r.userId === user.id).map(r => ({
    ref: r.ref || r.id || '',
    title: r.type || 'طلب خدمة',
    kind: 'affairs',
    kindLabel: 'شؤون طلاب',
    kindBadge: 'b-affairs',
    date: r.createdAt || '',
    statusLabel: AFFAIRS_STATUS_LABEL[r.status] || r.status || 'جديد',
    tone: r.status === 'done' ? 'b-ok' : r.status === 'rejected' ? 'b-bad' : 'b-info',
    detail: AFFAIRS_STATUS_LABEL[r.status] || r.status || 'جديد'
  }));
}

function unifiedRows(user) {
  const rows = [...advisingRows(user), ...affairsRows(user)];
  rows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return rows;
}

export function renderMyRequests(ctx) {
  const all = unifiedRows(ctx.user);
  const filtered = myRequestsFilter === 'all' ? all : all.filter(r => r.kind === myRequestsFilter);
  const counts = {
    all: all.length,
    advising: all.filter(r => r.kind === 'advising').length,
    affairs: all.filter(r => r.kind === 'affairs').length
  };

  const filters = h('div', { class: 'kind-filters', role: 'group', 'aria-label': 'فلتر نوع الطلب' },
    [['all', `الكل (${counts.all})`], ['advising', `إرشاد أكاديمي (${counts.advising})`], ['affairs', `شؤون طلاب (${counts.affairs})`]].map(([key, label]) =>
      h('button', {
        class: 'btn small' + (myRequestsFilter === key ? '' : ' ghost'),
        type: 'button',
        'aria-pressed': String(myRequestsFilter === key),
        onclick: () => { myRequestsFilter = key; ctx.refresh(); }
      }, label)));

  /* تتبع موحد برقم الطلب — يقبل رقم طلب إرشاد أو رقم خدمة (SV-…) */
  const trackInput = field({ id: 'track-ref', label: 'تتبع برقم الطلب', dir: 'ltr', maxlength: 20, placeholder: 'رقم الطلب أو SV-XXXXXXXX' });
  const trackOut = h('div', { class: 'stack', 'aria-live': 'polite' });
  const trackForm = h('form', { class: 'stack', novalidate: true }, trackInput,
    h('button', { class: 'btn', type: 'submit' }, 'تتبع الطلب'));
  trackForm.addEventListener('submit', e => {
    e.preventDefault();
    const ref = ctrl(trackInput).value.trim().toUpperCase();
    if (!ref) { setFieldError(trackInput, 'اكتب رقم الطلب'); return; }
    const found = all.find(r => String(r.ref || '').toUpperCase() === ref);
    trackOut.textContent = '';
    trackOut.append(found
      ? h('div', { class: 'card' },
        h('p', null, badge(found.kindLabel, found.kindBadge)),
        h('p', null, 'الطلب: ', found.title),
        h('p', null, 'الحالة: ', badge(found.statusLabel, found.tone)),
        h('p', { class: 'muted', text: `التاريخ: ${fmtDate(found.date, false)}` }))
      : emptyState('لم نجد طلباً بهذا الرقم. تأكد من الرقم وحاول مرة أخرى.'));
  });

  const body = filtered.length
    ? table(['الطلب', 'النوع', 'تاريخ الإرسال', 'الحالة'],
      filtered.map(r => [r.title, badge(r.kindLabel, r.kindBadge), fmtDate(r.date), badge(r.statusLabel, r.tone)]))
    : emptyState('لا توجد طلبات حتى الآن.');

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'طلباتي'),
    h('p', { class: 'lead' }, 'كل طلباتك في مكان واحد: طلبات الإرشاد الأكاديمي وطلبات شؤون الطلاب (للطلاب والخريجين). النوع باين من الشارة، والمتابعة واحدة للاتنين.'),
    filters,
    body,
    h('div', { class: 'card glass', style: 'margin-top: 1rem' },
      h('h2', { text: 'تتبع برقم الطلب' }), trackForm, trackOut));
}

export function notifyStatus(request, text) {
  notify(request.userId, text, 'my-requests');
}
