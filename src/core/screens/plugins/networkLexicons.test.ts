import { describe, expect, test } from "bun:test";
import type { AdminApi } from "../../data/api";
import { createFixtureAdapter } from "../../data/fixtures";
import { createHappyViewAdapter, type AdminRequest } from "../../data/happyview";
import { acceptance, toDeclared, toPreview, type CataloguePlugin, type DeclaredLexicon, type PluginPreview } from "../../data/plugins";
import { h } from "../../dom/h";
import type { CoreInstance } from "../../shell/instance";
import { withDom } from "../../testing/dom";
import { detailsTab } from "../lexicons/detailsTab";
import { networkLexiconsPanel } from "./detail";
import { actorIdentity } from "./parts";
import { installPreview } from "./installPreview";

withDom();

const declared = (over: Partial<DeclaredLexicon> = {}): DeclaredLexicon => ({ nsid: "app.bsky.feed.like", authorityDid: "did:plc:bsky", cid: "bafy1", pinned: null, bundled: false, heldBy: null, match: null, changes: [], problem: null, note: null, ...over });
const preview = (networkLexicons: unknown): PluginPreview =>
  toPreview({ id: "feeds", name: "Feeds", version: "1.0.0", plugin_type: "library", network_lexicons: networkLexicons } as unknown as Parameters<typeof toPreview>[0]);

