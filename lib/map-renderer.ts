// The pinned browser bundle has no public `supported()` function. Creating a
// Map performs its own graphics initialization and reports any failure.
export type MapRenderer = {
  Map:new(options:Record<string,unknown>)=>any;
  AttributionControl:new(options:Record<string,unknown>)=>any;
  ScaleControl:new(options:Record<string,unknown>)=>any;
  Popup:new(options:Record<string,unknown>)=>any;
};

export function requireMapRenderer(value:unknown):MapRenderer {
  const renderer=value as Partial<MapRenderer>|null|undefined;
  if(!renderer||typeof renderer.Map!=="function"||typeof renderer.AttributionControl!=="function"||typeof renderer.ScaleControl!=="function"){
    throw new Error("The map renderer could not load. Reload the page to try again.");
  }
  return renderer as MapRenderer;
}
