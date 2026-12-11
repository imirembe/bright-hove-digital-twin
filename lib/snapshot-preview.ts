import type {MapSnapshot} from "./map";

export function isSnapshotPreview(): boolean {
  return typeof window !== "undefined" &&
    (window.location.protocol === "file:" || document.documentElement.dataset.preview === "snapshot");
}

// The static edition serves checked data locally and never pretends to run an API.
export function createSnapshotFetch(original: typeof fetch, grants: unknown, map: MapSnapshot, baseUrl: string): typeof fetch {
  const base = new URL(baseUrl);
  const basePath = base.pathname.endsWith("/") ? base.pathname : base.pathname.slice(0, base.pathname.lastIndexOf("/") + 1);
  return async (input, init) => {
    const value = typeof input === "string" || input instanceof URL ? String(input) : input.url;
    const url = new URL(value, base);
    if (url.origin !== base.origin) return original(input, init);
    const path = basePath !== "/" && url.pathname.startsWith(basePath)
      ? "/" + url.pathname.slice(basePath.length) : url.pathname;
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
      status, headers: {"Content-Type": "application/json"},
    });
    if (path.startsWith("/map-data/") && path.endsWith(".geojson")) {
      const id = decodeURIComponent(path.split("/").pop()!.replace(/\.geojson$/, ""));
      if (!map.layers.some(layer => layer.id === id)) return json({error: "Unknown saved map layer"}, 404);
      return json({type: "FeatureCollection", features: map.features.features.filter(feature => feature.properties.layerId === id)});
    }
    if (path.startsWith("/api/")) {
      const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
      if (path === "/api/grants" && method === "GET") return json(grants);
      return json({error: "Snapshot preview: live feeds and shared counts require the server-backed site."}, 503);
    }
    return original(input, init);
  };
}
