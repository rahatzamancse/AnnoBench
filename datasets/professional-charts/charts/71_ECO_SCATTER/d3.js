const data = [
  { price: 3.2, damage: -3 },
  { price: 3.5, damage: -2 },
  { price: 3.5, damage: -4 },
  { price: 3.8, damage: -2.5 },
  { price: 4.0, damage: -3 },
  { price: 4.0, damage: -1.5 },
  { price: 4.2, damage: -3.5 },
  { price: 4.5, damage: 8 },
  { price: 4.5, damage: -3 },
  { price: 4.8, damage: 5 },
  { price: 5.0, damage: -2 },
  { price: 5.2, damage: 30 },
  { price: 5.0, damage: 20 },
  { price: 5.5, damage: 4 },
  { price: 5.5, damage: 3 },
  { price: 5.5, damage: -2 },
  { price: 6.0, damage: 2 },
  { price: 6.5, damage: -1 },
  { price: 7.0, damage: 16 },
  { price: 7.0, damage: -1 },
  { price: 7.2, damage: 0 },
  { price: 7.5, damage: 1 },
  { price: 7.5, damage: -1 },
  { price: 7.5, damage: 0 },
  { price: 8.0, damage: -1 },
  { price: 8.0, damage: 5 },
  { price: 8.2, damage: 5 },
  { price: 8.5, damage: -8 },
  { price: 8.5, damage: 3 },
  { price: 8.5, damage: 5 },
  { price: 9.0, damage: -3 },
  { price: 9.0, damage: 3 },
  { price: 9.0, damage: -2 },
  { price: 9.5, damage: -3 },
  { price: 9.5, damage: -2 },
  { price: 10.0, damage: -3 },
  { price: 10.0, damage: 3 },
  { price: 10.5, damage: -3 },
  { price: 11.0, damage: -3 },
  { price: 11.5, damage: -3.5 },
  { price: 12.0, damage: -5 },
  { price: 12.0, damage: -6 }
];

const margin = { top: 50, right: 100, bottom: 60, left: 50 };
const width = 700;
const height = 420;
const outerWidth = width + margin.left + margin.right;
const outerHeight = height + margin.top + margin.bottom;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", outerWidth)
  .attr("height", outerHeight)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear().domain([2, 13]).range([0, width]);
const y = d3.scaleLinear().domain([-12, 32]).range([height, 0]);

// Horizontal gridlines
const yTicks = [-10, 0, 10, 20, 30];
g.append("g")
  .selectAll("line")
  .data(yTicks)
  .join("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", (d) => y(d))
  .attr("y2", (d) => y(d))
  .attr("stroke", (d) => (d === 0 ? "#bbb" : "#e8e8e8"))
  .attr("stroke-width", (d) => (d === 0 ? 1.2 : 0.8));

// Y-axis tick labels on right side
g.append("g")
  .selectAll("text")
  .data(yTicks)
  .join("text")
  .attr("x", width + 8)
  .attr("y", (d) => y(d))
  .attr("dy", "0.35em")
  .attr("fill", "#888")
  .attr("font-size", 12)
  .attr("font-family", "sans-serif")
  .text((d) => d);

// X-axis
const xTicks = [4, 6, 8, 10, 12];
g.append("g")
  .selectAll("text")
  .data(xTicks)
  .join("text")
  .attr("x", (d) => x(d))
  .attr("y", height + 20)
  .attr("text-anchor", "middle")
  .attr("fill", "#888")
  .attr("font-size", 12)
  .attr("font-family", "sans-serif")
  .text((d) => d);

// Scatter points
g.append("g")
  .selectAll("circle")
  .data(data)
  .join("circle")
  .attr("cx", (d) => x(d.price))
  .attr("cy", (d) => y(d.damage))
  .attr("r", 5)
  .attr("fill", "#e3645a")
  .attr("fill-opacity", 0.55)
  .attr("stroke", "none");

// Title
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 20)
  .attr("font-size", 16)
  .attr("font-weight", "bold")
  .attr("fill", "#222")
  .attr("font-family", "sans-serif")
  .text("Kahramanmaras, share of buildings probably damaged compared with expected*, %");

// X-axis label
g.append("text")
  .attr("x", width / 2)
  .attr("y", height + 45)
  .attr("text-anchor", "middle")
  .attr("font-size", 13)
  .attr("fill", "#333")
  .attr("font-weight", "bold")
  .attr("font-family", "sans-serif")
  .text("Price per square metre, lira, \u2018000");

// Footnote
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", outerHeight - 8)
  .attr("font-size", 11)
  .attr("fill", "#999")
  .attr("font-family", "sans-serif")
  .text("*Based on average building footprint");
