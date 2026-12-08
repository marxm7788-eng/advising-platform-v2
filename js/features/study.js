/**
 * الخطط الدراسية (عرض الخطة لبرنامج الطالب حسب الفصل) وحاسبة المعدل التراكمي.
 * المعدل = مجموع (نقاط الدرجة × الساعات) ÷ مجموع الساعات. حد الإنذار من FOS_SEED.atRiskGPA.
 */
import { h, field, ctrl, toast, table, emptyState, clearErrors, setFieldError } from '../core/dom.js';
import { db } from '../core/db.js';

const SEMESTERS = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2', '4-1', '4-2'];
const SEM_LABEL = {
  '1-1': 'المستوى الأول - الفصل الأول', '1-2': 'المستوى الأول - الفصل الثاني',
  '2-1': 'المستوى الثاني - الفصل الأول', '2-2': 'المستوى الثاني - الفصل الثاني',
  '3-1': 'المستوى الثالث - الفصل الأول', '3-2': 'المستوى الثالث - الفصل الثاني',
  '4-1': 'المستوى الرابع - الفصل الأول', '4-2': 'المستوى الرابع - الفصل الثاني'
};

function programFor(user) {
  const student = user.code ? db.find('students', s => s.code === user.code) : null;
  const name = (student && student.program) || user.program || '';
  const plans = (window.FOS_STUDY_PLANS && FOS_STUDY_PLANS.programs) || {};
  return { name, plan: plans[name] || null, level: student ? student.level : null };
}

const courseLabel = o => (typeof o === 'string' ? o : `${o.code || ''} ${o.name || ''}`.trim());

export function renderStudyPlan(ctx) {
  const { name, plan, level } = programFor(ctx.user);
  if (!plan) return h('section', { class: 'view' }, h('h1', { tabindex: '-1' }, 'الخطط الدراسية'), emptyState('لم نجد خطة دراسية لبرنامجك. راجع شؤون الطلاب.'));
  const defaultSem = level ? `${level}-1` : '1-1';
  const pick = field({ id: 'sp-sem', label: 'الفصل الدراسي', options: SEMESTERS.map(s => ({ value: s, label: SEM_LABEL[s] })), value: defaultSem });
  const body = h('div', { class: 'stack', 'aria-live': 'polite' });
  const draw = () => {
    const sem = ctrl(pick).value;
    const items = (plan.semesters && plan.semesters[sem]) || [];
    body.textContent = '';
    if (!items.length) { body.append(emptyState('لا توجد مقررات مسجلة لهذا الفصل.')); return; }
    const rows = items.map(it => {
      if (it.type === 'elective_group') {
        return [h('strong', { text: it.title || 'مقررات اختيارية' }), '', '', h('span', { class: 'muted', text: (it.options || []).map(courseLabel).join('، ') })];
      }
      const pre = (it.prerequisites || []).join('، ');
      return [it.code || '', it.name || '', String(it.hours || ''), pre || '—'];
    });
    body.append(h('p', { class: 'muted', text: `البرنامج: ${name}` }), table(['الكود', 'المقرر', 'الساعات', 'المتطلبات السابقة'], rows));
  };
  ctrl(pick).addEventListener('change', draw);
  draw();
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'الخطط الدراسية'),
    pick, body);
}

export function renderGpaCalc(ctx) {
  const scale = (window.FOS_SEED && FOS_SEED.gradeScale) || [];
  const atRisk = (window.FOS_SEED && FOS_SEED.atRiskGPA) || 2.0;
  const rowsBox = h('div', { class: 'stack' });
  const out = h('p', { class: 'lead', 'aria-live': 'polite' });
  const letters = scale.map(g => ({ value: g.letter, label: g.letter }));
  const rows = [];

  const addRow = () => {
    const hours = field({ id: `gc-h-${rows.length}`, label: 'الساعات', type: 'number', min: 0, max: 6, step: 1, inputmode: 'numeric', value: '3' });
    const grade = field({ id: `gc-g-${rows.length}`, label: 'الدرجة', options: letters, value: letters.length ? letters[0].value : '' });
    const wrap = h('div', { class: 'row wrap end' }, hours, grade);
    rows.push({ hours, grade });
    rowsBox.append(wrap);
  };
  const prevGpa = field({ id: 'gc-prev', label: 'المعدل التراكمي السابق (اختياري)', type: 'number', min: 0, max: 4, step: 0.01, inputmode: 'decimal', hint: 'اتركه فارغاً إذا كانت هذه بداية دراستك' });
  const prevHours = field({ id: 'gc-prev-h', label: 'الساعات المكتسبة سابقاً (اختياري)', type: 'number', min: 0, step: 1, inputmode: 'numeric' });

  const calc = () => {
    clearErrors(rowsBox);
    let pts = 0;
    let hrs = 0;
    for (const r of rows) {
      const hv = Number(ctrl(r.hours).value);
      if (!(hv >= 0)) { setFieldError(r.hours, 'اكتب عدد ساعات صحيح'); return; }
      const g = scale.find(x => x.letter === ctrl(r.grade).value);
      if (!g) continue;
      pts += g.points * hv;
      hrs += hv;
    }
    if (!hrs) { out.textContent = 'أضف مقرراً واحداً على الأقل.'; return; }
    const prevG = Number(ctrl(prevGpa).value);
    const prevH = Number(ctrl(prevHours).value) || 0;
    const hasPrev = ctrl(prevGpa).value !== '' && prevH > 0;
    const semGpa = pts / hrs;
    const cum = hasPrev ? (prevG * prevH + pts) / (prevH + hrs) : semGpa;
    const warn = cum < atRisk ? ` المعدل أقل من ${atRisk}، فراجع مرشدك الأكاديمي.` : '';
    out.textContent = `معدل الفصل: ${semGpa.toFixed(2)}${hasPrev ? ` — المعدل التراكمي: ${cum.toFixed(2)}` : ''}.${warn}`;
    toast('تم حساب المعدل');
  };

  addRow(); addRow(); addRow();
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'حاسبة المعدل'),
    h('p', { class: 'muted', text: 'اختر ساعات كل مقرر ودرجته. الحساب يتم داخل المتصفح ولا يُحفظ.' }),
    rowsBox,
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn ghost', type: 'button', onclick: addRow }, 'أضف مقرراً'),
      h('button', { class: 'btn', type: 'button', onclick: calc }, 'احسب المعدل')),
    h('div', { class: 'split' }, prevGpa, prevHours),
    out);
}
