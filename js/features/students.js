/**
 * الطلاب: بحث عن طالب، وإدارة الطلاب (إضافة، تعديل، استيراد من ملف Excel)، وأعضاء هيئة التدريس.
 * مكتبة Excel تُحمّل فقط عند استيراد ملف، ولا تُحمّل مع بقية الصفحات.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, table, emptyState, badge, normalizeDigits, confirmBox } from '../core/dom.js';
import { db, newId } from '../core/db.js';
import { can } from '../core/rbac.js';
import { normalizePhone } from '../core/people.js';

const LEVELS = [1, 2, 3, 4];

function programOptions() {
  const list = (window.FOS_SEED && FOS_SEED.programs) || [];
  return list.map(p => ({ value: p.nameAr, label: p.nameAr }));
}

function advisorName(code) {
  const map = db.get('assignments');
  const uid = map && map[code];
  const u = uid ? db.byId('users', uid) : null;
  return u ? u.name : '—';
}

function studentDetail(s) {
  const reqs = db.list('requests', r => r.studentCode === s.code).length;
  const trs = db.list('transcripts', t => t.code === s.code).length;
  return h('div', { class: 'stack' },
    h('dl', { class: 'kv' },
      h('dt', { text: 'الاسم' }), h('dd', { text: s.name }),
      h('dt', { text: 'الكود' }), h('dd', { text: s.code }),
      h('dt', { text: 'الهاتف' }), h('dd', { text: s.phone || '—' }),
      h('dt', { text: 'البرنامج' }), h('dd', { text: s.program || '—' }),
      h('dt', { text: 'المستوى' }), h('dd', { text: String(s.level || '—') }),
      h('dt', { text: 'المرشد' }), h('dd', { text: advisorName(s.code) })),
    h('p', { text: `عدد الطلبات: ${reqs}، عدد السجلات المرفوعة: ${trs}` }));
}

export function renderStudentsSearch(ctx) {
  const input = field({ id: 'ss-q', label: 'ابحث بالاسم أو الكود أو الهاتف', maxlength: 80 });
  const out = h('div', { class: 'stack', 'aria-live': 'polite' });
  const run = () => {
    const q = normalizeDigits(ctrl(input).value).trim().toLowerCase();
    out.textContent = '';
    if (!q) { out.append(emptyState('اكتب ما تبحث عنه.')); return; }
    const found = db.list('students', s => [s.name, s.code, s.phone].some(v => normalizeDigits(v).toLowerCase().includes(q)));
    if (!found.length) { out.append(emptyState('لا توجد نتائج.')); return; }
    out.append(table(['الاسم', 'الكود', 'البرنامج', 'المستوى', ''], found.map(s => [
      s.name, s.code, s.program || '', String(s.level || ''),
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => ctx.openSheet('بيانات الطالب', studentDetail(s)) }, 'عرض')
    ])));
  };
  const form = h('form', { class: 'row wrap end', role: 'search', onsubmit: e => { e.preventDefault(); run(); } }, input,
    h('button', { class: 'btn', type: 'submit' }, 'بحث'));
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'البحث عن طالب'), form, out);
}

/* تحميل مكتبة Excel عند الحاجة فقط */
let xlsxReady = null;
function loadXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!xlsxReady) {
    xlsxReady = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = FOS.config.templates.xlsxLib;
      s.onload = () => resolve(window.XLSX);
      s.onerror = () => { xlsxReady = null; reject(new Error('xlsx')); };
      document.head.append(s);
    });
  }
  return xlsxReady;
}

function importRows(rows) {
  const existing = db.get('students');
  let added = 0;
  let updated = 0;
  let skipped = 0;
  const next = existing.slice();
  for (const r of rows) {
    const code = String(r.code || r['الكود'] || r['الرقم الجامعي'] || '').trim();
    const name = String(r.name || r['الاسم'] || '').trim();
    if (!code || !name) { skipped += 1; continue; }
    const rec = {
      code, name,
      phone: normalizePhone(r.phone || r['الهاتف'] || ''),
      program: String(r.program || r['البرنامج'] || '').trim(),
      level: Number(r.level || r['المستوى'] || 0) || null
    };
    const idx = next.findIndex(s => s.code === code);
    if (idx >= 0) { next[idx] = { ...next[idx], ...rec, updatedAt: new Date().toISOString() }; updated += 1; }
    else { next.push({ id: newId('st-'), createdAt: new Date().toISOString(), ...rec }); added += 1; }
  }
  db.replace('students', next);
  return { added, updated, skipped };
}

