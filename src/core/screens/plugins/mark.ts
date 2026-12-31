import { icon, type Icon24Name } from "@happyview/design-system/behaviors";
import { devLoopback, safeUrl } from "../../safeUrl";
import { h } from "../../dom/h";

/** What a plugin shows of itself: its icon, banner, and type. */
export type PluginLook = { iconUrl: string | null; bannerUrl: string | null; type: string };

const TYPE_ICONS: Partial<Record<string, Icon24Name>> = { library: "braces", interpreter: "code", auth: "key" };

/** What each type of plugin is for, under its heading when the list is grouped. */
export const TYPE_NOTES: Partial<Record<string, string>> = { library: "Called from scripts", interpreter: "Runs scripts", auth: "External sign-in" };

const IMAGE_DATA = /^data:image\/(?:png|jpeg|gif|webp|avif|svg\+xml)[;,]/;

/** A publisher's image address an `<img>` may load: https, an inline image, or a loopback instance in development. */
export const imageSrc = (url: string | null): string | null =>
  url === null ? null : (safeUrl(url, { allowLoopbackHttp: devLoopback() }) ?? (IMAGE_DATA.test(url) ? url : null));

const glyph = (type: string) => icon({ grid: 24, name: TYPE_ICONS[type] ?? "puzzle" });

/** A plugin's icon, or its type's glyph on a tile when it has none or it doesn't load. */
export function pluginMark({ iconUrl, type }: Pick<PluginLook, "iconUrl" | "type">, size: "row" | "page" = "row"): HTMLSpanElement {
  const mark = h("span", { class: `hv-plugin-mark hv-plugin-mark--${size}`, "aria-hidden": "true" });
  const src = imageSrc(iconUrl);
  if (!src) {
    mark.append(glyph(type));
    return mark;
  }
  const img = h("img", { src, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
  img.addEventListener(
    "error",
    () => {
      delete mark.dataset.image;
      img.replaceWith(glyph(type));
    },
    { once: true },
  );
  mark.dataset.image = "";
  mark.append(img);
  return mark;
}

/** A plugin's banner across the top of its page, or nothing; it goes away if it doesn't load. */
export function pluginBanner(bannerUrl: string | null): HTMLImageElement | null {
  const src = imageSrc(bannerUrl);
  if (!src) return null;
  const img = h("img", { class: "hv-plugin-banner", src, alt: "", decoding: "async", referrerpolicy: "no-referrer" });
  img.addEventListener("error", () => img.remove(), { once: true });
  return img;
}
