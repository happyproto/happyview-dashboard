/** Plugins (GET /admin/plugins and the registry catalogue), as HappyUI uses them. */

import { AdminApiError } from "./api";
import { toChanges, toMatch, type LexiconChange, type LexiconMatch } from "./lexiconChanges";

export type CapabilityRisk = "low" | "medium" | "high" | "critical" | (string & {});
export type Capability = {
  name: string;
  risk: CapabilityRisk;
  description: string;
  /** For a record-script capability, the collections its script covers. */
  collections?: string[];
  /** For network:request, the hosts the manifest lets it reach. */
  hosts?: string[];
};
export type CapabilityReport = { declared: Capability[]; requiredByImports: Capability[]; undeclared: string[] };
export type LifecycleState = "active" | "deprecated" | "unavailable" | "retired" | (string & {});
export type SecretDefinition = { key: string; name: string; description: string | null };

/** What holds a lexicon here other than the plugin: the deployed project, the operator, the network, or another plugin. */
export type LexiconHolder = { kind: "project" | "manual" | "network" | "plugin"; id?: string };

/** A lexicon another source holds a different copy of, as a `LexiconConflict` refusal names it. */
export type HeldLexicon = { id: string; heldBy: LexiconHolder | null; changes: LexiconChange[] };

/**
 * A lexicon a plugin ships, and what installing it does here: adds it,
 * already owns it, shares an identical copy another source holds, or leaves
 * a different copy to the source that holds it.
 */
export type ShippedLexicon = {
  id: string;
  type: string | null;
  status: "adds" | "owned" | "shared" | "held_elsewhere";
  indexes: boolean;
  backfills: boolean;
  /** Who holds a `shared` or `held_elsewhere` lexicon, where the instance says. */
  heldBy: LexiconHolder | null;
  /** For `shared`: how the plugin's copy relates to the one here. */
  match: LexiconMatch | null;
  /** For `held_elsewhere`: what the plugin's copy changes. */
  changes: LexiconChange[];
  /** For `shared`: the copy here is the operator's own and the plugin's extends it, so an install can update it. */
  updatable: boolean;
};

/** What becomes of a lexicon a removed plugin installed: kept as the operator's own, or removed with its records. */
export type LexiconDisposal = "keep" | "remove";

/** What an install or reload agrees to. HappyView refuses one that leaves out anything the plugin declares or ships. */
export type Acceptance = { capabilities: string[]; collections: Record<string, string[]>; hosts: string[]; lexicons: string[] };

export type PluginRelease = {
  version: string;
  publishedAt: string | null;
  /** The version's changelog, markdown as the publisher wrote it (shown as text). */
  notes: string | null;
  state: LifecycleState;
  reason: string | null;
  installable: boolean;
  /** Why this instance's HappyView can't run the version, when it can't. */
  incompatible: string | null;
  /** The registry saw its records change after it was published. */
  suspect: boolean;
  availability: Availability;
};

export type Availability = "available" | "pending" | "deletedAtSource" | (string & {});

export type PluginAuthor = { name: string; url: string | null };

/** What a version's artifact says about itself, on HappyView releases that pass it on. */
export type PluginMetadata = {
  license: string | null;
  authors: PluginAuthor[];
  keywords: string[];
  namespace: string | null;
  languageId: string | null;
  extensions: string[];
};

export const NO_METADATA: PluginMetadata = { license: null, authors: [], keywords: [], namespace: null, languageId: null, extensions: [] };

/** The catalogue's facts, with the language and extensions the plugin itself reports where the catalogue has none. */
export const metadataOf = (catalogue: PluginMetadata | undefined, own: { languageId: string | null; extensions: string[] }): PluginMetadata => {
  const base = catalogue ?? NO_METADATA;
  return { ...base, languageId: base.languageId ?? own.languageId, extensions: base.extensions.length ? base.extensions : own.extensions };
};

export type PluginSections = { description?: string; installation?: string; changelog?: string; security?: string };

