/**
 * التصدير والطباعة: تصدير الطلبات والطلاب إلى CSV (يفتح في Excel)، وطباعة الصفحة.
 * خانات النص التي تبدأ بعلامة معادلة تُحوَّل لنص عادي حتى لا تُنفَّذ داخل Excel.
 */
import { h, toast, download, emptyState } from '../core/dom.js';
import { db } from '../core/db.js';
import { can } from '../core/rbac.js';
import { statusText } from '../core/workflow.js';

function csvCell(value) {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsv(headers, rows) {
  const lines = [headers, ...rows].map(r => r.map(csvCell).join(','));
  return '﻿' + lines.join('\r\n');
}

function stamp() {
  return new Date().toISOString().slice(0, 10);
}

export function renderExportPrint(ctx) {
  const canExport = can(ctx.user, 'export.pdf');
  const requests = db.list('requests');
  const students = db.list('students');

  const reqBtn = h('button', { class: 'btn', type: 'button', disabled: !canExport || !requests.length, onclick: () => {
    const rows = requests.map(r => [r.studentName || '', r.studentCode || '', r.formName || r.formType || '',
      statusText(r.status), r.createdAt || '']);
    download(`requests-${stamp()}.csv`, toCsv(['الطالب', 'الكود', 'النموذج', 'الحالة', 'التاريخ'], rows), 'text/csv;charset=utf-8');
    toast('تم تجهيز ملف الطلبات');
  } }, 'تصدير الطلبات (CSV)');

  const stBtn = h('button', { class: 'btn', type: 'button', disabled: !canExport || !students.length, onclick: () => {
    const rows = students.map(s => [s.name || '', s.code || '', s.phone || '', s.program || '', s.level || '']);
    download(`students-${stamp()}.csv`, toCsv(['الاسم', 'الكود', 'الهاتف', 'البرنامج', 'المستوى'], rows), 'text/csv;charset=utf-8');
    toast('تم تجهيز ملف الطلاب');
  } }, 'تصدير الطلاب (CSV)');

  const printBtn = h('button', { class: 'btn ghost', type: 'button', disabled: !canExport, onclick: () => window.print() }, 'طباعة هذه الصفحة');

  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'تصدير وطباعة'),
    canExport
      ? h('div', { class: 'card glass stack' },
        h('p', { class: 'muted', text: `عدد الطلبات: ${requests.length}، عدد الطلاب: ${students.length}` }),
        h('div', { class: 'row wrap' }, reqBtn, stBtn, printBtn))
      : emptyState('ليست لديك صلاحية التصدير.'));
}
