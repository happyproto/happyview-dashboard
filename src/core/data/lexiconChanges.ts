/** How a plugin's copy of a shared lexicon relates to the one here. */
export type LexiconMatch = "identical" | "equivalent" | "extends" | "extended_by";

type NamedKind = "constraint_changed" | "changed";
type PlainKind =
  | "added_definition"
  | "added_main_definition"
  | "removed_definition"
  | "added_property"
  | "added_required_property"
  | "removed_property"
  | "became_required"
  | "became_optional"
  | "nullable_changed"
  | "key_changed"
  | "ref_changed"
  | "added_union_ref"
  | "removed_union_ref"
  | "closed_changed"
  | "added_known_value"
  | "removed_known_value"
  | "enum_changed"
  | "const_changed"
  | "default_changed"
  | "added_error"
  | "removed_error"
  | "added_body"
  | "removed_body"
  | "encoding_changed";

/** One way a plugin's copy of a lexicon differs from the one here. */
export type LexiconChange = { path: string } & ({ kind: "type_changed"; from: string; to: string } | { kind: NamedKind; name?: string } | { kind: PlainKind });

const WORDS: Record<PlainKind | NamedKind, string> = {
  added_definition: "adds a definition",
  added_main_definition: "adds a main definition",
  removed_definition: "removes a definition",
  added_property: "adds an optional property",
  added_required_property: "adds a required property",
  removed_property: "removes a property",
  became_required: "makes it required",
  became_optional: "makes it optional",
  nullable_changed: "changes whether it can be null",
  key_changed: "changes the record key",
  ref_changed: "points it at another definition",
  added_union_ref: "adds a type to the union",
  removed_union_ref: "removes a type from the union",
  closed_changed: "opens or closes the union",
  added_known_value: "adds a known value",
  removed_known_value: "removes a known value",
  enum_changed: "changes its allowed values",
  const_changed: "changes its fixed value",
  default_changed: "changes its default",
  constraint_changed: "changes a constraint",
  added_error: "adds an error",
  removed_error: "removes an error",
  added_body: "adds a body",
  removed_body: "removes a body",
  encoding_changed: "changes the encoding",
  changed: "changes it",
};

const ADDITIONS: ReadonlySet<string> = new Set(["added_definition", "added_property", "added_union_ref", "added_known_value", "added_error"]);

/** Every change only adds to the lexicon, so the plugin's copy extends the one here. */
export const onlyAdds = (changes: readonly LexiconChange[]): boolean => changes.length > 0 && changes.every((c) => ADDITIONS.has(c.kind));

/** One change, in words, after the path it's at. */
export function changeText(change: LexiconChange): string {
  const what =
    change.kind === "type_changed"
      ? `changes its type from ${change.from} to ${change.to}`
      : (change.kind === "constraint_changed" || change.kind === "changed") && change.name
        ? `changes ${change.name}`
        : WORDS[change.kind];
  return change.path ? `${change.path}: ${what}` : what;
}

const MATCHES: ReadonlySet<string> = new Set<LexiconMatch>(["identical", "equivalent", "extends", "extended_by"]);

export const toMatch = (wire: unknown): LexiconMatch | null => (typeof wire === "string" && MATCHES.has(wire) ? (wire as LexiconMatch) : null);

/** The changes the instance lists, keeping only ones it can say in words. */
export const toChanges = (wire: unknown): LexiconChange[] =>
  Array.isArray(wire)
    ? wire.filter((c: unknown): c is LexiconChange => {
        if (!c || typeof c !== "object") return false;
        const { kind, path } = c as { kind?: unknown; path?: unknown };
        if (typeof kind !== "string" || typeof path !== "string") return false;
        if (kind === "type_changed") return typeof (c as { from?: unknown }).from === "string" && typeof (c as { to?: unknown }).to === "string";
        return kind in WORDS;
      })
    : [];
