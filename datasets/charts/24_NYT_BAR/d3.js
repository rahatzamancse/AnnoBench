// D3.js (assumes d3 v6+ is loaded globally)

const data = [
  { year: 2015, base: 1.08, cut: 0.0 },
  { year: 2016, base: 1.12, cut: 0.0 },
  { year: 2017, base: 1.16, cut: 0.0 },
  { year: 2018, base: 1.20, cut: 0.0 },
  { year: 2019, base: 1.30, cut: 0.0 },
  { year: 2020, base: 1.32, cut: 0.0 },
  { year: 2021, base: 1.36, cut: 0.0 },
  { year: 2022, base: 1.46, cut: 0.0 },
  { year: 2023, base: 1.58, cut: 0.0 },
  { year: 2024, base: 1.50, cut: 0.18 },
  { year: 2025, base: 1.52, cut: 0.22 },
  { year: 2026, base: 1.54, cut: 0.26 },
  { year: 2027, base: 1.56, cut: 0.30 },
  { year: 2028, base: 1.58, cut: 0.34 },
  { year: 2029, base: 1.60, cut: 0.38 },
  { year: 2030, base: 1.61, cut: 0.44 },
  { year: 2031, base: 1.62, cut: 0.50 },
  { year: 2032, base: 1.63, cut: 0.54 },
  { year: 2033, base: 1.64, cut: 0.58 }
];

const margin = { top: 70, right: 20, bottom: 45, left: 70 };
const innerWidth = 620;
const innerHeight = 360;
const width = innerWidth + margin.left + margin.right;
const height = innerHeight + margin.top + margin.bottom;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white")
  .style("font-family", "sans-serif");

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

// Titles
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 28)
  .attr("text-anchor", "start")
  .style("font-size", "22px")
  .style("font-weight", 600)
  .style("fill", "#111111")
  .text("Budget Cuts in the G.O.P. Plan");

const subtitleLines = [
  "The bill’s caps on discretionary spending would result in larger and larger cuts each year,",
  "beginning with a 13 percent reduction in 2024."
];

const subtitle = svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 50)
  .attr("text-anchor", "start")
  .style("font-size", "13px")
  .style("fill", "#777777");

subtitleLines.forEach((line, i) => {
  subtitle
    .append("tspan")
    .attr("x", margin.left)
    .attr("dy", i === 0 ? 0 : 16)
    .text(line);
});

// Small labels above plot area (left)
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", margin.top - 22)
  .attr("text-anchor", "start")
  .style("font-size", "13px")
  .style("fill", "#111111")
  .text("Discretionary spending");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", margin.top - 6)
  .attr("text-anchor", "start")
  .style("font-size", "12px")
  .style("fill", "#777777")
  .text("$2.0 trillion");

// Scales
const x = d3
  .scaleBand()
  .domain(data.map((d) => d.year))
  .range([0, innerWidth])
  .paddingInner(0.08)
  .paddingOuter(0.02);

const y = d3.scaleLinear().domain([0, 2.2]).range([innerHeight, 0]);

// Gridlines (horizontal)
const gridVals = [0.5, 1.0, 1.5, 2.0];
g.append("g")
  .selectAll("line")
  .data(gridVals)
  .join("line")
  .attr("x1", 0)
  .attr("x2", innerWidth)
  .attr("y1", (d) => y(d))
  .attr("y2", (d) => y(d))
  .attr("stroke", "#e6e6e6")
  .attr("stroke-width", 1);

// Bars: base (gray)
g.append("g")
  .selectAll("rect.base")
  .data(data)
  .join("rect")
  .attr("class", "base")
  .attr("x", (d) => x(d.year))
  .attr("y", (d) => y(d.base))
  .attr("width", x.bandwidth())
  .attr("height", (d) => y(0) - y(d.base))
  .attr("fill", "#d9d9d9");

// Bars: cuts (purple segment stacked on top of base)
g.append("g")
  .selectAll("rect.cut")
  .data(data.filter((d) => d.cut > 0))
  .join("rect")
  .attr("class", "cut")
  .attr("x", (d) => x(d.year))
  .attr("y", (d) => y(d.base + d.cut))
  .attr("width", x.bandwidth())
  .attr("height", (d) => y(d.base) - y(d.base + d.cut))
  .attr("fill", "#8c1a86");

// Axes
const yAxis = d3
  .axisLeft(y)
  .tickValues(gridVals)
  .tickSize(0)
  .tickFormat((d) => `$${d3.format(".1f")(d)}`);

const yAxisG = g.append("g").call(yAxis);
yAxisG.select(".domain").remove();
yAxisG
  .selectAll("text")
  .style("fill", "#777777")
  .style("font-size", "12px");

const xAxis = d3
  .axisBottom(x)
  .tickValues([2015, 2023, 2033])
  .tickSize(0);

const xAxisG = g.append("g").attr("transform", `translate(0,${innerHeight})`).call(xAxis);

xAxisG
  .selectAll("text")
  .style("fill", "#111111")
  .style("font-size", "12px")
  .attr("dy", "1.1em");

xAxisG.selectAll(".tick line").remove();
xAxisG.select(".domain").attr("stroke", "#111111").attr("stroke-width", 1.5);