export type InstalledPlugin = {
  id: string;
  name: string;
  version: string;
  description: string | null;
  iconUrl: string | null;
  bannerUrl: string | null;
  type: "auth" | "interpreter" | "library" | (string & {});
  namespace: string | null;
  /** An interpreter's language and the extensions it runs; empty for other plugins and older releases. */
  languageId: string | null;
  extensions: string[];
  source: string;
  url: string | null;
  sha256: string | null;
  /** Whether it's running. One that isn't is summarized from what it was last accepted with. */
  loaded: boolean;
  /** What its manifest asked beyond the operator's consent when it loaded, left out until a reload accepts it. */
  beyondConsent: string[];
  /** The collections whose record events its own script hears before the operator's. */
  recordScripts: string[];
  requiredSecrets: SecretDefinition[];
  secretsConfigured: boolean;
  loadedAt: string | null;
  updateAvailable: boolean;
  latestVersion: string | null;
  latestInstallable: boolean;
  pendingReleases: PluginRelease[];
  registry: {
    did: string | null;
    name: string | null;
    channel: string | null;
    installedState: LifecycleState | null;
    installedReason: string | null;
    channelState: LifecycleState | null;
    unresolved: boolean;
  } | null;
  dependencies: { id: string; version: string }[];
  allowedHosts: string[];
  capabilities: CapabilityReport;
  /** The lexicons it installed and still owns. Removing it asks what to do with each. */
  lexicons: string[];
  /** Lexicons it installed and no longer ships, in use until the operator keeps or removes each. */
  droppedLexicons: string[];
  /** Every lexicon it ships, and where each stands here. */
  shippedLexicons: ShippedLexicon[];
  /** Hooks it declares, each implemented by a `hook:<plugin>/<name>` script. */
  hooks: PluginHook[];
};

export type PluginHook = { name: string; description: string | null };

/** A setting a plugin's manifest declares: its type, and the default it reads when the operator sets none. */
export type PluginSettingDefinition = { key: string; name: string; description: string | null } & (
  | { type: "string"; default: string | null }
  | { type: "bool"; default: boolean | null }
  | { type: "number"; default: number | null; min: number | null; max: number | null }
  | { type: "list"; default: string[] | null }
  | { type: "enum"; options: string[]; default: string | null }
);

/** A plugin's declared settings, and only the values the operator set. */
export type PluginSettings = { definitions: PluginSettingDefinition[]; stored: Record<string, unknown> };

export type CataloguePlugin = {
  /** The project name; with `publisherDid`, what an install names. */
  id: string;
  publisherDid: string | null;
  name: string;
  description: string | null;
  type: string;
  latestVersion: string | null;
  iconUrl: string | null;
  bannerUrl: string | null;
  channels: Record<string, { version: string; state: LifecycleState; installable: boolean }>;
  lifecycleState: LifecycleState;
  official: boolean;
  releases: PluginRelease[];
  sections: PluginSections;
  metadata: PluginMetadata;
};

export type PluginPreview = {
  id: string;
  name: string;
  version: string;
  description: string | null;
  type: string;
  namespace: string | null;
  languageId: string | null;
  extensions: string[];
  requiredSecrets: SecretDefinition[];
  dependencies: { id: string; version: string }[];
  allowedHosts: string[];
  capabilities: CapabilityReport;
  lexicons: ShippedLexicon[];
  /** The network lexicons it declares, as their authorities publish them now. */
  networkLexicons: DeclaredLexicon[];
  sha256: string;
  /** Sent back with the install or reload made from this preview; null from a HappyView that doesn't answer one. */
  previewDigest: string | null;
  registry?: { did: string; name: string; channel: string | null; version: string; state: LifecycleState };
};

/** Where a plugin comes from: a manifest URL, or a registry project's channel or version. */
export type PluginOrigin =
  | { url: string; sha256?: string }
  | { registry: { did: string; name: string; channel?: string; version?: string; expectedVersion?: string } };

