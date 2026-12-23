// بيحسب الثواني اللي الطالب شافها فعلاً. كود بحت عشان يتختبر لوحده.

/** الدرس بيتحسب لما يتشاف منه 80%. التقديم لآخر الفيديو مبيتحسبش */
export const COMPLETE_AT = 0.8;
/** أقل مشاهدة تتسجل على إن الطالب بدأ الدرس */
export const STARTED_AT = 10;
/** أكبر فرق بين قراءتين ورا بعض يتحسب مشاهدة عادية (حتى على سرعة 2x)، والأكبر منه تقديم */
const MAX_STEP = 3;

export class WatchTracker {
  private readonly seen = new Set<number>();
  private last: number | null = null;
  position = 0;
  duration = 0;

  constructor(private readonly before = 0) {}

  update(time: number, duration?: number) {
    if (duration && Number.isFinite(duration)) this.duration = duration;
    if (!Number.isFinite(time) || time < 0) return;
    const step = this.last === null ? 0 : time - this.last;
    if (this.last !== null && step > 0 && step <= MAX_STEP) {
      for (let s = Math.floor(this.last); s < Math.floor(time); s++) this.seen.add(s);
    }
    this.last = time;
    this.position = time;
  }

  /** الثواني اللي اتشافت في الزيارة دي، من غير تكرار */
  get session() {
    return this.seen.size;
  }

  get watched() {
    // لو كان شافه كله قبل كدا ولغى الإكمال، يبقى عايز يعيده: نعدّ من الأول
    const before = this.duration && this.before >= this.duration * COMPLETE_AT ? 0 : this.before;
    const total = before + this.session;
    return Math.floor(this.duration ? Math.min(total, this.duration) : total);
  }

  get isComplete() {
    return this.duration > 0 && this.session > 0 && this.watched >= this.duration * COMPLETE_AT;
  }

  /** في آخر الفيديو بنرجّعه للأول، عشان المرة الجاية ميفتحش على النهاية */
  get resumeAt() {
    return this.duration && this.duration - this.position < 15 ? 0 : Math.floor(this.position);
  }
}

export type PlayerReading = { time: number; duration?: number };

/** بيقرا رسالة المشغّل (يوتيوب أو Bunny) ويرجّع مكان التشغيل لو موجود */
export function readPlayerMessage(raw: unknown): PlayerReading | null {
  let data = raw;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== "object") return null;
  const m = data as { event?: string; context?: string; info?: { currentTime?: number; duration?: number } | null; value?: { seconds?: number; duration?: number } | null };
  if (m.event === "infoDelivery" || m.event === "initialDelivery") {
    return typeof m.info?.currentTime === "number" || typeof m.info?.duration === "number"
      ? { time: m.info.currentTime ?? NaN, duration: m.info.duration }
      : null;
  }
  if (m.context === "player.js" && m.event === "timeupdate" && typeof m.value?.seconds === "number") {
    return { time: m.value.seconds, duration: m.value.duration };
  }
  return null;
}
