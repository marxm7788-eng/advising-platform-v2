/**
 * الدخول والتسجيل وأول تشغيل.
 * - أول تشغيل: لا يوجد حساب مدير، فتظهر صفحة تعيين كلمة مرور المدير (لا توجد كلمة افتراضية).
 * - الطالب يسجل بالاسم والرقم الجامعي والهاتف، ويطابق السجل الموجود في الكلية.
 * - الدخول: البريد الإلكتروني للموظفين، والرقم الجامعي للطلاب.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast } from '../core/dom.js';
import { db } from '../core/db.js';
import { createUser, checkPassword, findUserByEmail, findUserByCode, matchStudent, normalizePhone } from '../core/people.js';

export function passwordStrength(pw) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^\w\s]/.test(pw) || /[؀-ۿ]/.test(pw) && pw.length >= 10) score += 1;
  return Math.min(score, 4);
}

const STRENGTH_TEXT = ['ضعيفة جداً', 'ضعيفة', 'متوسطة', 'جيدة', 'قوية'];

function strengthMeter(input) {
  const label = h('p', { class: 'hint', 'aria-live': 'polite' });
  const bar = h('div', { class: 'meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '4', 'aria-valuenow': '0', 'aria-label': 'قوة كلمة المرور' },
    h('span', null));
  const update = () => {
    const s = passwordStrength(input.value);
    bar.firstChild.style.width = `${(s / 4) * 100}%`;
    bar.setAttribute('aria-valuenow', String(s));
    label.textContent = input.value ? `قوة كلمة المرور: ${STRENGTH_TEXT[s]}` : '';
  };
  input.addEventListener('input', update);
  return h('div', { class: 'strength' }, bar, label);
}

function passwordField(id, label, opts = {}) {
  const wrap = field({ id, label, type: 'password', required: true, autocomplete: opts.autocomplete, hint: opts.hint, maxlength: 128 });
  return wrap;
}

/* صفحة أول تشغيل: تعيين كلمة مرور لمدير النظام */
export function renderSetup(onDone) {
  const name = field({ id: 'setup-name', label: 'اسم مدير النظام', required: true, autocomplete: 'name', maxlength: 80 });
  const email = field({ id: 'setup-email', label: 'البريد الإلكتروني', type: 'email', required: true, autocomplete: 'email', dir: 'ltr', maxlength: 120 });
  const pw = passwordField('setup-pw', 'كلمة مرور المدير', { autocomplete: 'new-password', hint: '8 أحرف على الأقل' });
  const pw2 = passwordField('setup-pw2', 'تأكيد كلمة المرور', { autocomplete: 'new-password' });
  const meter = strengthMeter(ctrl(pw));
  const form = h('form', { class: 'stack', novalidate: true },
    h('p', { class: 'lead' }, 'أول تشغيل للمنصة. أنشئ حساب مدير النظام بكلمة مرور خاصة بك. لا توجد كلمة مرور افتراضية.'),
    name, email, pw, meter, pw2,
    h('button', { class: 'btn', type: 'submit' }, 'إنشاء الحساب والدخول'));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors(form);
    let ok = true;
    if (!ctrl(name).value.trim()) ok = setFieldError(name, 'اكتب الاسم') && false;
    if (!/^\S+@\S+\.\S+$/.test(ctrl(email).value.trim())) ok = setFieldError(email, 'اكتب بريداً إلكترونياً صحيحاً') && false;
    if (ctrl(pw).value.length < 8) ok = setFieldError(pw, 'كلمة المرور 8 أحرف على الأقل') && false;
    if (ctrl(pw2).value !== ctrl(pw).value) ok = setFieldError(pw2, 'كلمتا المرور غير متطابقتين') && false;
    if (!ok) return;
    const admin = await createUser({
      name: ctrl(name).value.trim(), email: ctrl(email).value.trim(),
      password: ctrl(pw).value, role: 'admin', extra: { system: true }
    });
    toast('تم إنشاء حساب مدير النظام');
    onDone(admin);
  });
  return h('section', { class: 'auth-panel glass reveal' },
    h('h2', { tabindex: '-1' }, 'إعداد مدير النظام'), form);
}