/** What an installed plugin needs from its operator, worst first. */
export function attention(p: InstalledPlugin): string[] {
  const out: string[] = [];
  if (!p.loaded) out.push("Not loaded");
  if (p.registry?.installedState === "retired") out.push("Retired version");
  if (p.requiredSecrets.length > 0 && !p.secretsConfigured) out.push("Needs configuration");
  if (p.updateAvailable && p.latestInstallable) out.push("Update available");
  if (p.loaded && p.beyondConsent.length > 0) out.push("Update needs consent");
  return out;
}

const RISK_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** Every capability a plugin asks for, worst risk first, without repeats. */
export function capabilitiesByRisk(report: CapabilityReport): Capability[] {
  const seen = new Map<string, Capability>();
  for (const c of [...report.declared, ...report.requiredByImports]) if (!seen.has(c.name)) seen.set(c.name, c);
  return [...seen.values()].sort((a, b) => (RISK_ORDER[a.risk] ?? 4) - (RISK_ORDER[b.risk] ?? 4) || a.name.localeCompare(b.name));
}

/**
 * What `next` asks for that `previous` didn't: a capability it lacked, or one
 * whose script now covers more collections, carrying only those. An update
 * needs consent to these. New hosts are a host change (`hostChange`).
 */
export function newCapabilities(previous: CapabilityReport, next: CapabilityReport): Capability[] {
  const had = new Map(capabilitiesByRisk(previous).map((c) => [c.name, new Set(c.collections ?? [])]));
  return capabilitiesByRisk(next).flatMap((c) => {
    const covered = had.get(c.name);
    if (!covered) return [c];
    const collections = (c.collections ?? []).filter((x) => !covered.has(x));
    return collections.length ? [{ ...c, collections }] : [];
  });
}

/** What `next` ships that `installed` doesn't. */
export const newLexicons = (installed: readonly ShippedLexicon[], next: readonly ShippedLexicon[]): ShippedLexicon[] => {
  const held = new Set(installed.map((l) => l.id));
  return next.filter((l) => !held.has(l.id));
};

/** Every lexicon removing `plugin` has to say what becomes of: the ones it owns, then the ones it dropped. */
export const installedLexicons = (plugin: Pick<InstalledPlugin, "lexicons" | "droppedLexicons">): string[] => [...new Set([...plugin.lexicons, ...plugin.droppedLexicons])];

/** An acceptance of everything `report` declares and `lexicons` ships, as the consent showed it. */
export function acceptance(report: CapabilityReport, lexicons: ShippedLexicon[], declared: readonly DeclaredLexicon[] = []): Acceptance {
  const caps = capabilitiesByRisk(report);
  return {
    capabilities: caps.map((c) => c.name),
    collections: Object.fromEntries(caps.filter((c) => c.collections?.length).map((c) => [c.name, c.collections!])),
    hosts: caps.flatMap((c) => c.hosts ?? []),
    lexicons: [...lexicons.map((l) => l.id), ...declared.map((d) => d.nsid)],
  };
}

/**
 * The manifest hosts a network capability reaches, for a consent. Only
 * network:request uses them: network:request:defined reaches the hosts the
 * operator sets, as its own description says, so the manifest's aren't shown.
 */
export function capabilityHosts(name: string, allowedHosts: string[]): string | null {
  return name === "network:request" && allowedHosts.length ? `Hosts: ${allowedHosts.join(", ")}` : null;
}

export type HostChange = { added: string[]; removed: string[] };

const declares = (report: CapabilityReport, name: string) => capabilitiesByRisk(report).some((c) => c.name === name);

/**
 * How the hosts a plugin reaches change with a new manifest: only where both
 * use the manifest's hosts (network:request). A plugin newly asking for it
 * shows its hosts as a new permission instead.
 */
export function hostChange(installed: Pick<InstalledPlugin, "allowedHosts" | "capabilities">, next: Pick<PluginPreview, "allowedHosts" | "capabilities">): HostChange | null {
  if (!declares(installed.capabilities, "network:request") || !declares(next.capabilities, "network:request")) return null;
  const before = new Set(installed.allowedHosts);
  const after = new Set(next.allowedHosts);
  const added = [...after].filter((h) => !before.has(h)).sort();
  const removed = [...before].filter((h) => !after.has(h)).sort();
  return added.length || removed.length ? { added, removed } : null;
}

