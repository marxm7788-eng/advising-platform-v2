/**
 * صندوق الطلبات للموظف: اعتماد، رفض، وحذف للعميد (أو من له الصلاحية).
 * كل خطوة تسجل في سجل الطلب وتصل للطالب إشعار.
 */
import { h, field, ctrl, toast, table, emptyState, badge, fmtDate, confirmBox } from '../core/dom.js';
import { db } from '../core/db.js';
import { canAct, advance, reject, statusText, stepLabel } from '../core/workflow.js';
import { can } from '../core/rbac.js';
import { notify } from '../core/notify.js';

function describe(r) {
  const data = r.data || {};
  const lines = [];
  if (data.courses) lines.push(['المقررات', data.courses]);
  if (data.hours) lines.push(['عدد الساعات', data.hours]);
  if (data.targetGpa) lines.push(['المعدل المستهدف', data.targetGpa]);
  if (data.reason) lines.push(['ملاحظات', data.reason]);
  if (r.transcriptId) lines.push(['السجل المرفوع', 'مرفق']);
  return h('dl', { class: 'kv' }, lines.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]));
}

function historyList(r) {
  const items = (r.history || []).map(e => h('li', null,
    h('strong', { text: `${e.byName || ''}: ${e.action === 'reject' ? 'رفض' : 'اعتماد'}` }),
    ' ', h('span', { text: fmtDate(e.at) }),
    e.note ? h('p', { class: 'muted', text: e.note }) : null));
  return items.length ? h('ol', { class: 'steps' }, items) : h('p', { class: 'muted', text: 'لا توجد خطوات بعد.' });
}

function detailSheet(ctx, r) {
  const user = ctx.user;
  const note = field({ id: 'ap-note', label: 'ملاحظة (اختيارية، ومطلوبة عند الرفض)', multiline: true, rows: 3, maxlength: 500 });
  const approveBtn = h('button', { class: 'btn', type: 'button', disabled: !canAct(user, r), onclick: () => {
    advance(r, user, ctrl(note).value.trim());
    notify(r.userId, `تم تحديث طلبك: ${statusText(db.byId('requests', r.id).status)}`, 'my-requests');
    toast('تم الاعتماد');
    ctx.refresh();
    ctx.closeSheet();
  } }, 'اعتماد');
  const rejectBtn = h('button', { class: 'btn danger', type: 'button', disabled: !canAct(user, r), onclick: () => {
    if (!ctrl(note).value.trim()) { toast('اكتب سبب الرفض', 'err'); return; }
    reject(r, user, ctrl(note).value.trim());
    notify(r.userId, 'تم رفض طلبك. راجع الملاحظات في تفاصيل الطلب', 'my-requests');
    toast('تم الرفض');
    ctx.refresh();
    ctx.closeSheet();
  } }, 'رفض');
  const deleteBtn = can(user, 'requests.delete') ? h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
    const ok = await confirmBox('سيُحذف الطلب نهائياً. هل تريد المتابعة؟', { title: 'حذف الطلب', danger: true, okText: 'حذف' });
    if (!ok) return;
    db.remove('requests', r.id);
    toast('تم حذف الطلب');
    ctx.refresh();
    ctx.closeSheet();
  } }, 'حذف الطلب') : null;

  return h('div', { class: 'stack' },
    h('h2', { text: `${r.formName || r.formType} - ${r.studentName || ''}` }),
    h('p', null, 'الحالة: ', badge(statusText(r.status), 'b-info')),
    h('p', { class: 'muted', text: `الكود: ${r.studentCode || ''}` }),
    describe(r),
    h('h3', { text: 'سجل الخطوات' }),
    historyList(r),
    canAct(user, r) ? note : h('p', { class: 'hint', text: `هذا الطلب ينتظر: ${stepLabel(r.status)}` }),
    h('div', { class: 'row wrap' }, approveBtn, rejectBtn, deleteBtn));
}

export function renderStaffInbox(ctx) {
  const user = ctx.user;
  const all = db.list('requests').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const mine = all.filter(r => canAct(user, r));
  const view = ctx.query().get('view') === 'all' && can(user, 'requests.view') ? 'all' : 'mine';
  const list = view === 'all' ? all : mine;

  const tabs = h('div', { class: 'tabs', role: 'tablist' },
    h('a', { class: 'tab', href: '#/staff-inbox', role: 'tab', 'aria-selected': String(view === 'mine') }, `بانتظار دوري (${mine.length})`),
    can(user, 'requests.view') ? h('a', { class: 'tab', href: '#/staff-inbox?view=all', role: 'tab', 'aria-selected': String(view === 'all') }, `كل الطلبات (${all.length})`) : null);

  const body = list.length
    ? table(['الطالب', 'النموذج', 'الحالة', 'التاريخ', ''], list.map(r => [
      r.studentName || '',
      r.formName || r.formType,
      badge(statusText(r.status), r.status === 'rejected' ? 'b-bad' : 'b-info'),
      fmtDate(r.createdAt, false),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => ctx.openSheet('تفاصيل الطلب', detailSheet(ctx, r)) }, 'فتح')
    ]))
    : emptyState('لا توجد طلبات في هذه القائمة.');

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'صندوق الطلبات'), tabs, body);
}
