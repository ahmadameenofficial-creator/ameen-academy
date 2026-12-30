import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { enrollmentsDb } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { CheckoutForm } from "./checkout-form";

export const dynamic = "force-dynamic";

export default async function CheckoutPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const course = await prisma.course.findUnique({
    where: { slug, isPublished: true },
    select: { id: true, title: true, slug: true, price: true, comparePrice: true },
  });

  if (!course) redirect("/courses");

  const session = await auth();
  if (!session?.user?.id) redirect(`/login?callbackUrl=/courses/${slug}/checkout`);
  if (await enrollmentsDb.findEnrollment(session.user.id, course.id)) redirect(`/dashboard/courses/${slug}`);

  return <CheckoutForm course={course} />;
}
