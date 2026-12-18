"use client";

import { useRef } from "react";
import {
  OverviewPlayer,
  type OverviewHandle,
} from "@/components/demo/overview-player";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

export function LandingOpening() {
  const player = useRef<OverviewHandle>(null);
  return (
    <>
      <section className="mx-auto grid max-w-[1280px] items-center gap-y-10 px-5 pt-12 pb-10 sm:px-8 md:grid-cols-2 md:py-16 lg:px-12 lg:pt-20 lg:pb-24">
        <div>
          <h1 className="font-editorial text-[clamp(2.25rem,11vw,5rem)] leading-[1.02] md:text-[5.65vw] xl:text-[5rem]">
            Small moments. <span className="block">Lasting evidence.</span>
          </h1>
          <p className="mt-5 max-w-[29rem] text-[1.125rem] text-pretty leading-[1.55] text-fg-2 md:max-w-[92%] lg:mt-6 xl:max-w-[30rem] lg:text-xl">
            Capture what you notice about a student. Add your own tags as
            you write to follow a goal, a skill or a strategy across lessons.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2 lg:mt-9 lg:gap-x-8">
            <Button
              type="button"
              onClick={() => player.current?.play()}
              size="lg"
              className="h-13 rounded-full px-4 max-[390px]:px-3 max-[390px]:text-sm lg:px-6 lg:text-[16px]"
            >
              <Play aria-hidden="true" className="fill-current" />
              Watch demo
              <span className="ml-1 border-l max-[390px]:sr-only border-live-fg/25 pl-3 text-sm font-medium">
                <span className="sr-only">Duration </span>1:28
              </span>
            </Button>
            <a
              href="#how"
              className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-sm text-[15px] font-semibold underline-offset-4 hover:underline max-[390px]:text-sm lg:text-[16px]"
            >
              How it works <ArrowDown aria-hidden="true" className="size-4" />
            </a>
          </div>
        </div>
        <Image
          src="/landing/classroom.webp"
          width={1536}
          height={1024}
          sizes="(min-width: 1280px) 628px, (min-width: 768px) 50vw, 96vw"
          preload
          alt="A teacher watching a student work through a problem in an exercise book."
          className="h-auto w-full mix-blend-multiply brightness-[1.025] md:w-[106%] md:max-w-none md:justify-self-center"
        />
      </section>
      <section aria-labelledby="demo-heading" className="bg-well">
        <div className="mx-auto grid max-w-[1280px] items-center gap-7 px-5 py-12 sm:px-8 md:grid-cols-[2fr_3fr] md:gap-10 md:py-16 lg:gap-16 lg:px-12 lg:py-20">
          <div>
            <h2
              id="demo-heading"
              className="font-editorial text-[2.625rem] leading-[1.05] lg:text-[3.625rem]"
            >
              Can Nina start <span className="block">on her own?</span>
            </h2>
            <p className="mt-4 max-w-[38ch] text-pretty text-[17px] leading-relaxed text-fg-2 lg:text-lg">
              Nina knows how to solve the problem. She’s waiting for you to
              sit down beside her. See how her teacher keeps track of the help
              she needs to begin.
            </p>
            <Link
              href={routes.demo}
              className="focus-ring mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-sm font-semibold underline-offset-4 hover:underline lg:mt-5"
            >
              Chapters and transcript{" "}
              <ArrowUpRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <div>
            <OverviewPlayer ref={player} />
          </div>
        </div>
      </section>
    </>
  );
}
