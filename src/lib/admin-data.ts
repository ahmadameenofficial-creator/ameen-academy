import { prisma } from "@/lib/prisma";
import { MAIN_COURSE_SLUG } from "@/lib/constants";
import { getAhmedReviews } from "@/lib/brief/ahmed-review";
import { can, type AccessRole } from "@/lib/staff-roles";
import { studentPhase, type Phase } from "@/lib/student-phase";

const DAY = 86_400_000;
export const CONTACT_ACTION = "student.contact";

// ============ أعمال الطلبة ============

export interface StaffWork {
  id: string;
  imageUrl: string;
  note: string | null;
  briefTitle: string;
  student: { id: string; name: string };
  createdAt: Date;
  comments: number;
  waiting: boolean; // محدش من الفريق قيّمه، أو طالب تقييم أحمد
  /** الطالب طلب تقييم أحمد بالاسم ولسه مردش */
  asked: boolean;
  focus: string | null;
}

export async function getWorks(): Promise<StaffWork[]> {
  const rows = await prisma.briefSubmission.findMany({
    where: { status: "PUBLISHED", brief: { isPublished: true } },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true, imageUrl: true, thumbnailUrl: true, note: true, expertFeedback: true, createdAt: true,
      brief: { select: { title: true } },
      user: { select: { id: true, name: true, role: true } },
    },
  });
  // التعليقات متخزنة على منشور حاوية بـ id = work-<id> (شوف lib/brief/work-comments)
  const [comments, reviews] = await Promise.all([
    prisma.comment.findMany({
      where: { postId: { in: rows.map((r) => `work-${r.id}`) }, isDeleted: false },
      select: { postId: true, user: { select: { role: true } } },
    }),
    getAhmedReviews(rows.map((r) => ({ id: r.id, userId: r.user.id }))),
  ]);
  const count = new Map<string, number>();
  const answered = new Set<string>();
  for (const c of comments) {
    count.set(c.postId, (count.get(c.postId) ?? 0) + 1);
    if (c.user.role !== "STUDENT") answered.add(c.postId);
  }
  const isAsked = (id: string) => reviews.get(id)?.state === "asked";
  const works = rows.map((r) => ({
    id: r.id,
    imageUrl: r.thumbnailUrl || r.imageUrl,
    note: r.note,
    briefTitle: r.brief.title,
    student: { id: r.user.id, name: r.user.name || "طالب" },
    createdAt: r.createdAt,
    comments: count.get(`work-${r.id}`) ?? 0,
    asked: isAsked(r.id),
    focus: isAsked(r.id) ? reviews.get(r.id)?.focus ?? null : null,
    waiting: isAsked(r.id) || (r.user.role === "STUDENT" && !r.expertFeedback && !answered.has(`work-${r.id}`)),
  }));
  // اللي طلبوا تقييم أحمد في الأول
  return [...works.filter((w) => w.asked), ...works.filter((w) => !w.asked)];
}

// ============ الطلاب ============

export interface StudentRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  image: string | null;
  isBanned: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
  lastContactAt: Date | null;
  phase: Phase;
  completedLessons: number;
  totalLessons: number;
}

const mainCourse = () =>
  prisma.course.findFirst({
    where: { slug: MAIN_COURSE_SLUG },
    select: { id: true, _count: { select: { lessons: true } } },
  });

/** الأرقام والإيميلات مبتطلعش من السيرفر أصلاً لو الدور مايسمحش */
export async function getStudents(role: AccessRole): Promise<StudentRow[]> {
  const course = await mainCourse();
  const inCourse = { lesson: { courseId: course?.id ?? "" } };
  const [users, activity, completed, contacts] = await Promise.all([
    prisma.user.findMany({
      where: { role: "STUDENT" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true, name: true, email: true, phone: true, image: true, isBanned: true, createdAt: true, lastLoginAt: true,
        enrollments: { where: { courseId: course?.id ?? "" }, select: { completedAt: true } },
      },
    }),
    prisma.lessonProgress.groupBy({ by: ["userId"], where: inCourse, _max: { updatedAt: true } }),
    prisma.lessonProgress.groupBy({ by: ["userId"], where: { ...inCourse, isCompleted: true }, _count: { _all: true } }),
    prisma.auditLog.groupBy({ by: ["target"], where: { action: CONTACT_ACTION }, _max: { createdAt: true } }),
  ]);
  const lastActivity = new Map(activity.map((a) => [a.userId, a._max.updatedAt]));
  const done = new Map(completed.map((c) => [c.userId, c._count._all]));
  const contacted = new Map(contacts.map((c) => [c.target, c._max.createdAt]));
  const showContacts = can(role, "contacts");
  const totalLessons = course?._count.lessons ?? 0;

  return users.map(({ enrollments, ...u }) => {
    const completedLessons = Math.min(done.get(u.id) ?? 0, totalLessons);
    return {
      ...u,
      name: u.name || "من غير اسم",
      email: showContacts ? u.email : null,
      phone: showContacts ? u.phone : null,
      lastContactAt: contacted.get(u.id) ?? null,
      completedLessons,
      totalLessons,
      phase: studentPhase({
        enrolled: enrollments.length > 0,
        completed: Boolean(enrollments[0]?.completedAt),
        completedLessons,
        totalLessons,
        lastActivity: lastActivity.get(u.id) ?? null,
      }),
    };
  });
}

