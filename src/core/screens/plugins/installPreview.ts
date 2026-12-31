import { openDialog } from "@happyview/design-system/behaviors";
import { AdminApiError, type AdminApi } from "../../data/api";
import { acceptance, capabilitiesByRisk, INCOMPATIBLE, LEXICON_CONFLICT, metadataOf, NOT_INSTALLABLE_HERE, type CataloguePlugin, type PluginOrigin, type PluginPreview } from "../../data/plugins";
import { isPreviewChanged } from "../../data/pluginReload";
import { badge } from "../../dom/bits";
import { confirming } from "../../dom/confirm";
import { ariaDisabled, button, fact, h, loading, redraw, skeleton, type Child } from "../../dom/h";
import { host } from "../../dom/host";
import { failed, resource } from "../../dom/resource";
import { corePaths } from "../../routes";
import { toast } from "../../ui/toasts";
import { forgetExecutors } from "../jobs/backfill";
import { lexiconConflict, type ConflictLinks } from "./conflict";
import { description, lexiconsPanel, networkLexiconsPanel, permissionsPanel, pluginFacts, scriptsPanel } from "./detail";
import { actorIdentity, consentBox, notice, publisherIdentity, thirdPartyWarning } from "./parts";
import { defaultChannel, installBlocked, installPlan, recordScriptCollections } from "./rules";

/** A plugin's heading, as the DS PageHeader writes it: the page's, or, in a sheet whose head names the kind, a level lower. */
export function pluginHeader({
  title,
  lede,
  sheet = false,
  meta,
  actions,
}: {
  title: string;
  lede?: string | null;
  sheet?: boolean;
  meta?: Child;
  actions?: Child;
}): HTMLElement {
  return h(
    "header",
    { class: sheet ? "hv-page-header hv-page-header--sheet" : "hv-page-header hv-page-header--detail" },
    h(
      "div",
      { class: "hv-page-header-heading" },
      h(sheet ? "h3" : "h1", { class: "hv-page-header-title" }, title),
      lede && h("p", { class: "hv-page-intro-lede" }, lede),
      meta && h("div", null, meta),
    ),
    actions && h("div", { class: "hv-page-header-actions" }, actions),
  );
}

export type InstallContext = {
  api: AdminApi;
  basePath: string;
  /** The registry project, with its publisher and id; none for a URL. */
  project?: CataloguePlugin;
  manifest?: string;
  /** A version chosen on its card; otherwise the default channel's. */
  version?: string;
  copy: HTMLTemplateElement;
  /** The sheet's footer, for the consent and Install; on a page they end the preview. */
  foot?: HTMLElement;
  /** Asks before installing from a third party or a URL. */
  confirm: HTMLDialogElement;
  sheet?: boolean;
  /** The viewer holds lexicons:create, which declaring network lexicons needs. */
  mayDeclare: boolean;
};

let lists = 0;

/**
 * Installing a plugin: what it is, what it may do, and the consent to that.
 * Installing grants exactly what the preview shows, after an explicit yes
 * when it asks for anything. A registry project installs on its default
 * channel, or a version chosen from its older ones, which pins.
 */
