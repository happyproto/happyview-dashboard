import { describe, expect, test } from "bun:test";
import { AdminApiError, type AdminApi } from "../../data/api";
import { createHappyViewAdapter, type AdminRequest } from "../../data/happyview";
import { LEXICON_CONFLICT, NOT_INSTALLABLE_HERE, type CataloguePlugin } from "../../data/plugins";
import { withDom } from "../../testing/dom";
import { lexiconConflict } from "./conflict";
import { installPreview } from "./installPreview";

withDom();

const links = { lexicon: (id: string) => `/lexicons/${id}`, plugin: (id: string) => `/plugins/${id}` };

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

const sheet = async (refusal: AdminApiError) => {
  const api = { previewPlugin: () => Promise.reject(refusal) } as unknown as AdminApi;
  const slot = document.createElement("div");
  const confirm = document.createElement("dialog");
  confirm.innerHTML = `<h2 class="hv-dialog-title"></h2><div class="hv-dialog-body"><p data-slot="body"></p><p data-slot="error"></p></div><button data-confirm><span class="hv-button-body"><span></span></span></button>`;
  installPreview(slot, { api, basePath: "", project: groups, copy: document.createElement("template"), confirm, mayDeclare: true }, new AbortController().signal);
  await new Promise((resolve) => setTimeout(resolve, 0));
  return slot;
};

const buttons = (el: Element) => [...el.querySelectorAll("button")].map((b) => b.textContent);

describe("a lexicon conflict", () => {
  test("the instance's refusal keeps each lexicon and its holder", async () => {
    const body = { error: LEXICON_CONFLICT, message: "org.atgrp.declaration is held by another source.", lexicons: [{ id: "org.atgrp.declaration", held_by: { kind: "manual" } }, { id: "org.atgrp.member", held_by: null }] };
    const send = async (_: AdminRequest) => new Response(JSON.stringify(body), { status: 400 });
    const api = createHappyViewAdapter({ send, defaultTokenCost: 3, extrasTimeoutMs: 50 });
    const refused = await api.previewPlugin({ url: "https://example.com/manifest.json" }).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(AdminApiError);
    expect((refused as AdminApiError).code).toBe(LEXICON_CONFLICT);
    expect((refused as AdminApiError).conflicts).toEqual([
      { id: "org.atgrp.declaration", heldBy: { kind: "manual" }, changes: [] },
      { id: "org.atgrp.member", heldBy: null, changes: [] },
    ]);
  });

  test("each holder gets its own way forward", () => {
    const panel = lexiconConflict(
      [
        { id: "a.manual", heldBy: { kind: "manual" }, changes: [] },
        { id: "a.network", heldBy: { kind: "network" }, changes: [] },
        { id: "a.plugin", heldBy: { kind: "plugin", id: "games" }, changes: [] },
        { id: "a.project", heldBy: { kind: "project" }, changes: [] },
      ],
      "",
      links,
    );
    const items = [...panel.querySelectorAll("li")].map((li) => li.textContent);
    expect(panel.querySelector("h2")?.textContent).toBe("Lexicons on this instance conflict with this plugin");
    expect(items[0]).toContain("Delete it (its records stay), then install this plugin.");
    expect(items[1]).toContain("Delete it (its records stay)");
    expect(items[2]).toContain("The plugin games installed a different version. Uninstall it and remove its lexicons, then install this one.");
    expect(items[3]).toContain("Remove it from happyview.toml, then install this plugin.");
    expect(panel.querySelector<HTMLAnchorElement>("a[href='/plugins/games']")).not.toBeNull();
    expect(panel.querySelector<HTMLAnchorElement>("a[href='/lexicons/a.manual']")).not.toBeNull();
  });

  test("a copy that only adds to a network lexicon waits on its publisher, with no delete offered", () => {
    const adds = lexiconConflict([{ id: "a.b.c", heldBy: { kind: "network" }, changes: [{ path: "defs.main.record.properties.tag", kind: "added_property" }] }], "", links);
    expect(adds.textContent).toContain("This plugin uses changes the lexicon's publisher hasn't published yet.");
    expect(adds.textContent).not.toContain("Delete it");
    expect(adds.textContent).toContain("defs.main.record.properties.tag: adds an optional property");
    const breaks = lexiconConflict([{ id: "a.b.c", heldBy: { kind: "network" }, changes: [{ path: "defs.main", kind: "key_changed" }] }], "", links);
    expect(breaks.textContent).toContain("Delete it (its records stay)");
    expect(breaks.textContent).toContain("defs.main: changes the record key");
  });

  test("without lexicons it shows the instance's message", () => {
    expect(lexiconConflict([], "Held elsewhere.", links).textContent).toContain("Held elsewhere.");
  });

  test("the install sheet shows it, with no Try again", async () => {
    const slot = await sheet(new AdminApiError("invalid", "held elsewhere", { status: 400, code: LEXICON_CONFLICT, conflicts: [{ id: "org.atgrp.declaration", heldBy: { kind: "plugin", id: "games" }, changes: [] }] }));
    expect(slot.textContent).toContain("A lexicon on this instance conflicts with this plugin");
    expect(slot.textContent).not.toContain("Couldn't load");
    expect(buttons(slot)).not.toContain("Try again");
  });
});

describe("a plugin this instance won't install", () => {
  test("says so, gives the instance's reason, and offers no Try again", async () => {
    const slot = await sheet(new AdminApiError("invalid", "Its record script for app.example.thing needs record_scripts:named.", { status: 400, code: NOT_INSTALLABLE_HERE }));
    expect(slot.textContent).toContain("This plugin can't be installed here");
    expect(slot.textContent).toContain("needs record_scripts:named");
    expect(buttons(slot)).not.toContain("Try again");
  });
});
