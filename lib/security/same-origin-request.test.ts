import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "@/lib/security/same-origin-request";

function request(headers: Record<string, string>): Request {
  return new Request("https://classtrace.test/app/drafts", { headers });
}

describe("isSameOriginRequest", () => {
  it.each([
    ["the browser says it is ours", { "sec-fetch-site": "same-origin" }, true],
    ["another site sent it", { "sec-fetch-site": "cross-site" }, false],
    ["a sibling subdomain sent it", { "sec-fetch-site": "same-site" }, false],
    ["it was typed or bookmarked", { "sec-fetch-site": "none" }, false],
    ["an older browser gives our origin", { origin: "https://classtrace.test" }, true],
    ["an older browser gives another origin", { origin: "https://other.test" }, false],
    ["nothing says where it came from", {}, false],
  ])("when %s", (_, headers, expected) => {
    expect(isSameOriginRequest(request(headers as Record<string, string>))).toBe(
      expected
    );
  });
});
