import { describe, expect, it } from "bun:test";
import { AdminApiError, type AdminApi } from "../../data/api";
import type { EditorProject, PathAliases, ProjectModule } from "../../data/types";
import { DEFAULT_ALIASES, followProject, loadProject } from "./editorProject";

const fakeApi = (modules: (call: number) => Promise<ProjectModule[]>, aliases: PathAliases | null | undefined = undefined) => {
  let calls = 0;
  const api = {
    listProjectModules: () => modules(++calls),
    getEditorDeclarations: async () => ({ files: [], aliases }),
  } as unknown as AdminApi;
  return { api, calls: () => calls };
};

const module = (path: string, language = "typescript"): ProjectModule => ({ path, language, source: "" });

describe("editor project", () => {
  it("keeps the TypeScript and JavaScript modules", async () => {
    const { api } = fakeApi(async () => [module("src/lib/a.ts"), module("src/lib/b.js", "javascript"), module("src/lib/c.lua", "lua")]);
    expect((await loadProject(api, "typescript")).modules).toEqual([module("src/lib/a.ts"), module("src/lib/b.js", "javascript")]);
  });

  it("uses the aliases the instance serves", async () => {
    const served = { baseUrl: ".", paths: { "~/*": ["src/*"] } };
    expect((await loadProject(fakeApi(async () => [], served).api, "typescript")).aliases).toEqual(served);
  });

  it("has no aliases when the instance says none, and the default from a release that doesn't say", async () => {
    expect((await loadProject(fakeApi(async () => [], null).api, "typescript")).aliases).toEqual({ baseUrl: null, paths: {} });
    expect((await loadProject(fakeApi(async () => []).api, "typescript")).aliases).toEqual(DEFAULT_ALIASES);
  });

  it("shares one request between editors opening together, and keeps an unchanged answer", async () => {
    const { api, calls } = fakeApi(async () => [module("src/lib/a.ts")]);
    const [first] = await Promise.all([loadProject(api, "typescript"), loadProject(api, "typescript")]);
    expect(calls()).toBe(1);
    expect(await loadProject(api, "typescript")).toBe(first);
  });

  it("has no modules on a 404, and keeps the last ones on another failure", async () => {
    let fail: AdminApiError | null = null;
    const { api } = fakeApi(async () => {
      if (fail) throw fail;
      return [module("src/lib/a.ts")];
    });
    await loadProject(api, "typescript");
    fail = new AdminApiError("network", "The instance didn't answer.");
    expect((await loadProject(api, "typescript")).modules).toEqual([module("src/lib/a.ts")]);
    fail = new AdminApiError("not-found", "No route.", { status: 404 });
    expect((await loadProject(api, "typescript")).modules).toEqual([]);
  });

  it("gives a Lua editor nothing, without asking", () => {
    const { api, calls } = fakeApi(async () => [module("src/lib/a.ts")]);
    const seen: EditorProject[] = [];
    followProject(api, "lua", (p) => seen.push(p));
    expect(seen).toEqual([{ modules: [], aliases: DEFAULT_ALIASES }]);
    expect(calls()).toBe(0);
  });
});
