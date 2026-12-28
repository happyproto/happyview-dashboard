import { describe, expect, test } from "bun:test";
import { prose, renderMarkdown } from "./markdown";
import { withDom } from "../testing/dom";

withDom();

describe("publisher Markdown", () => {
  test("raw HTML is shown as text, never run", () => {
    const html = renderMarkdown('<img src=x onerror="alert(1)"> <script>alert(1)</script>');
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
  });

  test("a javascript: link keeps its text but loses its target", () => {
    expect(renderMarkdown("[x](javascript:alert(1))")).not.toContain("javascript:");
    expect(renderMarkdown("[docs](https://example.com)")).toContain('href="https://example.com"');
  });

  test("headings sit under the page's own", () => {
    expect(renderMarkdown("# One\n\n###### Six", 2)).toBe("<h3>One</h3>\n<h6>Six</h6>");
  });

  test("links are marked as the publisher's", () => {
    const el = prose("[docs](https://example.com)");
    expect(el.className).toBe("hv-prose");
    expect(el.querySelector("a")!.getAttribute("rel")).toBe("nofollow ugc noopener");
  });
});
