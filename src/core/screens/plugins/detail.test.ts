import { describe, expect, test } from "bun:test";
import { metadataOf, toCatalogue, toPreview, toRelease, type CapabilityReport, type LexiconHolder, type ShippedLexicon } from "../../data/plugins";
import { h } from "../../dom/h";
import { withDom } from "../../testing/dom";
import { description, lexiconsPanel, permissionsPanel, pluginFacts, scriptsPanel } from "./detail";
import { releases } from "./parts";

withDom();

const text = (...children: Parameters<typeof h>[2][]) => h("div", null, ...children).textContent ?? "";
const report = (...declared: { name: string; risk: string; collections?: string[] }[]): CapabilityReport => ({
  declared: declared.map((c) => ({ description: `${c.name} lets it.`, ...c })),
  requiredByImports: [],
  undeclared: [],
});
const lexicon = (id: string, status: ShippedLexicon["status"], heldBy: LexiconHolder | null = null): ShippedLexicon => ({ id, type: "record", status, indexes: true, backfills: false, heldBy, match: null, changes: [], updatable: false });

describe("facts", () => {
  test("an older HappyView without the registry's fields shows what it has, and no stray zeros", () => {
    const facts = pluginFacts({ name: "lua", type: "interpreter" });
    expect(facts.textContent).toContain("Interpreter");
    expect(facts.textContent).not.toContain("License");
    expect(facts.textContent).not.toMatch(/0/);
  });

  test("the registry's fields, where the instance passes them on", () => {
    const facts = pluginFacts({
      name: "lua",
      type: "interpreter",
      metadata: { license: "MIT", authors: [{ name: "Ada", url: "javascript:alert(1)" }], keywords: ["lua"], namespace: null, languageId: "lua", extensions: ["lua"] },
    });
    expect(facts.textContent).toContain("MIT");
    expect(facts.textContent).toContain(".lua");
    expect(facts.querySelector("a")).toBeNull();
  });
});

describe("overview", () => {
  test("the publisher's Markdown, or the summary when there's none", () => {
    expect(description({ description: "## Usage\n\n`require(\"x\")`" }).querySelector("h3")?.textContent).toBe("Usage");
    expect(description({}).textContent).toBe("The publisher hasn't written a description.");
  });
});

describe("permissions", () => {
  test("secrets by name only, and where it can reach", () => {
    const panel = text(
      permissionsPanel({
        report: report({ name: "network:request", risk: "medium" }),
        allowedHosts: ["api.example.com"],
        secrets: [{ key: "API_KEY", name: "API key", description: null }],
        dependencies: [],
      }),
    );
    expect(panel).toContain("api.example.com");
    expect(panel).toContain("API key");
    expect(panel).toContain("API_KEY");
  });

  test("an unrestricted plugin says it can reach anything", () => {
    expect(text(permissionsPanel({ report: report({ name: "network:request:unrestricted", risk: "high" }), allowedHosts: [], secrets: [], dependencies: [] }))).toContain("Any host on the internet");
  });

  test("a capability used without declaring it is listed", () => {
    expect(text(permissionsPanel({ report: { declared: [], requiredByImports: [], undeclared: ["database:write"] }, allowedHosts: [], secrets: [], dependencies: [] }))).toContain("database:write");
  });
});

