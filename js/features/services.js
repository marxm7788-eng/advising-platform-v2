/**
 * الخدمات الإلكترونية (شؤون الطلاب): طلب خدمة من 14 نوعاً، تتبع بالرقم، ومكتب الخدمة للموظف،
 * وروابط الخدمات الخارجية من بيانات الكلية.
 *
 * v2 — نوع الطلب هنا دائماً شؤون طلاب (kind: 'affairs', لون/شارة مميزة)، للطلاب والخريجين.
 * التتبع موحّد: كل طلبات الطالب (إرشاد + شؤون طلاب) تظهر في صفحة «طلباتي» وتُتتبع من هناك،
 * وصفحة «تتبع طلب الخدمة» هنا باقية كطريق مختصر بالرقم فقط.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, table, emptyState, badge, fmtDate } from '../core/dom.js';
import { db, newId } from '../core/db.js';
import { notify } from '../core/notify.js';
import { can } from '../core/rbac.js';

export const SERVICE_TYPES = [
  'شهادة قيد', 'بيان حالة', 'شهادة تخرج', 'بيان درجات',
  'إفادة أو شهادة باللغة العربية', 'إفادة أو شهادة باللغة الإنجليزية', 'طلب الكود الجامعي',
  'خدمة أخرى', 'طلب سحب الملف', 'طلب إصدار قيد', 'شهادة حسن سير وسلوك',
  'إفادة بالدراسة باللغة الإنجليزية', 'سحب ملف طالب حالي', 'سحب ملف خريج'
];

export const SERVICE_STATUS = [
  { id: 'new', label: 'جديد', kind: 'b-info' },
  { id: 'review', label: 'قيد المراجعة', kind: 'b-warn' },
  { id: 'done', label: 'تم التنفيذ', kind: 'b-ok' },
  { id: 'rejected', label: 'مرفوض', kind: 'b-bad' }
];

/* نوع الطلب الموحّد: شؤون طلاب — يُستخدم في «طلباتي» الموحدة للتمييز عن طلبات الإرشاد الأكاديمي */
export const AFFAIRS_KIND = { kind: 'affairs', kindLabel: 'شؤون طلاب', badgeClass: 'b-affairs' };

const statusOf = id => SERVICE_STATUS.find(s => s.id === id) || SERVICE_STATUS[0];

function refNumber() {
  return 'SV-' + newId().slice(-8).toUpperCase();
}

function serviceLinks() {
  const list = (window.FOS_SEED && FOS_SEED.services) || [];
  return h('ul', { class: 'list links' }, list.map(s => h('li', { class: 'card' },
    h('h3', { text: s.title }),
    h('p', { class: 'muted', text: s.desc }),
    s.url ? h('a', { class: 'btn small ghost', href: s.url, target: '_blank', rel: 'noopener noreferrer' }, `فتح ${s.title}`) : null)));
}

