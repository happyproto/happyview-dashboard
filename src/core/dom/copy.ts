import { copyButtons, onPage, tooltips } from "@happyview/design-system/behaviors";

/**
 * A copy button from a template holding the DS CopyButton. It binds the copy
 * behaviour itself: Firefox doesn't run a script cloned from a template that
 * came in through a ClientRouter navigation.
 */
export function copyButton(template: HTMLTemplateElement, value: string, label: string): DocumentFragment {
  onPage(copyButtons);
  onPage(tooltips);
  const copy = template.content.cloneNode(true) as DocumentFragment;
  const button = copy.querySelector<HTMLButtonElement>("[data-hv-copy]")!;
  button.dataset.hvCopy = value;
  button.setAttribute("aria-label", label);
  button.dataset.tooltip = label;
  return copy;
}
