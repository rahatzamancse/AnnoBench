// D3.js recreation of the chart (no annotations), matching layout, colors, and styling

const width = 1350;
const height = 520;
const margin = { top: 110, right: 70, bottom: 85, left: 70 };

// Data
const points = [
  { x: -3.9, y: 43.6, group: "hist" },
  { x: -3.0, y: 43.8, group: "hist" },
  { x: -2.1, y: 44.0, group: "hist" },
  { x: -2.0, y: 41.8, group: "hist" },
  { x: -1.9, y: 42.1, group: "hist" },
  { x: -1.8, y: 40.6, group: "hist" },
  { x: -1.7, y: 43.0, group: "hist" },
  { x: -1.6, y: 42.7, group: "hist" },
  { x: -1.2, y: 39.4, group: "hist" },
  { x: -1.1, y: 40.0, group: "hist" },
  { x: -1.0, y: 38.1, group: "hist" },
  { x: -0.8, y: 37.4, group: "hist" },
  { x: -0.6, y: 38.7, group: "hist" },
  { x: -0.5, y: 39.2, group: "hist" },
  { x: -0.4, y: 36.9, group: "hist" },
  { x: -0.3, y: 37.1, group: "hist" },
  { x: -0.1, y: 35.6, group: "hist" },
  { x: 0.0, y: 35.8, group: "hist" },
  { x: 0.2, y: 39.6, group: "hist" },
  { x: 0.3, y: 37.2, group: "hist" },
  { x: 0.4, y: 36.4, group: "hist" },
  { x: 0.5, y: 35.6, group: "hist" },
  { x: 0.7, y: 38.5, group: "hist" },
  { x: 0.8, y: 36.8, group: "hist" },
  { x: 0.9, y: 35.2, group: "hist" },
  { x: 1.1, y: 36.0, group: "hist" },
  { x: 1.2, y: 35.5, group: "hist" },
  { x: 1.3, y: 35.0, group: "hist" },
  { x: 1.4, y: 32.3, group: "hist" },
  { x: 1.5, y: 38.4, group: "hist" },
  { x: 1.6, y: 35.3, group: "hist" },
  { x: 1.7, y: 36.0, group: "hist" },
  { x: 1.9, y: 35.1, group: "hist" },
  { x: 2.1, y: 35.0, group: "hist" },
  { x: 2.8, y: 31.5, group: "hist" },
  { x: 2.9, y: 35.8, group: "hist" },

  { x: 0.05, y: 32.2, group: "recent" },
  { x: 0.55, y: 33.0, group: "recent" },
  { x: 0.35, y: 31.2, group: "recent" }
];

const trend = [
  { x: -3.8, y: 44.0 },
  { x: 3.0, y: 33.0 }
];

const color = d3.scaleOrdinal()
  .domain(["hist", "recent"])
  .range(["#98d9ea", "#d99a98"]);

// SVG
const svg = d3.select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

// Title bar
svg.append("rect")
  .attr("x", margin.left)
  .attr("y", 20)
  .attr("width", 75)
  .attr("height", 8)
  .attr("fill", "#e31a1c");

// Titles
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 55)
  .attr("font-size", 44)
  .attr("font-weight", 800)
  .attr("fill", "#111")
  .attr("text-anchor", "start")
  .text("The heat is off");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 95)
  .attr("font-size", 28)
  .attr("fill", "#111")
  .text("Daily gas usage per person, kWh");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 125)
  .attr("font-size", 28)
  .attr("fill", "#111")
  .text("European countries*, Dec-Feb");

// Plot group
const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Scales
const x = d3.scaleLinear()
  .domain([-4, 3])
  .range([0, width - margin.left - margin.right]);

const y = d3.scaleLinear()
  .domain([29, 45])
  .range([height, 0]);

// Gridlines
g.append("g")
  .call(
    d3.axisRight(y)
      .tickValues([30, 35, 40, 45])
      .tickSize(width - margin.left - margin.right)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#d9d9d9")
  .attr("stroke-width", 2);

// Points
g.selectAll("circle")
  .data(points)
  .enter()
  .append("circle")
  .attr("cx", d => x(d.x))
  .attr("cy", d => y(d.y))
  .attr("r", 7.5)
  .attr("fill", d => color(d.group));

// Trend line
const line = d3.line()
  .x(d => x(d.x))
  .y(d => y(d.y));

g.append("path")
  .datum(trend)
  .attr("fill", "none")
  .attr("stroke", "#007a9a")
  .attr("stroke-width", 5)
  .attr("stroke-dasharray", "10,8")
  .attr("d", line);

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3.axisBottom(x)
      .tickValues([-4, -3, -2, -1, 0, 1, 2, 3])
  )
  .selectAll("text")
  .attr("font-size", 22)
  .attr("fill", "#111");

// X axis title
svg.append("text")
  .attr("x", width / 2)
  .attr("y", height + margin.top + 55)
  .attr("text-anchor", "middle")
  .attr("font-size", 26)
  .attr("fill", "#111")
  .text("Difference from average winter temperature, °C");

// Right Y labels
g.append("g")
  .attr("transform", `translate(${width - margin.left - margin.right},0)`)
  .call(
    d3.axisRight(y)
      .tickValues([30, 35, 40, 45])
      .tickSize(0)
  )
  .selectAll("text")
  .attr("font-size", 22)
  .attr("fill", "#111");

// Footer
svg.append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + margin.bottom - 20)
  .attr("font-size", 22)
  .attr("fill", "#7a7a7a")
  .text("Sources: Bruegel; Eurostat; Copernicus; The Economist");

svg.append("text")
  .attr("x", width - margin.right)
  .attr("y", height + margin.top + margin.bottom - 20)
  .attr("font-size", 22)
  .attr("fill", "#7a7a7a")
  .attr("text-anchor", "end")
  .text("*EU-27 excluding Malta and Cyprus and including Britain");

