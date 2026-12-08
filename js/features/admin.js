/**
 * الإدارة: المستخدمون، الأدوار والصلاحيات، الفترات الأكاديمية، إسناد المرشدين، والإعلانات والمحتوى.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, table, emptyState, badge, fmtDate, choiceGroup, chosenValues, confirmBox } from '../core/dom.js';
import { db } from '../core/db.js';
import { can, roleName } from '../core/rbac.js';

/* المستخدمون: تغيير الدور، وإيقاف الحساب وتفعيله */
export function renderUsersMgmt(ctx) {
  const me = ctx.user;
  const canEdit = can(me, 'users.manage');
  const roles = db.list('roles');
  const users = db.list('users').sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  const rows = users.map(u => {
    const sel = field({ id: `um-role-${u.id}`, label: 'الدور', value: u.role,
      options: roles.map(r => ({ value: r.id, label: r.name })) });
    const isMe = u.id === me.id;
    const save = h('button', { class: 'btn small', type: 'button', disabled: !canEdit || isMe, onclick: () => {
      db.update('users', u.id, { role: ctrl(sel).value });
      toast('تم حفظ الدور');
      ctx.refresh();
    } }, 'حفظ الدور');
    const toggle = h('button', { class: 'btn small ghost', type: 'button', disabled: !canEdit || isMe || u.role === 'admin', onclick: async () => {
      const suspend = u.status !== 'suspended';
      const ok = await confirmBox(suspend ? `إيقاف حساب ${u.name}؟` : `تفعيل حساب ${u.name}؟`, { title: suspend ? 'إيقاف الحساب' : 'تفعيل الحساب', danger: suspend, okText: suspend ? 'إيقاف' : 'تفعيل' });
      if (!ok) return;
      db.update('users', u.id, { status: suspend ? 'suspended' : 'active' });
      toast(suspend ? 'تم إيقاف الحساب' : 'تم تفعيل الحساب');
      ctx.refresh();
    } }, u.status === 'suspended' ? 'تفعيل' : 'إيقاف');
    return [u.name, u.email || u.code || '—', h('div', { class: 'stack' }, sel, save),
      u.status === 'suspended' ? badge('موقوف', 'b-bad') : badge('نشط', 'b-ok'), toggle];
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'المستخدمون'),
    h('p', { class: 'muted', text: 'لا يمكن تغيير دورك أو إيقاف حسابك من هنا.' }),
    users.length ? table(['الاسم', 'الدخول', 'الدور', 'الحالة', ''], rows) : emptyState('لا يوجد مستخدمون.'));
}

/* الأدوار: الصفحات والإجراءات لكل دور. دور مدير النظام ثابت ولا يُعدّل */
export function renderRolesMgmt(ctx) {
  const canEdit = can(ctx.user, 'roles.manage');
  const pages = window.FOS_ROLES.pages;
  const actions = window.FOS_ROLES.actions;
  const roles = db.list('roles');
  const blocks = roles.map(r => {
    if (r.id === 'admin') {
      return h('article', { class: 'card glass' }, h('h2', { text: r.name }),
        h('p', { class: 'muted', text: 'مدير النظام يملك كل الصفحات والإجراءات دائماً.' }));
    }
    const pageGroup = `rp-${r.id}`;
    const actGroup = `ra-${r.id}`;
    const pageBox = choiceGroup({ legend: 'الصفحات', type: 'checkbox', name: pageGroup,
      options: pages.map(p => ({ value: p.id, label: p.title })), selected: r.pages || [] });
    const actBox = choiceGroup({ legend: 'الإجراءات', type: 'checkbox', name: actGroup,
      options: actions.map(a => ({ value: a.id, label: a.label })), selected: Object.keys(r.actions || {}).filter(k => r.actions[k]) });
    const save = h('button', { class: 'btn', type: 'button', disabled: !canEdit, onclick: () => {
      const pageIds = chosenValues(pageBox, pageGroup);
      const actIds = chosenValues(actBox, actGroup);
      db.update('roles', r.id, {
        pages: pageIds,
        actions: Object.fromEntries(actIds.map(id => [id, true]))
      });
      toast('تم حفظ الدور');
      ctx.refresh();
    } }, 'حفظ');
    return h('article', { class: 'card glass' }, h('h2', { text: r.name }), pageBox, actBox, save);
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'إدارة الأدوار'),
    h('div', { class: 'stack' }, blocks));
}

/* الفترات: فتح وإغلاق كل نموذج */
export function renderPeriods(ctx) {
  const canEdit = can(ctx.user, 'periods.manage');
  const forms = (window.FOS_SEED && FOS_SEED.formTypes) || [];
  const current = db.get('periods');
  const boxes = forms.map(f => {
    const id = `pd-${f.id}`;
    const box = h('input', { id, type: 'checkbox', checked: current[f.id] !== false, disabled: !canEdit });
    return h('div', { class: 'row' }, box, h('label', { for: id }, f.nameAr));
  });
  const save = h('button', { class: 'btn', type: 'button', disabled: !canEdit, onclick: () => {
    const next = {};
    forms.forEach(f => { next[f.id] = document.getElementById(`pd-${f.id}`).checked; });
    db.replace('periods', next);
    toast('تم حفظ الفترات');
    ctx.refresh();
  } }, 'حفظ الفترات');
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'الفترات الأكاديمية'),
    h('p', { class: 'muted', text: 'الفترة المغلقة تمنع تقديم النموذج من الطالب.' }),
    h('fieldset', { class: 'card glass stack' }, h('legend', { class: 'label', text: 'النماذج المفتوحة' }), boxes),
    save);
}

