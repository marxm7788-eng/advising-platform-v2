/**
 * صوت الطالب: بناء الاستبيانات (للمدير)، وتعبئتها للطالب، ونتائجها، و"استمع للطلاب" للعميد.
 * أنواع الأسئلة 13، وحالات الاستبيان 6. استبيان الخريجين 12 سؤالاً بمقياس من 3 درجات.
 */
import { h, field, ctrl, setFieldError, clearErrors, toast, table, emptyState, badge, fmtDate, confirmBox } from '../core/dom.js';
import { db, newId } from '../core/db.js';
import { notify } from '../core/notify.js';
import { can } from '../core/rbac.js';

export const QUESTION_TYPES = [
  { id: 'single', label: 'اختيار واحد' },
  { id: 'multi', label: 'اختيار متعدد' },
  { id: 'list', label: 'قائمة منسدلة' },
  { id: 'yesno', label: 'نعم / لا' },
  { id: 'rating', label: 'تقييم من 1 إلى 5' },
  { id: 'agree', label: 'مقياس موافقة' },
  { id: 'stars', label: 'نجوم' },
  { id: 'short', label: 'نص قصير' },
  { id: 'long', label: 'نص طويل' },
  { id: 'number', label: 'رقم' },
  { id: 'percent', label: 'نسبة مئوية' },
  { id: 'date', label: 'تاريخ' },
  { id: 'address', label: 'عنوان' }
];

export const SURVEY_STATUS = [
  { id: 'draft', label: 'مسودة', kind: '' },
  { id: 'scheduled', label: 'مجدول', kind: 'b-info' },
  { id: 'published', label: 'منشور', kind: 'b-ok' },
  { id: 'paused', label: 'متوقف', kind: 'b-warn' },
  { id: 'closed', label: 'مغلق', kind: 'b-bad' },
  { id: 'archived', label: 'مؤرشف', kind: '' }
];

export const VOICE_STATUS = [
  { id: 'new', label: 'جديدة' },
  { id: 'follow', label: 'قيد المتابعة' },
  { id: 'improved', label: 'تحسن' },
  { id: 'closed', label: 'مغلقة' }
];

export const VOICE_KINDS = [
  { id: 'opinion', label: 'رأي' },
  { id: 'complaint', label: 'شكوى' },
  { id: 'academic', label: 'مشكلة أكاديمية' },
  { id: 'meeting', label: 'طلب لقاء' },
  { id: 'thanks', label: 'شكر' }
];

const GRAD_SCALE = ['راضٍ تمامًا', 'راضٍ إلى حد ما', 'غير راضٍ'];
const GRAD_QUESTIONS = [
  'مدى الاستفادة من مشروع التخرج في مجال عملك', 'مدى ارتباط دراستك بالوظيفة التي حصلت عليها',
  'مدى احتياجك للالتحاق بالدراسات العليا', 'مدى تواكب البرامج الدراسية مع احتياجات سوق العمل',
  'مدى احتياجك لدورات تدريبية للتأهيل للوظيفة المناسبة', 'مدى توافر وظائف في مجال التخصص',
  'مدى سهولة حصولك على وظيفة في مجال تخصصك', 'مدى ملاءمة مستوى مهاراتك العامة والتكنولوجية لسوق العمل',
  'مدى تواصلك مع وحدة الخريجين بالكلية', 'هل لديك الرغبة في المشاركة لتقديم خدمات للخريجين الجدد والقدامى',
  'هل ترغب في تفعيل يوم الخريجين وملتقى التوظيف بصفة منتظمة كل عام',
  'مدى تناسب آليات تواصل الكلية مع الخريجين (وسائل التواصل الاجتماعي — بريد — ...)'
];

const AGREE_OPTIONS = ['موافق تماماً', 'موافق', 'محايد', 'غير موافق'];
const RADIO_TYPES = ['single', 'yesno', 'rating', 'stars', 'agree'];
const statusOf = (list, id) => list.find(s => s.id === id) || list[0];

export function graduateSurvey() {
  return {
    title: 'استبيان الخريجين',
    kind: 'graduate',
    status: 'draft',
    questions: GRAD_QUESTIONS.map((text, i) => ({ id: `g${i + 1}`, type: 'single', text, options: GRAD_SCALE, required: false }))
  };
}

