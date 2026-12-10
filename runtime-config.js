/* v2 — إعدادات التشغيل (Round 5: Supabase التجريبية).
   الوضع المحلي هو الافتراضي: اترك القيمتين فارغتين وستعمل المنصة
   داخل المتصفح فقط كما كانت.
   لتفعيل قاعدة البيانات السحابية التجريبية (Supabase):
   1) أنشئ مشروعاً مجانياً في https://supabase.com/dashboard
   2) من Project Settings ← API انسخ Project URL و anon public key
   3) ضع القيمتين هنا واحفظ الملف — لا تضع هنا أبداً مفتاح service_role
      (مفتاح service_role يتجاوز كل الصلاحيات ولا يُوضع في الواجهة أبداً). */
window.FOS_BACKEND_URL = '';
window.SUPABASE_URL = '';
window.SUPABASE_ANON_KEY = '';