/* تسجيل الدخول */
export function renderLogin(onDone) {
  const id = field({ id: 'login-id', label: 'البريد الإلكتروني أو الرقم الجامعي', required: true, autocomplete: 'username', dir: 'ltr', maxlength: 120 });
  const pw = passwordField('login-pw', 'كلمة المرور', { autocomplete: 'current-password' });
  const form = h('form', { class: 'stack', novalidate: true }, id, pw,
    h('p', { class: 'hint' }, 'ينتهي الدخول تلقائياً بعد 30 دقيقة من عدم النشاط.'),
    h('button', { class: 'btn', type: 'submit' }, 'دخول'));
  const status = h('p', { class: 'field-error', role: 'alert' });
  form.append(status);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors(form);
    status.textContent = '';
    const key = ctrl(id).value.trim();
    if (!key) { setFieldError(id, 'اكتب البريد أو الرقم الجامعي'); return; }
    if (!ctrl(pw).value) { setFieldError(pw, 'اكتب كلمة المرور'); return; }
    const user = /@/.test(key) ? findUserByEmail(key) : findUserByCode(key);
    const valid = user ? await checkPassword(user, ctrl(pw).value) : false;
    if (!valid || user.status === 'suspended') {
      status.textContent = 'البيانات غير صحيحة أو الحساب موقوف.';
      return;
    }
    onDone(user);
  });
  return h('section', { class: 'auth-panel glass reveal' },
    h('h2', { tabindex: '-1' }, 'تسجيل الدخول'), form);
}

/* تسجيل طالب جديد: يطابق السجل بالرقم الجامعي والهاتف معاً */
export function renderRegister(onDone) {
  const name = field({ id: 'reg-name', label: 'الاسم الكامل', required: true, autocomplete: 'name', maxlength: 100 });
  const code = field({ id: 'reg-code', label: 'الرقم الجامعي (كود الطالب)', required: true, inputmode: 'numeric', dir: 'ltr', maxlength: 20 });
  const phone = field({ id: 'reg-phone', label: 'رقم الهاتف المسجل بالكلية', type: 'tel', required: true, autocomplete: 'tel', dir: 'ltr', maxlength: 20 });
  const pw = passwordField('reg-pw', 'كلمة المرور', { autocomplete: 'new-password', hint: '8 أحرف على الأقل' });
  const pw2 = passwordField('reg-pw2', 'تأكيد كلمة المرور', { autocomplete: 'new-password' });
  const meter = strengthMeter(ctrl(pw));
  const status = h('p', { class: 'field-error', role: 'alert' });
  const form = h('form', { class: 'stack', novalidate: true },
    name, code, phone, pw, meter, pw2, status,
    h('button', { class: 'btn', type: 'submit' }, 'إنشاء الحساب'));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    clearErrors(form);
    status.textContent = '';
    let ok = true;
    if (!ctrl(name).value.trim()) ok = setFieldError(name, 'اكتب الاسم') && false;
    if (!ctrl(code).value.trim()) ok = setFieldError(code, 'اكتب الرقم الجامعي') && false;
    if (normalizePhone(ctrl(phone).value).length < 10) ok = setFieldError(phone, 'اكتب رقم هاتف صحيحاً') && false;
    if (ctrl(pw).value.length < 8) ok = setFieldError(pw, 'كلمة المرور 8 أحرف على الأقل') && false;
    if (ctrl(pw2).value !== ctrl(pw).value) ok = setFieldError(pw2, 'كلمتا المرور غير متطابقتين') && false;
    if (!ok) return;
    const student = matchStudent(ctrl(code).value, ctrl(phone).value);
    const taken = findUserByCode(ctrl(code).value);
    if (!student || taken) {
      /* رسالة عامة لا تكشف أي البيانات غير مطابقة */
      status.textContent = 'تعذر التحقق من البيانات. تأكد من الرقم الجامعي ورقم الهاتف المسجلين بالكلية.';
      return;
    }
    const user = await createUser({
      name: ctrl(name).value.trim(), email: '', password: ctrl(pw).value,
      role: 'student', code: student.code, phone: student.phone,
      extra: { studentId: student.id }
    });
    toast('تم إنشاء الحساب. أهلاً بك');
    onDone(user);
  });
  return h('section', { class: 'auth-panel glass reveal' },
    h('h2', { tabindex: '-1' }, 'تسجيل طالب جديد'), form);
}

/* تبويب الدخول والتسجيل */
export function renderAuthTabs(onDone) {
  const hasAdmin = db.find('users', u => u.role === 'admin');
  if (!hasAdmin) return renderSetup(onDone);
  let mode = 'login';
  const holder = h('div', { class: 'auth-holder' });
  const tabLogin = h('button', { class: 'tab', role: 'tab', 'aria-selected': 'true', type: 'button' }, 'دخول');
  const tabReg = h('button', { class: 'tab', role: 'tab', 'aria-selected': 'false', type: 'button' }, 'طالب جديد');
  const draw = () => {
    holder.textContent = '';
    holder.append(mode === 'login' ? renderLogin(onDone) : renderRegister(onDone));
    tabLogin.setAttribute('aria-selected', String(mode === 'login'));
    tabReg.setAttribute('aria-selected', String(mode === 'register'));
  };
  tabLogin.addEventListener('click', () => { mode = 'login'; draw(); });
  tabReg.addEventListener('click', () => { mode = 'register'; draw(); });
  draw();
  return h('div', { class: 'stack' },
    h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'طريقة الدخول' }, tabLogin, tabReg),
    holder);
}
