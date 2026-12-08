/**
 * دعم المتعثرين (حالات الطلاب وملاحظات المتابعة) والمحادثات بين الطالب ووحدة الإرشاد.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, table, emptyState, badge, fmtDate } from '../core/dom.js';
import { db } from '../core/db.js';
import { can } from '../core/rbac.js';
import { notify } from '../core/notify.js';

export const CASE_STATUS = [
  { id: 'new', label: 'جديدة', kind: 'b-info' },
  { id: 'follow', label: 'قيد المتابعة', kind: 'b-warn' },
  { id: 'improved', label: 'تحسن', kind: 'b-ok' },
  { id: 'closed', label: 'مغلقة', kind: '' }
];

const caseStatus = id => CASE_STATUS.find(s => s.id === id) || CASE_STATUS[0];

/* الحالات: الطالب لا يرى هذه الصفحة. الموظف يفتح حالة لطالب ويتابعها بملاحظات */
export function renderSupportCases(ctx) {
  const user = ctx.user;
  const canManage = can(user, 'support.manage');
  const students = db.list('students').sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));

  const studentSel = field({ id: 'sc-student', label: 'الطالب', required: true,
    options: students.map(s => ({ value: s.code, label: `${s.name} (${s.code})` })) });
  const reason = field({ id: 'sc-reason', label: 'سبب فتح الحالة', multiline: true, rows: 3, required: true, maxlength: 500 });
  const createForm = h('form', { class: 'stack', novalidate: true, onsubmit: e => {
    e.preventDefault();
    clearErrors(createForm);
    let ok = true;
    if (!ctrl(studentSel).value) ok = setFieldError(studentSel, 'اختر طالباً') && ok;
    if (!ctrl(reason).value.trim()) ok = setFieldError(reason, 'اكتب سبب فتح الحالة') && ok;
    if (!ok) return;
    const st = db.find('students', s => s.code === ctrl(studentSel).value);
    db.insert('supportCases', {
      studentCode: st.code, studentName: st.name, reason: ctrl(reason).value.trim(),
      status: 'new', notes: [], openedBy: user.name
    });
    toast('تم فتح الحالة');
    ctx.refresh();
  } }, studentSel, reason, h('button', { class: 'btn', type: 'submit', disabled: !canManage }, 'فتح حالة'));

  const cases = db.list('supportCases').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const rows = cases.map(c => {
    const sel = field({ id: `sc-st-${c.id}`, label: 'الحالة', options: CASE_STATUS.map(s => ({ value: s.id, label: s.label })), value: c.status });
    const note = field({ id: `sc-nt-${c.id}`, label: 'ملاحظة متابعة', maxlength: 500 });
    const history = (c.notes || []).slice(-3).map(n => h('li', { text: `${fmtDate(n.at, false)} — ${n.byName}: ${n.text}` }));
    const save = h('button', { class: 'btn small', type: 'button', disabled: !canManage, onclick: () => {
      const next = ctrl(sel).value;
      const text = ctrl(note).value.trim();
      const notes = [...(c.notes || [])];
      if (text) notes.push({ at: new Date().toISOString(), byName: user.name, text });
      db.update('supportCases', c.id, { status: next, notes });
      toast('تم حفظ المتابعة');
      ctx.refresh();
    } }, 'حفظ');
    return [
      c.studentName || '', c.studentCode || '', c.reason || '',
      badge(caseStatus(c.status).label, caseStatus(c.status).kind),
      h('div', { class: 'stack' }, h('ul', { class: 'list small' }, history), sel, note, save)
    ];
  });

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'دعم المتعثرين'),
    h('p', { class: 'muted', text: 'المتعثر: معدله التراكمي أقل من 2، أو رسب في مقرر فأكثر. الحالات هنا داخلية ولا تظهر للطالب.' }),
    h('div', { class: 'card glass' }, h('h2', { text: 'فتح حالة جديدة' }), students.length ? createForm : emptyState('أضف طلاباً أولاً من شؤون الطلاب.')),
    h('h2', { text: `الحالات (${cases.length})` }),
    cases.length ? table(['الطالب', 'الكود', 'السبب', 'الحالة', 'المتابعة'], rows) : emptyState('لا توجد حالات مفتوحة.'));
}

