import { codeView } from "../../dom/code";
import { copyButton } from "../../dom/copy";
import { redraw } from "../../dom/h";
import { bindingFor, USAGE_LANGUAGES, type UsageLanguage } from "./rules";

const listening = new WeakSet<HTMLElement>();

/** How to reach a library plugin from a script, one line per language. */
export function pluginUsage(section: HTMLElement, namespace: string, copy: HTMLTemplateElement, signal: AbortSignal): void {
  const segmented = section.querySelector<HTMLElement>("[data-hv-segmented]")!;
  section.dataset.namespace = namespace;
  const draw = (language: UsageLanguage) => {
    const chosen = USAGE_LANGUAGES.find((l) => l.value === language)!;
    const ns = section.dataset.namespace!;
    const line = chosen.line(bindingFor(ns), ns);
    redraw(section.querySelector<HTMLElement>("[data-slot=usage-copy]")!, copyButton(copy, line, `Copy the ${chosen.label} line`));
    redraw(section.querySelector<HTMLElement>("[data-slot=usage-code]")!, codeView(line, chosen.label, { language }));
  };
  if (!listening.has(segmented)) {
    listening.add(segmented);
    segmented.addEventListener("hv-segment-change", (event) => draw(event.detail.value as UsageLanguage), { signal });
    signal.addEventListener("abort", () => listening.delete(segmented), { once: true });
  }
  draw((segmented.querySelector<HTMLButtonElement>("[aria-pressed=true]")?.value ?? "lua") as UsageLanguage);
}
