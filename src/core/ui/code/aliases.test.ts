import { describe, expect, test } from "bun:test";
import { aliasOptions, relativeTo } from "./aliases";

const ROOT = "file:///project/";

describe("alias compiler options", () => {
  test("without a baseUrl, targets are read from the root", () => {
    expect(aliasOptions({ baseUrl: null, paths: { "@/*": ["src/*"] } }, ROOT)).toEqual({ paths: { "@/*": ["./src/*"] }, pathsBasePath: ROOT });
  });

  test("a root baseUrl keeps the targets as they are", () => {
    expect(aliasOptions({ baseUrl: ".", paths: { "@/*": ["src/*"] } }, ROOT)).toEqual({ paths: { "@/*": ["./src/*"] }, baseUrl: ROOT });
  });

  test("a baseUrl of src reads root-relative targets against it, not as src/src", () => {
    expect(aliasOptions({ baseUrl: "src", paths: { "@/*": ["src/*"], "#lib/*": ["src/lib/*", "src/vendor/*"] } }, ROOT)).toEqual({
      paths: { "@/*": ["./*"], "#lib/*": ["./lib/*", "./vendor/*"] },
      baseUrl: `${ROOT}src/`,
    });
  });

  test("a target beside the baseUrl climbs out of it", () => {
    expect(relativeTo("src/jobs", "src/lib/*")).toBe("../lib/*");
    expect(relativeTo("./", "src/*")).toBe("./src/*");
  });
});