/* الخيارات لكل نوع اختيار واحد */
function optionsFor(q) {
  if (q.type === 'yesno') return ['نعم', 'لا'];
  if (q.type === 'rating' || q.type === 'stars') return ['1', '2', '3', '4', '5'];
  if (q.type === 'agree') return AGREE_OPTIONS;
  return (q.options && q.options.length) ? q.options : ['نعم', 'لا'];
}

function answerValue(q, raw) {
  if (q.type === 'multi') return Array.from(raw || []);
  if (['number', 'rating', 'percent', 'stars'].includes(q.type)) return raw === '' ? '' : Number(raw);
  return raw;
}

/* يعرض الأسئلة للطالب ويجمع الإجابات ويحفظها برقم الاستبيان */
function surveyForm(ctx, survey, onSent) {
  const controls = survey.questions.map(q => {
    const id = `sq-${q.id}`;
    const label = q.text + (q.required ? ' *' : '');
    if (q.type === 'multi') {
      return h('fieldset', { class: 'field choice-group' }, h('legend', { class: 'label', text: label }),
        h('div', { class: 'chips' }, (q.options || []).map((o, i) => h('label', { class: 'chip', for: `${id}-${i}` },
          h('input', { id: `${id}-${i}`, type: 'checkbox', name: id, value: o }), ' ', o))));
    }
    if (RADIO_TYPES.includes(q.type)) {
      return h('fieldset', { class: 'field choice-group' }, h('legend', { class: 'label', text: label }),
        h('div', { class: 'chips' }, optionsFor(q).map((o, i) => h('label', { class: 'chip', for: `${id}-${i}` },
          h('input', { id: `${id}-${i}`, type: 'radio', name: id, value: o }), ' ', o))));
    }
    if (q.type === 'list') {
      return field({ id, label, options: [{ value: '', label: 'اختر' }].concat((q.options || []).map(o => ({ value: o, label: o }))), required: q.required });
    }
    if (q.type === 'long') return field({ id, label, multiline: true, rows: 3, maxlength: 800, required: q.required });
    if (q.type === 'number' || q.type === 'percent') {
      return field({ id, label, type: 'number', min: q.type === 'percent' ? 0 : undefined, max: q.type === 'percent' ? 100 : undefined, required: q.required, inputmode: 'decimal' });
    }
    if (q.type === 'date') return field({ id, label, type: 'date', required: q.required });
    return field({ id, label, maxlength: q.type === 'address' ? 200 : 150, required: q.required });
  });

  const status = h('p', { class: 'field-error', role: 'alert' });
  const form = h('form', { class: 'stack', novalidate: true }, ...controls, status,
    h('button', { class: 'btn', type: 'submit' }, 'إرسال الرد'));

  form.addEventListener('submit', e => {
    e.preventDefault();
    status.textContent = '';
    const answers = {};
    for (const q of survey.questions) {
      const id = `sq-${q.id}`;
      let raw;
      if (q.type === 'multi') {
        raw = Array.from(form.querySelectorAll(`input[name="${id}"]:checked`)).map(x => x.value);
      } else if (RADIO_TYPES.includes(q.type)) {
        const checked = form.querySelector(`input[name="${id}"]:checked`);
        raw = checked ? checked.value : '';
      } else {
        raw = form.querySelector(`#${id}`).value;
      }
      if (q.required && (raw === '' || (Array.isArray(raw) && !raw.length))) {
        status.textContent = `أجب عن السؤال: ${q.text}`;
        return;
      }
      answers[q.id] = answerValue(q, raw);
    }
    db.insert('surveyAnswers', { surveyId: survey.id, userId: ctx.user.id, answers });
    notify(ctx.user.id, `شكراً، تم استلام ردك على ${survey.title}`, 'student-voice');
    toast('تم إرسال ردك. شكراً لك');
    onSent();
  });
  return form;
}