export async function getStudent(id: string, role: AccessRole) {
  const user = await prisma.user.findFirst({
    where: { id, role: "STUDENT" },
    select: {
      id: true, name: true, email: true, phone: true, image: true, isBanned: true, bannedReason: true, createdAt: true, lastLoginAt: true,
      enrollments: { orderBy: { enrolledAt: "desc" }, select: { enrolledAt: true, completedAt: true, course: { select: { id: true, title: true, _count: { select: { lessons: true } } } } } },
      briefSubmissions: { orderBy: { createdAt: "desc" }, take: 24, select: { id: true, imageUrl: true, thumbnailUrl: true, status: true, createdAt: true, brief: { select: { title: true } } } },
      certificates: { select: { id: true, issuedAt: true, course: { select: { title: true } } } },
      offlineStudent: { select: { group: { select: { id: true, name: true } } } },
      payments: { orderBy: { createdAt: "desc" }, select: { id: true, amount: true, status: true, createdAt: true, course: { select: { title: true } } } },
    },
  });
  if (!user) return null;
  const [progress, contacts] = await Promise.all([
    prisma.lessonProgress.findMany({
      where: { userId: id },
      orderBy: { updatedAt: "desc" },
      select: { isCompleted: true, updatedAt: true, lesson: { select: { title: true, courseId: true } } },
    }),
    prisma.auditLog.findMany({ where: { action: CONTACT_ACTION, target: id }, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } }),
  ]);
  const showContacts = can(role, "contacts");
  return {
    ...user,
    name: user.name || "من غير اسم",
    email: showContacts ? user.email : null,
    phone: showContacts ? user.phone : null,
    payments: can(role, "payments") ? user.payments : null,
    lastContactAt: contacts[0]?.createdAt ?? null,
    lastLesson: progress[0] ?? null,
    courses: user.enrollments.map((e) => ({
      id: e.course.id,
      title: e.course.title,
      enrolledAt: e.enrolledAt,
      completedAt: e.completedAt,
      total: e.course._count.lessons,
      done: progress.filter((p) => p.isCompleted && p.lesson.courseId === e.course.id).length,
    })),
  };
}

// ============ الرئيسية ============

export interface Todo {
  key: string;
  count: number;
  /** [مفرد، مثنى، جمع] */
  noun: [string, string, string];
  detail: string;
  href: string;
  action: string;
}

