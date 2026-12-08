/**
 * الأشخاص: المستخدمون والطلاب وأعضاء هيئة التدريس. التحقق من الهوية يتم بالرقم الجامعي مع رقم الهاتف.
 */
import { db } from './db.js';
import { hashPassword, verifyPassword } from './security.js';

export function normalizePhone(value) {
  return String(value || '').replace(/[^\d+]/g, '');
}

export function normalizeCode(value) {
  return String(value || '').trim();
}

export function findUserByEmail(email) {
  const key = String(email || '').trim().toLowerCase();
  return db.find('users', u => (u.email || '').toLowerCase() === key);
}

export function findUserByCode(code) {
  const key = normalizeCode(code);
  return db.find('users', u => u.code === key);
}

/* يطابق الطالب بالرقم الجامعي ورقم الهاتف معاً. لا يكشف أيهما أيضاً عند الفشل. */
export function matchStudent(code, phone) {
  const c = normalizeCode(code);
  const p = normalizePhone(phone);
  if (!c || !p) return null;
  return db.find('students', s => s.code === c && normalizePhone(s.phone) === p);
}

export async function createUser({ name, email, password, role, code, phone, extra }) {
  const passwordHash = await hashPassword(password);
  return db.insert('users', {
    name,
    email: String(email || '').trim().toLowerCase(),
    role,
    code: code || '',
    phone: normalizePhone(phone),
    status: 'active',
    passwordHash,
    ...extra
  });
}

export async function checkPassword(user, password) {
  return verifyPassword(password, user.passwordHash);
}

export async function setPassword(userId, password) {
  const passwordHash = await hashPassword(password);
  return db.update('users', userId, { passwordHash });
}

/* بيانات عامة للعرض فقط (بدون كلمة المرور) */
export function publicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}
