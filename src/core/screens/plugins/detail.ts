import { capabilitiesByRisk, NO_METADATA, type Capability, type CapabilityReport, type CataloguePlugin, type DeclaredLexicon, type LexiconHolder, type PluginHook, type PluginMetadata, type PluginSections, type SecretDefinition, type ShippedLexicon } from "../../data/plugins";
import { changeText, type LexiconMatch } from "../../data/lexiconChanges";
import { badge } from "../../dom/bits";
import { copyButton } from "../../dom/copy";
import { fact, h, type Child } from "../../dom/h";
import { prose } from "../../dom/markdown";
import { recordScriptCollections, RISK_TONES } from "./rules";

const mono = (text: string) => h("span", { class: "hv-mono hv-break" }, text);

const section = (title: string, ...body: Child[]) => h("section", { class: "hv-section", "aria-label": title }, h("h2", { class: "hv-section-title" }, title), body);

const list = (items: Child[]) => h("ul", { class: "hv-plugin-list", role: "list" }, items.map((item) => h("li", null, item)));

const inline = (items: Child[]) => h("ul", { class: "hv-plugin-inline", role: "list" }, items.map((item) => h("li", null, item)));

const safeUrl = (url: string | null): string | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
};

const TYPE_LABELS: Record<string, string> = { auth: "Sign-in", interpreter: "Interpreter", library: "Library" };

const typeLabel = (type: string) => TYPE_LABELS[type] ?? type;

export type FactsInput = {
  name: string;
  copy?: HTMLTemplateElement;
  type: string;
  namespace?: string | null;
  metadata?: PluginMetadata;
  channels?: CataloguePlugin["channels"];
  publisher?: Child;
  /** What only an installed plugin has: its version, source, and the like. */
  extra?: Child[];
};

/** What a plugin is, as the registry's page lists it. */
export function pluginFacts({ name, copy, type, namespace, metadata = NO_METADATA, channels, publisher, extra = [] }: FactsInput): HTMLElement {
  const module = namespace ?? metadata.namespace;
  const channelList = channels ? Object.entries(channels) : [];
  return h(
    "dl",
    { class: "hv-facts hv-facts--two" },
    fact("Name", h("span", { class: "hv-inline" }, mono(name), copy && copyButton(copy, name, "Copy"))),
    fact("Type", typeLabel(type)),
    module && fact("Script module", mono(module)),
    metadata.languageId && fact("Language", mono(metadata.languageId)),
    metadata.extensions.length > 0 && fact("Runs", metadata.extensions.map((e) => `.${e}`).join(", ")),
    channels &&
      fact(
        "Channels",
        channelList.length === 0
          ? h("span", { class: "hv-muted" }, "None")
          : inline(channelList.map(([key, c]) => [h("span", { class: "hv-muted" }, key), " ", mono(c.version), c.state !== "active" && [" ", badge(c.state, c.state === "deprecated" ? "warning" : "danger")], !c.installable && [" ", badge("can't be installed", "neutral")]])),
      ),
    metadata.license && fact("License", metadata.license),
    ...extra,
    publisher && fact("Publisher", publisher, true),
    metadata.authors.length > 0 && fact(metadata.authors.length === 1 ? "Author" : "Authors", inline(metadata.authors.map((a) => (safeUrl(a.url) ? h("a", { href: safeUrl(a.url)!, rel: "nofollow ugc noopener" }, a.name) : a.name)))),
    metadata.keywords.length > 0 && fact("Keywords", inline(metadata.keywords)),
  );
}

/** The publisher's description, or the one-line summary when there's none. */
export const description = (sections: PluginSections): HTMLElement =>
  sections.description ? prose(sections.description, 1) : h("p", { class: "hv-muted" }, "The publisher hasn't written a description.");

export const installation = (sections: PluginSections): Child => sections.installation && section("installation", prose(sections.installation, 2));

