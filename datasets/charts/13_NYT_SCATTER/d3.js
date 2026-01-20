// D3.js scatterplot replication (no country text annotations)
// Assumes D3 v6+ is available globally as `d3`.

const data = [
  { guns_m: 280, shooters: 90 },

  { guns_m: 3, shooters: 24 },
  { guns_m: 18, shooters: 18 },
  { guns_m: 46, shooters: 10 },
  { guns_m: 60, shooters: 5 },

  { guns_m: 1.5, shooters: 3.0 },
  { guns_m: 2.2, shooters: 2.5 },
  { guns_m: 3.0, shooters: 4.0 },
  { guns_m: 4.2, shooters: 2.0 },
  { guns_m: 5.5, shooters: 6.0 },
  { guns_m: 6.5, shooters: 1.2 },
  { guns_m: 7.8, shooters: 3.8 },
  { guns_m: 9.0, shooters: 2.2 },
  { guns_m: 10.5, shooters: 7.0 },
  { guns_m: 12.0, shooters: 4.8 },
  { guns_m: 13.5, shooters: 2.8 },
  { guns_m: 14.8, shooters: 5.5 },
  { guns_m: 16.0, shooters: 1.8 },
  { guns_m: 17.2, shooters: 6.8 },
  { guns_m: 19.0, shooters: 3.2 },
  { guns_m: 21.0, shooters: 2.0 },
  { guns_m: 23.0, shooters: 4.2 },
  { guns_m: 25.0, shooters: 1.0 },
  { guns_m: 28.0, shooters: 3.0 },
  { guns_m: 31.0, shooters: 2.2 },
  { guns_m: 35.0, shooters: 1.5 }
];

const margin = { top: 28, right: 20, bottom: 44, left: 70 };
const width = 560;
const height = 400;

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

const x = d3.scaleLinear().domain([0, 300]).range([0, width]);
const y = d3.scaleLinear().domain([0, 100]).range([height, 0]);

// Gridlines (very light)
g.append("g")
  .attr("class", "grid grid-x")
  .call(
    d3
      .axisBottom(x)
      .tickValues([100, 200, 300])
      .tickSize(height)
      .tickFormat("")
  )
  .call((sel) => sel.select(".domain").remove())
  .call((sel) =>
    sel
      .selectAll("line")
      .attr("stroke", "#efefef")
      .attr("stroke-width", 1)
  );

g.append("g")
  .attr("class", "grid grid-y")
  .call(
    d3
      .axisLeft(y)
      .tickValues([40, 60, 80, 100])
      .tickSize(-width)
      .tickFormat("")
  )
  .call((sel) => sel.select(".domain").remove())
  .call((sel) =>
    sel
      .selectAll("line")
      .attr("stroke", "#efefef")
      .attr("stroke-width", 1)
  );

// Axes
const xAxis = g
  .append("g")
  .attr("class", "axis axis-x")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3
      .axisBottom(x)
      .tickValues([100, 200, 300])
      .tickSize(3)
      .tickFormat((d) => d) // we’ll replace with tspans below
  );

xAxis.selectAll("path.domain").attr("stroke", "#dcdcdc");
xAxis.selectAll("line").attr("stroke", "#dcdcdc");
xAxis
  .selectAll("text")
  .attr("fill", "#9a9a9a")
  .attr("font-size", 11);

// Make x tick labels two-line: "100 million" + "guns"
xAxis.selectAll(".tick text").each(function (d) {
  const t = d3.select(this);
  t.text(null);

  t.append("tspan")
    .attr("x", 0)
    .attr("dy", 0)
    .text(`${d} million`);

  t.append("tspan")
    .attr("x", 0)
    .attr("dy", 12)
    .text("guns");
});

const yAxis = g
  .append("g")
  .attr("class", "axis axis-y")
  .call(
    d3
      .axisLeft(y)
      .tickValues([40, 60, 80, 100])
      .tickSize(3)
      .tickFormat((d) => d)
  );

yAxis.selectAll("path.domain").attr("stroke", "#dcdcdc");
yAxis.selectAll("line").attr("stroke", "#dcdcdc");
yAxis
  .selectAll("text")
  .attr("fill", "#9a9a9a")
  .attr("font-size", 11);

// Title and small descriptor at top-left (in the left margin area)
svg
  .append("text")
  .attr("x", margin.left - 52) // matches Vega placement (-52 from plot origin)
  .attr("y", margin.top - 18)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "hanging")
  .attr("font-size", 14)
  .attr("fill", "#222222")
  .text("Graph A");

const ms = svg
  .append("text")
  .attr("x", margin.left - 52)
  .attr("y", margin.top + 2)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "hanging")
  .attr("font-size", 11)
  .attr("fill", "#9a9a9a");

ms.append("tspan").attr("x", margin.left - 52).attr("dy", 0).text("mass");
ms.append("tspan").attr("x", margin.left - 52).attr("dy", 12).text("shooters");

// Points
g.append("g")
  .selectAll("circle")
  .data(data)
  .join("circle")
  .attr("cx", (d) => x(d.guns_m))
  .attr("cy", (d) => y(d.shooters))
  .attr("r", Math.sqrt(60 / Math.PI)) // approximate Vega/VL size=60
  .attr("fill", "#c85a57")
  .attr("stroke", "#c85a57");