/** A manifest URL is http or https; anything else isn't fetched. */
export function manifestUrlProblem(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? null : "Needs to be an http or https URL.";
  } catch {
    return "Needs to be an http or https URL.";
  }
}

// Wire shapes and their mapping.

type WireCap = { name: string; risk: string; description: string; collections?: string[]; hosts?: string[] };
type WireShipped = { id: string; lexicon_type: string | null; status: ShippedLexicon["status"]; indexes: boolean; backfills: boolean; held_by?: unknown; match?: unknown; changes?: unknown; updatable?: unknown };
type WireReport = { declared?: WireCap[]; required_by_imports?: WireCap[]; undeclared?: string[] };
type WireRelease = {
  version: string;
  published_at: string | null;
  body: string | null;
  state: string;
  reason: string | null;
  installable: boolean;
  incompatible?: string | null;
  suspect?: boolean;
  availability?: string;
};
export type WirePlugin = {
  id: string;
  name: string;
  version: string;
  description?: string | null;
  icon_url?: string | null;
  banner_url?: string | null;
  plugin_type: string;
  namespace?: string | null;
  language_id?: string | null;
  extensions?: string[];
  source?: string;
  url?: string | null;
  sha256?: string | null;
  loaded?: boolean;
  beyond_consent?: string[];
  record_scripts?: string[];
  required_secrets?: { key: string; name: string; description: string | null }[];
  secrets_configured?: boolean;
  loaded_at?: string | null;
  update_available?: boolean;
  latest_version?: string | null;
  latest_version_installable?: boolean;
  pending_releases?: WireRelease[];
  registry?: {
    did: string | null;
    name: string | null;
    channel: string | null;
    installed_state: string | null;
    installed_reason: string | null;
    channel_state: string | null;
    unresolved: boolean;
  } | null;
  dependencies?: { id: string; version: string }[];
  allowed_hosts?: string[];
  capabilities?: WireReport;
  lexicons?: string[];
  dropped_lexicons?: string[];
  shipped_lexicons?: WireShipped[];
  hooks?: { name: string; description?: string | null }[];
};

export const toReport = (r: WireReport | undefined): CapabilityReport => ({
  declared: r?.declared ?? [],
  requiredByImports: r?.required_by_imports ?? [],
  undeclared: r?.undeclared ?? [],
});

const toShipped = (l: WireShipped): ShippedLexicon => ({ id: l.id, type: l.lexicon_type, status: l.status, indexes: l.indexes, backfills: l.backfills, heldBy: toHolder(l.held_by), match: toMatch(l.match), changes: toChanges(l.changes), updatable: l.updatable === true });

export const toRelease = (r: WireRelease): PluginRelease => ({
  version: r.version,
  publishedAt: r.published_at,
  notes: r.body,
  state: r.state,
  reason: r.reason,
  installable: r.installable && !r.incompatible,
  incompatible: r.incompatible ?? null,
  suspect: r.suspect ?? false,
  availability: r.availability ?? "available",
});

/** The code HappyView refuses a plugin built for a newer release with. */
export const INCOMPATIBLE = "IncompatibleHappyView";
export const LEXICON_CONFLICT = "LexiconConflict";
export const NOT_INSTALLABLE_HERE = "NotInstallableHere";

/** A network lexicon a plugin declares: installing tracks it from its authority. */
export type DeclaredLexicon = {
  nsid: string;
  authorityDid: string | null;
  /** The CID its authority publishes now. */
  cid: string | null;
  /** The CID the plugin pins it to. */
  pinned: string | null;
  /** The plugin ships a copy to fall back on. */
  bundled: boolean;
  heldBy: LexiconHolder | null;
  match: LexiconMatch | "incompatible" | null;
  changes: LexiconChange[];
  /** Why installing would be refused for it. */
  problem: string | null;
  /** What installing leaves as it is, for one already tracked here. */
  note: string | null;
};

