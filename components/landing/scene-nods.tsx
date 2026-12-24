"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";
import { routes } from "@/lib/routes";
import { gesture } from "./elephant/stage";

const QUESTIONS: { ask: string; yes: boolean; answer: string }[] = [
  {
    ask: "Do my notes go to an AI?",
    yes: false,
    answer: "Your notes and photos stay out of language models. Fixed rules suggest how to file a draft, and you can change every suggestion.",
  },
  {
    ask: "Does it save things I haven’t looked at?",
    yes: false,
    answer: "You approve every record first. ClassTrace saves the note exactly as you approved it and keeps no copy of what you typed before that.",
  },
  {
    ask: "Can other teachers see my students?",
    yes: false,
    answer: "Your roster and evidence stay in your own workspace. Other teachers can’t browse your students or read their records.",
  },
  {
    ask: "Can I save just a photo?",
    yes: true,
    answer: "Save one photo, a note or both. The saved copy is resized and has no location or camera details.",
  },
  {
    ask: "Can one note count toward two goals?",
    yes: true,
    answer: "Give it two tags, like #getting-started and #visual-schedule, and you can find it under either one. It stays on one student’s timeline.",
  },
  {
    ask: "Do I have to use tags?",
    yes: false,
    answer: "Everything you approve goes on the student’s timeline either way. Tags help when there’s something you want to follow.",
  },
  {
    ask: "Does it remember drafts I never finish?",
    yes: false,
    answer: "It forgets those on purpose. Drafts stay in the browser tab where you wrote them and expire at midnight on your device.",
  },
  {
    ask: "Can it replace my school’s official records?",
    yes: false,
    answer: "Keep official records in your school’s required system, and check your school’s policies before you enter student information in the beta.",
  },
];

export function SceneNods() {
  const [open, setOpen] = useState<number | null>(null);
  const answer = open === null ? null : QUESTIONS[open];

  return (
    <section
      id="questions"
      data-scene="nods"
      data-ground="#ffb3a0"
      aria-labelledby="nods-heading"
      className="scene nods"
    >
      <p aria-hidden="true" key={open} className="nods-word behind" data-answer={answer ? "" : undefined}>
        {answer ? (answer.yes ? "Yep." : "Nope.") : "Hm?"}
      </p>
      <div data-stand="nods" className="stand nods-stand">
        <Image src="/landing/elephant-front.webp" alt="" width={890} height={904} loading="lazy" unoptimized />
      </div>
      <div className="nods-side">
        <h2 id="nods-heading">It can’t talk. It can nod.</h2>
        <div className="nods-list">
          {QUESTIONS.map((question, index) => (
            <details
              key={question.ask}
              name="landing-questions"
              onToggle={(event) => {
                const { open: opened } = event.currentTarget;
                if (opened) {
                  setOpen(index);
                  gesture(question.yes ? "nod" : "shake");
                } else {
                  setOpen((current) => (current === index ? null : current));
                }
              }}
            >
              <summary>
                {question.ask}
                <Plus aria-hidden="true" />
              </summary>
              <p>
                <strong>{question.yes ? "Yes." : "No."}</strong> {question.answer}
              </p>
            </details>
          ))}
        </div>
        <p className="nods-links">
          <Link href={routes.privacy} className="plain-link">Privacy</Link>
          <Link href={routes.terms} className="plain-link">Beta terms</Link>
        </p>
      </div>
    </section>
  );
}
