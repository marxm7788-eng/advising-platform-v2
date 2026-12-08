/**
 * الصلاحيات: الصفحات والإجراءات حسب الدور. مدير النظام يملك كل شيء دائماً.
 */
import { db } from './db.js';

export function roleById(id) {
  return db.find('roles', role => role.id === id);
}

export function roleName(id) {
  const role = roleById(id);
  return role ? role.name : 'غير معروف';
}

export function canPage(user, pageId) {
  if (!user || user.status === 'suspended') return false;
  if (user.role === 'admin') return true;
  const role = roleById(user.role);
  return Boolean(role && Array.isArray(role.pages) && role.pages.includes(pageId));
}

export function can(user, action) {
  if (!user || user.status === 'suspended') return false;
  if (user.role === 'admin') return true;
  const role = roleById(user.role);
  return Boolean(role && role.actions && role.actions[action]);
}

export function allowedPages(user) {
  return window.FOS_ROLES.pages.filter(page => canPage(user, page.id));
}
