import { beforeAll, describe, expect, test } from "bun:test";
import type { CopyRequest } from "@happyview/design-system/behaviors";
import { copyButton } from "./copy";
import { h } from "./h";
import { withDom } from "../testing/dom";

withDom();

beforeAll(() => Reflect.deleteProperty(globalThis, Symbol.for("happyui:pages")));

describe("copyButton", () => {
  test("copies from a template whose script never runs", () => {
    const template = h("template") as HTMLTemplateElement;
    template.content.append(h("button", { type: "button", "data-hv-copy": "" }));
    document.body.replaceChildren(template, copyButton(template, "did:plc:abc", "Copy DID"));
    const asked: string[] = [];
    document.addEventListener("hv-copy", (event: CustomEvent<CopyRequest>) => asked.push(String(event.detail.value)));
    document.querySelector<HTMLButtonElement>("[aria-label='Copy DID']")!.click();
    expect(asked).toEqual(["did:plc:abc"]);
  });
});
