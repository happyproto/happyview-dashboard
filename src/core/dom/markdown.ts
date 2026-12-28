import { micromark } from "micromark";

/** Publisher-written Markdown as HTML: raw HTML escaped, only safe link protocols, headings moved down `shift` levels. */
export function renderMarkdown(markdown: string, shift = 2): string {
  const html = micromark(markdown, { allowDangerousHtml: false, allowDangerousProtocol: false });
  return html.replace(/<(\/?)h([1-6])>/g, (_, slash: string, level: string) => `<${slash}h${Math.min(6, Number(level) + shift)}>`);
}

/** A block of publisher Markdown, its links marked as theirs. */
export function prose(markdown: string, shift = 2): HTMLDivElement {
  const el = document.createElement("div");
  el.className = "hv-prose";
  el.innerHTML = renderMarkdown(markdown, shift);
  for (const a of el.querySelectorAll("a[href]")) a.setAttribute("rel", "nofollow ugc noopener");
  return el;
}
