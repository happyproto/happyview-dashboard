/**
 * TypeScript and JavaScript language features: completion, hover, signature
 * help and type checking, from Monaco's TypeScript worker. Loaded only when a
 * TypeScript or JavaScript editor opens (monacoHost imports it lazily), so
 * neither the page nor a Lua or JSON editor pays for it.
 *
 * The interpreter's `.d.ts` files go in as extra libraries under
 * file:///happyview-types/, so `import type { QueryCtx } from "happyview:ctx"`
 * resolves. The project's modules go in under file:///project/, where its
 * import aliases point.
 */
import type { IDisposable } from "monaco-editor/editor/editor.api";
import { javascriptDefaults, ModuleResolutionKind, typescriptDefaults } from "monaco-editor/languages/features/typescript/register";
import TsWorker from "monaco-editor/language/typescript/ts.worker?worker";
import type { DeclarationFile, EditorProject } from "../../data/types";
import { workers } from "./monacoSetup";

workers.typescript = () => new TsWorker();
workers.javascript = () => new TsWorker();

/** An extra library and the editors holding it: two editors on a page share one, and the last to go removes it. */
const held = new Map<string, { contents: string; count: number; lib: IDisposable }>();

/** Add the `.d.ts` files for a language; dispose the answer to take them away again. */
export function addDeclarations(language: "typescript" | "javascript", files: DeclarationFile[]): IDisposable {
  const defaults = language === "typescript" ? typescriptDefaults : javascriptDefaults;
  const keys: string[] = [];
  for (const file of files) {
    if (!file.path.endsWith(".d.ts")) continue;
    const path = `file:///happyview-types/${file.path}`;
    const key = `${language} ${path}`;
    const entry = held.get(key);
    if (entry && entry.contents === file.contents) {
      entry.count++;
    } else {
      // A newer rendering replaces the older for every editor holding it.
      entry?.lib.dispose();
      held.set(key, { contents: file.contents, count: (entry?.count ?? 0) + 1, lib: defaults.addExtraLib(file.contents, path) });
    }
    keys.push(key);
  }
  return {
    dispose() {
      for (const key of keys.splice(0)) {
        const entry = held.get(key);
        if (!entry) continue;
        if (--entry.count > 0) continue;
        entry.lib.dispose();
        held.delete(key);
      }
    },
  };
}

/** Where the project's files sit for the worker: the project root. */
const PROJECT_ROOT = "file:///project/";

/** The project's modules, shared by every editor on the page. */
let projectLibs: IDisposable[] = [];
let projectKey = "";

/**
 * Give both languages the project's modules and its aliases. Like HappyView, the resolution
 * finds no directory index file, so `@/lib` does not resolve to src/lib/index.ts.
 */
export function setProject(project: EditorProject): void {
  const key = JSON.stringify(project);
  if (key === projectKey) return;
  projectKey = key;
  for (const lib of projectLibs.splice(0)) lib.dispose();
  const { baseUrl, paths: rootRelative } = project.aliases;
  // Without a baseUrl, TypeScript takes only targets that start with "./" or "../".
  const paths =
    baseUrl === null
      ? Object.fromEntries(Object.entries(rootRelative).map(([pattern, targets]) => [pattern, targets.map((t) => (t.startsWith("./") || t.startsWith("../") ? t : `./${t}`))]))
      : rootRelative;
  for (const defaults of [typescriptDefaults, javascriptDefaults]) {
    const { baseUrl: _baseUrl, pathsBasePath: _pathsBasePath, ...rest } = defaults.getCompilerOptions();
    defaults.setCompilerOptions({
      ...rest,
      allowJs: true,
      moduleResolution: ModuleResolutionKind.Classic,
      paths,
      ...(baseUrl === null ? { pathsBasePath: PROJECT_ROOT } : { baseUrl: new URL(baseUrl, PROJECT_ROOT).href }),
    });
    for (const module of project.modules) projectLibs.push(defaults.addExtraLib(module.source, `${PROJECT_ROOT}${module.path}`));
  }
}
