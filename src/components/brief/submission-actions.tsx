"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { IconHeart, IconHeartFilled } from "@tabler/icons-react";
import { ShareWork } from "@/components/brief/share-work";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SubmissionActions({
  submissionId,
  initialVotes,
  initialHasVoted,
  shareTitle,
}: {
  submissionId: string;
  initialVotes: number;
  initialHasVoted: boolean;
  shareTitle: string;
}) {
  const { status } = useSession();
  const router = useRouter();
  const canVote = status === "authenticated";

  const [votes, setVotes] = useState(initialVotes);
  const [hasVoted, setHasVoted] = useState(initialHasVoted);
  const [pending, setPending] = useState(false);

  async function toggleVote() {
    if (!canVote) {
      router.push(`/login?callbackUrl=${encodeURIComponent(`/brief/submissions/${submissionId}`)}`);
      return;
    }
    if (pending) return;
    setPending(true);
    const prevVoted = hasVoted;
    const prevCount = votes;
    setHasVoted(!prevVoted);
    setVotes(prevVoted ? prevCount - 1 : prevCount + 1);
    try {
      const res = await fetch(`/api/brief/submissions/${submissionId}/vote`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error();
      setHasVoted(data.voted);
      setVotes(data.votesCount);
    } catch {
      setHasVoted(prevVoted);
      setVotes(prevCount);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <Button
        variant={hasVoted ? "soft" : "outline"}
        onClick={toggleVote}
        disabled={pending}
        className={cn(hasVoted && "text-brand-700")}
      >
        {hasVoted ? <IconHeartFilled size={18} /> : <IconHeart size={18} />}
        {votes} إعجاب
      </Button>
      <ShareWork workId={submissionId} title={shareTitle} />
    </div>
  );
}
