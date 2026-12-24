import {
  IconActivity, IconAddressBook, IconArticle, IconBook, IconBrush, IconCreditCard, IconGift, IconHome, IconMail,
  IconPalette, IconSchool, IconShieldCheck, IconStar, IconTag, IconShoppingBag, IconUsers, IconWallet, type Icon,
} from "@tabler/icons-react";
import { can, type AccessRole, type Permission } from "@/lib/staff-roles";

export interface NavItem {
  href: string;
  label: string;
  icon: Icon;
  needs: Permission | null;
  owner?: boolean; // لصاحب الأكاديمية بس
  file?: boolean; // تطبيق لوحده، مش صفحة من الموقع
}

const GROUPS: { title: string | null; items: NavItem[] }[] = [
  { title: null, items: [{ href: "/admin", label: "الرئيسية", icon: IconHome, needs: null }] },
  {
    title: "الناس",
    items: [
      { href: "/admin/students", label: "الطلاب", icon: IconUsers, needs: "students" },
      { href: "/admin/leads", label: "العملاء", icon: IconAddressBook, needs: "leads" },
      { href: "/admin/email", label: "الإيميل", icon: IconMail, needs: "email" },
    ],
  },
  {
    title: "المحتوى",
    items: [
      { href: "/admin/works", label: "أعمال الطلبة", icon: IconBrush, needs: "works" },
      { href: "/admin/courses", label: "الكورسات", icon: IconBook, needs: "courses" },
      { href: "/admin/reviews", label: "آراء الطلبة", icon: IconStar, needs: "courses" },
      { href: "/admin/brief", label: "البريف", icon: IconPalette, needs: "brief" },
      { href: "/admin/blog", label: "المدونة", icon: IconArticle, needs: "blog" },
    ],
  },
  { title: "الأوفلاين", items: [{ href: "/admin/offline", label: "الجروبات", icon: IconSchool, needs: "offline" }] },
  {
    title: "الفلوس",
    items: [
      { href: "/admin/payments", label: "المدفوعات", icon: IconCreditCard, needs: "payments" },
      { href: "/admin/commissions", label: "العمولات", icon: IconGift, needs: "commissions" },
      { href: "/admin/coupons", label: "أكواد الخصم", icon: IconTag, needs: "coupons" },
    ],
  },
  {
    title: "التطبيقات",
    items: [
      { href: "/admin/sales", label: "بيع جديد", icon: IconShoppingBag, needs: null, owner: true, file: true },
      { href: "/masareef/index.html", label: "مصاريفي", icon: IconWallet, needs: null, owner: true, file: true },
    ],
  },
  {
    title: "الإدارة",
    items: [
      { href: "/admin/team", label: "الفريق", icon: IconShieldCheck, needs: "team" },
      { href: "/admin/activity", label: "سجل الحركات", icon: IconActivity, needs: "activity" },
    ],
  },
];

export function navFor(role: AccessRole, owner = false) {
  return GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => (!i.owner || owner) && (!i.needs || can(role, i.needs))) })).filter((g) => g.items.length);
}

/** أهم 4 حاجات في شريط الموبايل، والباقي في "المزيد" */
const MOBILE_ORDER = ["/admin", "/admin/works", "/admin/students", "/admin/offline", "/admin/payments", "/admin/courses", "/admin/commissions", "/admin/blog", "/admin/leads"];
export function mobileItems(role: AccessRole): NavItem[] {
  const all = navFor(role).flatMap((g) => g.items);
  return MOBILE_ORDER.flatMap((href) => all.find((i) => i.href === href) ?? []).slice(0, 4);
}

export const isActive = (pathname: string, href: string) =>
  href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
