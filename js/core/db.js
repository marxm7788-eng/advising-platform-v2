/**
 * طبقة التخزين الوحيدة في المنصة.
 * أي ميزة تقرأ البيانات أو تكتبها عبر هذا الملف فقط.
 * التخزين داخل المتصفح (localStorage) مع بادئة ثابتة، والجلسة في sessionStorage.
 * الفلاتر دوال (predicates) وليست نصوصاً، فلا يوجد دمج نصوص داخل الاستعلامات.
 */
const PREFIX = 'fos3:';
const SCHEMA = 3;
const SESSION_KEY = PREFIX + 'session';

/* مجموعات قوائم */
const COLLECTIONS = [
  'users', 'roles', 'requests', 'serviceRequests', 'transcripts',
  'surveys', 'surveyAnswers', 'voiceItems', 'talentApps', 'notifications',
  'students', 'supportCases', 'messages', 'announcements'
];
/* كائنات مفردة (إعدادات وخرائط) */
const OBJECTS = ['meta', 'periods', 'siteContent', 'assignments'];

function readRaw(key, fallback) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (err) {
    return fallback;
  }
}

function writeRaw(key, value) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (err) {
    return false;
  }
}

export function newId(prefix = '') {
  const rnd = window.crypto.getRandomValues(new Uint32Array(2));
  return prefix + Date.now().toString(36) + rnd[0].toString(36) + rnd[1].toString(36);
}

const api = {
  SCHEMA,
  COLLECTIONS,
  OBJECTS,

  get(name) {
    const isList = COLLECTIONS.includes(name);
    const fallback = isList ? [] : {};
    const value = readRaw(name, fallback);
    return value === null || value === undefined ? fallback : value;
  },

  set(name, value) {
    return writeRaw(name, value);
  },

  list(name, predicate) {
    const items = api.get(name);
    return predicate ? items.filter(predicate) : items.slice();
  },

  find(name, predicate) {
    return api.get(name).find(predicate) || null;
  },

  byId(name, id) {
    return api.get(name).find(item => item.id === id) || null;
  },

  insert(name, item) {
    const items = api.get(name);
    const record = { id: newId(), createdAt: new Date().toISOString(), ...item };
    items.push(record);
    if (!writeRaw(name, items)) {
      throw new Error('storage-full');
    }
    return record;
  },

  update(name, id, patch) {
    const items = api.get(name);
    const index = items.findIndex(item => item.id === id);
    if (index < 0) return null;
    items[index] = { ...items[index], ...patch, updatedAt: new Date().toISOString() };
    if (!writeRaw(name, items)) throw new Error('storage-full');
    return items[index];
  },

  remove(name, id) {
    writeRaw(name, api.get(name).filter(item => item.id !== id));
  },

  /* حفظ كامل لقائمة أو كائن (يُستخدم في الاستعادة والإعدادات) */
  replace(name, value) {
    if (!writeRaw(name, value)) throw new Error('storage-full');
  },

  exportAll() {
    const out = {};
    [...COLLECTIONS, ...OBJECTS].forEach(name => { out[name] = api.get(name); });
    return out;
  },

  importAll(data) {
    [...COLLECTIONS, ...OBJECTS].forEach(name => {
      if (name in data) writeRaw(name, data[name]);
    });
  },

  session: {
    get() {
      try {
        const raw = window.sessionStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (err) {
        return null;
      }
    },
    set(value) {
      try { window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(value)); } catch (err) { /* لا شيء */ }
    },
    clear() {
      try { window.sessionStorage.removeItem(SESSION_KEY); } catch (err) { /* لا شيء */ }
    }
  }
};

export const db = api;
