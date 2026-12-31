import type { PathAliases } from "../../data/types";

/** The compiler options that resolve `aliases`, whose targets are relative to the project root, from a project at `root`. */
export type AliasOptions = { paths: Record<string, string[]>; baseUrl?: string; pathsBasePath?: string };

const segments = (path: string) => path.split("/").filter((s) => s !== "" && s !== ".");

/** `target` relative to `from`, both root-relative, as TypeScript takes a path target: starting with "./" or "../". */
export function relativeTo(from: string, target: string): string {
  const base = segments(from);
  const to = segments(target);
  let shared = 0;
  while (shared < base.length && shared < to.length && base[shared] === to[shared]) shared++;
  const up = base.slice(shared).map(() => "..");
  return [up.length ? up.join("/") : ".", ...to.slice(shared)].join("/");
}

/**
 * TypeScript reads path targets against `baseUrl` when there is one, so root-relative targets are
 * rewritten against it; without one they are read against the root, through `pathsBasePath`.
 */
export function aliasOptions(aliases: PathAliases, root: string): AliasOptions {
  const base = aliases.baseUrl ?? ".";
  const paths = Object.fromEntries(Object.entries(aliases.paths).map(([pattern, targets]) => [pattern, targets.map((t) => relativeTo(base, t))]));
  return aliases.baseUrl === null ? { paths, pathsBasePath: root } : { paths, baseUrl: new URL(segments(base).map((s) => `${s}/`).join(""), root).href };
}