function capabilityTable(report: CapabilityReport): HTMLElement {
  const caps = capabilitiesByRisk(report);
  if (caps.length === 0 && report.undeclared.length === 0) return h("p", null, "None. It runs with no access to the instance or the network.");
  return h(
    "div",
    { class: "hv-table-wrap" },
    h(
      "table",
      { class: "hv-table hv-table--keep-case" },
      h("thead", null, h("tr", null, h("th", { scope: "col" }, "Capability"), h("th", { scope: "col" }, "Risk"), h("th", { scope: "col" }, "What it allows"))),
      h(
        "tbody",
        null,
        caps.map((c: Capability) =>
          h(
            "tr",
            null,
            h("th", { scope: "row", class: "hv-mono hv-plugin-cap" }, c.name),
            h("td", null, badge(c.risk, RISK_TONES[c.risk] ?? "neutral")),
            h("td", null, c.description, c.collections?.length ? h("span", { class: "hv-sub hv-mono hv-break hv-plugin-under" }, c.collections.join(", ")) : null),
          ),
        ),
        report.undeclared.map((name) => h("tr", null, h("th", { scope: "row", class: "hv-mono hv-plugin-cap" }, name), h("td", null, badge("undeclared", "danger")), h("td", null, "It uses this without declaring it."))),
      ),
    ),
  );
}

function hosts(report: CapabilityReport, allowedHosts: string[], operatorHosts?: string[]): Child {
  const names = new Set(capabilitiesByRisk(report).map((c) => c.name));
  if (names.has("network:request:unrestricted")) return section("hosts it can reach", h("p", null, "Any host on the internet, including internal services the instance can reach."));
  if (names.has("network:request:defined"))
    return section(
      "hosts it can reach",
      h("p", null, "Only the hosts you list for it in its settings."),
      operatorHosts && (operatorHosts.length ? list(operatorHosts.map(mono)) : h("p", { class: "hv-sub" }, "You haven't listed any yet.")),
    );
  if (!names.has("network:request")) return null;
  return section("hosts it can reach", allowedHosts.length === 0 ? h("p", null, "None listed.") : list(allowedHosts.map(mono)));
}

export type PermissionsInput = {
  report: CapabilityReport;
  allowedHosts: string[];
  operatorHosts?: string[];
  secrets: SecretDefinition[];
  dependencies: { id: string; version: string }[];
  security?: string;
  version?: string;
};

/** What it may do: capabilities worst first, where it reaches, what it needs set, and the publisher's security notes. */
export function permissionsPanel({ report, allowedHosts, operatorHosts, secrets, dependencies, security, version }: PermissionsInput): Child[] {
  return [
    version && h("p", { class: "hv-sub" }, "From the manifest of ", mono(version), ". Nothing else is granted."),
    section("capabilities", capabilityTable(report)),
    hosts(report, allowedHosts, operatorHosts),
    section(
      "secrets",
      secrets.length === 0
        ? h("p", null, "None to configure.")
        : list(secrets.map((s) => h("span", { class: "hv-plugin-secret" }, h("span", { class: "hv-plugin-secret-name" }, s.name), mono(s.key), s.description && h("span", { class: "hv-sub" }, s.description)))),
    ),
    dependencies.length > 0 && section("depends on", list(dependencies.map((d) => [mono(d.id), " ", h("span", { class: "hv-muted" }, d.version || "*")]))),
    security && section("security", prose(security, 2)),
  ];
}

const FROM: Record<Exclude<LexiconHolder["kind"], "plugin">, string> = { manual: "added by hand", network: "from the network", project: "from the project" };

/** Where a lexicon another source holds came from, after `lead`: `held by games`, `shared, added by hand`. */
const heldWords = (lead: "held" | "shared", holder: LexiconHolder | null): string => {
  const by = lead === "shared" ? "with" : "by";
  if (!holder) return `${lead} ${by} another source`;
  if (holder.kind === "plugin") return `${lead} ${by} ${holder.id ?? "another plugin"}`;
  return `${lead}, ${FROM[holder.kind]}`;
};