/* المحادثات: الطالب يرى محادثته مع وحدة الإرشاد. الموظف يرى كل المحادثات ويرد على الطالب المحدد */
function threadMessages(userId) {
  return db.list('messages', m => m.userId === userId)
    .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}

function sendMessage(userId, by, byName, text) {
  db.insert('messages', { userId, by, byName, text });
}

function bubbleList(msgs, me) {
  if (!msgs.length) return emptyState('لا توجد رسائل بعد.');
  return h('ul', { class: 'list', 'aria-label': 'الرسائل' }, msgs.map(m => h('li', {
    class: 'card ' + (m.by === me ? 'glass' : ''),
    dataset: { by: m.by }
  },
    h('p', { class: 'muted small', text: `${m.byName} — ${fmtDate(m.createdAt)}` }),
    h('p', { text: m.text }))));
}

export function renderConversations(ctx) {
  const user = ctx.user;
  if (!can(user, 'students.view')) {
    /* وضع الطالب */
    const msgs = threadMessages(user.id);
    const input = field({ id: 'cv-text', label: 'اكتب رسالتك لوحدة الإرشاد', multiline: true, rows: 3, required: true, maxlength: 1000 });
    const form = h('form', { class: 'stack', novalidate: true, onsubmit: e => {
      e.preventDefault();
      clearErrors(form);
      if (!ctrl(input).value.trim()) { setFieldError(input, 'اكتب رسالتك'); return; }
      sendMessage(user.id, 'student', user.name, ctrl(input).value.trim());
      toast('تم إرسال الرسالة');
      ctx.refresh();
    } }, input, h('button', { class: 'btn', type: 'submit' }, 'إرسال'));
    return h('section', { class: 'view' },
      h('h1', { tabindex: '-1' }, 'المحادثات'),
      h('p', { class: 'muted', text: 'راسل وحدة الإرشاد. الرد يظهر هنا.' }),
      bubbleList(msgs, 'student'),
      form);
  }

  /* وضع الموظف */
  const withId = ctx.query().get('with');
  const threadIds = [...new Set(db.list('messages').map(m => m.userId))];
  const threads = threadIds.map(uid => {
    const last = threadMessages(uid).slice(-1)[0];
    const who = db.byId('users', uid) || { name: '—' };
    return { uid, name: who.name || '—', last };
  }).sort((a, b) => (b.last.createdAt || '').localeCompare(a.last.createdAt || ''));

  const list = threads.length
    ? h('ul', { class: 'list' }, threads.map(t => h('li', null,
      h('button', { class: 'btn ghost small', type: 'button', 'aria-current': t.uid === withId ? 'true' : null,
        onclick: () => { window.location.hash = `#/conversations?with=${encodeURIComponent(t.uid)}`; } },
      `${t.name}: ${t.last.text.slice(0, 40)}`))))
    : emptyState('لا توجد محادثات بعد.');

  let panel = emptyState('اختر محادثة من القائمة.');
  if (withId) {
    const who = db.byId('users', withId) || { name: 'طالب' };
    const msgs = threadMessages(withId);
    const input = field({ id: 'cv-reply', label: `رد على ${who.name}`, multiline: true, rows: 3, required: true, maxlength: 1000 });
    const form = h('form', { class: 'stack', novalidate: true, onsubmit: e => {
      e.preventDefault();
      clearErrors(form);
      if (!ctrl(input).value.trim()) { setFieldError(input, 'اكتب الرد'); return; }
      const text = ctrl(input).value.trim();
      sendMessage(withId, 'staff', user.name, text);
      notify(withId, 'وصلك رد من وحدة الإرشاد', 'conversations');
      toast('تم إرسال الرد');
      ctx.refresh();
    } }, input, h('button', { class: 'btn', type: 'submit' }, 'إرسال الرد'));
    panel = h('div', { class: 'stack' }, h('h2', { text: who.name }), bubbleList(msgs, 'staff'), form);
  }

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'المحادثات'),
    h('div', { class: 'split' },
      h('div', { class: 'card glass' }, h('h2', { text: 'الرسائل الواردة' }), list),
      h('div', { class: 'card glass' }, panel)));
}