const text = (wire: unknown): string | null => (typeof wire === "string" && wire ? wire : null);

export const toDeclared = (wire: unknown): DeclaredLexicon[] =>
  Array.isArray(wire)
    ? wire.flatMap((d: Record<string, unknown> | null) =>
        d && typeof d.nsid === "string"
          ? [
              {
                nsid: d.nsid,
                authorityDid: text(d.authority_did),
                cid: text(d.cid),
                pinned: text(d.pinned),
                bundled: d.bundled === true,
                heldBy: toHolder(d.held_by),
                match: d.match === "incompatible" ? "incompatible" : toMatch(d.match),
                changes: toChanges(d.changes),
                problem: text(d.problem),
                note: text(d.note),
              },
            ]
          : [],
      )
    : [];

const HOLDER_KINDS: ReadonlySet<string> = new Set<LexiconHolder["kind"]>(["project", "manual", "network", "plugin"]);

export function toHolder(wire: unknown): LexiconHolder | null {
  if (!wire || typeof wire !== "object") return null;
  const { kind, id } = wire as { kind?: unknown; id?: unknown };
  if (typeof kind !== "string" || !HOLDER_KINDS.has(kind)) return null;
  return { kind: kind as LexiconHolder["kind"], ...(typeof id === "string" ? { id } : {}) };
}

export const toHeldLexicons = (wire: unknown): HeldLexicon[] =>
  Array.isArray(wire)
    ? wire.flatMap((l: { id?: unknown; held_by?: unknown; changes?: unknown } | null) => (l && typeof l.id === "string" ? [{ id: l.id, heldBy: toHolder(l.held_by), changes: toChanges(l.changes) }] : []))
    : [];

const UNKNOWN_HOST_FUNCTION = /unknown host function import '([^']+)'/;

/**
 * A failure to load a plugin built for a newer HappyView, said as that.
 * Releases before the `IncompatibleHappyView` code report only an unknown
 * host import. Null for any other failure.
 */
export function needsNewerHappyView(cause: unknown, running: string | null): AdminApiError | null {
  if (!(cause instanceof AdminApiError)) return null;
  const options = { status: cause.status, title: "Needs a newer HappyView", code: INCOMPATIBLE };
  if (cause.code === INCOMPATIBLE) return new AdminApiError(cause.kind, cause.message, options);
  if (!UNKNOWN_HOST_FUNCTION.test(cause.message)) return null;
  const runs = running ? `this instance runs ${running}` : "this instance runs an older one";
  return new AdminApiError("invalid", `This version needs a newer HappyView: ${runs}. Upgrade HappyView, or install an older version.`, options);
}

/** An `update_lexicons` id the install didn't update, and why. */
export type NotUpdatedLexicon = { id: string; reason: string };

export const toNotUpdated = (wire: unknown): NotUpdatedLexicon[] =>
  Array.isArray(wire)
    ? wire.flatMap((n: { id?: unknown; reason?: unknown } | null) => (n && typeof n.id === "string" ? [{ id: n.id, reason: typeof n.reason === "string" ? n.reason : "" }] : []))
    : [];

export function toInstalled(p: WirePlugin): InstalledPlugin {
  return {
    id: p.id,
    name: p.name,
    version: p.version,
    description: p.description ?? null,
    iconUrl: p.icon_url ?? null,
    bannerUrl: p.banner_url ?? null,
    type: p.plugin_type,
    namespace: p.namespace ?? null,
    languageId: p.language_id ?? null,
    extensions: p.extensions ?? [],
    source: p.source ?? "url",
    url: p.url ?? null,
    sha256: p.sha256 ?? null,
    loaded: p.loaded ?? true,
    beyondConsent: p.beyond_consent ?? [],
    recordScripts: p.record_scripts ?? [],
    requiredSecrets: p.required_secrets ?? [],
    secretsConfigured: p.secrets_configured ?? true,
    loadedAt: p.loaded_at ?? null,
    updateAvailable: p.update_available ?? false,
    latestVersion: p.latest_version ?? null,
    latestInstallable: p.latest_version_installable ?? true,
    pendingReleases: (p.pending_releases ?? []).map(toRelease),
    registry: p.registry
      ? {
          did: p.registry.did,
          name: p.registry.name,
          channel: p.registry.channel,
          installedState: p.registry.installed_state,
          installedReason: p.registry.installed_reason,
          channelState: p.registry.channel_state,
          unresolved: p.registry.unresolved,
        }
      : null,
    dependencies: p.dependencies ?? [],
    allowedHosts: p.allowed_hosts ?? [],
    capabilities: toReport(p.capabilities),
    lexicons: p.lexicons ?? [],
    droppedLexicons: p.dropped_lexicons ?? [],
    shippedLexicons: (p.shipped_lexicons ?? []).map(toShipped),
    hooks: (p.hooks ?? []).map((h) => ({ name: h.name, description: h.description ?? null })),
  };
}

