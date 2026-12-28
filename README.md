# HappyView dashboard

HappyView's admin dashboard, built with Astro on [`@happyview/design-system`](https://www.npmjs.com/package/@happyview/design-system). It's published as [`@happyview/dashboard`](https://www.npmjs.com/package/@happyview/dashboard), which carries:

- `src/core`: the screens, their data layer, and the shell pieces any dashboard for a HappyView instance builds on, as source.
- `src/base`: HappyView's own dashboard around core, with its pages, sign-in, first-run setup, About, Telemetry, and the linked-repo invite pages, as source.
- `dist/embedded`: the static build HappyView serves under `/dashboard`.
- `dist/standalone`: the same dashboard, built to be hosted on its own.

## Develop

```sh
bun install
bun run dev
```

Open <http://127.0.0.1:5173/dashboard/lexicons?fixture=normal> to see the screens on fixtures, with no instance. Add `&fresh` for an instance nobody has set up.

To try a change in a HappyView you're running, build it and point the instance at the build:

```sh
bun run build
STATIC_DIR=/path/to/happyview-dashboard/dist/embedded cargo run
```

## Build

`bun run build` writes `dist/embedded`. Its paths carry a sentinel, `/__HAPPYVIEW_BP__`, which HappyView replaces with its `BASE_PATH` as it serves each file. `bun run build:standalone` writes `dist/standalone`, at the host's root. Each build has a `version.json` naming the package version it was built from.

## Hosting it somewhere else

A HappyView built without the `embedded-dashboard` feature and without `STATIC_DIR` serves no dashboard. To run the dashboard on its own host instead:

1. Serve `dist/standalone` from the package, or build it yourself with `bun run build:standalone`. Each page shape is a `_` shell, and `_redirects` lists which paths go to which shell.
2. Register a public API client on the instance, with the dashboard's origin as its allowed origin, and serve its client metadata document from the dashboard's host. Its redirect URI is `<origin>/callback`, and it asks for `atproto include:dev.happyview.adminFull`.
3. Write `/dashboard.json` next to it: `{ "instanceUrl": "…", "clientKey": "…", "clientId": "<origin>/client-metadata.json" }`.
4. Set `DASHBOARD_URL` on the instance to the dashboard's address, so invite links point there.

## Building your own dashboard on it

Import core and base from the package:

```ts
import { hosted } from "@happyview/dashboard/core/shell/instance";
import { setHost } from "@happyview/dashboard/core/dom/host";
```

Core's screens take everything host-specific from a few extension points:

| Extension point | Module | What the host supplies |
| --- | --- | --- |
| `CoreInstance`, `hosted` | `core/shell/instance` | The instance: its `AdminApi`, where the screens are mounted, the viewer's DID |
| `CoreExtensions` | `core/shell/instance` | Its own parts inside core's screens |
| `CoreHost`, `CorePolicy` | `core/dom/host` | Navigation, links, and rules held tighter than the instance's own |
| `NavSlots` | `core/shell/nav` | Its own sidebar items, hidden items, and badges |
| `AuthProvider` | `base/auth/session` | Its OAuth client and what a session may see |

`createFixtureAdapter` in `core/data/fixtures` is an `AdminApi` over fixtures, for previews and tests. A change to any extension point is a major release.

Leave the package out of Vite's dependency prebundling, or its stores split into two copies, one for your code and one for its own `.astro` scripts. Prebundle the OAuth client instead:

```ts
vite: {
  optimizeDeps: { exclude: ["@happyview/dashboard"], include: ["@happyview/oauth-client-browser"] },
},
```

To develop against an unreleased change, link the package (`bun link` here, then `bun link @happyview/dashboard` in your dashboard). The package exports source, so there's nothing to build first. If Vite ends up with two copies of `astro` or the design system, add them to `resolve.dedupe`.

## Checks

```sh
bun run typecheck
bun run lint
bun test
```

The Playwright suite runs against a HappyView image in `e2e/stack/compose.yml`, serving this checkout's build:

```sh
bun run build
bash scripts/fetch-lua-plugin.sh
HAPPYVIEW_IMAGE=ghcr.io/gamesgamesgamesgamesgames/happyview:<tag> docker compose -f e2e/stack/compose.yml up -d --wait
bun run e2e
```

## Releases

Every merge to `main` releases. semantic-release picks the version from the conventional commits since the last tag and publishes to npm with provenance.

## License

MIT
