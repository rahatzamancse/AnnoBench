// Walmart store openings hexbin map (static)
// Expects these files next to your HTML (or adjust paths below):
//   - ./us-counties-10m.json
//   - ./walmart.tsv
//
// This file is an ES module. Load it like:
//   <script type="module" src="./main.js"></script>

import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { hexbin as d3Hexbin } from "https://cdn.jsdelivr.net/npm/d3-hexbin@0.2/+esm";
import * as topojson from "https://cdn.jsdelivr.net/npm/topojson-client@3/+esm";

// Sequential color legend (after https://observablehq.com/@d3/color-legend).
function legend({
  color,
  title,
  tickSize = 6,
  width = 320,
  height = 44 + tickSize,
  marginTop = 18,
  marginBottom = 16 + tickSize,
  ticks = width / 64,
  tickFormat,
  tickValues,
}) {
  const svg = d3
    .create("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [0, 0, width, height])
    .style("overflow", "visible")
    .style("display", "block");

  const n = 256;
  const canvas = document.createElement("canvas");
  canvas.width = n;
  canvas.height = 1;
  const context = canvas.getContext("2d");
  for (let i = 0; i < n; ++i) {
    context.fillStyle = color.interpolator()(i / (n - 1));
    context.fillRect(i, 0, 1, 1);
  }
  svg
    .append("image")
    .attr("x", 0)
    .attr("y", marginTop)
    .attr("width", width)
    .attr("height", height - marginTop - marginBottom)
    .attr("preserveAspectRatio", "none")
    .attr("href", canvas.toDataURL());

  const x = Object.assign(color.copy().interpolator(d3.interpolateRound(0, width)), {
    range() {
      return [0, width];
    },
  });

  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(ticks).tickFormat(tickFormat).tickSize(tickSize).tickValues(tickValues))
    .call((g) => g.selectAll(".tick line").attr("y1", marginTop + marginBottom - height))
    .call((g) => g.select(".domain").remove())
    .call((g) =>
      g
        .append("text")
        .attr("y", marginTop + marginBottom - height - 6)
        .attr("fill", "currentColor")
        .attr("text-anchor", "start")
        .attr("font-weight", "bold")
        .text(title)
    );

  return svg.node();
}

const WIDTH = 928;
const HEIGHT = 581;

const svg = d3
  .select("body")
  .append("svg")
  .attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`)
  .attr("width", WIDTH)
  .attr("height", HEIGHT)
  .style("max-width", "100%")
  .style("height", "auto");

const projection = d3
  .geoAlbersUsa()
  .scale((4 / 3) * WIDTH)
  .translate([WIDTH / 2, HEIGHT / 2]);

const path = d3.geoPath(projection);

const parseDate = d3.utcParse("%m/%d/%Y");

async function loadData() {
  const [us, tsvText] = await Promise.all([
    d3.json("./us-counties-10m.json"),
    d3.text("./walmart.tsv"),
  ]);

  const stateMesh = topojson.mesh(us, us.objects.states);

  // Observable's FileAttachment().tsv() returns rows with numeric indices.
  // We replicate that with d3.dsvFormat("\t") and keep index access.
  const rows = d3.dsvFormat("\t").parseRows(tsvText);

  // Try to detect a header row; if present, skip it.
  // Expected: longitude, latitude, date
  let start = 0;
  if (rows.length && rows[0].some((v) => String(v).toLowerCase().includes("date"))) {
    start = 1;
  }

  const walmarts = rows.slice(start).map((r) => ({
    longitude: +r[0],
    latitude: +r[1],
    date: parseDate(r[2] ?? r.date),
  }));

  return { stateMesh, walmarts };
}

function render({ stateMesh, walmarts }) {
  // Project points; drop anything outside the projection.
  const projected = walmarts
    .map((d) => {
      const p = projection([d.longitude, d.latitude]);
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !d.date) return null;
      return { xy: p, date: d.date };
    })
    .filter(Boolean);

  // Hexbin setup
  const hex = d3Hexbin()
    .extent([
      [0, 0],
      [WIDTH, HEIGHT],
    ])
    .radius(10)
    .x((d) => d.xy[0])
    .y((d) => d.xy[1]);

  const bins = hex(projected)
    .map((bin) => {
      // Median date within bin
      const med = d3.median(bin, (d) => +d.date);
      bin.date = new Date(med);
      return bin;
    })
    .sort((a, b) => b.length - a.length);

  const color = d3.scaleSequential(d3.extent(bins, (d) => d.date), d3.interpolateSpectral);
  const radius = d3
    .scaleSqrt()
    .domain([0, d3.max(bins, (d) => d.length)])
    .range([0, hex.radius() * Math.SQRT2]);

  // Legend (static)
  svg
    .append("g")
    .attr("transform", "translate(580,20)")
    .append(() =>
      legend({
        color,
        title: "Median opening year",
        width: 260,
        tickValues: d3.utcYear.every(5).range(...color.domain()),
        tickFormat: d3.utcFormat("%Y"),
      })
    );

  // State mesh
  svg
    .append("path")
    .datum(stateMesh)
    .attr("fill", "none")
    .attr("stroke", "#777")
    .attr("stroke-width", 0.5)
    .attr("stroke-linejoin", "round")
    .attr("d", path);

  // Hexagons (static, no hover tooltips)
  svg
    .append("g")
    .selectAll("path")
    .data(bins)
    .join("path")
    .attr("transform", (d) => `translate(${d.x},${d.y})`)
    .attr("d", (d) => hex.hexagon(radius(d.length)))
    .attr("fill", (d) => color(d.date))
    .attr("stroke", (d) => d3.lab(color(d.date)).darker().formatHex());
}

loadData()
  .then(render)
  .catch((err) => {
    console.error(err);
    svg
      .append("text")
      .attr("x", 12)
      .attr("y", 24)
      .style("font", "12px sans-serif")
      .text("Failed to load data. Check console and file paths.");
  });
