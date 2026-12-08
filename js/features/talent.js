/**
 * برنامج دعم الموهوبين: الطالب يقدم طلبه ويتابع حالته، والمسؤول يراجع ويغير الحالة مع ملاحظة.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, table, emptyState, badge, fmtDate, confirmBox } from '../core/dom.js';
import { db } from '../core/db.js';
import { notify } from '../core/notify.js';
import { can } from '../core/rbac.js';

export const TALENT_STATUS = [
  { id: 'draft', label: 'مسودة', kind: '' },
  { id: 'submitted', label: 'تم الإرسال', kind: 'b-info' },
  { id: 'review', label: 'قيد المراجعة', kind: 'b-warn' },
  { id: 'needs_info', label: 'مطلوب استكمال', kind: 'b-warn' },
  { id: 'interview', label: 'بانتظار المقابلة', kind: 'b-info' },
  { id: 'accepted', label: 'مقبول', kind: 'b-ok' },
  { id: 'postponed', label: 'مؤجل', kind: '' },
  { id: 'declined', label: 'غير مقبول', kind: 'b-bad' },
  { id: 'withdrawn', label: 'منسحب', kind: '' }
];

const statusOf = id => TALENT_STATUS.find(s => s.id === id) || TALENT_STATUS[0];

export function renderTalentProgram(ctx) {
  const user = ctx.user;
  const mineList = db.list('talentApps', a => a.userId === user.id).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const current = mineList.find(a => !['declined', 'withdrawn', 'accepted'].includes(a.status));

  const area = field({ id: 'tp-area', label: 'مجال الموهبة', required: true, maxlength: 120 });
  const gpa = field({ id: 'tp-gpa', label: 'المعدل التراكمي', type: 'number', min: 0, max: 4, step: 0.01, inputmode: 'decimal', required: true });
  const story = field({ id: 'tp-story', label: 'اكتب بإيجاز إنجازاتك ولماذا تريد الالتحاق بالبرنامج', multiline: true, rows: 5, required: true, maxlength: 1500 });
  const result = h('p', { class: 'field-error', role: 'alert' });
  const form = h('form', { class: 'stack', novalidate: true }, area, gpa, story, result,
    h('button', { class: 'btn', type: 'submit' }, 'إرسال الطلب'));

  form.addEventListener('submit', e => {
    e.preventDefault();
    clearErrors(form);
    result.textContent = '';
    let ok = true;
    if (!ctrl(area).value.trim()) ok = setFieldError(area, 'اكتب مجال الموهبة') && ok;
    const g = Number(ctrl(gpa).value);
    if (!(g >= 0 && g <= 4)) ok = setFieldError(gpa, 'المعدل يجب أن يكون بين 0 و 4') && ok;
    if (!ctrl(story).value.trim()) ok = setFieldError(story, 'اكتب وصفاً مختصراً') && ok;
    if (!ok) return;
    db.insert('talentApps', {
      userId: user.id, studentName: user.name, code: user.code || '',
      area: ctrl(area).value.trim(), gpa: g, story: ctrl(story).value.trim(),
      status: 'submitted', history: []
    });
    notify(user.id, 'تم استلام طلبك في برنامج دعم الموهوبين', 'talent-program');
    toast('تم إرسال طلبك');
    ctx.refresh();
  });

  const list = mineList.length
    ? table(['التاريخ', 'المجال', 'الحالة', ''], mineList.map(a => [
      fmtDate(a.createdAt, false), a.area, badge(statusOf(a.status).label, statusOf(a.status).kind),
      ['submitted', 'review', 'needs_info', 'interview', 'postponed'].includes(a.status)
        ? h('button', { class: 'btn small ghost', type: 'button', onclick: async () => {
          const ok = await confirmBox('هل تريد سحب طلبك من البرنامج؟', { title: 'سحب الطلب', danger: true, okText: 'سحب' });
          if (!ok) return;
          db.update('talentApps', a.id, { status: 'withdrawn' });
          toast('تم سحب طلبك');
          ctx.refresh();
        } }, 'سحب الطلب')
        : null
    ]))
    : emptyState('لم تقدم طلباً بعد.');

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'برنامج دعم الموهوبين'),
    h('p', { class: 'lead' }, current ? `طلبك الحالي: ${statusOf(current.status).label}` : 'قدّم طلبك للانضمام إلى البرنامج.'),
    h('div', { class: 'split' },
      h('div', { class: 'card glass' }, h('h2', { text: 'تقديم طلب جديد' }), current ? h('p', { class: 'muted', text: 'لديك طلب قيد الدراسة. لا يمكن تقديم طلب آخر الآن.' }) : form),
      h('div', { class: 'card glass' }, h('h2', { text: 'طلباتي' }), list)));
}

export function renderTalentAdmin(ctx) {
  const user = ctx.user;
  const all = db.list('talentApps').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  if (!all.length) return h('section', { class: 'view' }, h('h1', { tabindex: '-1' }, 'إدارة دعم الموهوبين'), emptyState('لا توجد طلبات بعد.'));
  const rows = all.filter(a => a.status !== 'draft').map(a => {
    const sel = field({ id: `ta-${a.id}`, label: 'الحالة', options: TALENT_STATUS.filter(s => s.id !== 'draft').map(s => ({ value: s.id, label: s.label })), value: a.status });
    const note = field({ id: `tn-${a.id}`, label: 'ملاحظة للطالب (اختيارية)', maxlength: 300 });
    const save = h('button', { class: 'btn small', type: 'button', disabled: !can(user, 'talent.review'), onclick: () => {
      const next = ctrl(sel).value;
      const entry = { at: new Date().toISOString(), by: user.id, byName: user.name, from: a.status, to: next, note: ctrl(note).value.trim() };
      db.update('talentApps', a.id, { status: next, history: [...(a.history || []), entry] });
      notify(a.userId, `تحديث طلبك في برنامج الموهوبين: ${statusOf(next).label}`, 'talent-program');
      toast('تم حفظ الحالة');
      ctx.refresh();
    } }, 'حفظ');
    return [a.studentName || '', a.code || '', a.area, h('div', { class: 'stack' }, sel, note, save)];
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'إدارة دعم الموهوبين'),
    table(['الطالب', 'الكود', 'المجال', 'المراجعة'], rows));
}
