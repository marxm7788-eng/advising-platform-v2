/**
 * سير الاعتماد: المستشار ثم المنسق ثم المدير ثم وكيل الكلية ثم العميد ثم الاكتمال.
 * الرفض نهائي. كل خطوة تسجل في سجل الطلب.
 */
import { db } from './db.js';

const ORDER = ['advisor', 'coordinator', 'manager', 'vice', 'dean'];

export function steps() {
  return (window.FOS_SEED && FOS_SEED.workflow) || ORDER.map(key => ({ key, role: key, label: key }));
}

export function firstStep() {
  return steps()[0].key;
}

export function nextStep(current) {
  const list = steps().map(s => s.key);
  const idx = list.indexOf(current);
  if (idx < 0 || idx === list.length - 1) return 'done';
  return list[idx + 1];
}

/* نص الحالة للعرض للطالب والموظف */
export function statusText(status) {
  if (status === 'done') return 'تم التنفيذ';
  if (status === 'rejected') return 'مرفوض';
  const found = steps().find(s => s.key === status);
  return found ? `بانتظار ${found.label}` : status;
}

export function stepLabel(key) {
  if (key === 'done') return 'مكتمل';
  if (key === 'rejected') return 'مرفوض';
  const found = steps().find(s => s.key === key);
  return found ? found.label : key;
}

/* هل يستطيع المستخدم اعتماد الطلب في خطوته الحالية؟ */
export function canAct(user, request) {
  if (!user || !request) return false;
  if (request.status === 'done' || request.status === 'rejected') return false;
  if (user.role === 'admin') return true;
  return user.role === request.status;
}

export function advance(request, user, note) {
  const next = nextStep(request.status);
  const entry = {
    at: new Date().toISOString(),
    by: user.id,
    byName: user.name,
    from: request.status,
    to: next,
    action: 'approve',
    note: note || ''
  };
  return db.update('requests', request.id, {
    status: next,
    history: [...(request.history || []), entry]
  });
}

export function reject(request, user, note) {
  const entry = {
    at: new Date().toISOString(),
    by: user.id,
    byName: user.name,
    from: request.status,
    to: 'rejected',
    action: 'reject',
    note: note || ''
  };
  return db.update('requests', request.id, {
    status: 'rejected',
    history: [...(request.history || []), entry]
  });
}
