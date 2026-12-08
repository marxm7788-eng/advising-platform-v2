/**
 * الإشعارات داخل المنصة. كل مستخدم يرى إشعاراته فقط.
 */
import { db, newId } from './db.js';

export function notify(userId, text, link) {
  return db.insert('notifications', { id: newId('n-'), userId, text, link: link || '', read: false });
}

export function notifyRole(roleId, text, link) {
  db.list('users', u => u.role === roleId && u.status !== 'suspended')
    .forEach(u => notify(u.id, text, link));
}

export function mine(userId) {
  return db.list('notifications', n => n.userId === userId)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export function unreadCount(userId) {
  return db.list('notifications', n => n.userId === userId && !n.read).length;
}

export function markAllRead(userId) {
  db.list('notifications', n => n.userId === userId && !n.read)
    .forEach(n => db.update('notifications', n.id, { read: true }));
}
