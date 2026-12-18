import { MissingPage } from "@/components/errors/missing-page";
import { routes } from "@/lib/routes";

export default function AppNotFound() {
  return (
    <MissingPage
      description="Open Capture to see your evidence feed or find a student on your roster."
      primary={{ href: routes.feed, label: "Capture" }}
      secondary={{ href: routes.roster, label: "Students" }}
    />
  );
}
