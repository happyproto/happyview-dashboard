import { describe, expect, test } from "bun:test";
import { AdminApiError, type AdminApi } from "../../data/api";
import { INCOMPATIBLE, type CataloguePlugin, type PluginRelease } from "../../data/plugins";
import { withDom } from "../../testing/dom";
import { installPreview } from "./installPreview";

withDom();

const release = (version: string): PluginRelease => ({ version, publishedAt: null, notes: null, state: "active", reason: null, installable: true, incompatible: null, suspect: false, availability: "available" });

const spaces = {
  id: "happyview-spaces",
  publisherDid: "did:plc:pub",
  name: "Spaces",
  description: null,
  type: "library",
  latestVersion: null,
  channels: { beta: { version: "1.0.0-beta.5", state: "active", installable: true } },
  lifecycleState: "active",
  official: true,
  releases: [release("1.0.0-beta.5"), release("1.0.0-beta.3")],
  sections: {},
} as unknown as CataloguePlugin;

describe("previewing a version this HappyView can't run", () => {
  test("says so and still offers the older versions", async () => {
    const refusal = new AdminApiError("invalid", "This version needs a newer HappyView: this instance runs 3.0.0-beta.49. Upgrade HappyView, or install an older version.", {
      title: "Needs a newer HappyView",
      code: INCOMPATIBLE,
    });
    const api = { previewPlugin: () => Promise.reject(refusal) } as unknown as AdminApi;
    const slot = document.createElement("div");
    const confirm = document.createElement("dialog");
    confirm.innerHTML = `<h2 class="hv-dialog-title"></h2><div class="hv-dialog-body"><p data-slot="body"></p><p data-slot="error"></p></div><button data-confirm><span class="hv-button-body"><span></span></span></button>`;
    installPreview(slot, { api, basePath: "", project: spaces, copy: document.createElement("template"), confirm, mayDeclare: true }, new AbortController().signal);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(slot.textContent).toContain("Needs a newer HappyView");
    expect(slot.textContent).toContain("this instance runs 3.0.0-beta.49");
    expect(slot.textContent).toContain("Installing the beta version, 1.0.0-beta.5.");
    expect([...slot.querySelectorAll("button")].map((b) => b.textContent)).toContain("Older versions");
  });
});
