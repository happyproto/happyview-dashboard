import { AdminApiError, type AdminApi } from "../../data/api";
import type { EditorProject, ProjectModule } from "../../data/types";

/**
 * What a TypeScript or JavaScript editor sees of the deployed project: the
 * modules scripts import (GET /admin/scripts/modules) and the import aliases
 * HappyView resolves them with.
 */

/** HappyView's aliases when the project has no tsconfig.json or jsconfig.json. */
export const DEFAULT_ALIASES: EditorProject["aliases"] = { baseUrl: null, paths: { "@/*": ["src/*"] } };

const IMPORTABLE = new Set(["typescript", "javascript"]);

/** One empty project, so an editor watching the result sees no change. */
const NONE: EditorProject = { modules: [], aliases: DEFAULT_ALIASES };

type Entry = { project: EditorProject; pending?: Promise<EditorProject> };

const cache = new WeakMap<AdminApi, Entry>();

const importable = (modules: ProjectModule[]) => modules.filter((m) => IMPORTABLE.has(m.language));

/** Ask again, as every editor does when it opens. A 404 (a release without the route) means none; any other failure keeps the last answer, or none. */
export function loadProject(api: AdminApi): Promise<EditorProject> {
  let entry = cache.get(api);
  if (!entry) cache.set(api, (entry = { project: NONE }));
  const held = entry;
  held.pending ??= api
    .listProjectModules()
    .then(
      (modules) => {
        const next: EditorProject = { modules: importable(modules), aliases: DEFAULT_ALIASES };
        return (held.project = JSON.stringify(next) === JSON.stringify(held.project) ? held.project : next);
      },
      (cause: unknown) => (cause instanceof AdminApiError && cause.status === 404 ? (held.project = NONE) : held.project),
    )
    .finally(() => {
      held.pending = undefined;
    });
  return held.pending;
}

/** The project for a script editor's language: the last answer at once, then the fresh one. The returned function stops following. */
export function followProject(api: AdminApi, language: string, apply: (project: EditorProject) => void): () => void {
  if (!IMPORTABLE.has(language)) {
    apply(NONE);
    return () => {};
  }
  apply(cache.get(api)?.project ?? NONE);
  let live = true;
  void loadProject(api).then((project) => live && apply(project));
  return () => {
    live = false;
  };
}
