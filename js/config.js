/* إعدادات المنصة. كل الثوابت والمسارات في هذا الملف فقط. */
window.FOS = window.FOS || {};

FOS.config = {
  appName: 'المنصة الرقمية لكلية العلوم',
  universityName: 'جامعة سوهاج',
  collegeName: 'كلية العلوم',

  /* الجلسة: خروج تلقائي بعد 30 دقيقة من عدم النشاط */
  idleMinutes: 30,

  /* كلمات المرور: PBKDF2 عبر SubtleCrypto، ولا تُحفظ كلمة المرور نفسها أبداً */
  minPasswordLength: 8,
  pbkdf2Iterations: 180000,

  /* الصور والشعارات: ضع الملفات بهذه الأسماء داخل assets/brand.
     إذا لم يوجد الملف تظهر خانة نصية بديلة بالعربية. */
  images: {
    universityLogo: { src: 'assets/brand/university-logo.png', placeholder: 'شعار الجامعة' },
    collegeLogo: { src: 'assets/brand/college-logo.png', placeholder: 'شعار الكلية' },
    entrancePhoto: { src: 'assets/brand/college-entrance.jpg', placeholder: 'صورة مدخل مبنى الكلية' }
  },

  /* رفع السجل الدراسي */
  transcript: {
    maxBytes: 5 * 1024 * 1024,
    types: { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' }
  },

  /* النسخ الاحتياطي المشفّر */
  backup: { format: 'fos-encrypted-backup', version: 2 },

  /* ملف الإرشاد الأكاديمي للتحميل */
  templates: { advisingSheet: 'templates/advising-template.xlsx', xlsxLib: 'vendor/xlsx.full.min.js' }
};
