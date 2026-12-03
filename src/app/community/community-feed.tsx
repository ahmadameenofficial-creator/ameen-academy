"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
  IconArrowDown, IconArrowUpLeft, IconBrush, IconLoader2, IconMail,
  IconMessageCircle, IconPhoto, IconPlus,
} from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { PostComposer } from "@/components/community/post-composer";
import { PostCard } from "@/components/community/post-card";
import { useToast } from "@/components/ui/toast";
import { apiClient, apiPost, apiPut, apiDelete, API } from "@/lib/api";
import type { Post } from "@/components/community/types";

const shortcuts = [
  { href: "/brief/gallery", label: "أعمال الطلاب", detail: "اتفرّج على المشاريع المنشورة", icon: IconPhoto },
  { href: "/brief/generate", label: "جرّب بريف", detail: "ابدأ مشروع جديد للتدريب", icon: IconBrush },
];

interface FeedPage {
  posts: Post[];
  pages: number;
}

export function CommunityFeed({ initialPosts, initialPages, focusedPostId }: { initialPosts: Post[]; initialPages: number; focusedPostId?: string }) {
  const { data: session } = useSession();
  const [posts, setPosts] = useState(initialPosts);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(initialPages);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const loadingPage = useRef(false);
  const requestVersion = useRef(0);
  const { error } = useToast();
  const user = session?.user;

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    apiClient<{ count: number }>(API.messages.unread)
      .then((data) => { if (active) setUnreadCount(data.count); })
      .catch(() => {});
    return () => { active = false; };
  }, [user?.id]);

  async function loadPage(nextPage: number) {
    const append = nextPage !== 1;
    if (append && loadingPage.current) return;
    loadingPage.current = true;
    const version = ++requestVersion.current;
    setLoading(true);
    try {
      const data = await apiClient<FeedPage>(API.posts.list({ page: nextPage }));
      if (version !== requestVersion.current) return;
      if (append) {
        setPosts((current) => {
          const seen = new Set(current.map((post) => post.id));
          return [...current, ...data.posts.filter((post) => !seen.has(post.id))];
        });
      } else {
        setPosts(data.posts);
      }
      // Advance only after loading the requested page, so retries never skip posts.
      setPage(nextPage);
      setPages(data.pages);
    } catch {
      if (version === requestVersion.current) error("معرفناش نحمّل المنشورات، جرّب تاني");
    } finally {
      if (version === requestVersion.current) {
        loadingPage.current = false;
        setLoading(false);
      }
    }
  }

  async function handlePost(content: string, image?: string, mentions?: string[]) {
    await apiPost(API.posts.create, { content, image, mentions });
    await loadPage(1);
  }

  async function handleDeletePost(postId: string) {
    if (!confirm("متأكد إنك عايز تحذف المنشور ده؟")) return;
    try {
      await apiDelete(API.posts.delete(postId));
      setPosts((current) => current.filter((post) => post.id !== postId));
    } catch {
      error("معرفناش نحذف المنشور، جرّب تاني");
    }
  }

  async function handleEditPost(postId: string, content: string) {
    try {
      await apiPut(API.posts.update(postId), { content });
      setPosts((current) => current.map((post) => (
        post.id === postId ? { ...post, content } : post
      )));
    } catch {
      error("معرفناش نعدّل المنشور، جرّب تاني");
    }
  }

  return (
    <div dir="rtl" className="min-h-screen bg-muted/25">
      <div className="mx-auto w-full max-w-[70rem] px-3 pb-14 pt-5 sm:px-6 sm:pt-8">
        <header className="relative isolate overflow-hidden rounded-[1.75rem] border border-violet-300/15 bg-[#1d1034] px-5 py-6 text-white sm:px-8 sm:py-8">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,_#6739ad_0%,_transparent_58%)]" />
          <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-5">
            <div>
              <div className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-violet-200">
                <IconPhoto aria-hidden="true" className="size-4" />
                مساحة المبدعين
              </div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">كوميونتي أكاديمية أمين</h1>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-violet-100 sm:text-base">
                شوف تصاميم زمايلك، شارك شغلك، وخد رأي يساعدك تطوّره.
              </p>
            </div>
            {user && (
              <Link href="/community/messages" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 text-sm font-bold hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                <IconMail aria-hidden="true" className="size-5" />
                الرسائل
                {unreadCount > 0 && (
                  <span aria-label={`${unreadCount} رسالة غير مقروءة`} className="rounded-full bg-white px-2 py-0.5 text-xs text-violet-950">
                    {unreadCount.toLocaleString("ar-EG")}
                  </span>
                )}
              </Link>
            )}
          </div>
        </header>

        <div className="mt-5 grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,39rem)_minmax(0,1fr)] lg:gap-7">
          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <nav aria-label="اختصارات المجتمع" className="mb-4 grid grid-cols-2 gap-2 lg:hidden">
              {shortcuts.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className="flex min-h-11 items-center gap-2 rounded-2xl border border-border bg-card px-3 text-xs font-bold text-foreground hover:border-brand-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 sm:text-sm">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-500/10 text-brand-600">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  {label}
                </Link>
              ))}
            </nav>

            <section id="share-your-work" aria-label="شارك في المجتمع" className="scroll-mt-24">
              <PostComposer userName={user?.name || ""} userImage={user?.image} isLoggedIn={!!user} onPost={handlePost} />
            </section>

            <section aria-labelledby="community-feed-label" className="mt-6">
              <div className="mb-3 flex items-center justify-between gap-2 px-1">
                <h2 id="community-feed-label" className="flex items-center gap-2 text-base font-extrabold text-foreground">
                  <IconMessageCircle aria-hidden="true" className="size-5 text-brand-500" />
                  المنشورات
                </h2>
                <span className="rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">الأحدث</span>
              </div>

              {posts.length === 0 ? (
                <div className="rounded-[1.5rem] border border-dashed border-border bg-card px-6 py-11 text-center">
                  <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-brand-500/10 text-brand-600">
                    <IconPhoto aria-hidden="true" className="size-6" />
                  </span>
                  <h3 className="font-extrabold text-foreground">لسه مفيش منشورات</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">ابدأ بسؤال أو شارك تصميم عايز تاخد رأي زمايلك فيه.</p>
                </div>
              ) : (
                <div className="space-y-5">
                  {posts.map((post, index) => (
                    <PostCard
                      key={post.id}
                      post={post}
                      priorityImage={index === 0}
                      defaultOpenComments={focusedPostId === post.id}
                      currentUserId={user?.id}
                      currentUserRole={user?.role}
                      currentUserName={user?.name || ""}
                      currentUserImage={user?.image}
                      onDelete={() => handleDeletePost(post.id)}
                      onEdit={(content) => handleEditPost(post.id, content)}
                      isLoggedIn={!!user}
                    />
                  ))}
                </div>
              )}

              {page < pages && (
                <div className="mt-5 flex justify-center">
                  <Button variant="outline" onClick={() => loadPage(page + 1)} disabled={loading} aria-busy={loading} className="min-h-11 rounded-full px-5">
                    {loading ? <IconLoader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : <IconArrowDown aria-hidden="true" className="size-4" />}
                    {loading ? "بنحمّل المنشورات…" : "عرض منشورات أكتر"}
                  </Button>
                </div>
              )}
            </section>
          </div>

          <aside aria-label="استكشف الأكاديمية" className="hidden min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:block">
            <div className="rounded-[1.5rem] border border-border bg-card p-5">
              <h2 className="font-extrabold text-foreground">استكشف الأكاديمية</h2>
              <div className="mt-4 space-y-2">
                {shortcuts.map(({ href, label, detail, icon: Icon }) => (
                  <Link key={href} href={href} className="flex min-h-14 items-center gap-3 rounded-2xl border border-border p-2.5 hover:border-brand-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600">
                      <Icon aria-hidden="true" className="size-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block text-sm">{label}</strong>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{detail}</span>
                    </span>
                    <IconArrowUpLeft aria-hidden="true" className="size-4 text-muted-foreground" />
                  </Link>
                ))}
              </div>
              <div className="mt-5 border-t border-border pt-4">
                <p className="text-sm leading-relaxed text-muted-foreground">لما تشارك تصميم، قول كنت بتحاول توصل لإيه أو اسأل عن نقطة محددة.</p>
                <Link href="#share-your-work" className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-500/10 px-4 text-sm font-bold text-brand-600 hover:bg-brand-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500">
                  <IconPlus aria-hidden="true" className="size-4" /> شارك شغلك
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