const project = {
  id: "feeds",
  publisherDid: "did:plc:pub",
  name: "Feeds",
  description: null,
  type: "library",
  latestVersion: "1.0.0",
  channels: { latest: { version: "1.0.0", state: "active", installable: true } },
  lifecycleState: "active",
  official: true,
  releases: [],
  sections: {},
} as unknown as CataloguePlugin;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const sheet = async (read: PluginPreview, mayDeclare = true) => {
  const accepted: string[][] = [];
  const api = {
    previewPlugin: () => Promise.resolve(read),
    resolveIdentity: (did: string) => Promise.resolve({ did, handle: null }),
    installPlugin: (_o: unknown, a: { lexicons: string[] }) => {
      accepted.push(a.lexicons);
      return Promise.reject(new Error("stop"));
    },
  } as unknown as AdminApi;
  const slot = document.createElement("div");
  const confirm = document.createElement("dialog");
  confirm.innerHTML = `<h2 class="hv-dialog-title"></h2><div class="hv-dialog-body"><p data-slot="body"></p><p data-slot="error"></p></div><button data-confirm><span class="hv-button-body"><span></span></span></button>`;
  const copy = document.createElement("template");
  copy.innerHTML = `<button data-hv-copy></button>`;
  installPreview(slot, { api, basePath: "", project, copy, confirm, mayDeclare }, new AbortController().signal);
  await settle();
  const consent = [...slot.querySelectorAll("label")].find((l) => l.textContent?.includes("Allow these permissions"))?.querySelector("input");
  if (consent) {
    consent.checked = true;
    consent.dispatchEvent(new Event("change"));
  }
  const press = [...slot.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Install"))!;
  return { slot, press, accepted };
};

describe("declared network lexicons", () => {
  test("are read as the instance sends them, and absent on an older HappyView", () => {
    const [full, bare] = toDeclared([
      { nsid: "a.b.c", authority_did: "did:plc:x", cid: "bafy1", pinned: "bafy1", bundled: true, held_by: { kind: "manual" }, match: "extends", problem: "refused", note: "already tracked here" },
      { nsid: "d.e.f", bundled: "yes", match: "incompatible", changes: [{ path: "defs.main", kind: "key_changed" }] },
      { authority_did: "did:plc:x" },
      null,
    ]);
    expect(full).toEqual({ nsid: "a.b.c", authorityDid: "did:plc:x", cid: "bafy1", pinned: "bafy1", bundled: true, heldBy: { kind: "manual" }, match: "extends", changes: [], problem: "refused", note: "already tracked here" });
    expect(bare).toEqual({ nsid: "d.e.f", authorityDid: null, cid: null, pinned: null, bundled: false, heldBy: null, match: "incompatible", changes: [{ path: "defs.main", kind: "key_changed" }], problem: null, note: null });
    expect(toDeclared([{ authority_did: "did:plc:x" }])).toEqual([]);
    expect(preview(undefined).networkLexicons).toEqual([]);
  });

  test("their NSIDs are part of what an install accepts", () => {
    expect(acceptance({ declared: [], requiredByImports: [], undeclared: [] }, [], [declared(), declared({ nsid: "app.bsky.feed.post" })]).lexicons).toEqual(["app.bsky.feed.like", "app.bsky.feed.post"]);
  });

  test("each shows its publisher, where it stands here, and its notes", () => {
    const panel = h(
      "div",
      null,
      networkLexiconsPanel(
        [declared({ pinned: "bafy1", bundled: true, note: "already tracked here: a change to it waits for the operator" }), declared({ nsid: "a.held", heldBy: { kind: "manual" }, match: "extends" }), declared({ nsid: "a.bad", authorityDid: null, match: "incompatible", heldBy: { kind: "manual" }, changes: [{ path: "defs.main", kind: "key_changed" }] })],
        (did) => h("span", null, `publisher ${did}`),
      ),
    );
    const rows = [...panel.querySelectorAll("tbody tr")].map((r) => r.textContent ?? "");
    expect(rows[0]).toContain("publisher did:plc:bsky");
    expect(rows[0]).toContain("tracks it");
    expect(rows[0]).toContain("pinned");
    expect(rows[0]).toContain("bundled copy");
    expect(rows[0]).toContain("already tracked here: a change to it waits for the operator");
    expect(rows[1]).toContain("held, added by hand, this instance's copy is older");
    expect(rows[2]).toContain("held, added by hand, incompatible");
    expect(rows[2]).toContain("defs.main: changes the record key");
    expect(rows[2]).toContain("unresolved");
  });

  test("an unresolved publisher's DID stays on one line, whole in its title", () => {
    const api = { resolveIdentity: () => new Promise(() => {}) } as unknown as AdminApi;
    const shown = actorIdentity(api, "did:plc:z72i7hdynmk6r22z27h6tvur", new AbortController().signal, { truncate: true }).querySelector("span")!;
    expect(shown.className).toContain("hv-plugin-truncate");
    expect(shown.getAttribute("title")).toBe("did:plc:z72i7hdynmk6r22z27h6tvur");
    const plain = actorIdentity(api, "did:plc:x", new AbortController().signal).querySelector("span")!;
    expect(plain.hasAttribute("title")).toBe(false);
  });

  test("the install sheet lists them and accepts their NSIDs", async () => {
    const { slot, press, accepted } = await sheet(preview([{ nsid: "app.bsky.feed.like", authority_did: "did:plc:bsky", bundled: false }]));
    expect(slot.querySelector("section[aria-label='network lexicons'] h2")?.textContent).toBe("network lexicons");
    expect(press.getAttribute("aria-disabled")).not.toBe("true");
    press.click();
    await settle();
    expect(accepted).toEqual([["app.bsky.feed.like"]]);
  });

  test("a problem blocks the install and is shown on its row", async () => {
    const { slot, press } = await sheet(preview([{ nsid: "a.b.c", bundled: false, problem: "'a.b.c' can't be fetched from its authority" }]));
    expect(slot.querySelector(".hv-field-error")?.textContent).toBe("'a.b.c' can't be fetched from its authority");
    expect(press.getAttribute("aria-disabled")).toBe("true");
  });

  test("without lexicons:create, Install stays off and says why", async () => {
    const { slot, press } = await sheet(preview([{ nsid: "app.bsky.feed.like", authority_did: "did:plc:bsky", bundled: false }]), false);
    expect(slot.textContent).toContain("Installing it needs the lexicons:create permission");
    expect(press.getAttribute("aria-disabled")).toBe("true");
  });

  test("lexicons:create isn't needed when nothing is declared", async () => {
    const { slot, press } = await sheet(preview(undefined), false);
    expect(slot.textContent).not.toContain("lexicons:create");
    expect(slot.querySelector("section[aria-label='network lexicons']")).toBeNull();
    expect(press.getAttribute("aria-disabled")).not.toBe("true");
  });
});

describe("a lexicon's declarers", () => {
  const instance = (api: AdminApi) => ({ api, basePath: "" }) as unknown as CoreInstance;

  test("are read from declared_by, and absent on an older HappyView", async () => {
    const answers = [{ declared_by: ["feeds", 3] }, {}];
    const send = async ({ path }: AdminRequest) =>
      path.startsWith("/admin/lexicons/") ? new Response(JSON.stringify({ id: "a.b.c", revision: 1, lexicon_type: "record", source: "network", ...answers.shift() })) : new Response("null", { status: 404 });
    const api = createHappyViewAdapter({ send, defaultTokenCost: 3, extrasTimeoutMs: 50 });
    expect((await api.getLexicon("a.b.c")).declaredBy).toEqual(["feeds"]);
    expect((await api.getLexicon("a.b.c")).declaredBy).toEqual([]);
  });

  test("are linked on its details", async () => {
    const api = createFixtureAdapter({ latencyMs: 0 });
    const declaredOne = detailsTab(await api.getLexicon("app.bsky.actor.profile"), instance(api));
    const fact = [...declaredOne.querySelectorAll(".hv-fact")].find((f) => f.querySelector("dt")?.textContent === "declared by");
    expect(fact?.querySelector("a")?.getAttribute("href")).toContain("steam");
    const plain = detailsTab(await api.getLexicon("com.example.search.doc"), instance(api));
    expect([...plain.querySelectorAll("dt")].map((d) => d.textContent)).not.toContain("declared by");
  });
});
