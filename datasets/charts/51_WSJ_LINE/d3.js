// D3.js recreation (no annotations) of the provided chart.
// Assumes D3 (v6+) is already loaded by the HTML.

const data = [
  // Energy
  { date: "2020-02-19", sector: "Energy", value: 0 },
  { date: "2020-03-23", sector: "Energy", value: -58 },
  { date: "2022-01-03", sector: "Energy", value: 5 },
  { date: "2022-06-17", sector: "Energy", value: 52 },

  // Technology
  { date: "2020-02-19", sector: "Technology", value: 0 },
  { date: "2020-03-23", sector: "Technology", value: -30 },
  { date: "2022-01-03", sector: "Technology", value: 70 },
  { date: "2022-06-17", sector: "Technology", value: 18 },

  // Healthcare
  { date: "2020-02-19", sector: "Healthcare", value: 0 },
  { date: "2020-03-23", sector: "Healthcare", value: -28 },
  { date: "2022-01-03", sector: "Healthcare", value: 32 },
  { date: "2022-06-17", sector: "Healthcare", value: 12 },

  // S&P 500
  { date: "2020-02-19", sector: "S&P 500", value: 0 },
  { date: "2020-03-23", sector: "S&P 500", value: -34 },
  { date: "2022-01-03", sector: "S&P 500", value: 38 },
  { date: "2022-06-17", sector: "S&P 500", value: -8 },

  // Consumer discretionary
  { date: "2020-02-19", sector: "Consumer discretionary", value: 0 },
  { date: "2020-03-23", sector: "Consumer discretionary", value: -35 },
  { date: "2022-01-03", sector: "Consumer discretionary", value: 56 },
  { date: "2022-06-17", sector: "Consumer discretionary", value: 5 },

  // Utilities
  { date: "2020-02-19", sector: "Utilities", value: 0 },
  { date: "2020-03-23", sector: "Utilities", value: -21 },
  { date: "2022-01-03", sector: "Utilities", value: 0 },
  { date: "2022-06-17", sector: "Utilities", value: -5 },

  // Communication services
  { date: "2020-02-19", sector: "Communication services", value: 0 },
  { date: "2020-03-23", sector: "Communication services", value: -33 },
  { date: "2022-01-03", sector: "Communication services", value: 40 },
  { date: "2022-06-17", sector: "Communication services", value: -2 }
].map(d => ({ ...d, date: new Date(d.date + "T00:00:00") }));

const legendOrder = [
  "Energy",
  "Technology",
  "Healthcare",
  "S&P 500",
  "Consumer discretionary",
  "Utilities",
  "Communication services"
];

const colors = new Map([
  ["Energy", "#c2187a"],
  ["Technology", "#e58fb4"],
  ["Healthcare", "#c8a400"],
  ["S&P 500", "#000000"],
  ["Consumer discretionary", "#b6b86a"],
  ["Utilities", "#d8d6a7"],
  ["Communication services", "#bcbcbc"]
]);

const bands = [
  { start: new Date("2020-02-19T00:00:00"), end: new Date("2020-03-10T00:00:00") },
  { start: new Date("2022-01-01T00:00:00"), end: new Date("2022-07-01T00:00:00") }
];

const outerWidth = 740;
const outerHeight = 730;

const margin = { top: 58, right: 210, bottom: 88, left: 60 };
const width = outerWidth - margin.left - margin.right;
const height = outerHeight - margin.top - margin.bottom;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", outerWidth)
  .attr("height", outerHeight)
  .style("background", "white")
  .style("font-family", "Arial, sans-serif");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 26)
  .attr("text-anchor", "start")
  .style("font-size", "14px")
  .style("font-weight", "700")
  .style("fill", "#111")
  .text("S&P 500 performance by sector, change from prepandemic high on Feb. 19, 2020");

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3
  .scaleTime()
  .domain([new Date("2020-02-19T00:00:00"), new Date("2022-06-30T00:00:00")])
  .range([0, width]);

const y = d3.scaleLinear().domain([-80, 80]).range([height, 0]);

// Background bands
g.append("g")
  .selectAll("rect")
  .data(bands)
  .join("rect")
  .attr("x", d => x(d.start))
  .attr("y", 0)
  .attr("width", d => Math.max(0, x(d.end) - x(d.start)))
  .attr("height", height)
  .attr("fill", "#efefef");