export function renderStudentVoice(ctx) {
  const user = ctx.user;
  const published = db.list('surveys', s => s.status === 'published');
  const answered = new Set(db.list('surveyAnswers', a => a.userId === user.id).map(a => a.surveyId));
  const box = h('div', { class: 'stack' });

  const surveyCards = published.length
    ? published.map(s => h('article', { class: 'card glass reveal' },
      h('h2', { text: s.title }),
      answered.has(s.id)
        ? h('p', { class: 'muted', text: 'تم الرد على هذا الاستبيان. شكراً لك.' })
        : h('button', { class: 'btn small', type: 'button', onclick: () => {
          box.textContent = '';
          box.append(h('div', { class: 'card glass' }, h('h2', { text: s.title }), surveyForm(ctx, s, () => ctx.refresh())));
          const first = box.querySelector('input, select, textarea');
          if (first) first.focus();
        } }, 'ابدأ الاستبيان')))
    : [emptyState('لا توجد استبيانات منشورة الآن.')];

  const kindWrap = field({ id: 'vo-kind', label: 'نوع الرسالة', options: VOICE_KINDS.map(k => ({ value: k.id, label: k.label })), required: true });
  const textWrap = field({ id: 'vo-text', label: 'رسالتك', multiline: true, rows: 4, required: true, maxlength: 1000 });
  const feedback = h('form', { class: 'stack', novalidate: true }, kindWrap, textWrap,
    h('button', { class: 'btn warm', type: 'submit' }, 'إرسال'));
  feedback.addEventListener('submit', e => {
    e.preventDefault();
    clearErrors(feedback);
    const text = ctrl(textWrap).value.trim();
    if (!text) { setFieldError(textWrap, 'اكتب رسالتك'); return; }
    db.insert('voiceItems', { kind: ctrl(kindWrap).value, text, status: 'new', userId: user.id });
    toast('وصلت رسالتك إلى العميد. شكراً لك');
    feedback.reset();
  });

  box.append(h('div', { class: 'grid cards' }, surveyCards));
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'صوت الطالب'),
    h('p', { class: 'lead' }, 'شاركنا رأيك في الاستبيانات، أو أرسل رسالة مباشرة للعميد.'),
    box,
    h('div', { class: 'card glass' }, h('h2', { text: 'أرسل رأيك للعميد' }), feedback));
}

function resultsView(s) {
  const answers = db.list('surveyAnswers', a => a.surveyId === s.id);
  if (!answers.length) return emptyState('لا توجد ردود بعد.');
  const blocks = s.questions.map(q => {
    const values = answers.map(a => a.answers[q.id]).filter(v => v !== '' && v !== undefined);
    if (RADIO_TYPES.includes(q.type) || q.type === 'multi' || q.type === 'list') {
      const counts = {};
      values.flat().forEach(v => { counts[v] = (counts[v] || 0) + 1; });
      return h('div', { class: 'card' }, h('h3', { text: q.text }),
        h('ul', { class: 'list' }, Object.keys(counts).map(k => h('li', { text: `${k}: ${counts[k]}` }))));
    }
    return h('div', { class: 'card' }, h('h3', { text: q.text }), h('p', { class: 'muted', text: `عدد الردود: ${values.length}` }));
  });
  return h('div', { class: 'stack' }, h('p', { text: `عدد الردود: ${answers.length}` }), ...blocks);
}

function builderForm(ctx, survey) {
  const titleWrap = field({ id: 'sb-title', label: 'عنوان الاستبيان', required: true, maxlength: 120, value: survey ? survey.title : '' });
  const list = h('ol', { class: 'steps' });
  const questions = survey ? survey.questions.map(q => ({ ...q })) : [];
  const draw = () => {
    list.textContent = '';
    questions.forEach((q, i) => list.append(h('li', null,
      h('span', { text: `${q.text} (${statusOf(QUESTION_TYPES, q.type).label})` }), ' ',
      h('button', { class: 'btn small ghost', type: 'button', onclick: () => { questions.splice(i, 1); draw(); } }, 'حذف السؤال'))));
    if (!questions.length) list.append(h('li', { class: 'muted', text: 'لا توجد أسئلة بعد.' }));
  };
  const qText = field({ id: 'sb-q', label: 'نص السؤال', maxlength: 300 });
  const qType = field({ id: 'sb-qt', label: 'نوع السؤال', options: QUESTION_TYPES.map(t => ({ value: t.id, label: t.label })) });
  const qOpts = field({ id: 'sb-opts', label: 'الخيارات (كل خيار في سطر، للأنواع التي تحتاجها)', multiline: true, rows: 3, maxlength: 600 });
  const reqInput = h('input', { id: 'sb-req', type: 'checkbox' });
  const qReq = h('label', { class: 'chip', for: 'sb-req' }, reqInput, ' إجباري');
  const addQ = h('button', { class: 'btn ghost small', type: 'button', onclick: () => {
    const text = ctrl(qText).value.trim();
    if (!text) { toast('اكتب نص السؤال', 'err'); return; }
    const type = ctrl(qType).value;
    const options = ctrl(qOpts).value.split('\n').map(x => x.trim()).filter(Boolean);
    questions.push({ id: newId('q'), type, text, options: options.length ? options : undefined, required: reqInput.checked });
    ctrl(qText).value = '';
    ctrl(qOpts).value = '';
    reqInput.checked = false;
    draw();
  } }, 'أضف السؤال');
  const save = h('button', { class: 'btn', type: 'button', onclick: () => {
    const name = ctrl(titleWrap).value.trim();
    if (!name) { setFieldError(titleWrap, 'اكتب عنوان الاستبيان'); return; }
    if (!questions.length) { toast('أضف سؤالاً واحداً على الأقل', 'err'); return; }
    if (survey) db.update('surveys', survey.id, { title: name, questions });
    else db.insert('surveys', { title: name, kind: 'custom', status: 'draft', questions });
    toast('تم حفظ الاستبيان كمسودة');
    ctx.closeSheet();
    ctx.refresh();
  } }, 'حفظ');
  draw();
  return h('div', { class: 'stack' }, titleWrap, h('h2', { text: 'الأسئلة' }), list,
    qText, qType, qOpts, h('div', { class: 'chips' }, qReq), addQ, save);
}

