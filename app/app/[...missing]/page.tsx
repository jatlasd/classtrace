import { notFound } from "next/navigation";

/** Keeps a signed-in teacher inside the app when an address leads nowhere. */
export default function MissingAppPage() {
  notFound();
}
