/**
 * الجلسة: تخزن رقم المستخدم فقط (بدون كلمة مرور أو رمز)، وتنتهي بعد مدة الخمول المحددة في الإعدادات.
 */
import { db } from './db.js';

const EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
let timer = null;
let expireHandler = null;
let lastTouch = 0;

function idleMs() {
  const minutes = (window.FOS && FOS.config && FOS.config.idleMinutes) || 30;
  return minutes * 60 * 1000;
}

function onActivity() {
  const now = Date.now();
  if (now - lastTouch < 5000) return;
  lastTouch = now;
  const current = db.session.get();
  if (current) db.session.set({ ...current, last: now });
}

function check() {
  const current = db.session.get();
  if (!current) return;
  if (Date.now() - current.last > idleMs()) {
    stop();
    db.session.clear();
    if (expireHandler) expireHandler('idle');
  }
}

function stop() {
  if (timer) window.clearInterval(timer);
  timer = null;
  EVENTS.forEach(evt => window.removeEventListener(evt, onActivity));
}

export function startSession(userId, onExpire) {
  expireHandler = onExpire;
  db.session.set({ userId, last: Date.now() });
  stop();
  EVENTS.forEach(evt => window.addEventListener(evt, onActivity, { passive: true }));
  timer = window.setInterval(check, 15000);
}

export function currentUserId() {
  const current = db.session.get();
  if (!current || !current.userId) return null;
  if (Date.now() - current.last > idleMs()) {
    db.session.clear();
    return null;
  }
  return current.userId;
}

export function endSession() {
  stop();
  db.session.clear();
}

/* مدة الخمول المتبقية بالدقائق (للعرض) */
export function minutesLeft() {
  const current = db.session.get();
  if (!current) return 0;
  return Math.max(0, Math.ceil((idleMs() - (Date.now() - current.last)) / 60000));
}
