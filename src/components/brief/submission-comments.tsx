"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { IconMessageCircle2, IconTrash } from "@tabler/icons-react";
import { MentionTextarea } from "@/components/community/mention-textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ApiError, apiClient, apiPost } from "@/lib/api";
import { formatDate, getInitials } from "@/lib/utils";

interface Comment {
  id: string;
  content: string;
  createdAt: string;
  author: string;
  canDelete: boolean;
}
interface Page {
  comments: Comment[];
  nextCursor: string | null;
  focused: Comment | null;
}

const validId = /^[a-zA-Z0-9_-]{1,100}$/;

function mergeComments(first: Comment[], second: Comment[]) {
  const seen = new Set<string>();
  return [...first, ...second].filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function SubmissionComments({ submissionId, signedIn }: { submissionId: string; signedIn: boolean }) {
  const endpoint = `/api/brief/submissions/${encodeURIComponent(submissionId)}/comments`;
  const [comments, setComments] = useState<Comment[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [reading, setReading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [readingError, setReadingError] = useState("");
  const [writeError, setWriteError] = useState("");
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [closed, setClosed] = useState(false);
  const sendingLock = useRef(false);
  const lastTry = useRef<{ key: string; id: string } | null>(null);

  useEffect(() => {
    const abort = new AbortController();
    const hash = window.location.hash;
    const focus = hash.startsWith("#comment-") && validId.test(hash.slice(9)) ? hash.slice(9) : null;
    const query = focus ? `?focus=${encodeURIComponent(focus)}` : "";
    setReading(true);
    setReadingError("");
    apiClient<Page>(endpoint + query, { signal: abort.signal })
      .then((page) => {
        if (abort.signal.aborted) return;
        setComments(mergeComments(page.focused ? [page.focused] : [], page.comments));
        setFocusId(focus);
        setNextCursor(page.nextCursor);
        setLoaded(true);
      })
      .catch((err: unknown) => {
        if (abort.signal.aborted) return;
        if (err instanceof ApiError && err.status === 404) {
          setClosed(true);
          return;
        }
        setReadingError("معرفناش نجيب التعليقات.");
      })
      .finally(() => { if (!abort.signal.aborted) setReading(false); });
    return () => abort.abort();
  }, [endpoint, reload]);

  useEffect(() => {
    if (!focusId || !comments.some(({ id }) => id === focusId)) return;
    document.getElementById(`comment-${focusId}`)?.scrollIntoView({ block: "center" });
    setFocusId(null);
  }, [comments, focusId]);

  async function loadOlder() {
    if (reading || !nextCursor) return;
    setReading(true);
    setReadingError("");
    try {
      const page = await apiClient<Page>(`${endpoint}?before=${encodeURIComponent(nextCursor)}`);
      setComments((current) => mergeComments(current, page.comments));
      setNextCursor(page.nextCursor);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setClosed(true);
      else setReadingError("معرفناش نجيب التعليقات الأقدم.");
    } finally {
      setReading(false);
    }
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = text.trim();
    if (!content || content.length > 1000 || sendingLock.current || closed) return;
    sendingLock.current = true;
    setSending(true);
    setWriteError("");
    // Reuse the request id if a response was lost and the same draft is retried.
    const key = JSON.stringify([content, mentions]);
    try {
      if (lastTry.current?.key !== key) lastTry.current = { key, id: crypto.randomUUID() };
      const { comment } = await apiPost<{ comment: Comment }>(endpoint, {
        content, mentions, requestId: lastTry.current.id,
      });
      setComments((current) => mergeComments([comment], current));
      setText("");
      setMentions([]);
      lastTry.current = null;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setClosed(true);
      else setWriteError(err instanceof ApiError ? err.message : "معرفناش نحفظ التعليق. جرّب تاني.");
    } finally {
      sendingLock.current = false;
      setSending(false);
    }
  }

  async function remove(commentId: string) {
    if (deleting || !window.confirm("تحذف التعليق من المشروع؟")) return;
    setDeleting(commentId);
    setWriteError("");
    try {
      // apiClient assumes every success has JSON; this DELETE deliberately returns 204.
      const response = await fetch(endpoint, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commentId }),
      });
      if (response.status === 204) setComments((current) => current.filter((comment) => comment.id !== commentId));
      else {
        const payload = await response.json().catch(() => null);
        setWriteError(payload?.error || "معرفناش نحذف التعليق.");
      }
    } catch {
      setWriteError("معرفناش نحذف التعليق.");
    } finally {
      setDeleting(null);
    }
  }

  return (
    <Card className="mt-8 scroll-mt-24" id="comments">
      <CardContent className="space-y-5 p-4 sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
          <IconMessageCircle2 size={21} className="text-brand-500" /> تعليقات المشروع
        </h2>
        {closed ? <p className="text-sm text-muted-foreground">المشروع مش متاح للتعليقات دلوقتي.</p> : <>
          {signedIn && loaded ? (
            <form onSubmit={publish} className="space-y-2">
              <label htmlFor="submission-comment" className="block text-sm font-medium">قول رأيك في التصميم</label>
              <MentionTextarea
                id="submission-comment"
                scope="gallery"
                value={text}
                onChange={setText}
                onMentionsChange={setMentions}
                rows={3}
                maxLength={1000}
                disabled={sending}
                placeholder="اكتب ملاحظة مفيدة، أو اكتب @ عشان تعمل منشن لمصمّم"
                className="w-full resize-y rounded-xl border border-border bg-background p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                aria-describedby="submission-comment-visibility"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p id="submission-comment-visibility" className="text-xs text-muted-foreground">
                  اسمك وتعليقك هيظهروا لزوار المشروع.
                </p>
                <Button type="submit" size="sm" disabled={sending || !text.trim()}>{sending ? "بيتّبعت…" : "انشر التعليق"}</Button>
              </div>
            </form>
          ) : !signedIn && loaded ? (
            <p className="text-sm text-muted-foreground">
              <Link href={`/login?callbackUrl=${encodeURIComponent(`/brief/submissions/${submissionId}#comments`)}`} className="font-semibold text-brand-600 hover:underline">
                سجّل دخولك
              </Link>{" "}عشان تضيف تعليق.
            </p>
          ) : null}
          {(writeError || readingError) && (
            <p className="text-sm text-destructive" role="alert">{writeError || readingError}</p>
          )}
          {!loaded && (readingError ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setReload((value) => value + 1)}>جرّب تاني</Button>
          ) : <p className="text-sm text-muted-foreground" role="status">بنحمّل التعليقات…</p>)}
          {loaded && comments.length === 0 && <p className="text-sm text-muted-foreground">لسه مفيش تعليقات. ابدأ بملاحظة مفيدة عن التصميم.</p>}
          {comments.length > 0 && (
            <ul className="divide-y divide-border border-t border-border">
              {comments.map((comment) => (
                <li id={`comment-${comment.id}`} className="flex scroll-mt-24 gap-3 py-4 target:bg-brand-50/40 dark:target:bg-brand-900/20" key={comment.id}>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700" aria-hidden>
                    {getInitials(comment.author)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="max-w-full break-words text-sm font-semibold">{comment.author}</span>
                      <time dateTime={comment.createdAt} className="text-xs text-muted-foreground">{formatDate(new Date(comment.createdAt))}</time>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{comment.content}</p>
                  </div>
                  {comment.canDelete && (
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="احذف التعليق"
                      disabled={Boolean(deleting)} onClick={() => void remove(comment.id)}>
                      <IconTrash size={16} className="text-muted-foreground" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {nextCursor && (
            <Button type="button" variant="outline" size="sm" onClick={() => void loadOlder()} disabled={reading}>
              {reading ? "بنحمّل…" : "تعليقات أقدم"}
            </Button>
          )}
        </>}
      </CardContent>
    </Card>
  );
}