export function renderVoiceAdmin(ctx) {
  const list = db.list('surveys');
  const newBtn = h('button', { class: 'btn', type: 'button', onclick: () => ctx.openSheet('استبيان جديد', builderForm(ctx, null)) }, 'استبيان جديد');
  const gradBtn = h('button', { class: 'btn ghost', type: 'button', onclick: () => {
    db.insert('surveys', graduateSurvey());
    toast('أُضيف استبيان الخريجين كمسودة');
    ctx.refresh();
  } }, 'إضافة استبيان الخريجين (مسودة)');
  const rows = list.map(s => {
    const count = db.list('surveyAnswers', a => a.surveyId === s.id).length;
    const sel = field({ id: `sv-st-${s.id}`, label: 'الحالة', options: SURVEY_STATUS.map(x => ({ value: x.id, label: x.label })), value: s.status });
    const save = h('button', { class: 'btn small', type: 'button', onclick: () => {
      db.update('surveys', s.id, { status: ctrl(sel).value });
      toast('تم حفظ الحالة');
      ctx.refresh();
    } }, 'حفظ');
    const del = h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
      if (count) { toast('لا يمكن حذف استبيان له ردود. أرشفه بدلاً من ذلك', 'err'); return; }
      const ok = await confirmBox('حذف هذه المسودة نهائياً؟', { title: 'حذف', danger: true, okText: 'حذف' });
      if (ok) { db.remove('surveys', s.id); ctx.refresh(); }
    } }, 'حذف');
    const st = statusOf(SURVEY_STATUS, s.status);
    return [s.title, badge(st.label, st.kind), String(count),
      h('div', { class: 'row wrap' }, sel, save,
        h('button', { class: 'btn small ghost', type: 'button', onclick: () => ctx.openSheet('النتائج', resultsView(s)) }, 'النتائج'),
        h('button', { class: 'btn small ghost', type: 'button', onclick: () => ctx.openSheet('تعديل الاستبيان', builderForm(ctx, s)) }, 'تعديل'),
        del)];
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'إدارة صوت الطالب'),
    h('div', { class: 'row wrap' }, newBtn, gradBtn),
    list.length ? table(['الاستبيان', 'الحالة', 'الردود', 'إجراءات'], rows) : emptyState('لا توجد استبيانات بعد.'));
}

export function renderVoiceDean(ctx) {
  const items = db.list('voiceItems').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const rows = items.map(it => {
    const sel = field({ id: `vd-${it.id}`, label: 'الحالة', options: VOICE_STATUS.map(s => ({ value: s.id, label: s.label })), value: it.status });
    const save = h('button', { class: 'btn small', type: 'button', onclick: () => {
      db.update('voiceItems', it.id, { status: ctrl(sel).value });
      toast('تم حفظ الحالة');
      ctx.refresh();
    } }, 'حفظ');
    const kind = VOICE_KINDS.find(k => k.id === it.kind);
    return [kind ? kind.label : '', it.text, fmtDate(it.createdAt, false), h('div', { class: 'row wrap' }, sel, save)];
  });
  return h('section', { class: 'view' },
    h('h1', { tabindex: '-1' }, 'استمع للطلاب'),
    items.length ? table(['النوع', 'الرسالة', 'التاريخ', 'الحالة'], rows) : emptyState('لا توجد رسائل بعد.'));
}

export function canManageVoice(user) {
  return can(user, 'surveys.manage');
}
