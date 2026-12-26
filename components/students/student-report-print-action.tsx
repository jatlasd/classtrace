"use client";

import type { ReactElement } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function StudentReportPrintAction({ disabled = false }: { disabled?: boolean }): ReactElement {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={() => window.print()}
    >
      <Printer className="size-3.5" strokeWidth={1.75} />
      Print / Save as PDF
    </Button>
  );
}
