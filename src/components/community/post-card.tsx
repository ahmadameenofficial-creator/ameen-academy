"use client";

import { useState } from "react";
import Link from "next/link";
import {
  IconMessageCircle,
  IconSend,
  IconLoader2,
  IconPinned,
  IconShield,
  IconDots,
  IconTrash,
  IconEdit,
  IconX,
  IconCheck,
  IconCornerDownLeft,
  IconHeart,
  IconChevronDown,
  IconArrowsMaximize,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/shared/avatar";
import { useToast } from "@/components/ui/toast";
import { apiClient, apiPost, apiPut, apiDelete, API } from "@/lib/api";
import { getTimeAgo } from "@/lib/format";
import { ReactionPicker } from "./reaction-picker";
import { ReactionsSummaryDisplay } from "./reactions-summary";
import { CommentItem } from "./comment-item";
import { MentionTextarea } from "./mention-textarea";
import { REACTION_TYPES, type CommentData, type Post } from "./types";

interface PostCardProps {
  post: Post;
  currentUserId?: string;
  currentUserRole?: string;
  currentUserName: string;
  currentUserImage?: string | null;
  onDelete: () => void;
  onEdit: (content: string) => void;
  isLoggedIn: boolean;
  priorityImage?: boolean;
  defaultOpenComments?: boolean;
}

export function PostCard({
  post,
  currentUserId,
  currentUserRole,
  currentUserName,
  currentUserImage,
  onDelete,
  onEdit,
  isLoggedIn,
  priorityImage = false,
  defaultOpenComments = false,
}: PostCardProps) {
  const [showComments, setShowComments] = useState(defaultOpenComments);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showReactions, setShowReactions] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [newComment, setNewComment] = useState("");
  const [commentMentions, setCommentMentions] = useState<string[]>([]);
  const [commenting, setCommenting] = useState(false);
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [myReaction, setMyReaction] = useState(post.reactionsSummary?.myReaction || null);
  const [reactionsSummary, setReactionsSummary] = useState(
    post.reactionsSummary || { total: 0, byType: {}, myReaction: null },
  );

  // التعليقات بتتدار محلياً — مفيش إعادة تحميل للفيد كله مع كل تعليق
  const [comments, setComments] = useState<CommentData[]>(post.comments);
  const [commentCount, setCommentCount] = useState(post._count.comments);
  const [loadingAll, setLoadingAll] = useState(false);
  const [loadedAll, setLoadedAll] = useState(false);

  const isOwner = currentUserId === post.user.id;
  const isAdmin = currentUserRole === "ADMIN";
  const canModify = isOwner || isAdmin;
  const timeAgo = getTimeAgo(post.createdAt);
  const { error } = useToast();

  // المعروض فعلياً (تعليقات + ردود) — عشان زرار "عرض الكل" يظهر بس لما فيه ناقص
  const shownCount = comments.reduce((n, c) => n + 1 + (c.replies?.length || 0), 0);
  const hasMoreComments = !loadedAll && commentCount > shownCount;

  async function handleReaction(type: string) {
    if (!isLoggedIn) return;
    try {
      const data = await apiPost<{ removed: boolean; type: string; reactions: typeof reactionsSummary }>(
        API.posts.react(post.id),
        { type },
      );
      setMyReaction(data.removed ? null : data.type);
      setReactionsSummary(data.reactions);
    } catch {
      error("معرفناش نسجّل التفاعل، جرّب تاني");
    }
  }

  async function loadAllComments() {
    setLoadingAll(true);
    try {
      const data = await apiClient<{ comments: CommentData[] }>(API.posts.comments(post.id));
      setComments(data.comments);
      setLoadedAll(true);
    } catch {
      error("معرفناش نحمّل التعليقات، جرّب تاني");
    }
    setLoadingAll(false);
  }

  async function handleComment() {
    if (!newComment.trim() || commenting) return;
    setCommenting(true);
    try {
      const created = await apiPost<CommentData>(API.posts.comments(post.id), {
        content: newComment,
        mentions: commentMentions,
        parentId: replyTo?.id || undefined,
      });
      // إضافة محلية فورية — من غير ما نرجّع الفيد لأول صفحة
      if (created.parentId) {
        setComments((prev) =>
          prev.map((c) =>
            c.id === created.parentId
              ? { ...c, replies: [...(c.replies || []), created] }
              : c,
          ),
        );
      } else {
        setComments((prev) => [...prev, created]);
      }
      setCommentCount((n) => n + 1);
      setNewComment("");
      setCommentMentions([]);
      setReplyTo(null);
    } catch {
      error("معرفناش نضيف التعليق، جرّب تاني");
    }
    setCommenting(false);
  }

  async function handleDeleteComment(commentId: string) {
    if (!confirm("متأكد إنك عايز تحذف التعليق ده؟")) return;
    try {
      await apiDelete(API.comments.delete(commentId));
      setComments((prev) =>
        prev
          .filter((c) => c.id !== commentId)
          .map((c) => ({
            ...c,
            replies: (c.replies || []).filter((r) => r.id !== commentId),
          })),
      );
      setCommentCount((n) => Math.max(0, n - 1));
    } catch {
      error("معرفناش نحذف التعليق، جرّب تاني");
    }
  }

  async function handleEditComment(commentId: string, content: string) {
    try {
      await apiPut(API.comments.update(commentId), { content });
      setComments((prev) =>
        prev.map((c) => ({
          ...(c.id === commentId ? { ...c, content } : c),
          replies: (c.replies || []).map((r) => (r.id === commentId ? { ...r, content } : r)),
        })),
      );
    } catch {
      error("معرفناش نعدّل التعليق، جرّب تاني");
    }
  }

  function handleSaveEdit() {
    if (editContent.trim() && editContent !== post.content) {
      onEdit(editContent);
    }
    setEditing(false);
  }

  const currentReactionEmoji = myReaction
    ? REACTION_TYPES.find((r) => r.type === myReaction)?.emoji
    : null;

  const canExpandCaption = post.content.length > 260 || post.content.split("\n").length > 4;
  const hasImage = !!post.image;

  return (
    <article id={"post-" + post.id} className="min-w-0 overflow-hidden rounded-[1.5rem] border border-border bg-card text-card-foreground shadow-sm">
      {/* Post Header */}
      <div className="px-4 py-3 sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <Link href={`/community/user/${post.user.id}`} className="flex min-w-0 items-center gap-3 rounded-xl hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
            <span className="shrink-0 rounded-full ring-2 ring-brand-500/40 ring-offset-2 ring-offset-card">
              <Avatar name={post.user.name} image={post.user.image} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-bold text-foreground">{post.user.name}</span>
                {post.user.role === "ADMIN" && (
                  <Badge variant="solid" className="text-[10px] px-1.5 py-0">
                    <IconShield className="h-2.5 w-2.5" /> أدمن
                  </Badge>
                )}
                {post.isPinned && <span aria-label="منشور مثبّت" role="img"><IconPinned aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-brand-500" /></span>}
              </div>
              <time dateTime={post.createdAt} suppressHydrationWarning className="text-xs text-muted-foreground">{timeAgo}</time>
            </div>
          </Link>

          {canModify && (
            <div className="relative">
              <button
                onClick={() => setShowMenu(!showMenu)}
                className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
                aria-expanded={showMenu}
                aria-label="خيارات المنشور"
              >
                <IconDots className="h-5 w-5" />
              </button>
              {showMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowMenu(false)} />
                  <div className="absolute left-0 top-full mt-1 bg-background border border-border rounded-xl shadow-lg z-20 py-1 w-36">
                    {isOwner && (
                      <button
                        onClick={() => { setEditing(true); setShowMenu(false); }}
                        className="flex items-center gap-2 w-full px-3 py-2 text-sm hover:bg-muted transition-colors"
                      >
                        <IconEdit className="h-4 w-4" /> تعديل
                      </button>
                    )}
                    <button
                      onClick={() => { onDelete(); setShowMenu(false); }}
                      className="flex items-center gap-2 w-full px-3 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
                    >
                      <IconTrash className="h-4 w-4" /> حذف
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {post.image && (
        <a
          href={post.image}
          target="_blank"
          rel="noopener noreferrer"
          className="group relative block aspect-[4/5] max-h-[40rem] overflow-hidden border-y border-border bg-muted/70 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500 sm:aspect-square"
          aria-label="افتح الصورة بالحجم الكامل في تبويب جديد"
        >
          {/* Uploads may come from existing storage hosts; keep the original pixel framing. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={post.image}
            alt={`صورة من منشور ${post.user.name}`}
            loading={priorityImage ? "eager" : "lazy"}
            decoding="async"
            className="h-full w-full object-contain"
          />
          <span aria-hidden="true" className="absolute bottom-3 end-3 grid size-8 place-items-center rounded-full bg-black/70 text-white sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100">
            <IconArrowsMaximize className="size-4" />
          </span>
        </a>
      )}

      {(editing || (!!post.content && !hasImage)) && (
        <div className="px-4 py-3 sm:px-5">
          {editing ? (
            <div className="space-y-2">
              <textarea
                aria-label="عدّل نص المنشور"
                value={editContent}
                onChange={(event) => setEditContent(event.target.value)}
                className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                rows={3}
                maxLength={2000}
                autoFocus
              />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setEditContent(post.content); }}>
                  <IconX aria-hidden="true" className="size-4" /> إلغاء
                </Button>
                <Button size="sm" onClick={handleSaveEdit}>
                  <IconCheck aria-hidden="true" className="size-4" /> حفظ
                </Button>
              </div>
            </div>
          ) : (
            <p dir="auto" className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground">{post.content}</p>
          )}
        </div>
      )}

      <div className="space-y-1 px-4 pb-3 pt-1 sm:px-5">
        <div className="flex items-center gap-1">
          <div className="relative flex items-center" onKeyDown={(event) => { if (event.key === "Escape") setShowReactions(false); }}>
            {isLoggedIn ? (
              <>
                <button
                  type="button"
                  onClick={() => handleReaction(myReaction || "like")}
                  aria-label={myReaction ? "إزالة التفاعل" : "أعجبني"}
                  aria-pressed={!!myReaction}
                  className="grid size-11 place-items-center rounded-full text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
                >
                  {currentReactionEmoji ? <span aria-hidden="true" className="text-xl leading-none">{currentReactionEmoji}</span> : <IconHeart aria-hidden="true" className="size-[23px]" />}
                </button>
                <button
                  type="button"
                  onClick={() => setShowReactions((visible) => !visible)}
                  aria-label="اختار تفاعل مختلف"
                  aria-expanded={showReactions}
                  className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
                >
                  <IconChevronDown aria-hidden="true" className="size-4" />
                </button>
              </>
            ) : (
              <Link href="/login" aria-label="سجّل دخولك عشان تتفاعل" className="grid size-11 place-items-center rounded-full text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
                <IconHeart aria-hidden="true" className="size-[23px]" />
              </Link>
            )}
            {isLoggedIn && showReactions && <ReactionPicker onReact={handleReaction} onClose={() => setShowReactions(false)} />}
          </div>
          <button
            type="button"
            onClick={() => setShowComments((visible) => !visible)}
            aria-expanded={showComments}
            aria-controls={`comments-${post.id}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
          >
            <IconMessageCircle aria-hidden="true" className="size-[23px]" />
            <span>تعليق</span>
          </button>
        </div>

        {reactionsSummary.total > 0 && (
          <div aria-live="polite" aria-label={`${reactionsSummary.total} تفاعل`}>
            <ReactionsSummaryDisplay summary={reactionsSummary} />
          </div>
        )}
        {hasImage && !editing && post.content && (
          <div className="mt-1 min-w-0">
            <p dir="auto" className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
              {canExpandCaption && !captionExpanded ? `${post.content.split("\n").slice(0, 4).join("\n").slice(0, 260).trimEnd()}…` : post.content}
            </p>
            {canExpandCaption && (
              <button type="button" aria-expanded={captionExpanded} onClick={() => setCaptionExpanded((expanded) => !expanded)} className="min-h-8 rounded px-1 text-sm font-semibold text-brand-600 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
                {captionExpanded ? "عرض أقل" : "اقرأ باقي المنشور"}
              </button>
            )}
          </div>
        )}
        {commentCount > 0 && (
          <button
            type="button"
            onClick={() => setShowComments((visible) => !visible)}
            aria-expanded={showComments}
            aria-controls={`comments-${post.id}`}
            className="block min-h-8 rounded px-1 text-sm text-muted-foreground hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
          >
            {showComments ? "اخفي التعليقات" : `عرض التعليقات (${commentCount.toLocaleString("ar-EG")})`}
          </button>
        )}
      </div>

      {/* Comments Section */}
      {showComments && (
        <div id={`comments-${post.id}`} className="border-t border-border bg-muted/20">
          {(comments.length > 0 || hasMoreComments) && (
            <div className="px-4 py-2 space-y-3">
              {comments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  currentUserId={currentUserId}
                  currentUserRole={currentUserRole}
                  isLoggedIn={isLoggedIn}
                  onReply={(id, name) => setReplyTo({ id, name })}
                  onDelete={handleDeleteComment}
                  onEdit={handleEditComment}
                />
              ))}
              {hasMoreComments && (
                <button
                  onClick={loadAllComments}
                  disabled={loadingAll}
                  className="w-full text-xs text-brand-600 hover:underline text-center py-1 disabled:opacity-50"
                >
                  {loadingAll ? "ثواني…" : `عرض كل التعليقات (${commentCount})`}
                </button>
              )}
            </div>
          )}

          {isLoggedIn && (
            <div className="px-4 py-3 space-y-2">
              {replyTo && (
                <div className="flex items-center gap-2 text-xs text-brand-600 bg-brand-50 rounded-lg px-3 py-1.5">
                  <IconCornerDownLeft className="h-3.5 w-3.5" />
                  <span>رد على {replyTo.name}</span>
                  <button onClick={() => setReplyTo(null)} aria-label="إلغاء الرد" className="mr-auto hover:text-destructive">
                    <IconX className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2.5">
                <Avatar name={currentUserName} image={currentUserImage} size="sm" />
                <div className="flex-1 flex items-center gap-2 bg-muted/50 rounded-full pr-4 pl-1 py-1">
                  <MentionTextarea
                    scope="community"
                    value={newComment}
                    onChange={setNewComment}
                    onMentionsChange={setCommentMentions}
                    rows={1}
                    placeholder={replyTo ? `رد على ${replyTo.name}...` : "اكتب تعليق..."}
                    aria-label="اكتب تعليق"
                    className="min-w-0 resize-none bg-transparent text-sm placeholder:text-muted-foreground focus:outline-none"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        void handleComment();
                      }
                    }}
                    maxLength={1000}
                  />
                  <button
                    aria-label="إرسال التعليق"
                    onClick={handleComment}
                    disabled={commenting || !newComment.trim()}
                    className="p-1.5 rounded-full text-brand-500 hover:bg-brand-50 disabled:opacity-40 transition-colors"
                  >
                    {commenting ? <IconLoader2 className="h-4 w-4 animate-spin" /> : <IconSend className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