// Y gridlines + axis
const yTicks = [-80, -60, -40, -20, 0, 20, 40, 60, 80];

g.append("g")
  .attr("class", "y-grid")
  .call(
    d3
      .axisLeft(y)
      .tickValues(yTicks)
      .tickSize(-width)
      .tickFormat("")
  )
  .call(sel => sel.selectAll(".domain").remove())
  .call(sel => sel.selectAll("line").attr("stroke", "#e6e6e6").attr("stroke-width", 1));

g.append("g")
  .attr("class", "y-axis")
  .call(
    d3
      .axisLeft(y)
      .tickValues(yTicks)
      .tickSize(0)
      .tickPadding(8)
  )
  .call(sel => sel.selectAll(".domain").remove())
  .call(sel => sel.selectAll("text").attr("fill", "#555").style("font-size", "12px"))
  .call(sel => sel.selectAll("line").remove());

// X axis (custom tick labeling)
const xTickDates = [
  new Date("2020-03-01T00:00:00"),
  new Date("2021-01-01T00:00:00"),
  new Date("2022-01-01T00:00:00")
];

const xAxis = d3
  .axisBottom(x)
  .tickValues(xTickDates)
  .tickSize(0)
  .tickPadding(12)
  .tickFormat(d => {
    const yr = d.getUTCFullYear();
    if (yr === 2020) return "March 2020";
    return "'" + String(yr).slice(2);
  });

g.append("g")
  .attr("class", "x-axis")
  .attr("transform", `translate(0,${height})`)
  .call(xAxis)
  .call(sel => sel.selectAll(".domain").remove())
  .call(sel => sel.selectAll("text").attr("fill", "#555").style("font-size", "12px"))
  .call(sel => sel.selectAll("line").remove());

// Zero line
g.append("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", y(0))
  .attr("y2", y(0))
  .attr("stroke", "#777")
  .attr("stroke-width", 1);

// Group data by sector
const bySector = d3.group(data, d => d.sector);

const line = d3
  .line()
  .x(d => x(d.date))
  .y(d => y(d.value));

// Lines
g.append("g")
  .selectAll("path")
  .data(legendOrder.map(k => ({ sector: k, values: bySector.get(k) || [] })))
  .join("path")
  .attr("fill", "none")
  .attr("stroke", d => colors.get(d.sector))
  .attr("stroke-width", 2)
  .attr("stroke-linecap", "round")
  .attr("stroke-dasharray", d => (d.sector === "S&P 500" ? "2,4" : null))
  .attr("d", d => line(d.values));

// Points
g.append("g")
  .selectAll("g")
  .data(legendOrder.map(k => ({ sector: k, values: bySector.get(k) || [] })))
  .join("g")
  .attr("fill", "none")
  .attr("stroke", d => colors.get(d.sector))
  .attr("stroke-width", 1.5)
  .selectAll("circle")
  .data(d => d.values.map(v => ({ ...v })))
  .join("circle")
  .attr("cx", d => x(d.date))
  .attr("cy", d => y(d.value))
  .attr("r", 3.2)
  .attr("fill", "white");

// Legend (right side)
const legendX = margin.left + width + 22;
const legendY = margin.top + 120;

const lg = svg.append("g").attr("transform", `translate(${legendX},${legendY})`);

const item = lg
  .selectAll("g.item")
  .data(legendOrder)
  .join("g")
  .attr("class", "item")
  .attr("transform", (d, i) => `translate(0,${i * 22})`);

item
  .append("rect")
  .attr("x", 0)
  .attr("y", -7)
  .attr("width", 10)
  .attr("height", 10)
  .attr("fill", d => colors.get(d))
  .attr("stroke", "transparent");

item
  .append("text")
  .attr("x", 16)
  .attr("y", 0)
  .attr("dominant-baseline", "middle")
  .attr("text-anchor", "start")
  .style("font-size", "12px")
  .style("fill", "#444")
  .text(d => d);

// Footnotes
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", margin.top + height + 52)
  .attr("text-anchor", "start")
  .style("font-size", "11px")
  .style("fill", "#666")
  .text("Note: Materials, consumer staples, industrials, financials and real estate not shown.");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", margin.top + height + 68)
  .attr("text-anchor", "start")
  .style("font-size", "11px")
  .style("fill", "#666")
  .text("Source: FactSet");

