const width = 500;
const height = 250;
const padding = 5;
const margin = { top: 60, right: 20, bottom: 40, left: 60 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "#fff");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const rawData = [
  {date: "2019-10-01", curr: 4292562, prev: 4044655},
  {date: "2019-11-01", curr: 3892767, prev: 3817267},
  {date: "2019-12-01", curr: 4320042, prev: 3937790},
  {date: "2020-01-01", curr: 3764192, prev: 3560276},
  {date: "2020-02-01", curr: 3620083, prev: 3192656},
  {date: "2020-03-01", curr: 1824676, prev: 4111729},
  {date: "2020-04-01", curr: 259153, prev: 4033516}
];

const parseDate = d3.timeParse("%Y-%m-%d");
const data = rawData.map(d => ({
  date: parseDate(d.date),
  change: d.curr / d.prev - 1
}));

const x = d3.scaleTime()
  .domain(d3.extent(data, d => d.date))
  .range([0, width]);

const y = d3.scaleLinear()
  .domain(d3.extent(data, d => d.change)).nice()
  .range([height, 0]);

// Left axis
g.append("g")
  .call(d3.axisLeft(y)
    .ticks(5)
    .tickFormat(d3.format("+.0%"))
    .tickSize(0))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick").each(function(d) {
    const tick = d3.select(this);
    tick.append("line")
      .attr("x2", width)
      .attr("stroke", d === 0 ? "#888" : "#eee")
      .attr("stroke-dasharray", d === 0 ? "5,4" : "none");
    if (d === 0) tick.select("text").attr("opacity", 0);
  }));

// Y-axis title
g.append("text")
  .attr("x", 1)
  .attr("y", -8)
  .attr("fill", "#555")
  .attr("font-size", 10)
  .text("Change from Prior Year");

// Bottom axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x)
    .tickFormat(d3.timeFormat("%b %Y"))
    .tickSize(0))
  .call(g => g.select(".domain").remove())
  .selectAll("text")
  .attr("fill", "#555")
  .attr("dy", "1.5em");

// Line
g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "steelblue")
  .attr("stroke-width", 3)
  .attr("d", d3.line()
    .x(d => x(d.date))
    .y(d => y(d.change)));

// Dots
g.selectAll("circle")
  .data(data)
  .join("circle")
  .attr("cx", d => x(d.date))
  .attr("cy", d => y(d.change))
  .attr("r", 4)
  .attr("fill", "steelblue");

// Title
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 20)
  .attr("font-size", 14)
  .attr("font-weight", "bold")
  .text("Passenger Traffic at Seattle-Tacoma International Airport, One Year to the Next");

// Subtitle
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 38)
  .attr("font-size", 11)
  .attr("font-style", "italic")
  .attr("fill", "#555")
  .text("Source: Port of Seattle, Airport Statistics");
