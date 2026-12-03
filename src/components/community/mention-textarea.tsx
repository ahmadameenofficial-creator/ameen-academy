"use client";

import { forwardRef, useEffect, useId, useRef, useState, type ComponentPropsWithoutRef } from "react";
import { containsMention, MAX_MENTIONS, mentionAtCaret, normalizeMention, type MentionMember, type MentionScope } from "@/lib/mention-text";

type MentionTextareaProps = Omit<ComponentPropsWithoutRef<"textarea">, "value" | "defaultValue" | "onChange"> & {
  scope: MentionScope;
  value: string;
  onChange: (value: string) => void;
  onMentionsChange: (ids: string[]) => void;
  containerClassName?: string;
};

export const MentionTextarea = forwardRef<HTMLTextAreaElement, MentionTextareaProps>(function MentionTextarea({
  scope, value, onChange, onMentionsChange, containerClassName, className, onKeyDown, onBlur, onFocus, onSelect, maxLength, ...props
}, forwardedRef) {
  const field = useRef<HTMLTextAreaElement | null>(null);
  const selected = useRef<MentionMember[]>([]);
  const listId = useId();
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);
  const [results, setResults] = useState<{ scope: MentionScope; query: string; members: MentionMember[] } | null>(null);

  const token = focused && !dismissed ? mentionAtCaret(value, caret) : null;
  const query = token?.query ?? "";
  const members = results?.scope === scope && results.query === query ? results.members : [];
  const expanded = members.length > 0;

  useEffect(() => { if (!value) selected.current = []; }, [value]);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ scope, q: query });
        const response = await fetch("/api/community/mentions?" + params.toString(), {
          signal: controller.signal, cache: "no-store",
        });
        const data = response.ok ? await response.json() as { members?: MentionMember[] } : null;
        if (!controller.signal.aborted) setResults({ scope, query, members: data?.members ?? [] });
      } catch {
        if (!controller.signal.aborted) setResults({ scope, query, members: [] });
      }
    }, 180);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [query, scope]);

  function change(next: string) {
    selected.current = selected.current.filter(member => containsMention(next, member.name));
    onMentionsChange(selected.current.map(member => member.id));
    onChange(next);
  }

  function apply(member: MentionMember) {
    if (!token) return;
    const insertion = "@" + member.name + " ";
    const next = value.slice(0, token.start) + insertion + value.slice(token.end);
    if (maxLength !== undefined && next.length > maxLength) {
      setDismissed(true);
      return;
    }
    selected.current = selected.current.filter(previous => normalizeMention(previous.name) !== normalizeMention(member.name));
    if (selected.current.length >= MAX_MENTIONS) { setDismissed(true); return; }
    selected.current.push(member);
    change(next);
    setDismissed(true);
    const position = token.start + insertion.length;
    setCaret(position);
    requestAnimationFrame(() => field.current?.setSelectionRange(position, position));
  }

  return (
    <div className={containerClassName ?? "relative min-w-0 flex-1"}>
      <div className="relative">
        <textarea
          {...props}
          ref={(element) => {
            field.current = element;
            if (typeof forwardedRef === "function") forwardedRef(element);
            else if (forwardedRef) forwardedRef.current = element;
          }}
          className={"block w-full " + (className ?? "")}
          maxLength={maxLength}
          value={value}
          aria-autocomplete="list"
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={expanded ? listId + "-" + active : undefined}
          onFocus={(event) => {
            setFocused(true);
            setCaret(event.currentTarget.selectionStart);
            onFocus?.(event);
          }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }}
          onSelect={(event) => {
            setCaret(event.currentTarget.selectionStart);
            onSelect?.(event);
          }}
          onChange={(event) => {
            setCaret(event.currentTarget.selectionStart);
            setActive(0);
            setDismissed(false);
            change(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            if (expanded && !event.ctrlKey && !event.metaKey && !event.nativeEvent.isComposing && ["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(event.key)) {
              event.preventDefault();
              if (event.key === "Enter") apply(members[active] ?? members[0]);
              else if (event.key === "Escape") setDismissed(true);
              else setActive(index => (index + (event.key === "ArrowDown" ? 1 : -1) + members.length) % members.length);
              return;
            }
            onKeyDown?.(event);
          }}
        />
        {expanded && (
          <div id={listId} role="listbox" aria-label="اقتراحات الأعضاء للمنشن" className="absolute inset-x-0 bottom-full z-30 mb-1 max-h-48 min-w-44 overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-lg">
            {members.map((member, index) => (
              <button
                key={member.id}
                id={listId + "-" + index}
                type="button"
                role="option"
                aria-selected={active === index}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => apply(member)}
                className={"block w-full truncate rounded-lg px-3 py-2 text-start text-sm " + (active === index ? "bg-muted font-semibold" : "hover:bg-muted")}
              >
                @{member.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});
