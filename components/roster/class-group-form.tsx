"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { createClassGroup } from "@/actions/classes";
import { RosterFormMessage } from "@/components/roster/roster-form-message";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

export function ClassGroupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError("");

    startTransition(async () => {
      const result = await createClassGroup({ name });

      if (!result.success) {
        setError(result.error);
        return;
      }

      setName("");
      router.push(`${routes.roster}?classId=${result.classGroup.id}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <label htmlFor="class-name" className="label block text-fg-2">
        Class name
      </label>
      <div className="mt-1.5 flex max-w-xl flex-wrap gap-2">
        <input
          autoFocus
          id="class-name"
          name="className"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setError("");
          }}
          placeholder="3rd period reading"
          className="field min-w-0 flex-1 basis-56"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "class-name-error" : undefined}
          autoComplete="off"
          disabled={isPending}
        />
        <Button
          type="submit"
          variant="solid"
          className="rounded-full"
          disabled={isPending}
        >
          {isPending ? "Saving…" : "Create class"}
        </Button>
      </div>
      <RosterFormMessage
        id="class-name-error"
        message={error}
        className="mt-2 text-sm"
      />
    </form>
  );
}
