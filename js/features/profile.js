/**
 * بياناتي: عرض بيانات الحساب، وتغيير كلمة المرور (تتحقق من الحالية أولاً، ولا تُخزن إلا التجزئة).
 */
import { h, field, ctrl, setFieldError, clearErrors, toast } from '../core/dom.js';
import { db } from '../core/db.js';
import { checkPassword, setPassword } from '../core/people.js';
import { roleName } from '../core/rbac.js';
import { passwordStrength } from './auth.js';

export function renderProfile(ctx) {
  const user = ctx.user;
  const current = field({ id: 'pf-cur', label: 'كلمة المرور الحالية', type: 'password', autocomplete: 'current-password', required: true });
  const next = field({ id: 'pf-new', label: 'كلمة المرور الجديدة', type: 'password', autocomplete: 'new-password', required: true, hint: `${FOS.config.minPasswordLength} أحرف على الأقل` });
  const confirm = field({ id: 'pf-conf', label: 'تأكيد كلمة المرور الجديدة', type: 'password', autocomplete: 'new-password', required: true });
  const result = h('p', { class: 'field-error', role: 'alert' });

  const form = h('form', { class: 'stack', novalidate: true }, current, next, confirm, result,
    h('button', { class: 'btn', type: 'submit' }, 'تغيير كلمة المرور'));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors(form);
    result.textContent = '';
    const cur = ctrl(current).value;
    const pw = ctrl(next).value;
    if (!cur) { setFieldError(current, 'اكتب كلمة المرور الحالية'); return; }
    if (pw.length < FOS.config.minPasswordLength) { setFieldError(next, `كلمة المرور يجب أن تكون ${FOS.config.minPasswordLength} أحرف على الأقل`); return; }
    if (passwordStrength(pw) < 2) { setFieldError(next, 'كلمة المرور ضعيفة. أضف أرقاماً أو حروفاً كبيرة'); return; }
    if (pw !== ctrl(confirm).value) { setFieldError(confirm, 'كلمتا المرور غير متطابقتين'); return; }
    const fresh = db.byId('users', user.id);
    if (!fresh || !(await checkPassword(fresh, cur))) {
      result.textContent = 'كلمة المرور الحالية غير صحيحة.';
      return;
    }
    await setPassword(user.id, pw);
    toast('تم تغيير كلمة المرور');
    form.reset();
  });

  const rows = [
    ['الاسم', user.name],
    ['البريد الإلكتروني', user.email || '—'],
    ['الرقم الجامعي', user.code || '—'],
    ['الدور', roleName(user.role)]
  ];
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'بياناتي'),
    h('div', { class: 'split' },
      h('div', { class: 'card glass' }, h('h2', { text: 'بيانات الحساب' }),
        h('dl', { class: 'kv' }, rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v })]))),
      h('div', { class: 'card glass' }, h('h2', { text: 'تغيير كلمة المرور' }), form)));
}
