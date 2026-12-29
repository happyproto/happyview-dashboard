import { describe, expect, test } from "bun:test";
import { changeText, onlyAdds, toChanges, toMatch } from "./lexiconChanges";

describe("a lexicon copy's changes", () => {
  test("only additions extend the lexicon", () => {
    expect(onlyAdds([{ path: "p", kind: "added_property" }])).toBe(true);
    expect(onlyAdds([{ path: "p", kind: "added_property" }, { path: "q", kind: "key_changed" }])).toBe(false);
    expect(onlyAdds([{ path: "defs.main", kind: "added_main_definition" }])).toBe(false);
    expect(onlyAdds([])).toBe(false);
  });

  test("each is said after its path", () => {
    expect(changeText({ path: "defs.main", kind: "key_changed" })).toBe("defs.main: changes the record key");
    expect(changeText({ path: "p", kind: "type_changed", from: "string", to: "integer" })).toBe("p: changes its type from string to integer");
    expect(changeText({ path: "p", kind: "constraint_changed", name: "maxLength" })).toBe("p: changes maxLength");
    expect(changeText({ path: "", kind: "changed" })).toBe("changes it");
  });

  test("the wire keeps only the changes and matches it knows", () => {
    expect(toChanges([{ path: "p", kind: "added_error" }, { path: "p", kind: "grew_wings" }, { kind: "key_changed" }, { path: "p", kind: "type_changed" }, "x"])).toEqual([{ path: "p", kind: "added_error" }]);
    expect(toChanges(undefined)).toEqual([]);
    expect(toMatch("extends")).toBe("extends");
    expect(toMatch("same")).toBeNull();
  });
});
