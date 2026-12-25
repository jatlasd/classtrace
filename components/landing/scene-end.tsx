"use client";

import Image from "next/image";
import Link from "next/link";
import { Play } from "lucide-react";
import { routes } from "@/lib/routes";
import { useVisit } from "./landing-visit";

export function SceneEnd({ signedIn, takesRequests }: { signedIn: boolean; takesRequests: boolean }) {
  const { saved } = useVisit();
  return (
    <section data-scene="end" data-ground="#ff931e" aria-labelledby="end-heading" className="scene end">
      <h2 id="end-heading" className="end-title behind">
        That’s the end.
      </h2>
      <div data-stand="end" className="stand end-stand">
        <Image src="/landing/elephant-back.webp" alt="" width={890} height={904} loading="lazy" unoptimized />
      </div>
      <p className="end-line">
        Close this tab and it forgets {saved.length ? "your note" : "everything"}. ClassTrace wouldn’t.
      </p>
      <div className="end-note">
        {signedIn ? (
          <>
            <p>You’re in, and it remembers where you left off.</p>
            <Link href={routes.app} prefetch={false} className="chunk chunk-petrol">Open your dashboard</Link>
          </>
        ) : (
          <>
            <p>
              ClassTrace is in an invitation-only beta with a small group of
              teachers. If you have an invitation, use the link in your email.
              {!takesRequests && " If you don’t, the overview shows the real app in a minute and a half."}
            </p>
            {takesRequests ? (
              <Link href={routes.requestInvitation} prefetch={false} className="chunk chunk-petrol">Request an invitation</Link>
            ) : (
              <Link href={routes.demo} className="chunk chunk-petrol">
                <Play aria-hidden="true" /> Watch the overview <span className="chunk-time">1:28</span>
              </Link>
            )}
            <span className="end-links">
              {takesRequests && <Link href={routes.demo} className="plain-link">Watch the overview</Link>}
              <a href="/landing/getting-started.pdf" target="_blank" rel="noopener noreferrer" className="plain-link">
                Sample report (PDF)<span className="sr-only"> (opens in a new tab)</span>
              </a>
              <Link href={routes.signIn} prefetch={false} className="plain-link">Sign in</Link>
            </span>
          </>
        )}
      </div>
    </section>
  );
}