const MATCH_WORDS: Record<LexiconMatch, string | null> = { identical: null, equivalent: "worded differently", extends: "this instance's copy is older", extended_by: "this instance's copy is newer" };

const lexiconStanding = (l: ShippedLexicon, installed: boolean): HTMLElement => {
  if (l.status === "held_elsewhere") return badge(heldWords("held", l.heldBy), "neutral");
  if (l.status === "shared") return badge([heldWords("shared", l.heldBy), l.match && MATCH_WORDS[l.match]].filter(Boolean).join(", "), "neutral");
  if (l.status === "owned") return badge(installed ? "installed by it" : "already installed", "accent");
  return badge("installs it", "accent");
};

export type LexiconsInput = {
  lexicons: readonly ShippedLexicon[];
  /** The installed plugin's page, rather than what an install would do. */
  installed: boolean;
  recordScripts: readonly string[];
  href?: (id: string) => string;
  /** On an install, the updatable lexicons chosen to take the plugin's copy. */
  update?: { chosen: ReadonlySet<string>; toggle: (id: string, on: boolean) => void };
};

/** Every lexicon it ships, where each stands here, and what removing the plugin does to them. */
export function lexiconsPanel({ lexicons, installed, recordScripts, href, update }: LexiconsInput): Child[] {
  if (lexicons.length === 0) return [h("p", null, "It ships no lexicons.")];
  const scripted = new Set(recordScripts);
  const others = lexicons.some((l) => l.status === "held_elsewhere" || l.status === "shared");
  return [
    h(
      "div",
      { class: "hv-table-wrap" },
      h(
        "table",
        { class: "hv-table hv-table--keep-case" },
        h("thead", null, h("tr", null, h("th", { scope: "col" }, "Lexicon"), h("th", { scope: "col" }, "Here"), h("th", { scope: "col" }, "Records"))),
        h(
          "tbody",
          null,
          lexicons.map((l) =>
            h(
              "tr",
              null,
              h(
                "th",
                { scope: "row", class: "hv-mono" },
                href && l.status !== "adds" ? h("a", { href: href(l.id) }, l.id) : l.id,
                l.type && h("span", { class: "hv-sub hv-plugin-under" }, l.type),
                l.changes.length > 0 && h("ul", { class: "hv-plugin-list hv-sub", role: "list", "aria-label": "How its copy differs" }, l.changes.map((c) => h("li", null, changeText(c)))),
              ),
              h(
                "td",
                null,
                lexiconStanding(l, installed),
                update &&
                  l.updatable &&
                  h(
                    "label",
                    { class: "hv-check hv-plugin-under", "data-needs": "lexicons:create" },
                    h("input", { type: "checkbox", checked: update.chosen.has(l.id), "data-keep": `update-${l.id}`, onchange: (event: Event) => update.toggle(l.id, (event.currentTarget as HTMLInputElement).checked) }),
                    h("span", null, "Update this instance's copy to the plugin's version?"),
                  ),
              ),
              h("td", null, inline([l.indexes ? "indexed" : "not indexed", l.backfills && "backfilled", scripted.has(l.id) && badge("record script", "warning")].filter(Boolean))),
            ),
          ),
        ),
      ),
    ),
    section(
      "if it's removed",
      h("p", null, installed ? "Removing it asks, for each lexicon it installed, whether to keep it as your own or remove it with the records indexed under it." : "If you remove it later, you choose for each lexicon it installed: keep it as your own, or remove it with the records indexed under it."),
      others && h("p", null, "Lexicons another source holds stay where they are."),
    ),
  ];
}

const declaredStanding = (d: DeclaredLexicon): HTMLElement =>
  d.match === "incompatible"
    ? badge(d.heldBy ? `${heldWords("held", d.heldBy)}, incompatible` : "incompatible", "danger")
    : d.heldBy
      ? badge([heldWords(d.heldBy.kind === "network" ? "shared" : "held", d.heldBy), d.match && MATCH_WORDS[d.match]].filter(Boolean).join(", "), "neutral")
      : badge("tracks it", "accent");

