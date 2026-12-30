import type { HappyViewBrowserClient } from "@happyview/oauth-client-browser";
import { resolveHandle, type Resolution } from "../auth/resolveHandle";
import { keepReturn } from "../auth/returnTo";
import { SIGN_IN_COPY, signInCopy, type SignInCopy } from "./signInCopy";

const RESOLVE_DEBOUNCE_MS = 450;

/** A handle needs a dot to be worth resolving; this avoids a lookup per keystroke. */
const looksResolvable = (value: string) => value.length >= 4 && value.includes(".") && !value.endsWith(".");

type Status = { text: string; code?: string; tone: "muted" | "error" };

export function describe(resolution: Resolution, error: string | null, expired: boolean, copy: SignInCopy = SIGN_IN_COPY): Status {
  if (error) return { text: error, tone: "error" };
  switch (resolution.status) {
    case "resolving":
      return { text: copy.resolving, tone: "muted" };
    case "resolved":
      return { text: copy.found, code: resolution.pds, tone: "muted" };
    case "not-found":
      return { text: copy.notFound, tone: "error" };
    case "unreachable":
      return { text: copy.unreachable, tone: "error" };
    default:
      return { text: expired ? copy.expired : "", tone: "muted" };
  }
}

/**
 * The sign-in form (SignInForm.astro): resolves the handle as it's typed,
 * which is advisory only, and starts the OAuth redirect on Continue.
 */
export function bindSignIn(form: HTMLFormElement, client: () => HappyViewBrowserClient, expired: () => boolean): () => void {
  const input = form.querySelector<HTMLInputElement>("input[name=handle]")!;
  const field = form.querySelector<HTMLElement>(".hv-gate-field")!;
  const status = form.querySelector<HTMLElement>(".hv-gate-status")!;
  const button = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
  const label = button.querySelector<HTMLElement>("[data-label]")!;
  const copy = signInCopy(form.dataset["copy"]);
  let resolution: Resolution = { status: "idle" };
  let error: string | null = null;
  let redirecting = false;
  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const render = () => {
    const { text, code, tone } = describe(resolution, error, expired(), copy);
    status.dataset.tone = tone;
    status.replaceChildren(text);
    if (code) {
      const pds = document.createElement("code");
      pds.textContent = code;
      status.append(pds, ".");
    }
    const invalid = resolution.status === "not-found" || Boolean(error);
    field.dataset.invalid = String(invalid);
    input.setAttribute("aria-invalid", String(invalid));
    input.disabled = redirecting;
    button.disabled = redirecting;
    label.textContent = redirecting ? copy.redirecting : copy.submit;
  };

  const typed = () => {
    error = null;
    clearTimeout(timer);
    const value = input.value.trim().replace(/^@/, "");
    if (!looksResolvable(value)) {
      resolution = { status: "idle" };
      render();
      return;
    }
    const ticket = ++latest;
    resolution = { status: "resolving" };
    render();
    timer = setTimeout(async () => {
      const result = await resolveHandle(client(), value);
      // A result that arrived after more typing is stale.
      if (ticket !== latest) return;
      resolution = result;
      render();
    }, RESOLVE_DEBOUNCE_MS);
  };

  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    const value = input.value.trim().replace(/^@/, "");
    if (redirecting) return;
    // Continue stays enabled, so it's visible in every theme; an empty field says what's missing.
    if (!value) {
      error = copy.empty;
      render();
      return;
    }
    error = null;
    redirecting = true;
    render();
    try {
      // A full-page redirect, not a popup: this happens once per session and a popup only adds a blocker failure mode.
      keepReturn(`${window.location.pathname}${window.location.search}${window.location.hash}`);
      await client().signInRedirect(value);
    } catch (cause) {
      redirecting = false;
      error = cause instanceof Error ? cause.message : copy.failed;
      render();
    }
  };

  input.addEventListener("input", typed);
  form.addEventListener("submit", submit);
  render();
  return () => {
    clearTimeout(timer);
    latest++;
    input.removeEventListener("input", typed);
    form.removeEventListener("submit", submit);
  };
}
