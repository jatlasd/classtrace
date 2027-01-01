import { MissingPage } from "@/components/errors/missing-page";
import { routes } from "@/lib/routes";

export default function AppNotFound() {
  return (
    <MissingPage
      description="The link may be out of date, or what it opened may have been deleted."
      primary={{ href: routes.feed, label: "Go to Capture" }}
      secondary={{ href: routes.roster, label: "Go to Students" }}
    />
  );
}
