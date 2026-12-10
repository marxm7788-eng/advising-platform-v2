/* إعدادات الاتصال: تُقرأ من runtime-config.js — القيم الفارغة تعني الوضع المحلي.
   لا تكتب هنا أي مفاتيح حقيقية؛ ضعها في runtime-config.js فقط. */
window.SUPABASE_URL = window.SUPABASE_URL || '';
window.SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || '';
window.FOS_MODE = (window.FOS_BACKEND_URL || window.SUPABASE_URL) ? 'server' : 'local';
window.FOS_LOCAL_ONLY_BUNDLE = !window.FOS_BACKEND_URL && !window.SUPABASE_URL;
/* معاينة واجهة نظيفة فقط؛ لا يغيّر التخزين أو المصادقة أو حالة الاتصال. */
window.FOS_SHOW_ENVIRONMENT_STATUS = false;
