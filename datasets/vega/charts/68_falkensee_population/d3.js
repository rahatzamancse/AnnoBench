const width = 500;
const height = 250;
const padding = 5;
const margin = { top: 50, right: 20, bottom: 40, left: 60 };

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const data = [
  {year: 1875, population: 1309}, {year: 1890, population: 1558},
  {year: 1910, population: 4512}, {year: 1925, population: 8180},
  {year: 1933, population: 15915}, {year: 1939, population: 24824},
  {year: 1946, population: 28275}, {year: 1950, population: 29189},
  {year: 1964, population: 29881}, {year: 1971, population: 26007},
  {year: 1981, population: 24029}, {year: 1985, population: 23340},
  {year: 1989, population: 22307}, {year: 1990, population: 22087},
  {year: 1991, population: 22139}, {year: 1992, population: 22105},
  {year: 1993, population: 22242}, {year: 1994, population: 22801},
  {year: 1995, population: 24273}, {year: 1996, population: 25640},
  {year: 1997, population: 27393}, {year: 1998, population: 29505},
  {year: 1999, population: 32124}, {year: 2000, population: 33791},
  {year: 2001, population: 35297}, {year: 2002, population: 36179},
  {year: 2003, population: 36829}, {year: 2004, population: 37493},
  {year: 2005, population: 38376}, {year: 2006, population: 39008},
  {year: 2007, population: 39366}, {year: 2008, population: 39821},
  {year: 2009, population: 40179}, {year: 2010, population: 40511},
  {year: 2011, population: 40465}, {year: 2012, population: 40905},
  {year: 2013, population: 41258}, {year: 2014, population: 41777}
];

const annotations = [
  { start: 1933, end: 1945, text: "Nazi Rule", color: "black" },
  { start: 1948, end: 1989, text: "GDR (East Germany)", color: "red" }
];

const yearExtent = d3.extent(data, d => d.year);

const x = d3.scaleLinear()
  .domain(yearExtent)
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.population)]).nice()
  .range([height, 0]);

// Left axis with grid + title
g.append("g")
  .call(d3.axisLeft(y).ticks(5))
  .call(g => g.selectAll(".tick line")
    .clone()
    .attr("x2", width)
    .attr("stroke", "#ddd"))
  .append("text")
  .attr("fill", "black")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2)
  .attr("y", -45)
  .attr("text-anchor", "middle")
  .attr("font-size", 12)
  .text("Population");

// Bottom axis + title
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(15).tickFormat(d3.format("d")))
  .append("text")
  .attr("fill", "black")
  .attr("x", width / 2)
  .attr("y", 35)
  .attr("text-anchor", "middle")
  .attr("font-size", 12)
  .text("Year");

// Annotation rectangles
annotations.forEach(a => {
  g.append("rect")
    .attr("x", x(a.start))
    .attr("width", x(a.end) - x(a.start))
    .attr("y", 0)
    .attr("height", height)
    .attr("fill", a.color)
    .attr("opacity", 0.2);
});

// Line
g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "steelblue")
  .attr("stroke-width", 3)
  .attr("d", d3.line()
    .curve(d3.curveMonotoneX)
    .x(d => x(d.year))
    .y(d => y(d.population)));

// Circles
g.selectAll("circle")
  .data(data)
  .join("circle")
  .attr("cx", d => x(d.year))
  .attr("cy", d => y(d.population))
  .attr("r", 3)
  .attr("fill", "white")
  .attr("stroke", "steelblue")
  .attr("stroke-width", 1.5);

// Title
svg.append("text")
  .attr("x", margin.left + width / 2)
  .attr("y", 20)
  .attr("text-anchor", "middle")
  .attr("font-size", 16)
  .text(`Population of Falkensee from ${yearExtent[0]} to ${yearExtent[1]}`);

// Legend
const legend = g.append("g")
  .attr("transform", "translate(8, 8)");

annotations.forEach((a, i) => {
  const row = legend.append("g")
    .attr("transform", `translate(0, ${i * 20})`);
  row.append("rect")
    .attr("width", 15)
    .attr("height", 15)
    .attr("fill", a.color)
    .attr("opacity", 0.3);
  row.append("text")
    .attr("x", 20)
    .attr("y", 12)
    .attr("font-size", 12)
    .text(a.text);
});