/* إسناد المرشدين: لكل طالب مرشد واحد من الموظفين */
export function renderAssignments(ctx) {
  const canEdit = can(ctx.user, 'assignments.manage');
  const staff = db.list('users', u => u.role !== 'student' && u.status !== 'suspended');
  const students = db.list('students').sort((a, b) => String(a.code).localeCompare(String(b.code)));
  const map = db.get('assignments');
  const pick = field({ id: 'as-student', label: 'الطالب', options: students.map(s => ({ value: s.code, label: `${s.name} (${s.code})` })) });
  const adv = field({ id: 'as-advisor', label: 'المرشد', options: [{ value: '', label: 'بدون مرشد' }].concat(staff.map(u => ({ value: u.id, label: `${u.name} — ${roleName(u.role)}` }))) });
  const draw = () => {
    const code = ctrl(pick).value;
    if (code) ctrl(adv).value = map[code] || '';
  };
  ctrl(pick).addEventListener('change', draw);
  const saveBtn = h('button', { class: 'btn', type: 'button', disabled: !canEdit || !students.length, onclick: () => {
    const code = ctrl(pick).value;
    const uid = ctrl(adv).value;
    const next = { ...db.get('assignments') };
    if (uid) next[code] = uid; else delete next[code];
    db.replace('assignments', next);
    toast('تم حفظ الإسناد');
    ctx.refresh();
  } }, 'حفظ الإسناد');
  const rows = students.map(s => [s.name, s.code, (db.byId('users', map[s.code]) || {}).name || '—']);
  draw();
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'إسناد المرشدين'),
    students.length
      ? h('div', { class: 'card glass stack' }, pick, adv, saveBtn)
      : emptyState('أضف طلاباً أولاً من إدارة الطلاب.'),
    h('h2', { text: 'الإسناد الحالي' }),
    students.length ? table(['الطالب', 'الكود', 'المرشد'], rows) : null);
}

/* الإعلانات والمحتوى الظاهر في الصفحة الرئيسية */
export function renderSiteContent(ctx) {
  const canEdit = can(ctx.user, 'content.manage');
  const content = db.get('siteContent');
  const fields = [
    ['heroTitle', 'عنوان الصفحة الرئيسية'], ['heroSubtitle', 'العنوان الفرعي'], ['heroDesc', 'وصف قصير'],
    ['portalTitle', 'اسم البوابة'], ['portalSub', 'اسم الجامعة في البوابة'], ['portalDesc', 'وصف البوابة']
  ];
  const inputs = fields.map(([k, label]) => field({ id: `sc-${k}`, label, value: content[k] || '', maxlength: 200 }));
  const saveContent = h('button', { class: 'btn', type: 'button', disabled: !canEdit, onclick: () => {
    const next = {};
    fields.forEach(([k], i) => { next[k] = ctrl(inputs[i]).value.trim(); });
    db.replace('siteContent', next);
    toast('تم حفظ المحتوى');
    ctx.refresh();
  } }, 'حفظ المحتوى');

  const title = field({ id: 'an-title', label: 'عنوان الإعلان', required: true, maxlength: 150 });
  const body = field({ id: 'an-body', label: 'نص الإعلان', multiline: true, rows: 3, required: true, maxlength: 1000 });
  const addForm = h('form', { class: 'stack', novalidate: true, onsubmit: e => {
    e.preventDefault();
    clearErrors(addForm);
    let ok = true;
    if (!ctrl(title).value.trim()) ok = setFieldError(title, 'اكتب العنوان') && ok;
    if (!ctrl(body).value.trim()) ok = setFieldError(body, 'اكتب نص الإعلان') && ok;
    if (!ok) return;
    db.insert('announcements', { title: ctrl(title).value.trim(), body: ctrl(body).value.trim(), date: new Date().toISOString().slice(0, 10) });
    toast('تم نشر الإعلان');
    ctx.refresh();
  } }, title, body, h('button', { class: 'btn', type: 'submit', disabled: !canEdit }, 'نشر الإعلان'));

  const list = db.list('announcements').sort((a, b) => (b.createdAt || b.date || '').localeCompare(a.createdAt || a.date || ''));
  const rows = list.map(a => [a.title, fmtDate(a.createdAt || a.date, false) || a.date || '',
    h('button', { class: 'btn small danger', type: 'button', disabled: !canEdit, onclick: async () => {
      const ok = await confirmBox(`حذف الإعلان "${a.title}"؟`, { title: 'حذف الإعلان', danger: true, okText: 'حذف' });
      if (ok) { db.remove('announcements', a.id); toast('تم الحذف'); ctx.refresh(); }
    } }, 'حذف')]);

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'الإعلانات والمعلومات'),
    h('div', { class: 'split' },
      h('div', { class: 'card glass stack' }, h('h2', { text: 'نص الصفحة الرئيسية' }), ...inputs, saveContent),
      h('div', { class: 'card glass stack' }, h('h2', { text: 'إعلان جديد' }), addForm)),
    h('h2', { text: 'الإعلانات المنشورة' }),
    list.length ? table(['العنوان', 'التاريخ', ''], rows) : emptyState('لا توجد إعلانات.'));
}
