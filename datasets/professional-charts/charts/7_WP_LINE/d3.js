// D3.js v7+
// Recreates the chart WITHOUT annotations, matching layout, colors, and aesthetics

const margin = { top: 62, right: 22, bottom: 54, left: 62 };
const width = 560;
const height = 235;

// Data (same as Vega/Vega-Lite)
const data = [
  { date: "2020-01-01", ships: 1 },
  { date: "2020-01-08", ships: 0.3 },
  { date: "2020-01-15", ships: 3.3 },
  { date: "2020-01-22", ships: 1.8 },
  { date: "2020-01-29", ships: 0 },
  { date: "2020-02-05", ships: 0.4 },
  { date: "2020-02-12", ships: 0.8 },
  { date: "2020-02-19", ships: 0.5 },
  { date: "2020-02-26", ships: 0.1 },
  { date: "2020-03-04", ships: 0.6 },
  { date: "2020-03-11", ships: 0.4 },
  { date: "2020-03-18", ships: 0.9 },
  { date: "2020-03-25", ships: 0.2 },
  { date: "2020-04-01", ships: 0.1 },
  { date: "2020-04-08", ships: 0.6 },
  { date: "2020-04-15", ships: 0.2 },
  { date: "2020-04-22", ships: 0.5 },
  { date: "2020-04-29", ships: 0.2 },
  { date: "2020-05-06", ships: 0.7 },
  { date: "2020-05-13", ships: 0.1 },
  { date: "2020-05-20", ships: 0.7 },
  { date: "2020-05-27", ships: 0.2 },
  { date: "2020-06-03", ships: 0.8 },
  { date: "2020-06-10", ships: 0.2 },
  { date: "2020-06-17", ships: 0.9 },
  { date: "2020-06-24", ships: 0.2 },
  { date: "2020-07-01", ships: 0.8 },
  { date: "2020-07-08", ships: 0.3 },
  { date: "2020-07-15", ships: 1.1 },
  { date: "2020-07-22", ships: 0.2 },
  { date: "2020-07-29", ships: 0.5 },
  { date: "2020-08-05", ships: 1.1 },
  { date: "2020-08-12", ships: 2.0 },
  { date: "2020-08-19", ships: 2.7 },
  { date: "2020-08-26", ships: 3.4 },
  { date: "2020-09-02", ships: 3.8 },
  { date: "2020-09-09", ships: 4.3 },
  { date: "2020-09-16", ships: 5.1 },
  { date: "2020-09-23", ships: 5.8 },
  { date: "2020-09-30", ships: 6.4 },
  { date: "2020-10-07", ships: 7.1 },
  { date: "2020-10-14", ships: 7.7 },
  { date: "2020-10-21", ships: 8.5 },
  { date: "2020-10-28", ships: 9.2 },
  { date: "2020-11-04", ships: 11.5 },
  { date: "2020-11-11", ships: 13.2 },
  { date: "2020-11-18", ships: 15.4 },
  { date: "2020-11-25", ships: 18.9 },
  { date: "2020-12-02", ships: 21.0 },
  { date: "2020-12-09", ships: 24.8 },
  { date: "2020-12-16", ships: 28.7 },
  { date: "2020-12-23", ships: 31.9 },
  { date: "2020-12-30", ships: 34.1 },
  { date: "2021-01-06", ships: 36.3 },
  { date: "2021-01-13", ships: 33.4 },
  { date: "2021-01-20", ships: 35.7 },
  { date: "2021-01-27", ships: 37.9 },
  { date: "2021-02-03", ships: 40.0 },
  { date: "2021-02-10", ships: 36.9 },
  { date: "2021-02-17", ships: 35.1 },
  { date: "2021-02-24", ships: 33.2 },
  { date: "2021-03-03", ships: 31.5 },
  { date: "2021-03-10", ships: 30.7 },
  { date: "2021-03-17", ships: 29.4 },
  { date: "2021-03-24", ships: 27.6 },
  { date: "2021-03-31", ships: 26.1 },
  { date: "2021-04-07", ships: 24.7 },
  { date: "2021-04-14", ships: 23.4 },
  { date: "2021-04-21", ships: 22.5 },
  { date: "2021-04-28", ships: 21.0 },
  { date: "2021-05-05", ships: 20.6 },
  { date: "2021-05-12", ships: 19.8 },
  { date: "2021-05-19", ships: 18.6 },
  { date: "2021-05-26", ships: 18.9 },
  { date: "2021-06-02", ships: 17.3 },
  { date: "2021-06-09", ships: 16.8 },
  { date: "2021-06-16", ships: 15.6 },
  { date: "2021-06-23", ships: 14.7 },
  { date: "2021-06-30", ships: 13.6 },
  { date: "2021-07-07", ships: 12.9 },
  { date: "2021-07-14", ships: 12.1 },
  { date: "2021-07-21", ships: 11.7 },
  { date: "2021-07-28", ships: 12.8 },
  { date: "2021-08-04", ships: 17.0 },
  { date: "2021-08-11", ships: 22.1 },
  { date: "2021-08-18", ships: 28.6 },
  { date: "2021-08-25", ships: 36.8 },
  { date: "2021-09-01", ships: 46.2 },
  { date: "2021-09-08", ships: 57.4 },
  { date: "2021-09-15", ships: 65.9 },
  { date: "2021-09-22", ships: 73.0 },
  { date: "2021-09-29", ships: 66.7 },
  { date: "2021-10-06", ships: 63.0 }
];

const parseDate = d3.timeParse("%Y-%m-%d");
data.forEach(d => d.date = parseDate(d.date));

// SVG
const svg = d3.select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom);

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Scales
const x = d3.scaleTime()
  .domain(d3.extent(data, d => d.date))
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, 75])
  .range([height, 0]);

// Gridlines (Y)
g.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([0, 20, 40, 60])
      .tickSize(-width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#e3e3e3")
  .attr("stroke-width", 2);

g.selectAll(".domain").remove();

// Area
const area = d3.area()
  .x(d => x(d.date))
  .y0(y(0))
  .y1(d => y(d.ships));

g.append("path")
  .datum(data)
  .attr("fill", "#b8cfd1")
  .attr("opacity", 0.6)
  .attr("d", area);

// Line
const line = d3.line()
  .x(d => x(d.date))
  .y(d => y(d.ships));

g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#3f6f73")
  .attr("stroke-width", 2.5)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round")
  .attr("d", line);

// Y Axis labels
g.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([0, 20, 40, 60])
      .tickSize(0)
  )
  .selectAll("text")
  .attr("fill", "#555")
  .style("font-family", "sans-serif")
  .style("font-size", "14px");

// X Axis baseline only
g.append("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", height)
  .attr("y2", height)
  .attr("stroke", "#8d8d8d")
  .attr("stroke-width", 2);

// X Axis title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", margin.top + height + 40)
  .text("7-day average of new coronavirus cases")
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "16px")
  .attr("fill", "#222");

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 28)
  .text("Shipping backlog grows during coronavirus waves")
  .style("font-family", "sans-serif")
  .style("font-size", "22px")
  .style("font-weight", "bold")
  .attr("fill", "#111");

// Subtitle
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 54)
  .text("Container ships waiting for a berth at")
  .style("font-family", "sans-serif")
  .style("font-size", "18px")
  .attr("fill", "#333");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 76)
  .text("the Port of Los Angeles")
  .style("font-family", "sans-serif")
  .style("font-size", "18px")
  .attr("fill", "#333");

