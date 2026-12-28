import { expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CORE_SHAPES } from "../../core/shapes";
import { BASE_SHAPES } from "../shapes";

const dynamic = (name: string) => /^\[[^.]/.test(name);

function hasPage(root: string, shape: string): boolean {
  const walk = (dir: string, rest: string[]): boolean => {
    if (rest.length === 0) return existsSync(join(dir, "index.astro"));
    const [part, ...more] = rest;
    return readdirSync(dir)
      .filter((name) => (part === "_" ? dynamic(name) : name.replace(/\.astro$/, "") === part))
      .some((name) => (name.endsWith(".astro") ? more.length === 0 : walk(join(dir, name), more)));
  };
  return walk(root, shape.split("/").filter(Boolean));
}

test("every shape has its own page, so the catch-all page only redirects or says not found", () => {
  const pages = join(import.meta.dir, "../pages");
  expect([...CORE_SHAPES, ...BASE_SHAPES].filter((shape) => !hasPage(pages, shape))).toEqual([]);
});
