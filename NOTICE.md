# Third-party notices and data rights

The root MIT licence applies to original application code and documentation. It does not replace the licences of third-party material. Preserve the existing source, author and licence fields when redistributing data or assets.

## Public datasets and map services

- OpenStreetMap-derived records retain the Open Database Licence (ODbL) and the required OpenStreetMap contributor attribution. See the dataset manifests and https://www.openstreetmap.org/copyright.
- Government, council, heritage, food-hygiene, police, Environment Agency and ONS records retain their stated licences and Crown/database rights. Many use Open Government Licence v3.0; consult each source record rather than assuming one licence covers all data.
- Grant records include publisher, dataset, source and individual licence fields. CC BY and CC BY-SA material retains its original terms. Grant awards, contract values, budgets and actual spending are different measures.
- OpenActive and other event records retain their publisher's stated licence. Public access to a listing, RSS feed or social account does not grant a blanket licence to copy article bodies, images or programme descriptions.
- Source URLs and timestamps accompany factual news/event records. Publisher text and photos must not be added without a compatible reuse basis. Some registered feeds are reference or local-reader sources rather than public ingestion feeds.
- OpenFreeMap/OpenMapTiles and other map providers retain their service and data attribution. Keep the map's attribution control accessible.

Source manifests and review notes are in `data/map/sources/`; individual data files also contain provenance and licence metadata. External source licences take precedence for those records.

## Images

See [public/images/sources/ATTRIBUTION.md](public/images/sources/ATTRIBUTION.md), `data/map/source-images.json` and `data/map/news-location-images.json` for author, original URL, licence and capture dates. Event cover illustrations, CC0 venue photographs, CC BY photographs and CC BY-SA photographs retain their respective terms. Location photographs are historical context, not photographs of the news incident.

## Vendored software

- MapLibre GL JS: BSD licence in `public/vendor/maplibre/LICENSE.txt`.
- Vendored shadcn Tailwind styles: upstream licence in `vendor/shadcn-tailwind-4.13.0.LICENSE.md`.
- Vendored Sites Vite plugin: upstream MIT licence in `scripts/vite/sites-vite-plugin.LICENSE`.
- Installed npm dependencies retain their own licences. They are referenced by `package.json` / `package-lock.json` and are not included as a `node_modules` tree.

Project and third-party names or logos do not imply endorsement or a transfer of trademark rights.