describe("lexicons", () => {
  test("a lexicon another source holds says so, and names the holder once the instance does", () => {
    expect(text(lexiconsPanel({ lexicons: [lexicon("a.b.c", "held_elsewhere")], installed: true, recordScripts: [] }))).toContain("held by another source");
    expect(text(lexiconsPanel({ lexicons: [lexicon("a.b.c", "held_elsewhere", { kind: "plugin", id: "games" })], installed: true, recordScripts: [] }))).toContain("held by games");
  });

  test("only a lexicon on this instance links to its page", () => {
    const panel = h("div", null, lexiconsPanel({ lexicons: [lexicon("a.b.new", "adds"), lexicon("a.b.mine", "owned")], installed: false, recordScripts: [], href: (id) => `/lexicons/${id}` }));
    expect([...panel.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["a.b.mine"]);
  });

  test("says what removing the plugin does", () => {
    expect(text(lexiconsPanel({ lexicons: [lexicon("a.b.c", "owned")], installed: true, recordScripts: [] }))).toContain("Removing it asks");
  });
});

describe("scripts", () => {
  test("a collection whose lexicon it ships needs record_scripts:shipped; any other, :named", () => {
    const panel = h("div", null, scriptsPanel({ report: report({ name: "record_scripts:named", risk: "high", collections: ["app.bsky.feed.post"] }), recordScripts: ["a.b.c"], lexicons: [lexicon("a.b.c", "owned")] }));
    const rows = [...panel.querySelectorAll("tbody tr")].map((row) => row.textContent);
    expect(rows).toEqual([expect.stringContaining("record_scripts:shipped"), expect.stringContaining("record_scripts:named")]);
    expect(rows[1]).toContain("app.bsky.feed.post");
  });

  test("a collection whose lexicon another source holds needs :named, even when shared", () => {
    const panel = h("div", null, scriptsPanel({ report: report(), recordScripts: ["a.shared", "a.held"], lexicons: [lexicon("a.shared", "shared", { kind: "manual" }), lexicon("a.held", "held_elsewhere", { kind: "network" })] }));
    expect([...panel.querySelectorAll("tbody tr")].map((row) => row.textContent)).toEqual([expect.stringContaining("record_scripts:named"), expect.stringContaining("record_scripts:named")]);
  });

  test("record_scripts:any covers every collection", () => {
    expect(text(scriptsPanel({ report: report({ name: "record_scripts:any", risk: "critical" }), recordScripts: [], lexicons: [] }))).toContain("every record");
  });
});

describe("the wire", () => {
  test("a release's suspect flag and availability, defaulting on older releases", () => {
    const base = { version: "1.0.0", published_at: null, body: null, state: "active", reason: null, installable: true };
    expect(toRelease(base)).toMatchObject({ suspect: false, availability: "available" });
    expect(toRelease({ ...base, suspect: true, availability: "deletedAtSource" })).toMatchObject({ suspect: true, availability: "deletedAtSource" });
  });

  test("the catalogue's registry fields, empty where the instance doesn't send them", () => {
    const wire = { id: "lua", publisher_did: null, name: "Lua", description: null, plugin_type: "interpreter", latest_version: null, lifecycle_state: "active", official: true };
    expect(toCatalogue(wire).metadata).toEqual({ license: null, authors: [], keywords: [], namespace: null, languageId: null, extensions: [] });
    expect(toCatalogue({ ...wire, license: "MIT", language_id: "lua", authors: [{ name: "Ada" }] }).metadata).toMatchObject({ license: "MIT", languageId: "lua", authors: [{ name: "Ada", url: null }] });
  });
});

describe("versions", () => {
  test("a changelog is the publisher's Markdown; a changed version is flagged", () => {
    const release = { ...toRelease({ version: "1.0.0", published_at: null, body: "**Faster**", state: "active", reason: null, installable: false, suspect: true }) };
    const list = releases({ channels: {}, releases: [release] });
    expect(list.querySelector("strong")?.textContent).toBe("Faster");
    expect(list.textContent).toContain("changed after publishing");
  });
});

describe("metadata", () => {
  test("the plugin's own language fills in where the catalogue has none", () => {
    expect(metadataOf(undefined, { languageId: "lua", extensions: ["lua"] })).toMatchObject({ languageId: "lua", extensions: ["lua"], license: null });
    const fromCatalogue = metadataOf({ license: "MIT", authors: [], keywords: [], namespace: null, languageId: "luau", extensions: ["luau"] }, { languageId: "lua", extensions: ["lua"] });
    expect(fromCatalogue).toMatchObject({ languageId: "luau", extensions: ["luau"], license: "MIT" });
  });
});

describe("lexicons another source holds", () => {
  const standing = (status: ShippedLexicon["status"], heldBy: LexiconHolder | null) => text(lexiconsPanel({ lexicons: [lexicon("a.b.c", status, heldBy)], installed: false, recordScripts: [] }));

  test("a shared lexicon names what it's shared with", () => {
    expect(standing("shared", { kind: "plugin", id: "groups" })).toContain("shared with groups");
    expect(standing("shared", { kind: "manual" })).toContain("shared, added by hand");
    expect(standing("shared", { kind: "network" })).toContain("shared, from the network");
    expect(standing("shared", { kind: "project" })).toContain("shared, from the project");
    expect(standing("shared", null)).toContain("shared with another source");
    expect(standing("shared", null)).toContain("Lexicons another source holds stay where they are.");
  });

  test("a shared lexicon says how the two copies match", () => {
    const matched = (match: ShippedLexicon["match"]) => text(lexiconsPanel({ lexicons: [{ ...lexicon("a.b.c", "shared", { kind: "network" }), match }], installed: false, recordScripts: [] }));
    expect(matched("identical")).toContain("shared, from the network");
    expect(matched("identical")).not.toContain("shared, from the network,");
    expect(matched("equivalent")).toContain("shared, from the network, worded differently");
    expect(matched("extends")).toContain("shared, from the network, this instance's copy is older");
    expect(matched("extended_by")).toContain("shared, from the network, this instance's copy is newer");
  });

  test("a held lexicon lists how the plugin's copy differs", () => {
    const held = { ...lexicon("a.b.c", "held_elsewhere", { kind: "manual" }), changes: [{ path: "defs.main.record.properties.a", kind: "type_changed" as const, from: "string", to: "integer" }] };
    expect(text(lexiconsPanel({ lexicons: [held], installed: false, recordScripts: [] }))).toContain("defs.main.record.properties.a: changes its type from string to integer");
  });

  test("a held one names its holder the same way", () => {
    expect(standing("held_elsewhere", { kind: "network" })).toContain("held, from the network");
  });

  test("the wire's holder is read as the instance sends it, and anything else as unknown", () => {
    const wire = { id: "x", name: "X", version: "1", plugin_type: "library", lexicons: [
      { id: "a", lexicon_type: "record", status: "shared", indexes: true, backfills: false, held_by: { kind: "plugin", id: "groups" } },
      { id: "b", lexicon_type: "record", status: "held_elsewhere", indexes: false, backfills: false, held_by: "games" },
      { id: "c", lexicon_type: "record", status: "held_elsewhere", indexes: false, backfills: false, held_by: { kind: "elsewhere" } },
      { id: "d", lexicon_type: "record", status: "adds", indexes: true, backfills: false },
    ] };
    expect(toPreview(wire as unknown as Parameters<typeof toPreview>[0]).lexicons.map((l) => l.heldBy)).toEqual([{ kind: "plugin", id: "groups" }, null, null, null]);
  });
});

describe("a lexicon's holder", () => {
  test("names where it came from", () => {
    const held = (heldBy: LexiconHolder) => text(lexiconsPanel({ lexicons: [lexicon("a.b.c", "held_elsewhere", heldBy)], installed: false, recordScripts: [] }));
    expect(held({ kind: "manual" })).toContain("held, added by hand");
    expect(held({ kind: "network" })).toContain("held, from the network");
    expect(held({ kind: "project" })).toContain("held, from the project");
  });

  test("is read as the {kind, id} the instance sends, and any other shape as unknown", () => {
    const shipped = (held_by: unknown) => ({ id: "a.b.c", lexicon_type: "record", status: "held_elsewhere", indexes: false, backfills: false, held_by });
    const wire = { id: "x", name: "X", version: "1", plugin_type: "library", lexicons: [shipped({ kind: "plugin", id: "games" }), shipped({ kind: "manual" }), shipped("games"), shipped({ kind: "elsewhere" }), shipped(undefined)] };
    expect(toPreview(wire as unknown as Parameters<typeof toPreview>[0]).lexicons.map((l) => l.heldBy)).toEqual([{ kind: "plugin", id: "games" }, { kind: "manual" }, null, null, null]);
  });
});