export type WireCatalogue = {
  id: string;
  publisher_did: string | null;
  name: string;
  description: string | null;
  plugin_type: string;
  latest_version: string | null;
  channels?: Record<string, { version: string; state: string; installable: boolean }>;
  lifecycle_state: string;
  official: boolean;
  icon_url?: string | null;
  banner_url?: string | null;
  releases?: WireRelease[];
  sections?: PluginSections;
} & WireMetadata;

type WireMetadata = {
  license?: string | null;
  authors?: { name: string; url?: string | null }[];
  keywords?: string[];
  namespace?: string | null;
  language_id?: string | null;
  extensions?: string[];
};

export const toMetadata = (w: WireMetadata): PluginMetadata => ({
  license: w.license ?? null,
  authors: (w.authors ?? []).map((a) => ({ name: a.name, url: a.url ?? null })),
  keywords: w.keywords ?? [],
  namespace: w.namespace ?? null,
  languageId: w.language_id ?? null,
  extensions: w.extensions ?? [],
});

export const toCatalogue = (p: WireCatalogue): CataloguePlugin => ({
  id: p.id,
  publisherDid: p.publisher_did,
  name: p.name,
  description: p.description,
  type: p.plugin_type,
  latestVersion: p.latest_version,
  channels: Object.fromEntries(Object.entries(p.channels ?? {}).map(([k, c]) => [k, { version: c.version, state: c.state, installable: c.installable }])),
  lifecycleState: p.lifecycle_state,
  official: p.official,
  iconUrl: p.icon_url ?? null,
  bannerUrl: p.banner_url ?? null,
  releases: (p.releases ?? []).map(toRelease),
  sections: p.sections ?? {},
  metadata: toMetadata(p),
});

export type WirePreview = {
  id: string;
  name: string;
  version: string;
  description?: string | null;
  plugin_type: string;
  namespace?: string | null;
  language_id?: string | null;
  extensions?: string[];
  required_secrets?: { key: string; name: string; description: string | null }[];
  dependencies?: { id: string; version: string }[];
  allowed_hosts?: string[];
  capabilities?: WireReport;
  lexicons?: WireShipped[];
  network_lexicons?: unknown;
  sha256: string;
  preview_digest?: string;
  registry?: { did: string; name: string; channel: string | null; version: string; state: string };
};

export const toPreview = (p: WirePreview): PluginPreview => ({
  id: p.id,
  name: p.name,
  version: p.version,
  description: p.description ?? null,
  type: p.plugin_type,
  namespace: p.namespace ?? null,
  languageId: p.language_id ?? null,
  extensions: p.extensions ?? [],
  requiredSecrets: p.required_secrets ?? [],
  dependencies: p.dependencies ?? [],
  allowedHosts: p.allowed_hosts ?? [],
  capabilities: toReport(p.capabilities),
  lexicons: (p.lexicons ?? []).map(toShipped),
  networkLexicons: toDeclared(p.network_lexicons),
  sha256: p.sha256,
  previewDigest: p.preview_digest ?? null,
  registry: p.registry,
});

/** The consent an install or reload sends. */
export const acceptanceBody = (a: Acceptance) => ({
  accepted_capabilities: a.capabilities,
  accepted_collections: a.collections,
  accepted_hosts: a.hosts,
  accepted_lexicons: a.lexicons,
});

