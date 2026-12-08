/**
 * النسخ الاحتياطي المحلي: تصدير كامل البيانات في ملف مشفر بكلمة مرور، واستعادته.
 * التشفير: PBKDF2 لاشتقاق المفتاح، ثم AES-GCM (في core/security.js).
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, download, confirmBox } from '../core/dom.js';
import { db } from '../core/db.js';
import { encryptBackup, decryptBackup } from '../core/security.js';
import { can } from '../core/rbac.js';

const FORMAT = () => FOS.config.backup.format;
const VERSION = () => FOS.config.backup.version;

function pwField(id, label) {
  return field({ id, label, type: 'password', autocomplete: 'off', required: true, hint: `${FOS.config.minPasswordLength} أحرف على الأقل` });
}

function isValidData(data) {
  if (!data || typeof data !== 'object') return false;
  const names = [...db.COLLECTIONS, ...db.OBJECTS];
  return Object.keys(data).every(k => names.includes(k))
    && Object.keys(data).length > 0
    && (!('users' in data) || Array.isArray(data.users));
}

export function renderLocalBackup(ctx) {
  const canManage = can(ctx.user, 'backup.manage');

  /* تصدير */
  const exPw = pwField('bk-ex-pw', 'كلمة مرور الملف');
  const exOut = h('p', { class: 'field-error', role: 'alert' });
  const exForm = h('form', { class: 'stack', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    clearErrors(exForm);
    exOut.textContent = '';
    const pw = ctrl(exPw).value;
    if (pw.length < FOS.config.minPasswordLength) { setFieldError(exPw, `كلمة المرور ${FOS.config.minPasswordLength} أحرف على الأقل`); return; }
    try {
      const plain = JSON.stringify({ exportedAt: new Date().toISOString(), data: db.exportAll() });
      const env = await encryptBackup(plain, pw);
      const file = JSON.stringify({ format: FORMAT(), version: VERSION(), ...env });
      const stamp = new Date().toISOString().slice(0, 10);
      download(`fos-backup-${stamp}.json`, file, 'application/json');
      ctrl(exPw).value = '';
      toast('تم تنزيل النسخة المشفرة');
    } catch (err) {
      exOut.textContent = 'تعذر إنشاء النسخة. حاول مرة أخرى.';
    }
  } }, exPw, h('button', { class: 'btn', type: 'submit', disabled: !canManage }, 'تصدير نسخة مشفرة'), exOut);

  /* استعادة */
  const file = field({ id: 'bk-file', label: 'ملف النسخة الاحتياطية', type: 'file' });
  ctrl(file).setAttribute('accept', '.json,application/json');
  const imPw = pwField('bk-im-pw', 'كلمة مرور الملف');
  const imOut = h('p', { class: 'field-error', role: 'alert' });
  const imForm = h('form', { class: 'stack', novalidate: true, onsubmit: async e => {
    e.preventDefault();
    clearErrors(imForm);
    imOut.textContent = '';
    const f = ctrl(file).files && ctrl(file).files[0];
    if (!f) { setFieldError(file, 'اختر ملف النسخة'); return; }
    if (f.size > 20 * 1024 * 1024) { setFieldError(file, 'الملف أكبر من الحد المسموح'); return; }
    if (!ctrl(imPw).value) { setFieldError(imPw, 'اكتب كلمة مرور الملف'); return; }
    let env;
    try {
      env = JSON.parse(await f.text());
    } catch (err) {
      imOut.textContent = 'هذا الملف ليس نسخة احتياطية صالحة.';
      return;
    }
    if (!env || env.format !== FORMAT() || env.version !== VERSION() || !env.kdf || !env.cipher || !env.data) {
      imOut.textContent = 'هذا الملف ليس نسخة احتياطية من هذه المنصة.';
      return;
    }
    let data;
    try {
      const plain = await decryptBackup(env, ctrl(imPw).value);
      data = JSON.parse(plain).data;
    } catch (err) {
      imOut.textContent = 'كلمة المرور غير صحيحة أو الملف تالف.';
      return;
    }
    if (!isValidData(data)) { imOut.textContent = 'محتوى النسخة غير مكتمل.'; return; }
    const ok = await confirmBox('الاستعادة تستبدل كل البيانات الحالية على هذا الجهاز. هل تريد المتابعة؟', { title: 'استعادة النسخة', danger: true, okText: 'استعادة' });
    if (!ok) return;
    try {
      db.importAll(data);
      toast('تمت الاستعادة. ستُعاد تحميل الصفحة.');
      window.setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      imOut.textContent = 'تعذرت الاستعادة. المساحة المتاحة للمتصفح غير كافية.';
    }
  } }, file, imPw, h('button', { class: 'btn ghost', type: 'submit', disabled: !canManage }, 'استعادة من الملف'), imOut);

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'النسخ الاحتياطي'),
    h('p', { class: 'muted', text: 'البيانات محفوظة في هذا المتصفح. النسخة الاحتياطية ملف مشفر بكلمة مرور تختارها أنت، ولا تُحفظ كلمة المرور في الملف.' }),
    h('div', { class: 'split' },
      h('div', { class: 'card glass' }, h('h2', { text: 'تصدير' }), exForm),
      h('div', { class: 'card glass' }, h('h2', { text: 'استعادة' }), imForm)));
}