export function installPreview(slot: HTMLElement, ctx: InstallContext, signal: AbortSignal): void {
  const { api, basePath, project, manifest } = ctx;
  const did = project?.publisherDid ?? "";
  const name = project?.id ?? "";
  const channel = project ? defaultChannel(project) : "latest";
  const listId = `install-versions-${++lists}`;
  let version = ctx.version;
  let picking = false;
  let versionQuery = "";
  let consent = false;
  let installing = false;
  let failure: unknown = null;
  let previewed: PluginPreview | null = null;
  let updating = new Set<string>();
  const foot = ctx.foot ?? h("div", { class: "hv-dialog-actions" });

  const plan = () => installPlan(project, channel, version);
  const source = (): PluginOrigin => {
    if (manifest) return { url: manifest };
    const p = plan();
    return { registry: p.pinned ? { did, name, version: p.version! } : { did, name, channel: p.channel } };
  };

  let run = new AbortController();
  signal.addEventListener("abort", () => run.abort(), { once: true });
  let preview = read();
  function read() {
    run.abort();
    run = new AbortController();
    updating = new Set();
    const own = AbortSignal.any([signal, run.signal]);
    return resource(() => api.previewPlugin(source()), draw, own);
  }

  const install = async () => {
    const p = previewed!;
    const current = plan();
    const installed = await api
      .installPlugin(
        manifest
          ? { url: manifest, sha256: p.sha256 }
          : { registry: current.pinned ? { did, name, version: current.version! } : { did, name, channel: current.channel, expectedVersion: p.registry?.version ?? p.version } },
        acceptance(p.capabilities, p.lexicons, p.networkLexicons),
        p.previewDigest,
        p.lexicons.filter((l) => l.updatable && updating.has(l.id)).map((l) => l.id),
      )
      .catch((cause: unknown) => {
        if (!isPreviewChanged(cause)) throw cause;
        consent = false;
        preview = read();
        draw();
        throw new Error("It changed since it was read. Review it again, then install.");
      });
    forgetExecutors(api);
    toast(`Installed ${installed.name} ${installed.version}.`);
    for (const { id, reason } of installed.notUpdatedLexicons) toast(reason ? `Kept this instance's copy of ${id}: ${reason.replace(/\.$/, "")}.` : `Kept this instance's copy of ${id}.`, "error");
    host().navigate(`${basePath}${corePaths.plugin(installed.id)}`);
  };

  const press = button({ variant: "primary", "data-needs": "plugins:create" }, "Install");
  press.addEventListener(
    "click",
    () => {
      if (press.getAttribute("aria-disabled") === "true" || !previewed) return;
      if (project?.official) {
        installing = true;
        failure = null;
        draw();
        install().catch((cause: unknown) => {
          if (signal.aborted) return;
          failure = cause;
          installing = false;
          draw();
        });
        return;
      }
      const p = previewed;
      ctx.confirm.querySelector<HTMLElement>(".hv-dialog-title")!.textContent = `Install ${p.name} from ${project ? "a third-party publisher" : "a URL"}?`;
      ctx.confirm.querySelector<HTMLElement>("[data-slot=body]")!.textContent = project?.publisherDid
        ? `The official publisher didn't publish it: ${project.publisherDid} did. It runs on this instance with the permissions above.`
        : `It's fetched from ${manifest} and runs on this instance with the permissions above.`;
      ctx.confirm.querySelector<HTMLElement>("[data-confirm] .hv-button-body > span:last-child")!.textContent = `Install ${p.name}`;
      openDialog(ctx.confirm, press);
    },
    { signal },
  );
  confirming(ctx.confirm, install, {}, signal);

  const choose = (next: string | undefined) => {
    version = next;
    consent = false;
    preview = read();
    draw();
  };

  function versions(installing: string | undefined): Child {
    if (!project || project.releases.length <= 1) return null;
    const current = plan();
    const shown = current.older.filter((r) => !versionQuery.trim() || r.version.includes(versionQuery.trim()));
    const count = h("p", { class: "hv-sub", role: "status" }, `${shown.length} ${shown.length === 1 ? "version" : "versions"}`);
    const radios = h(
      "ul",
      { class: "hv-check-list" },
      shown.map((r) =>
        h(
          "li",
          null,
          h(
            "label",
            { class: "hv-check" },
            // Arrow keys move through the radios: choosing doesn't close the list.
            h("input", { type: "radio", name: `${listId}-version`, checked: r.version === version, "data-keep": `${listId}-${r.version}`, onchange: () => choose(r.version) }),
            h("span", { class: "hv-mono" }, r.version),
            " ",
            h("span", { class: "hv-sub" }, r.channel),
          ),
        ),
      ),
    );
    return h(
      "div",
      { class: "hv-stack" },
      h(
        "p",
        { class: "hv-inline" },
        h(
          "span",
          null,
          current.pinned
            ? ["Installing ", h("span", { class: "hv-mono" }, current.version!), ", an older version."]
            : [`Installing the ${current.channel} version, `, h("span", { class: "hv-mono" }, installing ?? ""), "."],
        ),
        (current.channel !== channel || current.pinned) && h("button", { type: "button", class: "hv-link-button", onclick: () => choose(undefined) }, `Use the ${channel} version`),
        current.older.length > 0 &&
          h(
            "button",
            {
              type: "button",
              class: "hv-link-button",
              "aria-expanded": String(picking),
              "aria-controls": listId,
              "data-keep": `${listId}-toggle`,
              onclick: () => {
                picking = !picking;
                draw();
              },
            },
            "Older versions",
          ),
      ),
      current.pinned && notice(`Pinned to ${current.version}: HappyView won't offer updates. Switch channel on the plugin's page to follow one again.`),
      picking &&
        h(
          "div",
          { id: listId, class: "hv-stack" },
          h(
            "div",
            { class: "hv-field hv-search", "data-hv-search": true },
            h("label", { for: `${listId}-search`, class: "hv-field-label" }, "Search versions"),
            h(
              "div",
              { class: "hv-search-box" },
              h("input", {
                id: `${listId}-search`,
                type: "search",
                class: "hv-input hv-input--search",
                autocomplete: "off",
                value: versionQuery,
                "data-keep": `${listId}-search`,
                oninput: (event: Event) => {
                  versionQuery = (event.currentTarget as HTMLInputElement).value;
                  draw();
                },
              }),
            ),
          ),
          count,
          h("fieldset", { class: "hv-section" }, h("legend", { class: "hv-visually-hidden" }, "Older versions"), radios),
        ),
    );
  }

  const links: ConflictLinks = { lexicon: (id) => `${basePath}${corePaths.lexicon(id)}`, plugin: (id) => `${basePath}${corePaths.plugin(id)}` };

  /** Why the preview failed. A conflict or a plugin this instance won't take can't be fixed by reading it again. */
  const refusal = (loaded: Extract<ReturnType<typeof preview.get>, { status: "error" }>, retry: () => void): HTMLElement => {
    if (loaded.code === LEXICON_CONFLICT) return lexiconConflict(loaded.cause?.conflicts ?? [], loaded.message, links);
    if (loaded.code === NOT_INSTALLABLE_HERE) return failed("this plugin", { ...loaded, title: "This plugin can't be installed here" });
    return failed("this plugin", loaded, retry);
  };

  const installFailure = (cause: unknown): HTMLElement =>
    cause instanceof AdminApiError && cause.code === LEXICON_CONFLICT
      ? lexiconConflict(cause.conflicts ?? [], cause.message, links)
      : h("p", { class: "hv-field-error", role: "alert" }, cause instanceof Error ? cause.message : "It didn't install. Try again.");

  function draw(): void {
    if (signal.aborted) return;
    const loaded = preview.get();
    if (loaded.status !== "ready") {
      previewed = null;
      const retry = () => (preview = read());
      // An older version may still run here, so the picker stays.
      const older = loaded.status === "error" && loaded.code === INCOMPATIBLE && versions(plan().version ?? project?.channels[plan().channel]?.version);
      redraw(slot, loaded.status === "loading" ? skeleton("Reading the plugin…", 4) : h("div", { class: "hv-stack" }, refusal(loaded, retry), older));
      redraw(foot, null);
      return;
    }
    const p = loaded.data;
    previewed = p;
    const current = plan();
    const caps = capabilitiesByRisk(p.capabilities);
    // Installing a lexicon is part of what's agreed to, as a capability is.
    const asks = caps.length > 0 || p.lexicons.length > 0 || p.networkLexicons.length > 0;
    const chosen = current.pinned ? undefined : project?.channels[current.channel];
    const blocked = installBlocked(project, channel, chosen);
    const undeclarable = p.networkLexicons.length > 0 && !ctx.mayDeclare;
    const refused = Boolean(blocked) || undeclarable || p.networkLexicons.some((d) => d.problem);
    redraw(slot, [
      pluginHeader({ title: p.name, lede: p.description, sheet: ctx.sheet }),
      h(
        "div",
        { class: "hv-stack" },
        blocked && notice(blocked, true),
        undeclarable && notice("Installing it needs the lexicons:create permission, because it declares network lexicons.", true),
        !project?.official && thirdPartyWarning(!project),
        (project?.lifecycleState === "deprecated" || chosen?.state === "deprecated") && notice("Deprecated by its publisher. It still installs."),
        versions(p.registry?.version ?? p.version),
        pluginFacts({
          name: p.id,
          copy: ctx.copy,
          type: p.type,
          namespace: p.namespace,
          metadata: metadataOf(project?.metadata, p),
          publisher: project?.publisherDid
            ? publisherIdentity(api, project.publisherDid, project.official, signal)
            : h("span", { class: "hv-inline" }, h("span", { class: "hv-mono hv-break" }, manifest ?? ""), badge("not from the registry", "warning")),
          extra: [fact("Version", h("span", { class: "hv-mono" }, p.registry?.version ?? p.version))],
        }),
        project?.sections.description && description(project.sections),
        permissionsPanel({ report: p.capabilities, allowedHosts: p.allowedHosts, secrets: p.requiredSecrets, dependencies: p.dependencies, security: project?.sections.security }),
        p.lexicons.length > 0 &&
          h(
            "section",
            { class: "hv-section", "aria-label": "lexicons" },
            h("h2", { class: "hv-section-title" }, "lexicons"),
            lexiconsPanel({
              lexicons: p.lexicons,
              installed: false,
              recordScripts: recordScriptCollections(p.capabilities),
              update: { chosen: updating, toggle: (id, on) => void (on ? updating.add(id) : updating.delete(id)) },
            }),
          ),
        p.networkLexicons.length > 0 &&
          h(
            "section",
            { class: "hv-section", "aria-label": "network lexicons" },
            h("h2", { class: "hv-section-title" }, "network lexicons"),
            networkLexiconsPanel(p.networkLexicons, (did) => actorIdentity(api, did, signal, { truncate: true })),
          ),
        recordScriptCollections(p.capabilities).length > 0 && scriptsPanel({ report: p.capabilities, recordScripts: [], lexicons: p.lexicons }),
        failure !== null && installFailure(failure),
        !ctx.foot && foot,
      ),
    ]);
    press.querySelector(".hv-button-body > span:last-child")!.textContent = `Install ${version ? `${p.name} ${version}` : p.name}`;
    loading(press, installing);
    ariaDisabled(press, installing || refused || (asks && !consent));
    // The consent and the button it unlocks, side by side in the sheet's footer.
    redraw(
      foot,
      h(
        "div",
        { class: "hv-footer-split" },
        asks
          ? consentBox("Allow these permissions", consent, (on) => {
              consent = on;
              ariaDisabled(press, installing || refused || !consent);
            })
          : h("span"),
        press,
      ),
    );
  }
}
