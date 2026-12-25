"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { IconHeart, IconHeartFilled, IconMessageStar } from "@tabler/icons-react";
import { ShareWork } from "@/components/brief/share-work";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SubmissionActions({
  submissionId,
  initialVotes,
  initialHasVoted,
  shareTitle,
  isMine,
}: {
  submissionId: string;
  initialVotes: number;
  initialHasVoted: boolean;
  shareTitle: string;
  isMine: boolean;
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

  function rate() {
    document.getElementById("comments")?.scrollIntoView({ behavior: "smooth" });
    document.getElementById(`rate-${submissionId}`)?.focus({ preventScroll: true });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!isMine && <Button onClick={rate}><IconMessageStar size={18} aria-hidden />قيّم المشروع</Button>}
      <Button
        variant={hasVoted ? "soft" : "outline"}
        onClick={toggleVote}
        disabled={pending}
        aria-label={`إعجاب، ${votes}`}
        aria-pressed={hasVoted}
        className={cn("px-4", hasVoted && "text-brand-700")}
      >
        {hasVoted ? <IconHeartFilled size={18} /> : <IconHeart size={18} />}
        {votes}
      </Button>
      <ShareWork workId={submissionId} title={shareTitle} />
    </div>
  );
}
