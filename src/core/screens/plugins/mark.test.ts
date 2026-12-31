import { describe, expect, test } from "bun:test";
import { withDom } from "../../testing/dom";
import { imageSrc, pluginBanner, pluginMark } from "./mark";

withDom();

describe("a plugin's images", () => {
  test("load only from https or an inline image", () => {
    expect(imageSrc("https://registry.example/icon.png")).toBe("https://registry.example/icon.png");
    expect(imageSrc("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
    expect(imageSrc("http://example.com/icon.png")).toBeNull();
    expect(imageSrc("javascript:alert(1)")).toBeNull();
    expect(imageSrc("data:text/html,<b>hi</b>")).toBeNull();
    expect(imageSrc("/icon.png")).toBeNull();
    expect(imageSrc(null)).toBeNull();
  });

  test("an icon that fails to load falls back to the type's glyph on a tile", () => {
    const mark = pluginMark({ iconUrl: "https://registry.example/icon.png", type: "auth" });
    const img = mark.querySelector("img")!;
    expect(img.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(img.getAttribute("alt")).toBe("");
    img.dispatchEvent(new Event("error"));
    expect(mark.querySelector("img")).toBeNull();
    expect(mark.querySelector("svg")).not.toBeNull();
    expect(mark.hasAttribute("data-image")).toBe(false);
  });

  test("a refused icon address draws the glyph without trying it", () => {
    const mark = pluginMark({ iconUrl: "javascript:alert(1)", type: "library" });
    expect(mark.querySelector("img")).toBeNull();
    expect(mark.querySelector("svg")).not.toBeNull();
  });

  test("a banner shows only when there is one, and goes if it doesn't load", () => {
    expect(pluginBanner(null)).toBeNull();
    const box = document.createElement("div");
    const banner = pluginBanner("https://registry.example/banner.png")!;
    box.append(banner);
    banner.dispatchEvent(new Event("error"));
    expect(box.querySelector("img")).toBeNull();
  });
});
