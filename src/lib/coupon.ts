interface CouponRule {
  discountType: string;
  discountValue: number;
  isActive: boolean;
  expiresAt: Date | null;
  maxUses: number | null;
  usedCount: number;
  courseId: string | null;
  minPrice: number | null;
}

/** سبب رفض الكود، أو null لو شغال */
export function couponProblem(coupon: CouponRule | null, course: { id: string; price: number }, now = new Date()): string | null {
  if (!coupon || !coupon.isActive) return "الكود مش صحيح";
  if (coupon.expiresAt && coupon.expiresAt < now) return "الكود منتهي";
  if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) return "الكود خلص";
  if (coupon.courseId && coupon.courseId !== course.id) return "الكود ده مش للكورس ده";
  if (coupon.minPrice && course.price < coupon.minPrice) return "الكورس ده أقل من الحد الأدنى للكود";
  return null;
}

/** قيمة الخصم بالقرش */
export function couponDiscount(coupon: Pick<CouponRule, "discountType" | "discountValue">, price: number) {
  const discount = coupon.discountType === "percentage" ? Math.round((price * coupon.discountValue) / 100) : coupon.discountValue;
  return Math.min(discount, price);
}
