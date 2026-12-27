import { SITE_CONFIG } from "@/lib/constants";

/** جوجل بيقص العنوان الطويل، فلو اسم الأكاديمية هيطوّله بنسيبه من غيره */
export function fitTitle(title: string) {
  return `${title} | ${SITE_CONFIG.nameAr}`.length > 65 ? { absolute: title } : title;
}
