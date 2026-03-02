// Box plot (static) converted from Observable to plain D3.
// Assumptions:
// - D3 v6+ is loaded on the page (e.g., via <script src="https://d3js.org/d3.v7.min.js"></script>)
// - diamonds.csv is available relative to the HTML file (same folder or adjust the path below)

const width = 928;
const height = 600;
const marginTop = 20;
const marginRight = 20;
const marginBottom = 30;
const marginLeft = 40;

// Deterministic "jitter" helper (no Math.random).
// Produces a stable value in [-0.5, 0.5] from an integer input.
function stableJitter01(i) {
  // 32-bit mix/hash
  let x = (i | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x = x ^ (x >>> 16);
  // Convert to [0,1)
  return ((x >>> 0) / 4294967296) - 0.5;
}

async function main() {
  const diamonds = await d3.csv("diamonds.csv", d => ({
    carat: +d.carat,
    price: +d.price
  }));

  // Bin the data and derive summary values for each bin.
  const n = width / 40;

  const bins = d3
    .bin()
    .thresholds(n)
    .value(d => d.carat)(diamonds)
    .map(bin => {
      bin.sort((a, b) => a.price - b.price);
      const values = bin.map(d => d.price);
      const min = values[0];
      const max = values[values.length - 1];
      const q1 = d3.quantile(values, 0.25);
      const q2 = d3.quantile(values, 0.50);
      const q3 = d3.quantile(values, 0.75);
      const iqr = q3 - q1;
      const r0 = Math.max(min, q1 - iqr * 1.5);
      const r1 = Math.min(max, q3 + iqr * 1.5);

      bin.quartiles = [q1, q2, q3];
      bin.range = [r0, r1];
      bin.outliers = bin.filter(v => v.price < r0 || v.price > r1);
      return bin;
    });

  // Positional scales.
  const x = d3
    .scaleLinear()
    .domain([d3.min(bins, d => d.x0), d3.max(bins, d => d.x1)])
    .rangeRound([marginLeft, width - marginRight]);

  const y = d3
    .scaleLinear()
    .domain([d3.min(bins, d => d.range[0]), d3.max(bins, d => d.range[1])])
    .nice()
    .range([height - marginBottom, marginTop]);

  // Create the SVG container.
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .style("max-width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif")
    .attr("text-anchor", "middle");

  // A group per bin.
  const g = svg
    .append("g")
    .selectAll("g")
    .data(bins)
    .join("g");

  // Range (whisker line).
  g.append("path")
    .attr("stroke", "currentColor")
    .attr("d", d => {
      const cx = x((d.x0 + d.x1) / 2);
      return `M${cx},${y(d.range[1])}V${y(d.range[0])}`;
    });

  // Quartiles (IQR box).
  g.append("path")
    .attr("fill", "#ddd")
    .attr("d", d => {
      const x0 = x(d.x0) + 1;
      const x1 = x(d.x1);
      const y0 = y(d.quartiles[2]);
      const y1 = y(d.quartiles[0]);
      return `M${x0},${y0}H${x1}V${y1}H${x0}Z`;
    });

  // Median line.
  g.append("path")
    .attr("stroke", "currentColor")
    .attr("stroke-width", 2)
    .attr("d", d => {
      const x0 = x(d.x0) + 1;
      const x1 = x(d.x1);
      const ym = y(d.quartiles[1]);
      return `M${x0},${ym}H${x1}`;
    });

  // Outliers (stable jitter within each bin).
  g.append("g")
    .attr("fill", "currentColor")
    .attr("fill-opacity", 0.2)
    .attr("stroke", "none")
    .attr("transform", d => `translate(${x((d.x0 + d.x1) / 2)},0)`)
    .selectAll("circle")
    .data((d, binIndex) => d.outliers.map((v, i) => ({ v, binIndex, i })))
    .join("circle")
    .attr("r", 2)
    .attr("cx", d => stableJitter01(d.binIndex * 100000 + d.i) * 4)
    .attr("cy", d => y(d.v.price));

  // X axis.
  svg.append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(n).tickSizeOuter(0));

  // Y axis.
  svg.append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y).ticks(null, "s"))
    .call(g => g.select(".domain").remove());
}

main().catch(err => {
  console.error(err);
  d3.select("body")
    .append("pre")
    .style("color", "crimson")
    .text(String(err));
});

