import { describe, expect, test } from "bun:test";
import type { AdminApi } from "../../data/api";
import { createHappyViewAdapter, type AdminRequest } from "../../data/happyview";
import { toPreview, type CataloguePlugin, type PluginPreview } from "../../data/plugins";
import { withDom } from "../../testing/dom";
import { showing } from "../../ui/toasts";
import { installPreview } from "./installPreview";

withDom();

const LABEL = "Update this instance's copy to the plugin's version?";

const shipped = (id: string, extra: Record<string, unknown> = {}) => ({ id, lexicon_type: "record", status: "shared", indexes: true, backfills: false, held_by: { kind: "manual" }, ...extra });
const preview = (lexicons: unknown[]): PluginPreview => toPreview({ id: "groups", name: "Groups", version: "1.0.0", plugin_type: "library", lexicons } as unknown as Parameters<typeof toPreview>[0]);

const groups = {
  id: "groups",
  publisherDid: "did:plc:pub",
  name: "Groups",
  description: null,
  type: "library",
  latestVersion: "1.0.0",
  channels: { latest: { version: "1.0.0", state: "active", installable: true } },
  lifecycleState: "active",
  official: true,
  releases: [],
  sections: {},
} as unknown as CataloguePlugin;

const tick = (input: HTMLInputElement) => {
  input.checked = true;
  input.dispatchEvent(new Event("change"));
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const sheet = async (read: PluginPreview, answer?: unknown) => {
  const installs: (readonly string[] | undefined)[] = [];
  const api = {
    previewPlugin: () => Promise.resolve(read),
    resolveIdentity: (did: string) => Promise.resolve({ did, handle: null }),
    installPlugin: (_o: unknown, _a: unknown, _d: unknown, update?: readonly string[]) => {
      installs.push(update);
      return answer ? Promise.resolve(answer) : Promise.reject(new Error("stop"));
    },
  } as unknown as AdminApi;
  const slot = document.createElement("div");
  const confirm = document.createElement("dialog");
  confirm.innerHTML = `<h2 class="hv-dialog-title"></h2><div class="hv-dialog-body"><p data-slot="body"></p><p data-slot="error"></p></div><button data-confirm><span class="hv-button-body"><span></span></span></button>`;
  const copy = document.createElement("template");
  copy.innerHTML = `<button data-hv-copy></button>`;
  installPreview(slot, { api, basePath: "", project: groups, copy, confirm, mayDeclare: true }, new AbortController().signal);
  await settle();
  const install = async () => {
    const consent = [...slot.querySelectorAll<HTMLLabelElement>("label")].find((l) => l.textContent?.includes("Allow these permissions"))!.querySelector("input")!;
    tick(consent);
    [...slot.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Install"))!.click();
    await settle();
  };
  return { slot, installs, install };
};

const boxes = (slot: Element) => [...slot.querySelectorAll<HTMLLabelElement>("label")].filter((l) => l.textContent === LABEL);

describe("updating the instance's copy at install", () => {
  test("is read from the preview, and absent means not updatable", () => {
    expect(preview([shipped("a.b.c", { updatable: true }), shipped("d.e.f"), shipped("g.h.i", { updatable: "yes" })]).lexicons.map((l) => l.updatable)).toEqual([true, false, false]);
  });

  test("each updatable lexicon gets an unticked box, shown only with lexicons:create", async () => {
    const { slot } = await sheet(preview([shipped("a.b.c", { updatable: true }), shipped("d.e.f")]));
    const found = boxes(slot);
    expect(found).toHaveLength(1);
    expect(found[0]!.closest("tr")?.querySelector("th")?.textContent).toContain("a.b.c");
    expect(found[0]!.getAttribute("data-needs")).toBe("lexicons:create");
    expect(found[0]!.querySelector("input")!.checked).toBe(false);
  });

  test("an install sends the ticked ones, and none when nothing is ticked", async () => {
    const ticked = await sheet(preview([shipped("a.b.c", { updatable: true }), shipped("d.e.f", { updatable: true })]));
    tick(boxes(ticked.slot)[1]!.querySelector("input")!);
    await ticked.install();
    expect(ticked.installs).toEqual([["d.e.f"]]);
    const plain = await sheet(preview([shipped("a.b.c", { updatable: true })]));
    await plain.install();
    expect(plain.installs).toEqual([[]]);
  });

  test("a lexicon the install didn't update is named, with why", async () => {
    const answer = { id: "groups", name: "Groups", version: "1.0.0", notUpdatedLexicons: [{ id: "a.b.c", reason: "it changed after the install was checked" }] };
    const { install } = await sheet(preview([shipped("a.b.c", { updatable: true })]), answer);
    await install();
    expect(showing().map((t) => [t.text, t.tone])).toContainEqual(["Kept this instance's copy of a.b.c: it changed after the install was checked.", "error"]);
  });

  test("an older HappyView's preview shows no box", async () => {
    const { slot } = await sheet(preview([shipped("a.b.c")]));
    expect(boxes(slot)).toHaveLength(0);
  });

  test("the adapter names them as update_lexicons, and leaves the field out when there are none", async () => {
    const bodies: unknown[] = [];
    const send = async ({ json }: AdminRequest) => {
      bodies.push(json);
      return new Response(JSON.stringify({ id: "groups", name: "Groups", version: "1.0.0", plugin_type: "library", ...(bodies.length === 1 ? { not_updated_lexicons: [{ id: "a.b.c", reason: "gone" }, { reason: "no id" }] } : {}) }), { status: 200 });
    };
    const api = createHappyViewAdapter({ send, defaultTokenCost: 3, extrasTimeoutMs: 50 });
    const accepted = { capabilities: [], collections: {}, hosts: [], lexicons: [] };
    expect((await api.installPlugin({ url: "https://example.com/manifest.json" }, accepted, null, ["a.b.c"])).notUpdatedLexicons).toEqual([{ id: "a.b.c", reason: "gone" }]);
    expect((await api.installPlugin({ url: "https://example.com/manifest.json" }, accepted, null)).notUpdatedLexicons).toEqual([]);
    expect((bodies[0] as Record<string, unknown>).update_lexicons).toEqual(["a.b.c"]);
    expect(bodies[1]).not.toHaveProperty("update_lexicons");
  });
});
