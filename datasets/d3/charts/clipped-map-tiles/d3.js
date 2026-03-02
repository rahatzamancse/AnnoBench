// Clipped map tiles (static)
// Assumes the hosting HTML already loads:
//   - d3 (v7+ recommended)
//   - topojson-client (as global `topojson`)
//   - d3-tile (adds `d3.tile`)
// Example script tags (in HTML):
//   <script src="https://cdn.jsdelivr.net/npm/d3@7"></script>
//   <script src="https://cdn.jsdelivr.net/npm/topojson-client@3"></script>
//   <script src="https://cdn.jsdelivr.net/npm/d3-tile@1"></script>

(async function () {
  const width = 928;

  // Mapbox Natural Earth II tiles (same style + token as Observable example).
  const tileUrl = (x, y, z) =>
    `https://${"abc"[Math.abs(x + y) % 3]}.tiles.mapbox.com/v4/mapbox.natural-earth-2/${z}/${x}/${y}${
      window.devicePixelRatio > 1 ? "@2x" : ""
    }.png?access_token=pk.eyJ1IjoibWJvc3RvY2siLCJhIjoiY2s5ZWRlbTM4MDE0eDNocWJ2aXR2amNmeiJ9.LEyjnNDr_BrxRmI4UDyJAQ`;

  // Load land TopoJSON (public CDN). We'll pick the contiguous-US polygon if MultiPolygon.
  const landTopo = await d3.json("us.json");
  const landFeature = topojson.feature(landTopo, landTopo.objects.land);

  // Choose a single Polygon to match the Observable example.
  // If MultiPolygon, pick the largest polygon whose centroid is within the "lower 48" bbox.
  function toPolygonLower48(geo) {
    if (geo.type === "Feature") geo = geo.geometry;

    if (geo.type === "Polygon") return { type: "Polygon", coordinates: geo.coordinates };

    if (geo.type === "MultiPolygon") {
      const candidates = geo.coordinates.map((coords) => ({ type: "Polygon", coordinates: coords }));
      const lower48 = (c) => c[0] >= -125 && c[0] <= -66 && c[1] >= 24 && c[1] <= 50;

      let best = candidates[0];
      let bestScore = -Infinity;

      for (const poly of candidates) {
        const area = d3.geoArea(poly);
        const centroid = d3.geoCentroid(poly);
        // Prefer polygons whose centroid is in the lower-48 bbox; otherwise they’re penalized.
        const score = area * (lower48(centroid) ? 1 : 0.0001);
        if (score > bestScore) {
          bestScore = score;
          best = poly;
        }
      }
      return best;
    }

    throw new Error("Unexpected land geometry type: " + geo.type);
  }

  const land = toPolygonLower48(landFeature);

  // Projection + fitWidth + height calculation (mirrors Observable logic).
  const projection = d3.geoMercator();
  const path = d3.geoPath(projection);

  projection.fitWidth(width, land);
  const [[x0, y0], [x1, y1]] = path.bounds(land);
  const dy = Math.ceil(y1 - y0);
  const l = Math.min(Math.ceil(x1 - x0), dy);
  projection.scale((projection.scale() * (l - 1)) / l).precision(0.2);

  const height = dy;

  // Tile generator.
  const tile = d3
    .tile()
    .size([width, height])
    .scale(projection.scale() * 2 * Math.PI)
    .translate(projection([0, 0]));

  // Build SVG.
  const svg = d3
    .select("body")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height);

  const defs = svg.append("defs");

  defs.append("path").attr("id", "land").attr("d", path(land));

  defs.append("clipPath")
    .attr("id", "clip")
    .append("use")
    .attr("href", "#land");

  const g = svg.append("g").attr("clip-path", "url(#clip)");

  const tiles = tile();
  const [tx, ty] = tiles.translate;
  const k = tiles.scale;

  // Layer 1: slightly enlarged tiles to hide seams.
  g.append("g")
    .selectAll("image")
    .data(tiles)
    .join("image")
    .attr("href", ([x, y, z]) => tileUrl(x, y, z))
    .attr("x", ([x]) => (x + tx) * k - 0.5)
    .attr("y", ([, y]) => (y + ty) * k - 0.5)
    .attr("width", k + 1)
    .attr("height", k + 1);

  // Layer 2: normal tiles on top.
  g.append("g")
    .selectAll("image")
    .data(tiles)
    .join("image")
    .attr("href", ([x, y, z]) => tileUrl(x, y, z))
    .attr("x", ([x]) => (x + tx) * k)
    .attr("y", ([, y]) => (y + ty) * k)
    .attr("width", k)
    .attr("height", k);

  // Land outline.
  svg.append("use").attr("href", "#land").attr("fill", "none").attr("stroke", "black").attr("stroke-width", 0.5);
})();
