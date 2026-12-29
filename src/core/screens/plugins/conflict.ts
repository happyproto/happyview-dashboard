import { icon } from "@happyview/design-system/behaviors";
import { changeText, onlyAdds } from "../../data/lexiconChanges";
import type { HeldLexicon } from "../../data/plugins";
import { h, type Child } from "../../dom/h";

export type ConflictLinks = { lexicon: (id: string) => string; plugin: (id: string) => string };

const DELETE_IT = "This instance has a different version. Delete it (its records stay), then install this plugin.";

const wayForward = ({ heldBy, changes }: HeldLexicon, links: ConflictLinks): Child => {
  switch (heldBy?.kind) {
    case "network":
      return onlyAdds(changes) ? "This plugin uses changes the lexicon's publisher hasn't published yet. Ask the plugin's author, or wait for the publisher to update it." : DELETE_IT;
    case "manual":
      return DELETE_IT;
    case "plugin":
      return heldBy.id
        ? ["The plugin ", h("a", { class: "hv-mono", href: links.plugin(heldBy.id) }, heldBy.id), " installed a different version. Uninstall it and remove its lexicons, then install this one."]
        : "Another plugin installed a different version. Uninstall it and remove its lexicons, then install this one.";
    case "project":
      return ["The deployed project declares a different version. Remove it from ", h("code", null, "happyview.toml"), ", then install this plugin."];
    default:
      return "Another source on this instance has a different version. Remove it, then install this plugin.";
  }
};

/**
 * A `LexiconConflict` refusal: each lexicon another source holds a different
 * copy of, and how to clear it. Installing again can't succeed until one of
 * those changes, so it offers no retry.
 */
export function lexiconConflict(conflicts: readonly HeldLexicon[], message: string, links: ConflictLinks): HTMLDivElement {
  return h(
    "div",
    { class: "hv-state hv-state--error", role: "alert" },
    icon("alert"),
    h("h2", { class: "hv-state-title" }, conflicts.length > 1 ? "Lexicons on this instance conflict with this plugin" : "A lexicon on this instance conflicts with this plugin"),
    h(
      "div",
      { class: "hv-state-body" },
      conflicts.length === 0
        ? h("p", null, message)
        : h(
            "ul",
            { class: "hv-plugin-list", role: "list" },
            conflicts.map((c) =>
              h(
                "li",
                null,
                h("a", { class: "hv-mono", href: links.lexicon(c.id) }, c.id),
                h("span", { class: "hv-plugin-under" }, wayForward(c, links)),
                c.changes.length > 0 && h("ul", { class: "hv-plugin-list hv-sub", role: "list", "aria-label": "How its copy differs" }, c.changes.map((change) => h("li", null, changeText(change)))),
              ),
            ),
          ),
    ),
  );
}
