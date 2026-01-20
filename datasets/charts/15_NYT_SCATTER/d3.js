// d3.js scatterplot recreation (no name annotations)
// Assumes D3 v6+ is loaded in the HTML.

const data = [
  { salary: 14.5, war: 8.7 },
  { salary: 24.0, war: 9.2 },
  { salary: 25.0, war: 8.0 },
  { salary: 30.0, war: 7.2 },
  { salary: 22.0, war: 6.7 },
  { salary: 18.5, war: 5.8 },
  { salary: 31.0, war: 5.8 },
  { salary: 23.0, war: 5.3 },
  { salary: 23.5, war: 4.9 },
  { salary: 19.5, war: 4.9 },
  { salary: 16.5, war: 4.7 },
  { salary: 16.5, war: 4.5 },
  { salary: 24.5, war: 4.5 },
  { salary: 24.0, war: 4.0 },
  { salary: 24.0, war: 3.7 },
  { salary: 14.5, war: 3.6 },
  { salary: 19.5, war: 3.8 },
  { salary: 21.0, war: 4.2 },
  { salary: 22.0, war: 3.4 },
  { salary: 16.5, war: 3.3 },
  { salary: 17.5, war: 3.0 },
  { salary: 15.0, war: 3.1 },
  { salary: 17.0, war: 2.8 },
  { salary: 13.5, war: 2.8 },
  { salary: 15.0, war: 2.4 },
  { salary: 21.0, war: 3.0 },
  { salary: 26.5, war: 3.0 },
  { salary: 24.5, war: 2.6 },
  { salary: 32.0, war: 2.8 },
  { salary: 34.5, war: 4.1 },
  { salary: 28.0, war: 2.2 },
  { salary: 26.0, war: 1.8 },
  { salary: 27.0, war: 1.2 },
  { salary: 31.0, war: 1.4 },
  { salary: 19.0, war: 2.2 },
  { salary: 20.0, war: 1.7 },
  { salary: 20.0, war: 1.2 },
  { salary: 20.0, war: 0.8 },
  { salary: 25.0, war: 0.8 },
  { salary: 24.0, war: 0.1 },
  { salary: 22.0, war: -0.2 },
  { salary: 25.0, war: -1.0 },
  { salary: 17.0, war: 0.2 },
  { salary: 17.5, war: -0.5 },
  { salary: 15.5, war: 1.5 },
  { salary: 12.5, war: 1.4 },
  { salary: 14.5, war: 1.1 },
  { salary: 15.0, war: 0.9 },
  { salary: 15.0, war: 0.6 }
];

const width = 680;
const height = 470;
const margin = { top: 35, right: 25, bottom: 55, left: 55 };

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// Scales
const x = d3.scaleLinear().domain([5, 35]).range([0, width]);
const y = d3.scaleLinear().domain([-2, 10]).range([height, 0]);

// Gridlines (match Vega-lite axis grid styling)
const xGridVals = [5, 10, 15, 20, 25, 30, 35];
const yGridVals = [-2, 0, 2, 4, 6, 8, 10];

g.append("g")
  .attr("class", "x-grid")
  .call(
    d3
      .axisBottom(x)
      .tickValues(xGridVals)
      .tickSize(-height)
      .tickFormat("")
  )
  .attr("transform", `translate(0,${height})`)
  .call((sel) => sel.select(".domain").remove())
  .call((sel) =>
    sel
      .selectAll("line")
      .attr("stroke", "#e6e6e6")
      .attr("stroke-width", 1)
      .attr("stroke-opacity", 1)
  );

g.append("g")
  .attr("class", "y-grid")
  .call(
    d3
      .axisLeft(y)
      .tickValues(yGridVals)
      .tickSize(-width)
      .tickFormat("")
  )
  .call((sel) => sel.select(".domain").remove())
  .call((sel) =>
    sel
      .selectAll("line")
      .attr("stroke", "#e6e6e6")
      .attr("stroke-width", 1)
      .attr("stroke-opacity", 1)
  );

// Axes
const xAxis = d3
  .axisBottom(x)
  .tickValues(xGridVals)
  .tickSize(4)
  .tickFormat((d) => (d === 5 ? "$5 million" : `$${d}`));

const yAxis = d3.axisLeft(y).tickValues(yGridVals).tickSize(4);

const xAxisG = g
  .append("g")
  .attr("transform", `translate(0,${height})`)
  .call(xAxis);

const yAxisG = g.append("g").call(yAxis);

// Axis styling
[xAxisG, yAxisG].forEach((axisG) => {
  axisG.select(".domain").remove();

  axisG
    .selectAll("text")
    .attr("fill", "#6b6b6b")
    .attr("font-family", "sans-serif")
    .attr("font-size", 11);

  axisG
    .selectAll("line")
    .attr("stroke", "#cfcfcf")
    .attr("stroke-width", 1);
});

// X-axis title (bottom)
g.append("text")
  .attr("x", width / 2)
  .attr("y", height + 55 - 18) // titlePadding ~18
  .attr("text-anchor", "middle")
  .attr("fill", "#6b6b6b")
  .attr("font-family", "sans-serif")
  .attr("font-size", 10)
  .text("AVERAGE YEARLY SALARY DURING CONTRACT");

// Top-left title text
g.append("text")
  .attr("x", 0)
  .attr("y", -10)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "hanging")
  .attr("fill", "#5f5f5f")
  .attr("font-family", "sans-serif")
  .attr("font-size", 12)
  .text("10 AVERAGE YEARLY WAR DURING CONTRACT");

// Horizontal baseline at WAR = 0
g.append("line")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", y(0))
  .attr("y2", y(0))
  .attr("stroke", "#6f6f6f")
  .attr("stroke-width", 1);

// Points
g.selectAll("circle")
  .data(data)
  .enter()
  .append("circle")
  .attr("cx", (d) => x(d.salary))
  .attr("cy", (d) => y(d.war))
  .attr("r", Math.sqrt(85 / Math.PI)) // Vega size ~ area
  .attr("fill", "#4E86B7")
  .attr("fill-opacity", 0.85)
  .attr("stroke", "white")
  .attr("stroke-width", 0.8);

