/**
 * الصفحات الرئيسية: لوحة الطالب، لوحة العميد، ومركز الإشعارات.
 */
import { h, table, emptyState, badge, fmtDate, toast } from '../core/dom.js';
import { db } from '../core/db.js';
import { mine, markAllRead } from '../core/notify.js';
import { statusText } from '../core/workflow.js';
import { can } from '../core/rbac.js';
import { go } from '../core/router.js';

function announcementsBlock() {
  const items = db.list('announcements').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  if (!items.length) return emptyState('لا توجد إعلانات حالياً.');
  return h('ul', { class: 'list' }, items.slice(0, 5).map(a => h('li', { class: 'card glass' },
    h('h3', { text: a.title }),
    h('p', { text: a.body }),
    h('p', { class: 'muted small', text: fmtDate(a.createdAt, false) }))));
}

export function renderStudentDashboard(ctx) {
  const user = ctx.user;
  const reqs = db.list('requests', r => r.userId === user.id);
  const open = reqs.filter(r => r.status !== 'done' && r.status !== 'rejected').length;
  const unread = mine(user.id).filter(n => !n.read).length;
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, `أهلاً ${user.name}`),
    h('p', { class: 'lead' }, 'من هنا تتابع طلباتك ومواعيدك وخدماتك.'),
    h('div', { class: 'grid cards' },
      h('article', { class: 'card glass reveal' }, h('h2', { text: 'طلباتي المفتوحة' }), h('p', { class: 'stat', text: String(open) })),
      h('article', { class: 'card glass reveal' }, h('h2', { text: 'إشعارات جديدة' }), h('p', { class: 'stat', text: String(unread) })),
      h('article', { class: 'card glass reveal' }, h('h2', { text: 'الكود الجامعي' }), h('p', { class: 'stat', text: user.code || '—' }))),
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn', type: 'button', onclick: () => go('forms-list') }, 'تقديم نموذج'),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => go('study-plan') }, 'الخطة الدراسية')),
    h('h2', { text: 'الإعلانات' }), announcementsBlock());
}

export function renderDeanDashboard(ctx) {
  const reqs = db.list('requests');
  const pendingForMe = reqs.filter(r => ctx.user.role === 'admin' || r.status === ctx.user.role).length;
  const services = db.list('serviceRequests', s => s.status === 'new' || s.status === 'review').length;
  const voiceNew = db.list('voiceItems', v => v.status === 'new').length;
  const support = db.list('supportCases', c => c.status !== 'closed').length;
  const talent = db.list('talentApps', t => ['submitted', 'review'].includes(t.status)).length;
  const cards = [
    ['طلبات تنتظر قراري', pendingForMe],
    ['إجمالي الطلبات', reqs.length],
    ['طلبات خدمات مفتوحة', services],
    ['رسائل صوت الطالب الجديدة', voiceNew],
    ['حالات دعم مفتوحة', support],
    ['طلبات الموهوبين للمراجعة', talent]
  ];
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'لوحة العميد'),
    h('div', { class: 'grid cards' }, cards.map(([t, n]) => h('article', { class: 'card glass reveal' },
      h('h2', { text: t }), h('p', { class: 'stat', text: String(n) })))),
    h('h2', { text: 'آخر الطلبات' }),
    reqs.length
      ? table(['الطالب', 'النموذج', 'الحالة', 'التاريخ'], reqs.slice(-8).reverse().map(r => [
        r.studentName || '', r.formName || r.formType, badge(statusText(r.status), r.status === 'rejected' ? 'b-bad' : 'b-info'), fmtDate(r.createdAt, false)]))
      : emptyState('لا توجد طلبات بعد.'));
}

export function renderNotifications(ctx) {
  const list = mine(ctx.user.id);
  const markBtn = h('button', { class: 'btn ghost small', type: 'button', onclick: () => {
    markAllRead(ctx.user.id);
    toast('تم تعليم الكل كمقروء');
    ctx.refresh();
  } }, 'تعليم الكل كمقروء');
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'الإشعارات'),
    list.length ? markBtn : null,
    list.length
      ? h('ul', { class: 'list' }, list.map(n => h('li', { class: 'card ' + (n.read ? '' : 'glass') },
        h('p', { text: n.text }),
        h('p', { class: 'muted small', text: fmtDate(n.createdAt) }),
        n.link ? h('button', { class: 'btn small ghost', type: 'button', onclick: () => go(n.link) }, 'فتح') : null)))
      : emptyState('لا توجد إشعارات.'));
}

export function canSeeDean(user) {
  return can(user, 'requests.view');
}
