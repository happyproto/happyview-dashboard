import { toast } from "@happyview/design-system/behaviors";

export { dismissToast as dismiss, toast, toasts as showing, type ToastTone } from "@happyview/design-system/behaviors";

const asSentence = (text: string): string => {
  const trimmed = text.trim();
  const capital = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(capital) ? capital : `${capital}.`;
};

/** What the instance did beside what was asked, such as handing a lexicon on, each as its own toast. */
export const toastWarnings = (warnings: readonly string[]): void => warnings.forEach((w) => toast(asSentence(w)));
