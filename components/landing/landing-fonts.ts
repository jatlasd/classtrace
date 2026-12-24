import localFont from "next/font/local";

/** Heavy and a little odd, like the animal. Headlines only. */
export const heavy = localFont({
  src: "./fonts/dela-gothic-one.woff2",
  weight: "400",
  variable: "--font-heavy",
  display: "swap",
});

/** Everything else, including the notes on the elephant. */
export const plain = localFont({
  src: "./fonts/familjen-grotesk.woff2",
  weight: "400 700",
  variable: "--font-plain",
  display: "swap",
});
