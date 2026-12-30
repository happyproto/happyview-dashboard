/** The words on the sign-in form. An app can replace any of them (SignInForm's `copy`); the rest keep these defaults. */
export interface SignInCopy {
  label: string;
  placeholder: string;
  submit: string;
  redirecting: string;
  resolving: string;
  /** Before the server's address, which follows in code. */
  found: string;
  notFound: string;
  unreachable: string;
  empty: string;
  failed: string;
  expired: string;
}

export const SIGN_IN_COPY: SignInCopy = {
  label: "Handle",
  placeholder: "alice.bsky.social",
  submit: "Continue",
  redirecting: "Taking you to your server…",
  resolving: "Looking up that handle…",
  found: "Found on ",
  notFound: "No account found for that handle.",
  unreachable: "Couldn’t reach that handle’s server. You can still continue.",
  empty: "Enter your handle to continue.",
  failed: "Could not start sign-in. Check the handle and try again.",
  expired: "Your session expired. Sign in again to continue.",
};

/** The form's copy from its `data-copy`, over the defaults. Anything that isn't a string is ignored. */
export function signInCopy(json: string | undefined): SignInCopy {
  if (!json) return SIGN_IN_COPY;
  let given: unknown;
  try {
    given = JSON.parse(json);
  } catch {
    return SIGN_IN_COPY;
  }
  if (typeof given !== "object" || given === null) return SIGN_IN_COPY;
  const copy = { ...SIGN_IN_COPY };
  for (const key of Object.keys(SIGN_IN_COPY) as (keyof SignInCopy)[]) {
    const value = (given as Record<string, unknown>)[key];
    if (typeof value === "string") copy[key] = value;
  }
  return copy;
}
