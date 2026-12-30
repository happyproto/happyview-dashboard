import { describe, expect, test } from "bun:test";
import { describe as status } from "./signIn";
import { SIGN_IN_COPY, signInCopy } from "./signInCopy";

describe("the sign-in status", () => {
  test("puts a submit error before the lookup", () => {
    expect(status({ status: "resolved", did: "did:plc:alice", pds: "https://pds.example" }, "Enter your handle to continue.", false)).toEqual({
      text: "Enter your handle to continue.",
      tone: "error",
    });
  });

  test("names the server a handle resolved to", () => {
    expect(status({ status: "resolved", did: "did:plc:alice", pds: "https://pds.example" }, null, false)).toEqual({ text: "Found on ", code: "https://pds.example", tone: "muted" });
  });

  test("says a session expired only while there is nothing else to say", () => {
    expect(status({ status: "idle" }, null, true).text).toBe("Your session expired. Sign in again to continue.");
    expect(status({ status: "idle" }, null, false).text).toBe("");
  });
});

describe("the sign-in copy", () => {
  test("keeps every default when the form gives none", () => {
    expect(signInCopy(undefined)).toEqual(SIGN_IN_COPY);
    expect(signInCopy("not json")).toEqual(SIGN_IN_COPY);
    expect(signInCopy("null")).toEqual(SIGN_IN_COPY);
  });

  test("replaces only the strings the form gives", () => {
    const copy = signInCopy(JSON.stringify({ notFound: "No Atmosphere account found for that handle.", label: 7, extra: "x" }));
    expect(copy).toEqual({ ...SIGN_IN_COPY, notFound: "No Atmosphere account found for that handle." });
  });

  test("words the status from the copy", () => {
    const copy = { ...SIGN_IN_COPY, notFound: "Nobody here.", expired: "Gone stale." };
    expect(status({ status: "not-found" }, null, false, copy)).toEqual({ text: "Nobody here.", tone: "error" });
    expect(status({ status: "idle" }, null, true, copy).text).toBe("Gone stale.");
  });
});
