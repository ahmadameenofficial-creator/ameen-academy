// الأدوار والصلاحيات في لوحة التحكم. الملف ده من غير أي كود سيرفر عشان يتستخدم في الواجهة كمان.

export const PERMISSIONS = [
  "works", // أعمال الطلبة والتعليق عليها
  "students", // قايمة الطلاب وتقدمهم
  "contacts", // أرقام وإيميلات الطلاب
  "ban", // حظر وفك حظر
  "leads",
  "email",
  "courses",
  "blog",
  "brief",
  "offline",
  "payments",
  "commissions",
  "coupons",
  "delete", // مسح نهائي لطالب أو كورس
  "team",
  "activity",
  "vip",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const STAFF_ROLES = ["MANAGER", "CONTENT", "SUPPORT", "TEACHER", "ACCOUNTANT"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
/** ADMIN = أدمن كامل (User.role)، والباقي أدوار محدودة متسجلة في StaffAccess */
export type AccessRole = "ADMIN" | StaffRole;

const GRANTS: Record<StaffRole, readonly Permission[]> = {
  MANAGER: ["works", "students", "contacts", "ban", "leads", "email", "courses", "blog", "brief", "offline"],
  CONTENT: ["works", "courses", "blog", "brief"],
  SUPPORT: ["students", "contacts", "leads", "offline"],
  TEACHER: ["works", "students"],
  ACCOUNTANT: ["payments", "commissions", "coupons"],
};

export function can(role: AccessRole, permission: Permission): boolean {
  return role === "ADMIN" || GRANTS[role].includes(permission);
}

export function isStaffRole(value: unknown): value is StaffRole {
  return STAFF_ROLES.includes(value as StaffRole);
}

/** الدور الفعلي من بيانات المستخدم. أي قيمة مش معروفة بترجع لأقل صلاحية */
export function resolveAccess(userRole: string, staffRole: string | null | undefined): AccessRole | null {
  if (userRole === "ADMIN") return "ADMIN";
  if (userRole !== "INSTRUCTOR") return null;
  return isStaffRole(staffRole) ? staffRole : "TEACHER";
}

export const ROLE_INFO: Record<AccessRole, { label: string; does: string }> = {
  ADMIN: { label: "أدمن كامل", does: "كل حاجة، ومنها الفلوس والفريق والمسح النهائي" },
  MANAGER: { label: "مدير", does: "الطلاب والمحتوى والإيميل والأوفلاين. من غير فلوس الكورسات ولا الفريق" },
  CONTENT: { label: "محتوى", does: "الكورسات والمدونة والبريف وأعمال الطلبة" },
  SUPPORT: { label: "دعم ومتابعة", does: "الطلاب والعملاء والأوفلاين بأقساطه" },
  TEACHER: { label: "مدرس", does: "يعلّق على أعمال الطلبة ويشوف تقدمهم، من غير أرقامهم" },
  ACCOUNTANT: { label: "محاسب", does: "المدفوعات والعمولات وأكواد الخصم" },
};
