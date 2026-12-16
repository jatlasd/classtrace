"use client";

import { useEffect, useRef } from "react";

type RosterFormMessageProps = {
  id: string;
  message?: string | null;
  tone?: "error" | "status";
  className?: string;
};

export function RosterFormMessage({
  id,
  message,
  tone = "error",
  className = "text-sm",
}: RosterFormMessageProps) {
  const messageRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    if (message && tone === "error") {
      messageRef.current?.focus();
    }
  }, [message, tone]);

  return (
    <div aria-live={tone === "error" ? "assertive" : "polite"} className={`[overflow-wrap:anywhere] empty:hidden ${className}`}>
      {message ? (
        <p
          id={id}
          ref={messageRef}
          role={tone === "error" ? "alert" : "status"}
          tabIndex={tone === "error" ? -1 : undefined}
          className={
            tone === "error"
              ? "text-danger outline-none focus-visible:ring-2 focus-visible:ring-live-bright focus-visible:ring-offset-2 focus-visible:ring-offset-base"
              : "text-fg-2"
          }
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
