import { describe, expect, it } from "vitest";
import {
  APP_NAVIGATION_ITEMS,
  isAppNavigationItemActive,
} from "./app-navigation";

describe("app navigation state", () => {
  it("keeps Capture first and places Explore before Students", () => {
    expect(APP_NAVIGATION_ITEMS.map((item) => item.label)).toEqual([
      "Capture",
      "Explore",
      "Students",
      "Settings",
    ]);
  });

  it("keeps student timelines and reports under Students", () => {
    expect(isAppNavigationItemActive("/app/roster", "students")).toBe(true);
    expect(isAppNavigationItemActive("/app/students/student_1", "students")).toBe(
      true
    );
    expect(
      isAppNavigationItemActive(
        "/app/students/student_1/report",
        "students"
      )
    ).toBe(true);
    expect(isAppNavigationItemActive("/app/feed", "students")).toBe(false);
    expect(isAppNavigationItemActive("/app/explore", "explore")).toBe(true);
    expect(isAppNavigationItemActive("/app/feed", "explore")).toBe(false);
  });
});
