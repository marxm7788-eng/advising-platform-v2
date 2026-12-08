/**
 * السجل الدراسي: رفع ملف التفصيلي (PDF أو PNG أو JPG فقط، حتى 5 ميجابايت).
 * فحوص: الامتداد، توقيع الملف (أول بايتات الملف)، الحجم، ومطابقة الكود مع الطالب.
 * يُحفظ اسم الملف ونوعه وحجمه وبصمته (SHA-256)، ولا يُحفظ محتوى الملف داخل المتصفح.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, table, emptyState, fmtDate } from '../core/dom.js';
import { db } from '../core/db.js';
import { sha256Hex } from '../core/security.js';
import { can } from '../core/rbac.js';

const MAX = (window.FOS && FOS.config && FOS.config.transcript && FOS.config.transcript.maxBytes) || (5 * 1024 * 1024);
const TYPES = {
  pdf: { mime: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46] },
  png: { mime: 'image/png', magic: [0x89, 0x50, 0x4e, 0x47] },
  jpg: { mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  jpeg: { mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] }
};

function extOf(name) {
  const m = /\.([a-z0-9]+)$/i.exec(name || '');
  return m ? m[1].toLowerCase() : '';
}

function magicOk(buffer, expected) {
  const head = new Uint8Array(buffer.slice(0, expected.length));
  return expected.every((b, i) => head[i] === b);
}

export function renderTranscript(ctx) {
  const code = field({ id: 'tr-code', label: 'الرقم الجامعي (يجب أن يطابق حسابك)', required: true, inputmode: 'numeric', dir: 'ltr', maxlength: 20, value: ctx.user.code || '' });
  const file = field({ id: 'tr-file', label: 'ملف السجل التفصيلي', type: 'file', required: true, hint: 'PDF أو PNG أو JPG، حتى 5 ميجابايت' });
  const input = ctrl(file);
  input.setAttribute('accept', '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg');
  const status = h('p', { class: 'field-error', role: 'alert' });
  const form = h('form', { class: 'stack', novalidate: true }, code, file, status,
    h('button', { class: 'btn', type: 'submit' }, 'رفع السجل'));

  form.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors(form);
    status.textContent = '';
    const f = input.files && input.files[0];
    if (!f) { setFieldError(file, 'اختر ملفاً'); return; }
    if (ctrl(code).value.trim() !== (ctx.user.code || '')) { setFieldError(code, 'الرقم الجامعي لا يطابق حسابك'); return; }
    const ext = extOf(f.name);
    const type = TYPES[ext];
    if (!type) { setFieldError(file, 'نوع الملف غير مسموح. ارفع PDF أو PNG أو JPG'); return; }
    if (f.size <= 0 || f.size > MAX) { setFieldError(file, 'حجم الملف يجب أن يكون حتى 5 ميجابايت'); return; }
    const buffer = await f.arrayBuffer();
    if (!magicOk(buffer, type.magic)) { setFieldError(file, 'محتوى الملف لا يطابق امتداده'); return; }
    const fingerprint = await sha256Hex(buffer);
    db.insert('transcripts', {
      userId: ctx.user.id, code: ctx.user.code || '', name: f.name,
      kind: ext === 'jpeg' ? 'jpg' : ext, mime: type.mime, size: f.size, fingerprint
    });
    toast('تم رفع السجل الدراسي');
    ctx.refresh();
  });

  const mine = db.list('transcripts', t => t.userId === ctx.user.id);
  const list = mine.length
    ? table(['الملف', 'النوع', 'الحجم', 'تاريخ الرفع', 'البصمة'], mine.map(t => [
      t.name, t.kind, `${Math.round(t.size / 1024)} ك.ب`, fmtDate(t.createdAt), h('code', { class: 'fp', text: t.fingerprint.slice(0, 12) })
    ]))
    : emptyState('لم ترفع سجلاً بعد.');

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'السجل الدراسي'),
    h('div', { class: 'split' },
      h('div', { class: 'card glass' }, h('h2', { text: 'رفع سجل جديد' }), form),
      h('div', { class: 'card glass' }, h('h2', { text: 'سجلاتي المرفوعة' }), list)));
}

export function renderTranscriptCenter(ctx) {
  if (!can(ctx.user, 'students.view')) return emptyState('لا تملك صلاحية عرض هذه الصفحة.');
  const all = db.list('transcripts').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'مركز السجلات الدراسية'),
    all.length
      ? table(['الطالب', 'الكود', 'الملف', 'تاريخ الرفع', 'البصمة'], all.map(t => {
        const student = db.find('users', u => u.id === t.userId);
        return [student ? student.name : '', t.code, t.name, fmtDate(t.createdAt), h('code', { class: 'fp', text: t.fingerprint.slice(0, 12) })];
      }))
      : emptyState('لا توجد سجلات مرفوعة.'));
}
