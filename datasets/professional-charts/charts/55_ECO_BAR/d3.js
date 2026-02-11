// D3.js recreation of the provided chart (no extra annotations beyond original design)
// Assumes d3 is available globally (e.g., via <script src="https://d3js.org/d3.v7.min.js"></script>)

const data = [
  { category: "USSR, second world war", value: 61.3 },
  { category: "United States, second world war", value: 53.1 },
  { category: "United States, Korean war", value: 4.2 },
  { category: "Russia, Ukraine war", value: 3.0 },
  { category: "United States, Vietnam war", value: 2.3 },
  { category: "United States, Iraq war", value: 1.0 },
  { category: "USSR, Afghanistan war", value: 0.4 },
  { category: "United States, Gulf war", value: 0.3 }
];

const order = data.map(d => d.category);

// Canvas / layout (matched to Vega spec)
const width = 1250;
const height = 520;
const margin = { top: 120, right: 40, bottom: 120, left: 380 };

const innerW = width - margin.left - margin.right;
const innerH = height - margin.top - margin.bottom;

// Style constants
const blue = "#1f5a94";
const grid = "#d9d9d9";
const red = "#e41e1e";
const foot = "#8a8a8a";

// SVG
const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

// Red Economist-like rule (top-left)
svg.append("rect")
  .attr("x", 20)
  .attr("y", 22)
  .attr("width", 80)
  .attr("height", 10)
  .attr("fill", red);

// Title + subtitle
svg.append("text")
  .attr("x", 20)
  .attr("y", 88)
  .attr("font-family", "Helvetica")
  .attr("font-size", 44)
  .attr("font-weight", "bold")
  .attr("fill", "#000")
  .text("History lesson");

svg.append("text")
  .attr("x", 20)
  .attr("y", 128)
  .attr("font-family", "Helvetica")
  .attr("font-size", 34)
  .attr("font-weight", "normal")
  .attr("fill", "#000")
  .text("Selected countries’ war budgets*, % of GDP");

// Plot group
const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

// Scales
const x = d3.scaleLinear().domain([0, 62]).range([0, innerW]);
const y = d3.scaleBand().domain(order).range([0, innerH]).paddingInner(0.35).paddingOuter(0.2);

// Gridlines (top axis ticks)
const tickVals = [0, 10, 20, 30, 40, 50, 60];

// Gridlines behind bars
g.append("g")
  .attr("class", "grid")
  .selectAll("line")
  .data(tickVals)
  .join("line")
  .attr("x1", d => x(d))
  .attr("x2", d => x(d))
  .attr("y1", 0)
  .attr("y2", innerH)
  .attr("stroke", grid)
  .attr("stroke-width", 2)
  .attr("shape-rendering", "crispEdges");

// Zero line (left boundary in chart area)
g.append("line")
  .attr("x1", x(0))
  .attr("x2", x(0))
  .attr("y1", 0)
  .attr("y2", innerH)
  .attr("stroke", "#000")
  .attr("stroke-width", 2)
  .attr("shape-rendering", "crispEdges");

// Bars
g.selectAll("rect.bar")
  .data(data)
  .join("rect")
  .attr("class", "bar")
  .attr("x", x(0))
  .attr("y", d => y(d.category) + (y.bandwidth() * (1 - 0.72)) / 2)
  .attr("width", d => x(d.value) - x(0))
  .attr("height", y.bandwidth() * 0.72)
  .attr("fill", blue);

// Value labels (only for < 10)
g.selectAll("text.val")
  .data(data.filter(d => d.value < 10))
  .join("text")
  .attr("class", "val")
  .attr("x", d => x(d.value) + 14)
  .attr("y", d => y(d.category) + y.bandwidth() / 2)
  .attr("dy", "0.35em")
  .attr("text-anchor", "start")
  .attr("font-family", "Helvetica")
  .attr("font-size", 28)
  .attr("font-weight", "bold")
  .attr("fill", blue)
  .text(d => d3.format(".1f")(d.value));

// Top axis (custom so ticks + labels match, no domain line)
const topAxisG = g.append("g").attr("transform", `translate(0,0)`);

topAxisG.selectAll("line.tick")
  .data(tickVals)
  .join("line")
  .attr("class", "tick")
  .attr("x1", d => x(d))
  .attr("x2", d => x(d))
  .attr("y1", 0)
  .attr("y2", -8)
  .attr("stroke", "#000")
  .attr("stroke-width", 2)
  .attr("shape-rendering", "crispEdges");

topAxisG.selectAll("text.tick")
  .data(tickVals)
  .join("text")
  .attr("class", "tick")
  .attr("x", d => x(d))
  .attr("y", -14)
  .attr("text-anchor", "middle")
  .attr("font-family", "Helvetica")
  .attr("font-size", 26)
  .attr("fill", "#000")
  .text(d => d);

// Left labels (no axis line / ticks)
g.selectAll("text.cat")
  .data(data)
  .join("text")
  .attr("class", "cat")
  .attr("x", -12)
  .attr("y", d => y(d.category) + y.bandwidth() / 2)
  .attr("dy", "0.35em")
  .attr("text-anchor", "end")
  .attr("font-family", "Helvetica")
  .attr("font-size", 28)
  .attr("font-weight", "normal")
  .attr("fill", "#000")
  .text(d => d.category);

// Footnotes (below chart area)
svg.append("text")
  .attr("x", 20)
  .attr("y", margin.top + innerH + 92)
  .attr("font-family", "Helvetica")
  .attr("font-size", 22)
  .attr("fill", foot)
  .attr("dominant-baseline", "hanging")
  .selectAll("tspan")
  .data([
    "Sources: Anatoly Karlin; Benjamin Hildenstock; CIA; Congressional Research Service;",
    "Elina Ribakova; IMF; Ianis Kluge; Mark Harrison; Philippe Lemoine; The Economist"
  ])
  .join("tspan")
  .attr("x", 20)
  .attr("dy", (d, i) => (i === 0 ? 0 : 28))
  .text(d => d);

svg.append("text")
  .attr("x", width - 20)
  .attr("y", margin.top + innerH + 106)
  .attr("text-anchor", "end")
  .attr("font-family", "Helvetica")
  .attr("font-size", 22)
  .attr("fill", foot)
  .attr("dominant-baseline", "hanging")
  .text("*Annual budget at peak of spending");

