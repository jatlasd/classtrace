import Image from "next/image";
import Link from "next/link";
import { Play } from "lucide-react";
import { routes } from "@/lib/routes";

export function SceneHero() {
  return (
    <section data-scene="hero" data-ground="#ff931e" aria-labelledby="hero-heading" className="scene hero">
      <h1 id="hero-heading" className="hero-title behind">
        <span>Elephants never forget.</span> <span>Teachers get interrupted.</span>
      </h1>
      <div data-stand="hero" className="stand hero-stand">
        <Image src="/landing/elephant-hero.webp" alt="" width={1240} height={923} priority unoptimized />
      </div>
      <div className="hero-note">
        <p>
          ClassTrace remembers the small things you notice about each student,
          in your own words, so they’re there when somebody asks.
        </p>
        <div className="hero-actions">
          <Link href={routes.demo} className="chunk chunk-petrol">
            <Play aria-hidden="true" /> Watch the overview <span className="chunk-time">1:28</span>
          </Link>
          <a href="#app" className="plain-link">
            See the app
          </a>
          <a href="#how" className="plain-link">
            Tell it something
          </a>
        </div>
      </div>
    </section>
  );
}
