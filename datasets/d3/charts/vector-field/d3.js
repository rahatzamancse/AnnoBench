// vector-field.js
// Requires D3 (v6+) loaded in the page.
// Also requires TopoJSON client loaded globally as `topojson`:
// <script src="https://unpkg.com/topojson-client@3"></script>

(async function () {
  const width = 928;
  const margin = 10;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .style("max-width", "100%")
    .style("height", "auto")
    .style("display", "block");

  // Background
  const bg = svg.append("rect").attr("x", 0).attr("y", 0).attr("width", width).attr("fill", "black");

  // Load data
  // Expect wind.csv to be available next to the HTML (or adjust path).
  const data = await d3.csv("wind.csv", d3.autoType);

  const world = await d3.json("https://cdn.jsdelivr.net/npm/world-atlas@2/land-50m.json");
  if (typeof topojson === "undefined") {
    throw new Error("topojson is not defined. Load https://unpkg.com/topojson-client@3 before this script.");
  }
  const land = topojson.feature(world, world.objects.land);

  // Projection + size to fit points (same idea as Observable version)
  const projection = d3.geoEquirectangular();

  const points = {
    type: "MultiPoint",
    coordinates: data.map((d) => [d.longitude, d.latitude]),
  };

  // Fit width with padding margin*2, then compute bounds in pixels
  const path0 = d3.geoPath(projection.fitWidth(width - margin * 2, points));
  const [[x0, y0], [x1, y1]] = path0.bounds(points);

  const [tx, ty] = projection.translate();
  const height = Math.ceil(y1 - y0) + margin * 2;

  // Adjust translate so the fitted content sits within the margin
  projection.translate([tx + margin, ty + margin]);

  svg.attr("height", height).attr("viewBox", `0 0 ${width} ${height}`);
  bg.attr("height", height);

  const geoPath = d3.geoPath(projection);

  // Scales (match Observable: length is small because it scales the glyph)
  const maxSpeed = d3.max(data, (d) => d.speed) ?? 0;
  const length = d3.scaleSqrt().domain([0, maxSpeed]).range([0, 2]); // glyph scale factor
  const color = d3.scaleSequential().domain([0, 360]).interpolator(d3.interpolateRainbow);

  // Draw land
  svg
    .append("path")
    .datum(land)
    .attr("d", geoPath)
    .attr("fill", "none")
    .attr("stroke", "#eee")
    .attr("stroke-width", 1.5)
    .attr("stroke-linejoin", "round");

  // Wind vectors as tiny triangles (base glyph same as Observable)
  const glyphPath = "M-2,-2 L2,-2 L0,8 Z";

  // Group for all vectors (optional)
  const g = svg.append("g");

  g.selectAll("path.vector")
    .data(data)
    .join("path")
    .attr("class", "vector")
    .attr("d", glyphPath)
    .attr("fill", (d) => color(d.dir))
    .attr("stroke", "none")
    .attr("transform", (d) => {
      const p = projection([d.longitude, d.latitude]);
      if (!p) return null;
      const [x, y] = p;
      const s = length(d.speed);
      const r = (d.dir * Math.PI) / 180;
      const deg = (r * 180) / Math.PI;

      // Translate, scale, rotate about local origin (0,0) after translate
      // Order matters: translate -> rotate -> scale
      return `translate(${x},${y}) rotate(${deg}) scale(${s})`;
    });
})();
