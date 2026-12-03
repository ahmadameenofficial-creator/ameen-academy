import type { Metadata } from "next";
import { CommunityFeed } from "./community-feed";
import { getPosts } from "@/lib/services/community.service";
import { auth } from "@/auth";

export const metadata: Metadata = {
  alternates: { canonical: "/community" },
  title: "المجتمع",
  description: "مجتمع أكاديمية أمين — شارك وتعلّم مع باقي الطلاب",
};

// البوستات بتتحمل server-side عشان مفيش loading spinner
export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ post?: string }> }) {
  const [session, query] = await Promise.all([auth(), searchParams]);
  const { posts, pages } = await getPosts({
    page: 1,
    limit: 20,
    userId: session?.user?.id,
  });

  const target = typeof query.post === "string" && /^[A-Za-z0-9_-]{8,40}$/.test(query.post) ? query.post : undefined;
  const focused = target && (posts.find(post => post.id === target && post.courseId === null) ??
    (await getPosts({ postId: target, userId: session?.user?.id, page: 1, limit: 1 })).posts[0]);
  const orderedPosts = focused ? [focused, ...posts.filter(post => post.id !== focused.id)] : posts;

  // تحويل Date لـ string عشان يتوافق مع الـ client component types
  const serialized = JSON.parse(JSON.stringify(orderedPosts));

  return <CommunityFeed initialPosts={serialized} initialPages={pages} focusedPostId={focused ? focused.id : undefined} />;
}
