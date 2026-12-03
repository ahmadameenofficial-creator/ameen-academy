export const MAX_MENTIONS = 5;
export type MentionScope = "community" | "gallery";
export type MentionMember = { id: string; name: string };

export function normalizeMention(value: string) {
  return value.normalize("NFKC").replace(/\s+/gu, " ").trim().toLocaleLowerCase("ar");
}

export function mentionDisplayName(value: string) {
  const name = value.normalize("NFKC").replace(/\s+/gu, " ").trim();
  return name.length >= 2 && name.length <= 80 && !/[@\p{Cc}\p{Cf}]/u.test(name) ? name : null;
}

export function containsMention(content: string, memberName: string) {
  const name = mentionDisplayName(memberName);
  if (!name) return false;
  const escaped = normalizeMention(name).replace(/[.*+?^\${}()|[\]\\]/g, "\\$&");
  return new RegExp("(?:^|[^\\p{L}\\p{M}\\p{N}_@])@" + escaped + "(?![\\p{L}\\p{M}\\p{N}_])", "u")
    .test(normalizeMention(content));
}

export function mentionAtCaret(value: string, caret: number) {
  const before = value.slice(0, caret);
  const match = /(?:^|[\s([{])@([\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’_-]*(?: +[\p{L}\p{M}\p{N}'’_-]+){0,3})$/u.exec(before);
  if (!match || match[1].length < 2 || match[1].length > 48) return null;
  return { start: caret - match[1].length - 1, end: caret, query: match[1] };
}
