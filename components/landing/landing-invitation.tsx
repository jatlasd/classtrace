import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

export function LandingInvitation() {
  return (
    <section aria-labelledby="invite-heading" className="bg-fg text-base">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-7 px-5 py-14 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12 lg:py-20">
        <div>
          <h2
            id="invite-heading"
            className="font-editorial text-[2.5rem] leading-none lg:text-[3.375rem]"
          >
            Have an invitation?
          </h2>
          <p className="mt-3 text-lg text-well">
            Use the link in your invitation email to join the teacher beta.
          </p>
        </div>
        <Button
          asChild
          size="lg"
          className="self-start rounded-full focus-visible:ring-well focus-visible:ring-offset-fg md:self-center"
        >
          <Link href={routes.signIn} prefetch={false}>
            Sign in to ClassTrace <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </section>
  );
}
