-- Round 6: إضافة عمود الاستبيان إلى service_requests في المشروع التجريبي الحي.
-- يُنفَّذ مرة واحدة من SQL Editor في Supabase (Dashboard → SQL Editor → New query).
-- آمن عند إعادة التنفيذ (if not exists).
-- بدونه يظل استبيان الخريجين محفوظاً في المتصفح فقط؛ وبعده يُحفظ مع الطلب في قاعدة البيانات.
alter table public.service_requests
  add column if not exists survey jsonb default null;
