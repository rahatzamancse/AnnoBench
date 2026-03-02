// Marimekko (slice-and-dice treemap) — static D3.js version
// Assumes D3 v6+ is available globally as `d3` and that `sales.csv` is alongside this JS file.

const width = 928;
const height = width;
const marginTop = 30;
const marginRight = -1;
const marginBottom = -1;
const marginLeft = 1;

const svg = d3
  .select("body")
  .append("svg")
  .attr("viewBox", `0 0 ${width} ${height}`)
  .attr("width", width)
  .attr("height", height)
  .style("max-width", "100%")
  .style("height", "auto")
  .style("font", "10px sans-serif");

const format = (v) => (v == null ? "" : v.toLocaleString());

d3.csv("sales.csv", d3.autoType).then((sales) => {
  // Color scale (segment).
  const segments = Array.from(new Set(sales.map((d) => d.segment)));
  const color = d3.scaleOrdinal(d3.schemeCategory10).domain(segments);

  // Compute treemap layout (two-level: market -> segment).
  const root = d3
    .treemap()
    .round(true)
    .tile(d3.treemapSliceDice)
    .size([width - marginLeft - marginRight, height - marginTop - marginBottom])(
      d3
        .hierarchy(d3.group(sales, (d) => d.market, (d) => d.segment))
        .sum((d) => d.value)
    )
    .each((d) => {
      d.x0 += marginLeft;
      d.x1 += marginLeft;
      d.y0 += marginTop;
      d.y1 += marginTop;
    });

  // Position nodes.
  const node = svg
    .selectAll("g")
    .data(root.descendants())
    .join("g")
    .attr("transform", (d) => `translate(${d.x0},${d.y0})`);

  // Column labels (depth 1 = market).
  const column = node.filter((d) => d.depth === 1);

  column
    .append("text")
    .attr("x", 3)
    .attr("y", "-1.7em")
    .style("font-weight", "bold")
    .text((d) => d.data[0]);

  column
    .append("text")
    .attr("x", 3)
    .attr("y", "-0.5em")
    .attr("fill-opacity", 0.7)
    .text((d) => format(d.value));

  column
    .append("line")
    .attr("x1", -0.5)
    .attr("x2", -0.5)
    .attr("y1", -30)
    .attr("y2", (d) => d.y1 - d.y0)
    .attr("stroke", "#000");

  // Leaves (depth 2 = segment within market).
  const cell = node.filter((d) => d.depth === 2);

  cell
    .append("rect")
    .attr("fill", (d) => color(d.data[0]))
    .attr("fill-opacity", (d) => (d.parent && d.parent.value ? d.value / d.parent.value : 1))
    .attr("width", (d) => Math.max(0, d.x1 - d.x0 - 1))
    .attr("height", (d) => Math.max(0, d.y1 - d.y0 - 1));

  cell
    .append("text")
    .attr("x", 3)
    .attr("y", "1.1em")
    .text((d) => d.data[0]);

  cell
    .append("text")
    .attr("x", 3)
    .attr("y", "2.3em")
    .attr("fill-opacity", 0.7)
    .text((d) => format(d.value));
});
