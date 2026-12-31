import { describe, expect, it } from "bun:test";
import { AdminApiError, type AdminApi } from "../../data/api";
import type { EditorProject, ProjectModule } from "../../data/types";
import { DEFAULT_ALIASES, followProject, loadProject } from "./editorProject";

const fakeApi = (answer: (call: number) => Promise<ProjectModule[]>) => {
  let calls = 0;
  const api = { listProjectModules: () => answer(++calls) } as unknown as AdminApi;
  return { api, calls: () => calls };
};

const module = (path: string, language = "typescript"): ProjectModule => ({ path, language, source: "" });

describe("editor project", () => {
  it("keeps the TypeScript and JavaScript modules, under the default aliases", async () => {
    const { api } = fakeApi(async () => [module("src/lib/a.ts"), module("src/lib/b.js", "javascript"), module("src/lib/c.lua", "lua")]);
    expect(await loadProject(api)).toEqual({
      modules: [module("src/lib/a.ts"), module("src/lib/b.js", "javascript")],
      aliases: { baseUrl: null, paths: { "@/*": ["src/*"] } },
    });
  });

  it("shares one request between editors opening together, and keeps an unchanged answer", async () => {
    const { api, calls } = fakeApi(async () => [module("src/lib/a.ts")]);
    const [first] = await Promise.all([loadProject(api), loadProject(api)]);
    expect(calls()).toBe(1);
    expect(await loadProject(api)).toBe(first);
  });

  it("has none on a 404, and keeps the last answer on another failure", async () => {
    let fail: AdminApiError | null = null;
    const { api } = fakeApi(async () => {
      if (fail) throw fail;
      return [module("src/lib/a.ts")];
    });
    await loadProject(api);
    fail = new AdminApiError("network", "The instance didn't answer.");
    expect((await loadProject(api)).modules).toEqual([module("src/lib/a.ts")]);
    fail = new AdminApiError("not-found", "No route.", { status: 404 });
    expect(await loadProject(api)).toEqual({ modules: [], aliases: DEFAULT_ALIASES });
  });

  it("gives a Lua editor nothing, without asking", () => {
    const { api, calls } = fakeApi(async () => [module("src/lib/a.ts")]);
    const seen: EditorProject[] = [];
    followProject(api, "lua", (p) => seen.push(p));
    expect(seen).toEqual([{ modules: [], aliases: DEFAULT_ALIASES }]);
    expect(calls()).toBe(0);
  });
});
