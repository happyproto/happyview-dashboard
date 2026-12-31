import { describe, expect, test } from "bun:test";
import { startingLanguage } from "./starters";

describe("a new script's language", () => {
  test("TypeScript when it is installed", () => {
    expect(startingLanguage(["javascript", "lua", "typescript"])).toBe("typescript");
  });

  test("Lua when TypeScript isn't", () => {
    expect(startingLanguage(["javascript", "lua"])).toBe("lua");
  });

  test("the first installed otherwise", () => {
    expect(startingLanguage(["javascript", "python"])).toBe("javascript");
  });

  test("TypeScript when nothing is installed", () => {
    expect(startingLanguage([])).toBe("typescript");
  });
});
