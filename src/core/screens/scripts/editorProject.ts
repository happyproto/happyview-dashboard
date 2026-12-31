import { AdminApiError, type AdminApi } from "../../data/api";
import type { EditorProject, PathAliases, ProjectModule } from "../../data/types";
import { lastAliases, loadDeclarations } from "./editorDeclarations";

/**
 * What a TypeScript or JavaScript editor sees of the deployed project: the
 * modules scripts import (GET /admin/scripts/modules) and the import aliases
 * HappyView resolves them with (GET /admin/editor/declarations).
 */

/** HappyView's aliases when no tsconfig.json or jsconfig.json sets `paths`. */
export const DEFAULT_ALIASES: PathAliases = { baseUrl: null, paths: { "@/*": ["src/*"] } };

const NO_ALIASES: PathAliases = { baseUrl: null, paths: {} };

const IMPORTABLE = new Set(["typescript", "javascript"]);

/** One empty project, so an editor watching the result sees no change. */
const NONE: EditorProject = { modules: [], aliases: DEFAULT_ALIASES };

type Entry = { modules: ProjectModule[]; project: EditorProject; pending?: Promise<EditorProject> };

/** Per instance: the modules, and per language the project as an editor of it sees it. */
const cache = new WeakMap<AdminApi, Map<string, Entry>>();

const importable = (modules: ProjectModule[]) => modules.filter((m) => IMPORTABLE.has(m.language));

/** A release that doesn't say has HappyView's default; one that says none has none. */
const aliasesFrom = (served: PathAliases | null | undefined): PathAliases => (served === undefined ? DEFAULT_ALIASES : (served ?? NO_ALIASES));

function entryFor(api: AdminApi, language: string): Entry {
  let byLanguage = cache.get(api);
  if (!byLanguage) cache.set(api, (byLanguage = new Map()));
  let entry = byLanguage.get(language);
  if (!entry) byLanguage.set(language, (entry = { modules: [], project: NONE }));
  return entry;
}

/** Ask again, as every editor does when it opens. A 404 (a release without the route) means no modules; any other failure keeps the last ones. */
export function loadProject(api: AdminApi, language: string): Promise<EditorProject> {
  const entry = entryFor(api, language);
  entry.pending ??= Promise.all([
    api.listProjectModules().then(
      (modules) => (entry.modules = importable(modules)),
      (cause: unknown) => (cause instanceof AdminApiError && cause.status === 404 ? (entry.modules = []) : entry.modules),
    ),
    loadDeclarations(api, language),
  ])
    .then(([modules]) => {
      const next: EditorProject = { modules, aliases: aliasesFrom(lastAliases(api, language)) };
      return (entry.project = JSON.stringify(next) === JSON.stringify(entry.project) ? entry.project : next);
    })
    .finally(() => {
      entry.pending = undefined;
    });
  return entry.pending;
}

/** The project for a script editor's language: the last answer at once, then the fresh one. The returned function stops following. */
export function followProject(api: AdminApi, language: string, apply: (project: EditorProject) => void): () => void {
  if (!IMPORTABLE.has(language)) {
    apply(NONE);
    return () => {};
  }
  apply(cache.get(api)?.get(language)?.project ?? NONE);
  let live = true;
  void loadProject(api, language).then((project) => live && apply(project));
  return () => {
    live = false;
  };
}
