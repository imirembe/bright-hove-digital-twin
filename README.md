# Bright&Hove Digital Twin

An open-source map for exploring Brighton & Hove: local events and activities, place-based news, public transport, cycling, council projects and public spending.

This is an independent community project. It combines checked public data with selected live feeds; it is not an official council service or a real-time simulation of the whole city.

## What you can explore

- Dated events, activities and meetups, with source links, booking information and licensed images where available.
- Local news pinned to a verified place, with publication times and clear location-photo labels.
- Observed bus positions, scheduled route lines where available, rail station boards, travel notices and streetworks.
- Cycle lanes, parks, coastal observations, swimming information and coworking venues.
- Selected council projects, including approved projects awaiting construction, with sourced costs and milestones.
- Council spending and a separate grants, funding and procurement research view.
- Mobile map cards with compact previews, swipe navigation and saved items; the For you button can show nearby results after a location request.

Map markers can carry popularity badges based on recorded interest or explicit source evidence. These signals have separate labels; a frequently reported story is not presented as a visitor count.

## Public snapshot preview

[Open the snapshot preview](https://imirembe.github.io/bright-hove-digital-twin/).

GitHub Pages can serve the interactive map, cards, checked datasets and licensed images. The preview is explicitly labelled **Snapshot preview**: records keep their original dates, transport positions are saved observations, and live feeds and shared popularity counts are unavailable. Bookmarks remain on the visitor's device. Map tiles and original-source links still need internet access.

The `Publish snapshot preview` workflow builds and publishes this edition on pushes to `main`. Enable it once in **Settings → Pages → Build and deployment → Source → GitHub Actions**. If a deployment ran before Pages was enabled, rerun that workflow from the Actions tab.

To build the same artifact locally, run `npm run build:preview`. The deployable directory is `outputs/github-pages/`. Generated files stay out of Git; GitHub Actions uploads only that directory.

## Run locally

Use **Node.js 22.13 or later** and npm. Node 22 is used by CI.

```sh
git clone https://github.com/imirembe/bright-hove-digital-twin.git
cd bright-hove-digital-twin
npm run install:ci
npm run db:setup
npm run dev
```

Open **http://localhost:5173** and leave the terminal running. The database command creates the local popularity tables. Basic map browsing uses the committed snapshots and keyless public map tiles; no paid API key or hosting account is required. Internet access is needed for map tiles and live sources.

On macOS, after installing dependencies, **Start Live Map.command** creates the local database and starts the preview.

```sh
npm test
npm run typecheck
npm run build
npm run start
```

The last command serves the production build locally. Cloudflare Worker routes provide feed fetching, caching and the D1 interest store. Hosting-specific settings, credentials and local visitor data are excluded from Git. Publishing to a host requires your own hosting and database configuration.

For a standalone snapshot, run `node scripts/make-preview.mjs` and open `outputs/brighton-funding-dashboard.html`. The file embeds the app and saved datasets; map tiles still need the internet. Server-backed refresh and shared popularity recording are unavailable in that edition.

## Data freshness and coverage

Committed data is a **dated snapshot**. Read each record's source, observation/publication date and checked time. A successful page request does not make an old observation current.

While the live map is visible, bus and rail clients normally check every minute, travel notices every five minutes, and several environment/road feeds every fifteen minutes. Server caches vary by provider, commonly 30–60 minutes for discovery feeds. Publisher expiry and source-specific restrictions still apply. Curated records and financial snapshots need a reviewed data update. There is no unattended refresh scheduler in this repository.

Coverage is selective. Some bus services lack a matched route shape; news without a sufficiently precise location is not assigned a made-up pin; many publishers do not offer reusable event feeds or images. Historical photographs show the place, not the reported incident. Scheduled times, reported observations, estimates, budgets, grant awards and actual expenditure remain distinct.

## Project structure

| Path | Purpose |
| --- | --- |
| `app/`, `components/`, `hooks/` | React views, map controls and server routes |
| `lib/` | Feed adapters, filtering, geography and data rules |
| `data/` | Checked snapshots, source registers and audits |
| `public/map-data/` | Map layers loaded on demand |
| `public/images/sources/` | Licensed images and attribution |
| `public/vendor/`, `vendor/` | Vendored assets and their licences |
| `worker/`, `drizzle/` | Cloudflare entry point and D1 migrations |
| `scripts/`, `tests/` | Local tooling, data assembly and regression checks |

The UI uses React and Vinext/Vite, MapLibre GL JS, OpenFreeMap and Cloudflare Workers. A clean clone runs in the portable profile. Optional managed-host tooling is retained for development but does not require a private hosting file to build.

Normal operation uses the included snapshots. Some assembly scripts expect separately downloaded raw research under `../research`; those downloads are not bundled. Audit paths beginning `unbundled-research/` refer to local evidence captures that are not included. Follow the source URLs and licences in `data/map/sources/` when researching an update. Do not treat an unavailable raw file as permission to invent a replacement record.

## Contributing

Issues, fixes, accessible interface improvements and accurately sourced local records are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Include a reproducible example for bugs and original source evidence for data changes. Keep personal information, API keys, runtime databases and private research out of commits.

## Licence and credits

Original application code and documentation are available under the [MIT licence](LICENSE). This does **not** relicense third-party datasets, photographs, map services, logos or vendored software. Their original licences and attribution requirements continue to apply; see [NOTICE.md](NOTICE.md), the source manifests and [image credits](public/images/sources/ATTRIBUTION.md).
