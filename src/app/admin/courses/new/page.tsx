import { requireAdmin } from "@/lib/admin-guard";
import { NewCourseForm } from "./new-course-form";

export default async function NewCoursePage() {
  await requireAdmin("courses");
  return <NewCourseForm />;
}
