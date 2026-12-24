import Image from "next/image";
import Link from "next/link";
import { routes } from "@/lib/routes";

export function SceneEnd({ signedIn }: { signedIn: boolean }) {
  return (
    <section data-scene="end" data-ground="#ff931e" aria-labelledby="end-heading" className="scene end">
      <h2 id="end-heading" className="end-title behind">
        That’s the end.
      </h2>
      <div data-stand="end" className="stand end-stand">
        <Image src="/landing/elephant-back.webp" alt="" width={890} height={904} loading="lazy" unoptimized />
      </div>
      <div className="end-note">
        <p>
          ClassTrace is in an invitation-only beta with a small group of
          teachers.{" "}
          {signedIn
            ? "You’re in, and it remembers where you left off."
            : "If you have an invitation, use the link in your email to join."}
        </p>
        <Link href={signedIn ? routes.app : routes.signIn} prefetch={false} className="chunk chunk-petrol">
          {signedIn ? "Open your dashboard" : "Sign in to ClassTrace"}
        </Link>
      </div>
    </section>
  );
}
