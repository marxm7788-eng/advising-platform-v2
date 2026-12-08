/**
 * الموجّه: يعتمد على الهاش (#/page-id). كل صفحة مسجلة تُرسم عند التغيير.
 * الصفحات المسموحة فقط للمستخدم الحالي تُقبل، والباقي يعود إلى الصفحة الرئيسية للدور.
 */
const routes = new Map();
let guard = () => true;
let fallbackRoute = 'student-dashboard';
let onRoute = null;
let mountFn = null;

export function register(id, render) {
  routes.set(id, render);
}

/* يستقبل العنصر الذي ترجعه الصفحة ويضعه في مكان العرض */
export function setMount(fn) {
  mountFn = fn;
}

export function setGuard(fn, fallback) {
  guard = fn;
  if (fallback) fallbackRoute = fallback;
}

export function setOnRoute(fn) {
  onRoute = fn;
}

export function current() {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return raw || fallbackRoute;
}

export function query() {
  const at = window.location.hash.indexOf('?');
  return new URLSearchParams(at < 0 ? '' : window.location.hash.slice(at + 1));
}

export function go(id) {
  if (window.location.hash === '#/' + id) {
    render();
  } else {
    window.location.hash = '#/' + id;
  }
}

export function render() {
  const id = current();
  const target = routes.has(id) && guard(id) ? id : fallbackRoute;
  if (target !== id) {
    window.location.hash = '#/' + target;
    return;
  }
  const view = routes.get(target);
  const node = typeof view === 'function' ? view() : null;
  if (node && mountFn) mountFn(node, target);
  if (onRoute) onRoute(target);
}

export function start() {
  window.addEventListener('hashchange', render);
  render();
}