export function renderStudentsMgmt(ctx) {
  const list = db.list('students').sort((a, b) => String(a.code).localeCompare(String(b.code)));
  const canEdit = can(ctx.user, 'students.edit');
  const canCreate = can(ctx.user, 'students.create');

  const name = field({ id: 'sm-name', label: 'الاسم', required: true, maxlength: 120 });
  const code = field({ id: 'sm-code', label: 'الرقم الجامعي', required: true, dir: 'ltr', inputmode: 'numeric', maxlength: 20 });
  const phone = field({ id: 'sm-phone', label: 'رقم الهاتف', required: true, dir: 'ltr', inputmode: 'tel', maxlength: 20 });
  const program = field({ id: 'sm-prog', label: 'البرنامج', required: true, options: programOptions() });
  const level = field({ id: 'sm-level', label: 'المستوى', options: LEVELS.map(l => ({ value: String(l), label: `المستوى ${l}` })) });
  const addForm = h('form', { class: 'stack', novalidate: true, onsubmit: e => {
    e.preventDefault();
    clearErrors(addForm);
    let ok = true;
    if (!ctrl(name).value.trim()) ok = setFieldError(name, 'اكتب الاسم') && ok;
    if (!ctrl(code).value.trim()) ok = setFieldError(code, 'اكتب الرقم الجامعي') && ok;
    if (!normalizePhone(ctrl(phone).value)) ok = setFieldError(phone, 'اكتب رقم الهاتف') && ok;
    if (!ok) return;
    if (db.find('students', s => s.code === ctrl(code).value.trim())) { setFieldError(code, 'هذا الرقم الجامعي مسجل بالفعل'); return; }
    db.insert('students', {
      name: ctrl(name).value.trim(), code: ctrl(code).value.trim(), phone: normalizePhone(ctrl(phone).value),
      program: ctrl(program).value, level: Number(ctrl(level).value) || null
    });
    toast('تمت إضافة الطالب');
    ctx.refresh();
  } }, name, code, phone, program, level, h('button', { class: 'btn', type: 'submit', disabled: !canCreate }, 'إضافة طالب'));

  const file = field({ id: 'sm-file', label: 'استيراد من ملف Excel', type: 'file', hint: 'الأعمدة: الكود، الاسم، الهاتف، البرنامج، المستوى' });
  ctrl(file).setAttribute('accept', '.xlsx,.xls,.csv');
  const importOut = h('p', { class: 'muted', role: 'status' });
  const importBtn = h('button', { class: 'btn ghost', type: 'button', disabled: !canCreate, onclick: async () => {
    const f = ctrl(file).files && ctrl(file).files[0];
    if (!f) { setFieldError(file, 'اختر ملفاً أولاً'); return; }
    if (f.size > 5 * 1024 * 1024) { setFieldError(file, 'حجم الملف يجب أن يكون حتى 5 ميجابايت'); return; }
    importOut.textContent = 'جاري قراءة الملف...';
    try {
      const XLSX = await loadXlsx();
      const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      const res = importRows(rows);
      importOut.textContent = `أُضيف ${res.added}، وحُدّث ${res.updated}، وتم تجاهل ${res.skipped} صفاً بلا بيانات كافية.`;
      toast('تم الاستيراد');
      ctx.refresh();
    } catch (err) {
      importOut.textContent = 'تعذر قراءة هذا الملف. تأكد من أنه بنفس نموذج الاستيراد.';
    }
  } }, 'استيراد');

  const rows = list.map(s => [
    s.name, s.code, s.program || '', String(s.level || ''),
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => ctx.openSheet('بيانات الطالب', studentDetail(s)) }, 'عرض'),
      canEdit ? h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
        const ok = await confirmBox(`حذف الطالب ${s.name}؟`, { title: 'حذف الطالب', danger: true, okText: 'حذف' });
        if (ok) { db.remove('students', s.id); toast('تم الحذف'); ctx.refresh(); }
      } }, 'حذف') : null)
  ]);

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'إدارة الطلاب'),
    h('div', { class: 'split' },
      h('div', { class: 'card glass' }, h('h2', { text: 'إضافة طالب' }), addForm),
      h('div', { class: 'card glass' }, h('h2', { text: 'استيراد جماعي' }),
        h('p', null, 'تحميل النموذج: ', h('a', { href: FOS.config.templates.advisingSheet, download: '' }, 'نموذج الاستيراد')),
        file, h('div', { class: 'row wrap' }, importBtn), importOut)),
    h('h2', { text: `الطلاب (${list.length})` }),
    list.length ? table(['الاسم', 'الكود', 'البرنامج', 'المستوى', ''], rows) : emptyState('لا يوجد طلاب بعد.'));
}

let facultyCache = null;
export async function loadFaculty() {
  if (facultyCache) return facultyCache;
  const res = await fetch('data/faculty-members.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('faculty');
  const data = await res.json();
  facultyCache = data.members || [];
  return facultyCache;
}

export function renderFacultyManagement(ctx) {
  const out = h('div', { class: 'stack', 'aria-live': 'polite' }, h('p', { class: 'muted', text: 'جاري تحميل القائمة...' }));
  const input = field({ id: 'fm-q', label: 'ابحث بالاسم أو القسم', maxlength: 80 });
  const draw = list => {
    const q = normalizeDigits(ctrl(input).value).trim().toLowerCase();
    const found = q ? list.filter(m => [m.name, m.department].some(v => String(v || '').toLowerCase().includes(q))) : list;
    out.textContent = '';
    out.append(h('p', { class: 'muted', text: `عدد الأعضاء: ${list.length}، المعروض: ${found.length}` }));
    out.append(found.length ? table(['الاسم', 'القسم'], found.slice(0, 200).map(m => [m.name, m.department || ''])) : emptyState('لا توجد نتائج.'));
  };
  loadFaculty().then(list => {
    draw(list);
    ctrl(input).addEventListener('input', () => draw(list));
  }).catch(() => {
    out.textContent = '';
    out.append(emptyState('تعذر تحميل القائمة الآن. حاول لاحقاً.'));
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'أعضاء هيئة التدريس'),
    input, out);
}

export function advisorBadge(code) {
  return badge(advisorName(code), 'b-info');
}
