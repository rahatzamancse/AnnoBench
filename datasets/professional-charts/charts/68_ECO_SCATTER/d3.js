// D3.js recreation of the chart
// Assumes d3 v7+ is already loaded in the HTML

const width = 1456;
const height = 1026;
const margin = { top: 18, right: 46, bottom: 80, left: 12 };

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

const plotWidth = width - margin.left - margin.right;
const plotHeight = height - margin.top - margin.bottom;

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const data = [
  { x: 48.1132, y: 33.8476 },
  { x: 6.9507, y: 33.2554 },
  { x: 54.0415, y: 32.4015 },
  { x: 11.4188, y: 29.338 },
  { x: 31.1776, y: 29.1517 },

  { x: 43.0133, y: 26.258 },
  { x: 52.9273, y: 25.7063 },
  { x: 20.8512, y: 24.8645 },
  { x: 28.1474, y: 23.1309 },
  { x: 42.8249, y: 23.4144 },
  { x: 66.6011, y: 24.2244 },
  { x: 78.9039, y: 23.3578 },
  { x: 52.229, y: 22.6967 },
  { x: 36.0002, y: 22.7867 },
  { x: 60.5866, y: 20.643 },
  { x: 39.8462, y: 20.5248 },
  { x: 46.1335, y: 20.4704 },
  { x: 91.7094, y: 19.5307 },

  { x: 43.4868, y: 24.4311 },
  { x: 45.5161, y: 23.2319 },
  { x: 46.9477, y: 23.0575 },
  { x: 47.0208, y: 22.795 },
  { x: 49.5795, y: 21.651 },
  { x: 70.8729, y: 24.1522 },
  { x: 73.734, y: 22.7433 },
  { x: 50.3303, y: 22.9868 }
];

const xScale = d3
  .scaleLinear()
  .domain([0, 100])
  .range([0, plotWidth]);

const yScale = d3
  .scaleLinear()
  .domain([15, 35])
  .range([plotHeight, 0]);

// Y axis (right) with gridlines
const yAxis = d3
  .axisRight(yScale)
  .tickValues([15, 20, 25, 30, 35])
  .tickSize(0);

g.append("g")
  .attr("transform", `translate(${plotWidth},0)`)
  .call(yAxis)
  .call((g) => g.select(".domain").remove())
  .call((g) =>
    g
      .selectAll("text")
      .style("font-family", "sans-serif")
      .style("font-size", "26px")
      .style("fill", "#000")
      .attr("dy", "0.35em")
  );

// Gridlines
g.append("g")
  .selectAll("line.grid")
  .data([15, 20, 25, 30, 35])
  .enter()
  .append("line")
  .attr("x1", 0)
  .attr("x2", plotWidth)
  .attr("y1", (d) => yScale(d))
  .attr("y2", (d) => yScale(d))
  .attr("stroke", "#d7d7d7")
  .attr("stroke-width", 2);

// Top horizontal rule at y = 35
g.append("line")
  .attr("x1", 0)
  .attr("x2", xScale(62))
  .attr("y1", yScale(35))
  .attr("y2", yScale(35))
  .attr("stroke", "#000")
  .attr("stroke-width", 3);

// Points
g.selectAll("circle.point")
  .data(data)
  .enter()
  .append("circle")
  .attr("cx", (d) => xScale(d.x))
  .attr("cy", (d) => yScale(d.y))
  .attr("r", Math.sqrt(520 / Math.PI))
  .attr("fill", "#f24a45")
  .attr("stroke", "white")
  .attr("stroke-width", 3);

// Left title
g.append("text")
  .attr("x", 0)
  .attr("y", yScale(35))
  .attr("dy", -24)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "alphabetic")
  .style("font-family", "sans-serif")
  .style("font-size", "42px")
  .style("font-weight", "700")
  .style("fill", "#000")
  .text("United States, 1986–88");

// Right title
g.append("text")
  .attr("x", plotWidth)
  .attr("y", yScale(35))
  .attr("dy", -24)
  .attr("text-anchor", "end")
  .attr("dominant-baseline", "alphabetic")
  .style("font-family", "sans-serif")
  .style("font-size", "30px")
  .style("fill", "#000")
  .text("Deaths of despair* per 100,000 people");

// Bottom axis labels
svg.append("text")
  .attr("x", margin.left)
  .attr("y", height - 28)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "28px")
  .style("fill", "#000")
  .text("← Lower");

svg.append("text")
  .attr("x", width / 2)
  .attr("y", height - 28)
  .attr("text-anchor", "middle")
  .style("font-family", "sans-serif")
  .style("font-size", "30px")
  .style("fill", "#000")
  .text("Religious-service attendance");

svg.append("text")
  .attr("x", width - margin.right)
  .attr("y", height - 28)
  .attr("text-anchor", "end")
  .style("font-family", "sans-serif")
  .style("font-size", "28px")
  .style("fill", "#000")
  .text("Higher →");

// Footnote
svg.append("text")
  .attr("x", width - margin.right)
  .attr("y", height + 15)
  .attr("text-anchor", "end")
  .style("font-family", "sans-serif")
  .style("font-size", "24px")
  .style("fill", "#7a7a7a")
  .text("*Suicide, drug overdoses or alcohol-related");