export function pickTodos(role: AccessRole, c: Record<"payments" | "flagged" | "notStarted" | "stalled" | "joins" | "dues" | "reviews", number>): Todo[] {
  const all: (Todo & { show: boolean })[] = [
    { key: "payments", show: can(role, "payments"), count: c.payments, noun: ["دفعة", "دفعتين", "دفعات"], detail: "في انتظار تأكيدك عشان الطالب يدخل الكورس", href: "/admin/payments?status=PENDING", action: "راجعها" },
    { key: "joins", show: can(role, "offline"), count: c.joins, noun: ["طلب", "طلبين", "طلبات"], detail: "انضمام للأوفلاين في انتظار موافقتك", href: "/admin/offline", action: "شوف الطلبات" },
    { key: "dues", show: can(role, "offline"), count: c.dues, noun: ["قسط", "قسطين", "أقساط"], detail: "في الأوفلاين ميعاد دفعهم جه", href: "/admin/offline", action: "ابعت تذكير" },
    { key: "reviews", show: can(role, "courses"), count: c.reviews, noun: ["رأي", "رأيين", "آراء"], detail: "من طلبة خلّصوا الكورس في آخر أسبوعين، ولسه مش ظاهرين في الموقع", href: "/admin/reviews", action: "اقراهم" },
    { key: "flagged", show: can(role, "brief"), count: c.flagged, noun: ["عمل", "عملين", "أعمال"], detail: "عليهم بلاغ ومحتاجين قرارك", href: "/admin/brief", action: "راجعهم" },
    { key: "notStarted", show: can(role, "contacts"), count: c.notStarted, noun: ["طالب", "طالبين", "طلاب"], detail: "من تسجيلات آخر أسبوعين لسه من غير ولا درس، ومحدش كلمهم", href: "/admin/students?phase=not-started&contact=none", action: "كلمهم" },
    { key: "stalled", show: can(role, "contacts"), count: c.stalled, noun: ["طالب", "طالبين", "طلاب"], detail: "في نص الكورس من غير أي حركة من أسبوع أو أكتر", href: "/admin/students?phase=stalled", action: "رجّعهم" },
  ];
  return all.filter((t) => t.show && t.count > 0).map(({ show: _show, ...t }) => t);
}

export async function getHome(role: AccessRole) {
  const now = Date.now();
  const week = new Date(now - 7 * DAY);
  const lastWeek = new Date(now - 14 * DAY);
  const sees = { works: can(role, "works"), students: can(role, "students"), offline: can(role, "offline") };
  const between = (field: string) => [{ [field]: { gte: week } }, { [field]: { gte: lastWeek, lt: week } }];

  const [works, students, payments, flagged, joins, dues, reviews, lessonsNow, lessonsBefore] = await Promise.all([
    sees.works ? getWorks() : null,
    sees.students ? getStudents(role) : null,
    can(role, "payments") ? prisma.payment.count({ where: { status: "PENDING" } }) : 0,
    can(role, "brief") ? prisma.briefSubmission.count({ where: { status: "FLAGGED" } }) : 0,
    sees.offline ? prisma.offlineStudent.count({ where: { status: "PENDING" } }) : 0,
    sees.offline ? prisma.offlineStudent.count({ where: { status: "ACTIVE", nextDueDate: { lte: new Date(now) } } }) : 0,
    can(role, "courses") ? prisma.rating.count({ where: { isPinned: false, comment: { not: null }, updatedAt: { gte: lastWeek } } }) : 0,
    ...(sees.students
      ? between("completedAt").map((w) => prisma.lessonProgress.count({ where: { isCompleted: true, ...w } }))
      : [0, 0]),
  ]);

  const inWeek = (rows: { createdAt: Date }[]): [number, number] => [
    rows.filter((r) => r.createdAt >= week).length,
    rows.filter((r) => r.createdAt >= lastWeek && r.createdAt < week).length,
  ];
  const started = (s: StudentRow) => s.phase !== "no-course" && s.phase !== "not-started";

  return {
    waiting: works?.filter((w) => w.waiting) ?? null,
    todos: pickTodos(role, {
      payments, flagged, joins, dues, reviews,
      notStarted: students?.filter((s) => s.phase === "not-started" && !s.lastContactAt && !s.isBanned && s.createdAt >= lastWeek).length ?? 0,
      stalled: students?.filter((s) => s.phase === "stalled" && !s.isBanned).length ?? 0,
    }),
    path: students && [
      { label: "سجّلوا", value: students.length, href: "/admin/students" },
      { label: "دخلوا الكورس", value: students.filter((s) => s.phase !== "no-course").length, href: "/admin/students?phase=enrolled" },
      { label: "بدأوا الدروس", value: students.filter(started).length, href: "/admin/students?phase=started" },
      { label: "خلّصوا", value: students.filter((s) => s.phase === "done").length, href: "/admin/students?phase=done" },
    ],
    week: [
      ...(students ? [{ label: "طالب جديد", now: inWeek(students)[0], before: inWeek(students)[1] }, { label: "درس اتخلّص", now: lessonsNow, before: lessonsBefore }] : []),
      ...(works ? [{ label: "عمل اترفع", now: inWeek(works)[0], before: inWeek(works)[1] }] : []),
    ],
    recent: students?.slice(0, 6) ?? null,
  };
}