/** The preview an install or reload names, which HappyView refuses it for if the plugin changed since. */
export const previewedBody = (digest: string | null | undefined) => (digest ? { preview_digest: digest } : {});

/** The body an install or reload sends for an origin. */
/** `keep_lexicons` and `remove_lexicons`, each a comma-separated list. */
export function disposalQuery(lexicons: Record<string, LexiconDisposal>): URLSearchParams {
  const query = new URLSearchParams();
  for (const disposal of ["keep", "remove"] as const) {
    const ids = Object.keys(lexicons).filter((l) => lexicons[l] === disposal);
    if (ids.length) query.set(`${disposal}_lexicons`, ids.join(","));
  }
  return query;
}

export function originBody(origin: PluginOrigin): Record<string, unknown> {
  if ("url" in origin) return { url: origin.url, ...(origin.sha256 ? { sha256: origin.sha256 } : {}) };
  const r = origin.registry;
  return {
    registry: {
      did: r.did,
      name: r.name,
      ...(r.channel ? { channel: r.channel } : {}),
      ...(r.version ? { version: r.version } : {}),
      ...(r.expectedVersion ? { expected_version: r.expectedVersion } : {}),
    },
  };
}

/**
 * The channel a release belongs to, by its pre-release tag: `1.0.0-beta.2`
 * is beta's, `1.0.0` latest's (the registry lists releases without one).
 */
export function channelOfVersion(version: string): string {
  const tag = /^\d+\.\d+\.\d+-([a-z]+)/i.exec(version)?.[1]?.toLowerCase();
  return tag ?? "latest";
}

/**
 * A plugin's releases by channel, in the project's channel
 * order (latest first), then any others; newest first within each.
 */
export function releasesByChannel(project: Pick<CataloguePlugin, "channels" | "releases">): { channel: string; current?: string; releases: PluginRelease[] }[] {
  const groups = new Map<string, PluginRelease[]>();
  for (const r of project.releases) groups.set(channelOfVersion(r.version), [...(groups.get(channelOfVersion(r.version)) ?? []), r]);
  const order = [...new Set(["latest", ...Object.keys(project.channels), ...groups.keys()])].filter((c) => groups.has(c));
  const newest = (a: PluginRelease, b: PluginRelease) =>
    (b.publishedAt ? Date.parse(b.publishedAt) : -Infinity) - (a.publishedAt ? Date.parse(a.publishedAt) : -Infinity) || b.version.localeCompare(a.version, undefined, { numeric: true });
  return order.map((channel) => ({ channel, current: project.channels[channel]?.version, releases: [...groups.get(channel)!].sort(newest) }));
}

export type WireSetting = { key: string; name: string; description?: string | null; type: string; default?: unknown; min?: number | null; max?: number | null; options?: string[] };

const strings = (value: unknown): string[] | null => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : null);

/** A declared setting, or null for a type this dashboard doesn't know. */
export function toSetting(w: WireSetting): PluginSettingDefinition | null {
  const base = { key: w.key, name: w.name, description: w.description ?? null };
  const d = w.default;
  switch (w.type) {
    case "string":
      return { ...base, type: "string", default: typeof d === "string" ? d : null };
    case "bool":
      return { ...base, type: "bool", default: typeof d === "boolean" ? d : null };
    case "number":
      return { ...base, type: "number", default: typeof d === "number" ? d : null, min: w.min ?? null, max: w.max ?? null };
    case "list":
      return { ...base, type: "list", default: strings(d) };
    case "enum":
      return { ...base, type: "enum", options: w.options ?? [], default: typeof d === "string" ? d : null };
    default:
      return null;
  }
}

export const toSettings = (w: { definitions?: WireSetting[]; stored?: Record<string, unknown> }): PluginSettings => ({
  definitions: (w.definitions ?? []).map(toSetting).filter((d): d is PluginSettingDefinition => d !== null),
  stored: w.stored ?? {},
});
