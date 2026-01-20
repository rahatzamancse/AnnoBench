// D3.js scatterplot replication (no annotations, no labels)

const width = 540;
const height = 270;

const margin = {
  top: 55,
  right: 20,
  bottom: 55,
  left: 70
};

const data = [
  { x: 0.6,  y: 60 },
  { x: 0.7,  y: 35 },
  { x: 1.9,  y: 50 },
  { x: 2.8,  y: 10 },
  { x: 4.8,  y: 30 },
  { x: 1.7,  y: 2.5 },
  { x: 0.6,  y: 0.1 },
  { x: 3.3,  y: 0.3 },
  { x: 1.0,  y: 0.02 },
  { x: 2.1,  y: 0.01 },
  { x: 8.0,  y: 0.01 },
  { x: 15.0, y: 0.2 }
];

const svg = d3.select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Scales
const xScale = d3.scaleLinear()
  .domain([0, 16])
  .range([0, width]);

const yScale = d3.scaleLog()
  .domain([0.01, 100])
  .range([height, 0])
  .base(10);

// Gridlines
g.append("g")
  .call(
    d3.axisBottom(xScale)
      .tickValues([0, 1, 2, 5, 10, 15])
      .tickSize(-height)
      .tickFormat("")
  )
  .attr("transform", `translate(0,${height})`)
  .selectAll("line")
  .attr("stroke", "#e6e6e6");

g.append("g")
  .call(
    d3.axisLeft(yScale)
      .tickValues([0.1, 1, 2, 5, 10, 20, 50, 100])
      .tickSize(-width)
      .tickFormat("")
  )
  .selectAll("line")
  .attr("stroke", "#e6e6e6");

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3.axisBottom(xScale)
      .tickValues([0, 1, 2, 5, 10, 15])
  )
  .selectAll("text")
  .style("font-family", "Arial")
  .style("font-size", "11px")
  .style("fill", "#777");

g.selectAll(".domain")
  .attr("stroke", "#666");

// Y axis
g.append("g")
  .call(
    d3.axisLeft(yScale)
      .tickValues([0.1, 1, 2, 5, 10, 20, 50, 100])
      .tickFormat(d => (d === 100 ? "100%" : d))
      .tickSize(0)
  )
  .selectAll("text")
  .style("font-family", "Arial")
  .style("font-size", "11px")
  .style("fill", "#777");

g.selectAll(".domain").remove();

// Axis titles
svg.append("text")
  .attr("x", margin.left + width / 2)
  .attr("y", height + margin.top + 42)
  .attr("text-anchor", "middle")
  .style("font-family", "Arial")
  .style("font-size", "11px")
  .style("fill", "#777")
  .text("Average number of people infected by each sick person");

svg.append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -(margin.top + height / 2))
  .attr("y", 20)
  .attr("text-anchor", "middle")
  .style("font-family", "Arial")
  .style("font-size", "11px")
  .style("fill", "#777")
  .text("Fatality rate (log scale)");

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 28)
  .attr("text-anchor", "start")
  .style("font-family", "Arial")
  .style("font-size", "16px")
  .style("fill", "#222")
  .text("Here’s how the new coronavirus compares with other infectious");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 46)
  .attr("text-anchor", "start")
  .style("font-family", "Arial")
  .style("font-size", "16px")
  .style("fill", "#222")
  .text("diseases:");

// Points
g.selectAll("circle")
  .data(data)
  .enter()
  .append("circle")
  .attr("cx", d => xScale(d.x))
  .attr("cy", d => yScale(d.y))
  .attr("r", 4)
  .attr("fill", "#F1A92A")
  .attr("stroke", "#F1A92A");