/** The network lexicons a plugin declares: who publishes each, where it stands here, and why an install would be refused for it. */
export function networkLexiconsPanel(declared: readonly DeclaredLexicon[], publisher: (did: string) => Node): HTMLElement {
  return h(
    "div",
    { class: "hv-table-wrap" },
    h(
      "table",
      { class: "hv-table hv-table--keep-case" },
      h("thead", null, h("tr", null, h("th", { scope: "col" }, "Lexicon"), h("th", { scope: "col" }, "Publisher"), h("th", { scope: "col" }, "Here"))),
      h(
        "tbody",
        null,
        declared.map((d) =>
          h(
            "tr",
            null,
            h(
              "th",
              { scope: "row", class: "hv-mono" },
              d.nsid,
              d.changes.length > 0 && h("ul", { class: "hv-plugin-list hv-sub", role: "list", "aria-label": "How its copy differs" }, d.changes.map((c) => h("li", null, changeText(c)))),
            ),
            h("td", null, d.authorityDid ? publisher(d.authorityDid) : h("span", { class: "hv-sub" }, "unresolved")),
            h(
              "td",
              null,
              inline([!d.problem && declaredStanding(d), d.pinned && badge("pinned", "neutral"), d.bundled && badge("bundled copy", "neutral")].filter(Boolean)),
              d.problem && h("p", { class: "hv-field-error hv-plugin-under" }, d.problem),
              d.note && h("p", { class: "hv-sub hv-plugin-under" }, d.note),
            ),
          ),
        ),
      ),
    ),
  );
}

export type ScriptsInput = {
  report: CapabilityReport;
  recordScripts: readonly string[];
  lexicons: readonly ShippedLexicon[];
  hooks?: readonly PluginHook[];
};

/** Its own scripts: the collections it runs on before yours, and the permission each needs, then the hooks it offers. */
export function scriptsPanel({ report, recordScripts, lexicons, hooks = [] }: ScriptsInput): Child[] {
  const caps = capabilitiesByRisk(report);
  const any = caps.some((c) => c.name === "record_scripts:any");
  const shipped = new Set(lexicons.filter((l) => l.status === "adds" || l.status === "owned").map((l) => l.id));
  const collections = [...new Set([...recordScripts, ...recordScriptCollections(report)])];
  return [
    section(
      "record scripts",
      any
        ? h("p", null, "It runs its own script on every record this instance indexes, in any collection, before yours.")
        : collections.length === 0
          ? h("p", null, "It runs no scripts on records.")
          : [
              h("p", null, "It runs its own script on records in these collections before yours, and can change or drop them before they're stored."),
              h(
                "div",
                { class: "hv-table-wrap" },
                h(
                  "table",
                  { class: "hv-table hv-table--keep-case" },
                  h("thead", null, h("tr", null, h("th", { scope: "col" }, "Collection"), h("th", { scope: "col" }, "Needs"))),
                  h(
                    "tbody",
                    null,
                    collections.map((c) =>
                      h(
                        "tr",
                        null,
                        h("th", { scope: "row", class: "hv-mono" }, c),
                        h("td", null, shipped.has(c) ? [mono("record_scripts:shipped"), " ", badge("medium", RISK_TONES.medium)] : [mono("record_scripts:named"), " ", badge("high", RISK_TONES.high)]),
                      ),
                    ),
                  ),
                ),
              ),
            ],
    ),
    hooks.length > 0 && section("hooks", h("p", null, "Each runs a script you write, named ", mono("hook:<plugin>/<name>"), "."), list(hooks.map((hook) => [mono(hook.name), hook.description && h("span", { class: "hv-sub hv-plugin-under" }, hook.description)]))),
  ];
}
