import { describe, expect, test } from "bun:test";
import { createFixtureAdapter } from "../../data/fixtures";
import type { CataloguePlugin, InstalledPlugin } from "../../data/plugins";
import type { Loaded } from "../../dom/resource";
import { frag } from "../../dom/h";
import { withDom } from "../../testing/dom";
import { pluginQuery, type PluginScope } from "./rules";
import { pluginsView } from "./view";

withDom();

type Installed = Loaded<{ plugins: InstalledPlugin[]; encryptionConfigured: boolean }>;

async function render(
  scope: PluginScope,
  { query = "", type = "", grouped = false, installed, catalogue }: { query?: string; type?: string; grouped?: boolean; installed?: Installed; catalogue?: (all: CataloguePlugin[]) => CataloguePlugin[] } = {},
) {
  const api = createFixtureAdapter({ latencyMs: 0 });
  const [plugins, listed] = await Promise.all([api.listPlugins(), api.listPluginCatalogue()]);
  const ready = <T,>(data: T) => ({ status: "ready" as const, data, failures: 0 });
  const view = pluginsView({
    scope,
    installed: installed ?? ready(plugins),
    catalogue: ready(catalogue ? catalogue(listed) : listed),
    query,
    type,
    sort: "attention",
    grouped,
    basePath: "/projects/cartridge",
    at: (target, changes = {}) => `/${target}${pluginQuery(new URLSearchParams(), { q: query, type, ...changes })}`,
    onChange: () => {},
    onInstallFromUrl: () => {},
    retry: { installed: () => {}, registry: () => {} },
  });
  const box = document.createElement("div");
  box.append(frag(view.body));
  return { ...view, box, html: box.innerHTML, text: `${view.scopes.installed} ${view.scopes.registry} ${box.textContent ?? ""}`.replace(/\s+/g, " ") };
}

describe("a plugins address", () => {
  test("keeps what it doesn't change, and drops a blank value", () => {
    const current = new URLSearchParams("fixture=normal&q=old&type=auth");
    expect(pluginQuery(current, { q: "lua", type: "" })).toBe("?fixture=normal&q=lua");
    expect(pluginQuery(current, { q: "  " })).toBe("?fixture=normal&type=auth");
    expect(pluginQuery(new URLSearchParams("q=lua"), { q: "" })).toBe("");
  });
});

describe("the plugins page", () => {
  test("an installed search that misses names the registry's match and links to it", async () => {
    const view = await render("installed", { query: "meili" });
    expect(view.scopes).toEqual({ installed: "Installed 0", registry: "Registry 1" });
    expect(view.status).toBe("0 of 5 installed");
    expect(view.text).toContain("No installed plugin matches “meili”");
    expect(view.text).toContain("In the registry: Meilisearch.");
    expect(view.html).toContain('href="/registry?q=meili"');
    expect(view.text).toContain("Search the registry for “meili”");
    expect(view.text).toContain("Clear search");
  });

  test("with a type, the counts and the hints follow the type", async () => {
    const view = await render("installed", { query: "lua", type: "library" });
    expect(view.scopes).toEqual({ installed: "Installed 0", registry: "Registry 0" });
    expect(view.text).toContain("No installed library plugin matches “lua”");
    expect(view.text).toContain("In other types: Lua.");
    expect(view.text).not.toContain("Not in the registry either");
    expect(view.text).toContain("Show all types");
  });

  test("a search found nowhere says so, and clears both filters when a type is set", async () => {
    expect((await render("installed", { query: "nothing-like-this" })).text).toContain("Not in the registry either.");
    const typed = (await render("installed", { query: "nothing-like-this", type: "auth" })).text;
    expect(typed).toContain("Clear filters");
    expect(typed).not.toContain("Show all types");
  });

  test("the registry lists an installed plugin, marked, and opens its installed page", async () => {
    const view = await render("registry", { query: "lua" });
    expect(view.text).toContain("installed");
    expect(view.html).toContain('href="/projects/cartridge/plugins/happyview-lua"');
    expect(view.text).toContain("Open →");
    expect(view.text).not.toContain("Install →");
  });

  test("a registry search that misses points to a plugin installed from a URL", async () => {
    const view = await render("registry", { query: "webhook" });
    expect(view.text).toContain("No plugin in the registry matches “webhook”");
    expect(view.text).toContain("Installed, but not in the registry: Webhook relay.");
    expect(view.html).toContain('href="/installed?q=webhook"');
    expect(view.text).toContain("Install from URL");
  });

  test("a plugin whose project was retired counts as not in the registry", async () => {
    const view = await render("registry", {
      query: "lua",
      catalogue: (all) => all.map((p) => (p.id === "happyview-lua" ? { ...p, lifecycleState: "retired" } : p)),
    });
    expect(view.text).toContain("Installed, but not in the registry: Lua.");
  });

  test("a registry search hidden by the type names the other types", async () => {
    const view = await render("registry", { query: "steam", type: "library" });
    expect(view.text).toContain("No library plugin in the registry matches “steam”");
    expect(view.text).toContain("In other types: Steam.");
    expect(view.text).toContain("Show all types");
    expect(view.text).not.toContain("Install from URL");
  });

  test("with nothing installed, it offers the registry", async () => {
    const view = await render("installed", { installed: { status: "ready", data: { plugins: [], encryptionConfigured: true }, failures: 0 } });
    expect(view.text).toContain("No plugins installed");
    expect(view.html).toContain('href="/registry"');
  });

  test("while the installed list loads, the switch shows no count for it", async () => {
    const view = await render("installed", { installed: { status: "loading" } });
    expect(view.text).toContain("Loading plugins…");
    expect(view.scopes.installed).toBe("Installed");
    expect(view.scopes.registry).toBe("Registry 3");
  });

  test("grouped by type, each type gets a section with its note, in the type filter's order", async () => {
    const view = await render("installed", { grouped: true });
    const sections = [...view.box.querySelectorAll("section")];
    expect(sections.map((section) => section.querySelector("h2")?.textContent)).toEqual(["auth", "interpreter", "library"]);
    expect(sections.map((section) => section.querySelector(".hv-sub")?.textContent)).toEqual(["External sign-in", "Runs scripts", "Called from scripts"]);
    expect([...sections[2]!.querySelectorAll("h3 .hv-row-link")].map((a) => a.textContent)).toEqual(["Moderation queue", "Webhook relay", "Atmosphere search"]);
  });

  test("the registry groups its cards the same way, and ungrouped lists title rows at h2", async () => {
    const grouped = await render("registry", { grouped: true });
    expect([...grouped.box.querySelectorAll("section h2")].map((h) => h.textContent)).toEqual(["auth", "interpreter", "library"]);
    expect(grouped.box.querySelectorAll(".hv-card h3")).toHaveLength(3);
    const flat = await render("registry");
    expect(flat.box.querySelector("section")).toBeNull();
    expect(flat.box.querySelectorAll(".hv-card h2")).toHaveLength(3);
  });

  test("a plugin with an icon shows it; one without shows its type's glyph on a tile", async () => {
    const view = await render("installed");
    const mark = (name: string) => [...view.box.querySelectorAll(".hv-row")].find((row) => row.querySelector(".hv-row-link")?.textContent === name)!.querySelector(".hv-plugin-mark")!;
    expect(mark("Lua").querySelector("img")?.getAttribute("src")).toStartWith("data:image/svg+xml,");
    expect(mark("Lua").hasAttribute("data-image")).toBe(true);
    expect(mark("Steam").querySelector("img")).toBeNull();
    expect(mark("Steam").querySelector("svg")).not.toBeNull();
  });
});
