/**
 * الأدوار والصلاحيات (بيانات فقط).
 * كل دور: الصفحات التي يراها، والإجراءات المسموح بها. أول صفحة في القائمة هي الصفحة الرئيسية للدور.
 * مدير النظام يملك كل شيء دائماً ولا يمكن تقييد دوره.
 * v2: مجموعات القايمة الجانبية مبسطة حسب الدور (الرئيسية / ملفي الأكاديمي /
 * طلباتي / الخدمات والتواصل للطالب؛ العمل اليومي / الإدارة للموظفين) — تغيير
 * حقل group فقط، من غير تغيير الصفحات أو الصلاحيات.
 */
window.FOS_ROLES = {
  pages: [
    { id: 'student-dashboard', title: 'الرئيسية', group: 'الرئيسية' },
    { id: 'study-plan', title: 'الخطط الدراسية', group: 'ملفي الأكاديمي' },
    { id: 'gpa-calc', title: 'حاسبة المعدل', group: 'ملفي الأكاديمي' },
    { id: 'forms-list', title: 'النماذج والطلبات', group: 'طلباتي' },
    { id: 'my-requests', title: 'طلباتي', group: 'طلباتي' },
    { id: 'transcript', title: 'رفع السجل الدراسي', group: 'ملفي الأكاديمي' },
    { id: 'services', title: 'الخدمات الإلكترونية', group: 'طلباتي' },
    { id: 'service-track', title: 'تتبع طلب الخدمة', group: 'طلباتي' },
    { id: 'talent-program', title: 'برنامج دعم الموهوبين', group: 'الخدمات والتواصل' },
    { id: 'student-voice', title: 'صوت الطالب', group: 'الخدمات والتواصل' },
    { id: 'conversations', title: 'المحادثات', group: 'الخدمات والتواصل' },
    { id: 'profile', title: 'بياناتي', group: 'ملفي الأكاديمي' },
    { id: 'notifications', title: 'الإشعارات', group: 'الخدمات والتواصل' },
    { id: 'staff-inbox', title: 'صندوق الطلبات', group: 'العمل اليومي' },
    { id: 'service-desk', title: 'مكتب الخدمة', group: 'العمل اليومي' },
    { id: 'students-search', title: 'البحث عن طالب', group: 'العمل اليومي' },
    { id: 'transcript-center', title: 'مركز رفع السجلات', group: 'العمل اليومي' },
    { id: 'support-cases', title: 'دعم المتعثرين', group: 'العمل اليومي' },
    { id: 'export-print', title: 'تصدير وطباعة', group: 'العمل اليومي' },
    { id: 'students-mgmt', title: 'إدارة الطلاب', group: 'الإدارة' },
    { id: 'assignments', title: 'إسناد المرشدين', group: 'الإدارة' },
    { id: 'periods', title: 'الفترات الأكاديمية', group: 'الإدارة' },
    { id: 'dean-dashboard', title: 'لوحة العميد', group: 'الإدارة' },
    { id: 'voice-dean', title: 'استمع للطلاب', group: 'الإدارة' },
    { id: 'voice-admin', title: 'إدارة صوت الطالب', group: 'الإدارة' },
    { id: 'talent-admin', title: 'إدارة دعم الموهوبين', group: 'الإدارة' },
    { id: 'faculty-management', title: 'أعضاء هيئة التدريس', group: 'الإدارة' },
    { id: 'users-mgmt', title: 'المستخدمون', group: 'الإدارة' },
    { id: 'roles-mgmt', title: 'إدارة الأدوار', group: 'الإدارة' },
    { id: 'site-content', title: 'الإعلانات والمعلومات', group: 'الإدارة' },
    { id: 'local-backup', title: 'النسخ الاحتياطي', group: 'الإدارة' }
  ],

  actions: [
    { id: 'students.view', label: 'مشاهدة الطلاب' },
    { id: 'students.edit', label: 'تعديل بيانات الطلاب' },
    { id: 'students.create', label: 'إضافة طلاب' },
    { id: 'requests.view', label: 'مشاهدة الطلبات' },
    { id: 'requests.approve', label: 'اعتماد الطلبات' },
    { id: 'requests.reject', label: 'رفض الطلبات' },
    { id: 'requests.delete', label: 'حذف الطلبات' },
    { id: 'forms.submit', label: 'تقديم النماذج' },
    { id: 'export.pdf', label: 'تصدير وطباعة' },
    { id: 'periods.manage', label: 'فتح وإغلاق الفترات' },
    { id: 'assignments.manage', label: 'إسناد المرشدين' },
    { id: 'surveys.manage', label: 'إدارة الاستبيانات' },
    { id: 'talent.review', label: 'مراجعة طلبات الموهوبين' },
    { id: 'support.manage', label: 'متابعة المتعثرين' },
    { id: 'users.manage', label: 'إدارة المستخدمين' },
    { id: 'roles.manage', label: 'إدارة الأدوار' },
    { id: 'content.manage', label: 'إدارة الإعلانات' },
    { id: 'backup.manage', label: 'النسخ الاحتياطي' }
  ],

  defaultRoles: [
    {
      id: 'student', name: 'طالب', system: true,
      pages: ['student-dashboard', 'study-plan', 'gpa-calc', 'forms-list', 'my-requests', 'transcript', 'services', 'service-track', 'talent-program', 'student-voice', 'conversations', 'profile', 'notifications'],
      actions: { 'forms.submit': true, 'requests.view': true }
    },
    {
      id: 'advisor', name: 'مرشد أكاديمي', system: true,
      pages: ['staff-inbox', 'students-search', 'support-cases', 'conversations', 'profile', 'notifications'],
      actions: { 'students.view': true, 'requests.view': true, 'requests.approve': true, 'requests.reject': true, 'support.manage': true }
    },
    {
      id: 'coordinator', name: 'منسق الإرشاد بالقسم', system: true,
      pages: ['staff-inbox', 'students-search', 'support-cases', 'conversations', 'profile', 'notifications'],
      actions: { 'students.view': true, 'requests.view': true, 'requests.approve': true, 'requests.reject': true, 'support.manage': true }
    },
    {
      id: 'manager', name: 'مدير وحدة الإرشاد', system: true,
      pages: ['staff-inbox', 'students-search', 'students-mgmt', 'support-cases', 'conversations', 'transcript-center', 'periods', 'assignments', 'voice-admin', 'talent-admin', 'export-print', 'profile', 'notifications'],
      actions: { 'students.view': true, 'students.edit': true, 'requests.view': true, 'requests.approve': true, 'requests.reject': true, 'export.pdf': true, 'periods.manage': true, 'assignments.manage': true, 'surveys.manage': true, 'talent.review': true, 'support.manage': true }
    },
    {
      id: 'vice', name: 'وكيل الكلية لشؤون التعليم والطلاب', system: true,
      pages: ['dean-dashboard', 'staff-inbox', 'students-search', 'students-mgmt', 'support-cases', 'conversations', 'transcript-center', 'periods', 'talent-admin', 'export-print', 'profile', 'notifications'],
      actions: { 'students.view': true, 'students.edit': true, 'requests.view': true, 'requests.approve': true, 'requests.reject': true, 'export.pdf': true, 'periods.manage': true, 'talent.review': true, 'support.manage': true }
    },
    {
      id: 'affairs', name: 'شؤون الطلاب', system: true,
      pages: ['service-desk', 'staff-inbox', 'students-search', 'transcript-center', 'conversations', 'export-print', 'profile', 'notifications'],
      actions: { 'students.view': true, 'requests.view': true, 'export.pdf': true }
    },
    {
      id: 'dean', name: 'عميد الكلية', system: true,
      pages: ['dean-dashboard', 'staff-inbox', 'students-mgmt', 'students-search', 'support-cases', 'conversations', 'periods', 'assignments', 'voice-dean', 'voice-admin', 'service-desk', 'transcript-center', 'talent-admin', 'export-print', 'faculty-management', 'profile', 'notifications'],
      actions: { 'students.view': true, 'students.edit': true, 'students.create': true, 'requests.view': true, 'requests.approve': true, 'requests.reject': true, 'requests.delete': true, 'export.pdf': true, 'periods.manage': true, 'assignments.manage': true, 'surveys.manage': true, 'talent.review': true, 'support.manage': true }
    },
    {
      id: 'admin', name: 'مدير النظام', system: true,
      pages: [],
      actions: {}
    }
  ]
};
/* مدير النظام يملك كل الصفحات والإجراءات دائماً */
(function fillAdminRole() {
  const admin = window.FOS_ROLES.defaultRoles.find(r => r.id === 'admin');
  admin.pages = window.FOS_ROLES.pages.map(p => p.id);
  admin.actions = Object.fromEntries(window.FOS_ROLES.actions.map(a => [a.id, true]));
})();