export function renderServices(ctx) {
  const typeSel = field({ id: 'sv-type', label: 'نوع الطلب', required: true, options: SERVICE_TYPES.map(t => ({ value: t, label: t })) });
  const note = field({ id: 'sv-note', label: 'تفاصيل إضافية', multiline: true, rows: 3, maxlength: 500 });
  const result = h('p', { class: 'toast-inline', role: 'status' });
  const form = h('form', { class: 'stack', novalidate: true }, typeSel, note,
    h('button', { class: 'btn', type: 'submit' }, 'إرسال طلب الخدمة'), result);
  form.addEventListener('submit', e => {
    e.preventDefault();
    clearErrors(form);
    if (!ctrl(typeSel).value) { setFieldError(typeSel, 'اختر نوع الخدمة'); return; }
    const ref = refNumber();
    db.insert('serviceRequests', {
      ref, type: ctrl(typeSel).value, note: ctrl(note).value.trim(),
      userId: ctx.user.id, studentName: ctx.user.name, studentCode: ctx.user.code || '',
      status: 'new',
      kind: AFFAIRS_KIND.kind, kindLabel: AFFAIRS_KIND.kindLabel
    });
    notify(ctx.user.id, `تم استلام طلب الخدمة. رقم التتبع: ${ref}`, 'service-track');
    result.textContent = `تم الإرسال. رقم التتبع: ${ref} — وتقدر تتابعه مع كل طلباتك من صفحة «طلباتي»`;
    toast('تم إرسال طلب الخدمة');
    form.reset();
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'الخدمات الإلكترونية — شؤون الطلاب'),
    h('p', { class: 'lead' }, 'طلبات شؤون الطلاب للطلاب والخريجين: شهادات وبيانات وسحب ملف. دي مختلفة عن طلبات الإرشاد الأكاديمي، لكن متابعتها كلها من صفحة «طلباتي» مع طلبات الإرشاد.'),
    h('div', { class: 'split' },
      h('div', { class: 'card glass' }, h('h2', { text: 'طلب خدمة — شؤون طلاب' }), badge('شؤون طلاب', 'b-affairs'), form),
      h('div', { class: 'card glass' }, h('h2', { text: 'روابط الخدمات' }), serviceLinks())));
}

export function renderServiceTrack(ctx) {
  const input = field({ id: 'sv-ref', label: 'رقم التتبع', required: true, dir: 'ltr', maxlength: 20, placeholder: 'SV-XXXXXXXX' });
  const out = h('div', { class: 'stack', 'aria-live': 'polite' });
  const form = h('form', { class: 'stack', novalidate: true }, input,
    h('button', { class: 'btn', type: 'submit' }, 'تتبع الطلب'));
  form.addEventListener('submit', e => {
    e.preventDefault();
    clearErrors(form);
    const ref = ctrl(input).value.trim().toUpperCase();
    if (!ref) { setFieldError(input, 'اكتب رقم التتبع'); return; }
    const user = ctx.user;
    const found = db.find('serviceRequests', r => r.ref === ref && (can(user, 'requests.view') || r.userId === user.id));
    out.textContent = '';
    out.append(found
      ? h('div', { class: 'card' },
        h('p', null, badge('شؤون طلاب', 'b-affairs')),
        h('p', null, 'نوع الخدمة: ', found.type),
        h('p', null, 'الحالة: ', badge(statusOf(found.status).label, statusOf(found.status).kind)),
        h('p', { class: 'muted', text: `تاريخ الطلب: ${fmtDate(found.createdAt, false)}` }))
      : emptyState('لم نجد طلباً بهذا الرقم. تأكد من الرقم وحاول مرة أخرى.'));
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'تتبع طلب الخدمة'),
    h('p', { class: 'lead' }, 'أو تابع كل طلباتك (إرشاد + شؤون طلاب) من صفحة «طلباتي» من غير رقم.'),
    form, out);
}

export function renderServiceDesk(ctx) {
  const list = db.list('serviceRequests').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const rows = list.map(r => {
    const sel = field({ id: `sd-${r.id}`, label: 'الحالة', options: SERVICE_STATUS.map(s => ({ value: s.id, label: s.label })), value: r.status });
    const save = h('button', { class: 'btn small', type: 'button', onclick: () => {
      const value = ctrl(sel).value;
      db.update('serviceRequests', r.id, { status: value });
      notify(r.userId, `تحديث طلب الخدمة ${r.ref}: ${statusOf(value).label}`, 'service-track');
      toast('تم حفظ الحالة');
    } }, 'حفظ');
    return [r.ref, badge('شؤون طلاب', 'b-affairs'), r.type, r.studentName || '', fmtDate(r.createdAt, false), h('div', { class: 'row wrap' }, sel, save)];
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'مكتب الخدمة — شؤون الطلاب'),
    list.length ? table(['الرقم', 'النوع', 'الخدمة', 'الطالب', 'التاريخ', 'الحالة'], rows) : emptyState('لا توجد طلبات خدمة.'));
}
