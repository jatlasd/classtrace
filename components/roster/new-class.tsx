"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { ClassGroupForm } from "@/components/roster/class-group-form";
import { Button } from "@/components/ui/button";

export function NewClass() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="rounded-full"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <Plus aria-hidden className={isOpen ? "rotate-45" : ""} />
        New class
      </Button>
      {isOpen ? (
        <div className="plate mb-3 basis-full rounded-3xl p-5">
          <ClassGroupForm />
        </div>
      ) : null}
    </>
  );
}
