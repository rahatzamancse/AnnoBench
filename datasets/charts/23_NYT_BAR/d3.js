// D3.js (v6/v7) stacked bar chart recreation (no annotations/captions)
// Assumes an empty <body> that imports D3 and then this file.

const data = [
  { label: "'10", successful: 0.75, withdrawn: 0.12 },
  { label: "'11", successful: 0.95, withdrawn: 0.10 },
  { label: "'12", successful: 0.90, withdrawn: 0.13 },
  { label: "'13", successful: 0.98, withdrawn: 0.16 },
  { label: "'14", successful: 1.35, withdrawn: 0.28 },
  { label: "'15", successful: 1.78, withdrawn: 0.22 },
  { label: "'16", successful: 1.90, withdrawn: 0.38 },
  { label: "'17", successful: 1.58, withdrawn: 0.16 },
  { label: "'18", successful: 1.76, withdrawn: 0.12 },
  { label: "'19", successful: 1.55, withdrawn: 0.09 },
  { label: "'20", successful: 1.38, withdrawn: 0.14 },
  { label: "'21", successful: 2.62, withdrawn: 0.14 },
  { label: "'22", successful: 1.62, withdrawn: 0.14 },
  { label: "'23 YTD", successful: 0.28, withdrawn: 0.08 }
];

const width = 480;
const height = 300;

// Match the Vega padding feel (slightly increased top to fit title+legend)
const margin = { top: 60, right: 16, bottom: 56, left: 50 };
const innerW = width - margin.left - margin.right;
const innerH = height - margin.top - margin.bottom;

const colors = {
  successful: "#9FBFD3",
  withdrawn: "#B07A18"
};

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

// Title
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 22)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "16px")
  .style("font-weight", "700")
  .text("U.S. mergers and acquisitions");

// Legend title
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 40)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("font-weight", "700")
  .style("fill", "#4a4a4a")
  .text("Total value of...");

// Legend items (square swatches)
const legend = svg.append("g").attr("transform", `translate(${margin.left},${46})`);
const legendItems = [
  { key: "successful", label: "Successful deals" },
  { key: "withdrawn", label: "Withdrawn deals" }
];

const li = legend
  .selectAll("g.item")
  .data(legendItems)
  .enter()
  .append("g")
  .attr("class", "item")
  .attr("transform", (d, i) => `translate(0,${i * 18})`);

li.append("rect")
  .attr("x", 0)
  .attr("y", -10)
  .attr("width", 10)
  .attr("height", 10)
  .attr("fill", (d) => colors[d.key]);

li.append("text")
  .attr("x", 16)
  .attr("y", -2)
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#4a4a4a")
  .text((d) => d.label);

// Plot group
const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

// Scales
const x = d3
  .scaleBand()
  .domain(data.map((d) => d.label))
  .range([0, innerW])
  .paddingInner(0.35)
  .paddingOuter(0.15);

const y = d3
  .scaleLinear()
  .domain([0, 3])
  .range([innerH, 0]);

// Gridlines at 1,2,3 (dashed)
const gridVals = [1, 2, 3];

g.append("g")
  .selectAll("line.grid")
  .data(gridVals)
  .enter()
  .append("line")
  .attr("class", "grid")
  .attr("x1", 0)
  .attr("x2", innerW)
  .attr("y1", (d) => y(d))
  .attr("y2", (d) => y(d))
  .attr("stroke", "#d9d9d9")
  .attr("stroke-width", 1)
  .attr("stroke-dasharray", "2,3");

// Stack (withdrawn at bottom, successful on top)
const stack = d3.stack().keys(["withdrawn", "successful"]);
const series = stack(data);

// Bars
g.selectAll("g.series")
  .data(series)
  .enter()
  .append("g")
  .attr("class", "series")
  .attr("fill", (d) => colors[d.key])
  .selectAll("rect")
  .data((d) => d.map((v) => ({ key: d.key, v, label: v.data.label })))
  .enter()
  .append("rect")
  .attr("x", (d) => x(d.label))
  .attr("y", (d) => y(d.v[1]))
  .attr("width", x.bandwidth())
  .attr("height", (d) => y(d.v[0]) - y(d.v[1]));

// Y axis (labels only; no domain line/ticks)
const yAxis = d3
  .axisLeft(y)
  .tickValues([1, 2, 3])
  .tickSize(0)
  .tickFormat((d) => d);

const yG = g.append("g").call(yAxis);
yG.select(".domain").remove();
yG.selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "11px")
  .style("fill", "#6f6f6f");

// X axis (labels only for '10, '15, '20, '23 YTD)
const keep = new Set(["'10", "'15", "'20", "'23 YTD"]);
const xAxis = d3
  .axisBottom(x)
  .tickSize(0)
  .tickFormat((d) => (keep.has(d) ? d : ""));

const xG = g.append("g").attr("transform", `translate(0,${innerH})`).call(xAxis);
xG.select(".domain").remove();
xG.selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "11px")
  .style("fill", "#6f6f6f")
  .attr("dy", "1.1em");

// $3 trillion label (top-left above plot area)
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", margin.top - 8)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#6f6f6f")
  .text("$3 trillion");

