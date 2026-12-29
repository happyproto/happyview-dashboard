import { openDialog } from "@happyview/design-system/behaviors";
import type { CataloguePlugin, PluginPreview } from "../../data/plugins";
import { badge } from "../../dom/bits";
import { button, emptyState, h, loading, redraw, skeleton } from "../../dom/h";
import { failed, resource, viewState, type Resource } from "../../dom/resource";
import { corePaths, resolveCoreRoute } from "../../routes";
import { onInstance, relativePath } from "../../shell/instanceFrame";
import { viewing } from "../../shell/viewer";
import { installPreview, pluginHeader } from "./installPreview";
import { description, installation, lexiconsPanel, permissionsPanel, pluginFacts, scriptsPanel } from "./detail";
import { publisherIdentity, releases, thirdPartyWarning } from "./parts";
import { pluginUsage } from "./usage";
import { defaultChannel, MANIFEST_TABS, recordScriptCollections, requestedVersion } from "./rules";

/**
 * Installing a plugin: a registry project the catalogue lists (on a
 * channel), or a manifest URL. Nothing is fetched until it's safe to: a
 * registry project is previewed only when the catalogue lists it (a link
 * naming any other DID and name is refused), and a URL only after an
 * explicit Preview that shows it in full.
 */
onInstance("[data-screen=plugin-install]", (root, instance, signal) => {
  const { api, basePath } = instance;
  const $ = <E extends Element>(selector: string) => root.querySelector<E>(selector)!;
  const route = resolveCoreRoute(relativePath(instance));
  root.hidden = route.screen !== "plugin-install" && route.screen !== "plugin-install-url";
  if (root.hidden) return;
  const copy = $<HTMLTemplateElement>("template[data-copy]");
  const mayDeclare = viewing(instance).holds("lexicons:create");
  const confirm = $<HTMLDialogElement>("#plugin-third-party");
  const registryPart = $<HTMLElement>("[data-part=registry]");
  const urlPart = $<HTMLElement>("[data-part=url]");
  registryPart.hidden = route.screen !== "plugin-install";
  urlPart.hidden = route.screen !== "plugin-install-url";

  if (route.screen === "plugin-install-url") {
    const { manifest } = route;
    const ask = $<HTMLElement>("[data-part=url] [data-slot=ask]");
    $<HTMLElement>("[data-slot=manifest]").textContent = manifest;
    ask.hidden = false;
    $<HTMLButtonElement>("[data-action=preview]").addEventListener(
      "click",
      () => {
        ask.hidden = true;
        installPreview($("[data-part=url] [data-slot=preview]"), { api, basePath, manifest, copy, confirm, mayDeclare }, signal);
      },
      { signal, once: true },
    );
    return;
  }
  if (route.screen !== "plugin-install") return;
  const { did, name } = route;
  const state = $<HTMLElement>("[data-slot=state]");
  const sheet = $<HTMLDialogElement>("#plugin-install-sheet");
  const panels = (tab: string) => $<HTMLElement>(`[data-panel=${tab}]`);
  const catalogue = resource(() => api.listPluginCatalogue(), draw, signal, { basePath, key: "plugin-catalogue" });
  const plugins = resource(() => api.listPlugins(), draw, signal, { basePath, key: "plugins" });
  let manifest: Resource<PluginPreview> | null = null;
  let installing: AbortController | null = null;
  signal.addEventListener("abort", () => installing?.abort(), { once: true });

  const project = (): CataloguePlugin | undefined => {
    const read = catalogue.get();
    return read.status === "ready" ? read.data.find((p) => p.publisherDid === did && p.id === name) : undefined;
  };

  // An Install on a version card opens the sheet with that version chosen.
  const install = (found: CataloguePlugin, version: string | undefined, opener: Element | null) => {
    installing?.abort();
    installing = new AbortController();
    sheet.querySelector<HTMLElement>(".hv-dialog-title")!.textContent = `Install ${found.name}`;
    installPreview(
      sheet.querySelector<HTMLElement>("[data-slot=preview]")!,
      { api, basePath, project: found, version, copy, foot: sheet.querySelector<HTMLElement>("[data-slot=foot]")!, confirm, sheet: true, mayDeclare },
      AbortSignal.any([signal, installing.signal]),
    );
    openDialog(sheet, opener);
  };
  sheet.addEventListener("close", () => installing?.abort(), { signal });

  // The manifest is read only once something needs it: a tab that shows it, or a library's script module.
  root.addEventListener(
    "hv-tab-change",
    (event) => {
      if (MANIFEST_TABS.some((tab) => event.detail.tab.id === `registry-tab-${tab}`)) drawManifest();
    },
    { signal },
  );

  function drawManifest(): void {
    const found = project();
    if (!found) return;
    manifest ??= resource(() => api.previewPlugin({ registry: { did, name, channel: defaultChannel(found) } }), drawManifest, signal);
    const read = manifest.get();
    if (read.status !== "ready") {
      for (const tab of MANIFEST_TABS) redraw(panels(tab), read.status === "loading" ? skeleton("Reading the plugin…", 3) : failed("this plugin's manifest", read, manifest.reload));
      return;
    }
    const p = read.data;
    const recordScripts = recordScriptCollections(p.capabilities);
    redraw(
      panels("permissions"),
      permissionsPanel({ report: p.capabilities, allowedHosts: p.allowedHosts, secrets: p.requiredSecrets, dependencies: p.dependencies, security: found.sections.security, version: p.registry?.version ?? p.version }),
    );
    redraw(panels("lexicons"), lexiconsPanel({ lexicons: p.lexicons, installed: false, recordScripts, href: (nsid) => `${basePath}${corePaths.lexicon(nsid)}` }));
    redraw(panels("scripts"), scriptsPanel({ report: p.capabilities, recordScripts, lexicons: p.lexicons }));
    drawUsage(found, p.namespace);
  }

  function drawUsage(found: CataloguePlugin, namespace: string | null): void {
    const usage = $<HTMLElement>("[data-part=registry] [data-slot=usage]");
    const module = found.metadata.namespace ?? namespace;
    usage.hidden = !(found.type === "library" && module);
    if (!usage.hidden) pluginUsage(usage, module!, copy, signal);
  }

  function draw(): void {
    const read = catalogue.get();
    const waiting = read.status === "loading" ? skeleton("Reading the registry…", 4) : viewState(read, "the registry", catalogue.reload);
    const found = project();
    if (waiting || !found) {
      registryPart.hidden = true;
      redraw(
        state,
        waiting ??
          h(
            "div",
            { class: "hv-page" },
            emptyState(
              "The registry doesn't list that plugin",
              h("p", null, "Only plugins in the plugin registry install from here. ", h("span", { class: "hv-mono hv-break" }, did), " doesn't publish ", h("span", { class: "hv-mono" }, name), " there."),
            ),
          ),
      );
      return;
    }
    redraw(state, null);
    registryPart.hidden = false;
    const list = plugins.get();
    const installed = list.status === "ready" ? list.data.plugins.find((p) => p.id === name && p.registry?.did === did) : undefined;
    const listLoading = list.status === "loading";
    // An install link can name a version; the preview still shows it in full before anything installs.
    const asked = requestedVersion(window.location.search, found);
    const chosen = asked && "version" in asked ? asked.version : undefined;
    const press = button(
      { variant: "primary", "data-needs": "plugins:create", onclick: (event: Event) => !listLoading && install(found, chosen, event.currentTarget as Element) },
      chosen ? `Install ${chosen}` : "Install",
    );
    loading(press, listLoading);
    redraw(
      $("[data-slot=header]"),
      pluginHeader({
        title: found.name,
        lede: found.description,
        meta: installed && badge(`installed ${installed.version}`, "success"),
        actions: installed
          ? h("a", { class: "hv-button hv-button--primary", href: `${basePath}${corePaths.plugin(installed.id)}` }, h("span", { class: "hv-button-body" }, "Open"))
          : press,
      }),
    );
    redraw($("[data-slot=warning]"), [
      !found.official && thirdPartyWarning(),
      asked &&
        "unknown" in asked &&
        h("p", { class: "hv-notice", role: "note" }, "The registry doesn't list ", h("span", { class: "hv-mono" }, asked.unknown), ` as an installable version of ${found.name}. Install offers the ${defaultChannel(found)} version.`),
    ]);
    redraw(
      $("[data-part=registry] [data-slot=facts]"),
      pluginFacts({ name: found.id, copy, type: found.type, metadata: found.metadata, channels: found.channels, publisher: publisherIdentity(api, did, found.official, signal) }),
    );
    redraw(panels("overview"), description(found.sections));
    redraw($("[data-part=registry] [data-slot=installation]"), installation(found.sections));
    drawUsage(found, null);
    if (found.type === "library" && !found.metadata.namespace) drawManifest();
    redraw(
      panels("versions"),
      found.releases.length > 0
        ? releases(found, { installed: installed?.version, onInstall: installed || listLoading ? undefined : (version) => install(found, version, document.activeElement) })
        : emptyState("No releases listed"),
    );
    if (manifest) drawManifest();
  }
  draw();
});
