/**
 * أدوات بناء الواجهة. النصوص تُضاف كنصوص (textContent) وليس كـ HTML،
 * لذلك لا تُنفذ أي بيانات يكتبها المستخدم كأكواد.
 */

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  const attrs = props || {};
  Object.keys(attrs).forEach(key => {
    const value = attrs[key];
    if (value === undefined || value === null || value === false) return;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = String(value);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, '');
    else el.setAttribute(key, String(value));
  });
  kids.flat(Infinity).forEach(kid => {
    if (kid === null || kid === undefined || kid === false) return;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  });
  return el;
}

let fieldCounter = 0;

/* حقل نموذج مع تسمية مربوطة وتلميح وخانة خطأ */
export function field(opts) {
  const id = opts.id || `fld-${++fieldCounter}`;
  const errId = `${id}-err`;
  const hintId = opts.hint ? `${id}-hint` : null;
  let control;
  if (opts.options) {
    control = h('select', { id, class: 'control', required: opts.required },
      opts.options.map(o => h('option', { value: o.value }, o.label)));
    control.value = opts.value || '';
  } else if (opts.multiline) {
    control = h('textarea', { id, class: 'control', rows: opts.rows || 4, required: opts.required, maxlength: opts.maxlength });
    control.value = opts.value || '';
  } else {
    control = h('input', {
      id, class: 'control', type: opts.type || 'text', required: opts.required,
      autocomplete: opts.autocomplete, min: opts.min, max: opts.max, step: opts.step,
      placeholder: opts.placeholder, maxlength: opts.maxlength, inputmode: opts.inputmode,
      dir: opts.dir
    });
    if (opts.type !== 'file') control.value = opts.value || '';
  }
  const describedBy = [hintId, errId].filter(Boolean).join(' ');
  control.setAttribute('aria-describedby', describedBy);
  const wrap = h('div', { class: 'field' },
    h('label', { for: id }, opts.label, opts.required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null),
    control,
    opts.hint ? h('p', { id: hintId, class: 'hint' }, opts.hint) : null,
    h('p', { id: errId, class: 'field-error' })
  );
  return wrap;
}

export function ctrl(wrap) {
  return wrap.querySelector('.control');
}

export function setFieldError(wrap, message) {
  const control = ctrl(wrap);
  const errEl = wrap.querySelector('.field-error');
  if (errEl) errEl.textContent = message || '';
  control.setAttribute('aria-invalid', message ? 'true' : 'false');
  return !message;
}

export function clearErrors(root) {
  root.querySelectorAll('.field-error').forEach(el => { el.textContent = ''; });
  root.querySelectorAll('[aria-invalid="true"]').forEach(el => el.setAttribute('aria-invalid', 'false'));
}

/* مجموعة خيارات (اختيار واحد أو متعدد) داخل fieldset */
let groupCounter = 0;
export function choiceGroup({ legend, type = 'radio', options, selected = [], name }) {
  const groupName = name || `grp-${++groupCounter}`;
  const selectedSet = new Set([].concat(selected));
  return h('fieldset', { class: 'field choice-group' },
    h('legend', { class: 'label' }, legend),
    h('div', { class: 'chips' }, options.map((opt, i) => {
      const id = `${groupName}-${i}`;
      return h('label', { class: 'chip', for: id },
        h('input', { id, type, name: groupName, value: opt.value, checked: selectedSet.has(opt.value) }),
        ' ', opt.label);
    }))
  );
}

export function chosenValues(root, name) {
  return Array.from(root.querySelectorAll(`input[name="${name}"]`))
    .filter(el => el.checked)
    .map(el => el.value);
}

/* إعلان لقارئات الشاشة */
export function announce(message) {
  const region = document.getElementById('announcer');
  if (!region) return;
  region.textContent = '';
  window.setTimeout(() => { region.textContent = message; }, 30);
}

/* رسالة قصيرة على الشاشة وإعلان لقارئات الشاشة */
let toastTimer = null;
export function toast(message, kind) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.className = kind === 'err' ? 'toast err' : 'toast';
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.hidden = true; }, 3800);
  announce(message);
}

/* نافذة تأكيد بدل confirm() */
export function confirmBox(message, opts = {}) {
  const dialogEl = document.getElementById('confirm-dialog');
  if (!dialogEl || typeof dialogEl.showModal !== 'function') {
    return Promise.resolve(window.confirm(message));
  }
  return new Promise(resolve => {
    dialogEl.textContent = '';
    const okBtn = h('button', { class: opts.danger ? 'btn danger' : 'btn', value: 'ok', type: 'submit' }, opts.okText || 'تأكيد');
    const cancelBtn = h('button', { class: 'btn ghost', value: 'cancel', type: 'submit' }, 'إلغاء');
    const form = h('form', { method: 'dialog', class: 'stack' },
      h('h2', { text: opts.title || 'تأكيد' }),
      h('p', { text: message }),
      h('div', { class: 'row end' }, cancelBtn, okBtn));
    dialogEl.append(form);
    dialogEl.addEventListener('close', () => {
      resolve(dialogEl.returnValue === 'ok');
    }, { once: true });
    dialogEl.showModal();
    okBtn.focus();
  });
}

/* تنسيق تاريخ ووقت بالتقويم الميلادي وبالعربية */
export function fmtDate(iso, withTime = true) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const opts = withTime
    ? { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: 'numeric' };
  return d.toLocaleString('ar-EG-u-ca-gregory', opts);
}

/* جدول بسيط من أعمدة ونصوص وعناصر */
export function table(headers, rows) {
  return h('div', { class: 'table-wrap' },
    h('table', null,
      h('thead', null, h('tr', null, headers.map(t => h('th', { scope: 'col' }, t)))),
      h('tbody', null, rows.map(cells => h('tr', null, cells.map(c => h('td', null, c)))))
    ));
}

export function emptyState(text) {
  return h('p', { class: 'empty' }, text);
}

export function badge(text, kind) {
  return h('span', { class: `badge ${kind || ''}` }, text);
}

export function pageShell(title, ...kids) {
  const heading = h('h1', { tabindex: '-1' }, title);
  return h('section', { class: 'view', 'aria-labelledby': null }, heading, ...kids);
}

/* تطبيق تأخير الظهور على عناصر قائمة */
export function staggered(nodes) {
  nodes.forEach((node, i) => {
    node.classList.add('reveal');
    node.style.setProperty('--i', String(i));
  });
  return nodes;
}

export function normalizeDigits(text) {
  return String(text || '')
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0));
}

export function download(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
