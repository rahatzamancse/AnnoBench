// d3 v6+
// Assumes the HTML loads d3 and then this script, with an empty <body>.

const data = [
  { date: "2020-01-04", claims_m: 0.214 },
  { date: "2020-01-11", claims_m: 0.205 },
  { date: "2020-01-18", claims_m: 0.204 },
  { date: "2020-01-25", claims_m: 0.216 },
  { date: "2020-02-01", claims_m: 0.202 },
  { date: "2020-02-08", claims_m: 0.202 },
  { date: "2020-02-15", claims_m: 0.208 },
  { date: "2020-02-22", claims_m: 0.201 },
  { date: "2020-02-29", claims_m: 0.215 },
  { date: "2020-03-07", claims_m: 0.211 },
  { date: "2020-03-14", claims_m: 0.281 },
  { date: "2020-03-21", claims_m: 3.307 },
  { date: "2020-03-28", claims_m: 6.867 },
  { date: "2020-04-04", claims_m: 6.615 },
  { date: "2020-04-11", claims_m: 5.237 },
  { date: "2020-04-18", claims_m: 4.442 },
  { date: "2020-04-25", claims_m: 3.846 },
  { date: "2020-05-02", claims_m: 3.169 },
  { date: "2020-05-09", claims_m: 2.687 },
  { date: "2020-05-16", claims_m: 2.446 },
  { date: "2020-05-23", claims_m: 2.125 },
  { date: "2020-05-30", claims_m: 1.877 },
  { date: "2020-06-06", claims_m: 1.542 },
  { date: "2020-06-13", claims_m: 1.508 },
  { date: "2020-06-20", claims_m: 1.475 },
  { date: "2020-06-27", claims_m: 1.427 },
  { date: "2020-07-04", claims_m: 1.385 },
  { date: "2020-07-11", claims_m: 1.3 }
].map((d) => ({ ...d, d: new Date(d.date + "T00:00:00Z") }));

// --- Layout ---
const W = 560;
const H = 390;
const margin = { top: 55, right: 20, bottom: 75, left: 60 };

const outerW = W + margin.left + margin.right;
const outerH = H + margin.top + margin.bottom;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", outerW)
  .attr("height", outerH)
  .style("background", "white");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 28)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "20px")
  .style("font-weight", "700")
  .style("fill", "#111")
  .text("U.S. initial claims for unemployment insurance in 2020");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// --- Scales ---
const x = d3
  .scaleTime()
  .domain(d3.extent(data, (d) => d.d))
  .range([0, W]);

const y = d3.scaleLinear().domain([0, 7]).range([H, 0]);

// --- Y gridlines ---
g.append("g")
  .attr("class", "y-grid")
  .call(
    d3
      .axisLeft(y)
      .tickValues([0, 1, 2, 3, 4, 5, 6, 7])
      .tickSize(-W)
      .tickFormat("")
  )
  .call((sel) => sel.select(".domain").remove())
  .call((sel) =>
    sel
      .selectAll("line")
      .attr("stroke", "#E8E8E8")
      .attr("stroke-width", 1)
  );

// --- Y axis ---
const yAxis = g.append("g").attr("class", "y-axis").call(
  d3
    .axisLeft(y)
    .tickValues([0, 1, 2, 3, 4, 5, 6, 7])
    .tickSize(0)
    .tickPadding(10)
    .tickFormat((v) => (v === 0 ? "0" : `${v} million`))
);

yAxis.select(".domain").remove();
yAxis
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "13px")
  .style("fill", "#333333");
yAxis.selectAll("line").remove();

// --- X axis (bottom) ---
// Use the exact label positions seen in the figure.
const xTickDates = [
  new Date("2020-01-04T00:00:00Z"),
  new Date("2020-02-01T00:00:00Z"),
  new Date("2020-03-07T00:00:00Z"),
  new Date("2020-04-04T00:00:00Z"),
  new Date("2020-05-02T00:00:00Z"),
  new Date("2020-06-06T00:00:00Z"),
  new Date("2020-07-04T00:00:00Z")
];

const xLabels = new Map([
  [xTickDates[0].toISOString(), "Jan.\n2020"],
  [xTickDates[1].toISOString(), "Feb."],
  [xTickDates[2].toISOString(), "March"],
  [xTickDates[3].toISOString(), "April"],
  [xTickDates[4].toISOString(), "May"],
  [xTickDates[5].toISOString(), "June"],
  [xTickDates[6].toISOString(), "July"]
]);

const xAxis = g
  .append("g")
  .attr("class", "x-axis")
  .attr("transform", `translate(0,${H})`)
  .call(
    d3
      .axisBottom(x)
      .tickValues(xTickDates)
      .tickSize(0)
      .tickPadding(12)
      .tickFormat((d) => xLabels.get(d.toISOString()) || "")
  );

xAxis
  .selectAll("text")
  .style("font-family", "sans-serif")
  .style("font-size", "13px")
  .style("fill", "#333333")
  .style("white-space", "pre") // allow \n
  .attr("dy", "0.8em");

xAxis.selectAll("line").remove();

xAxis
  .select(".domain")
  .attr("stroke", "#222222")
  .attr("stroke-width", 2);

// --- Bars ---
// Key: fixed pixel width to match the reference's thicker bars
const barW = 14;

g.append("g")
  .selectAll("rect")
  .data(data)
  .enter()
  .append("rect")
  .attr("x", (d) => x(d.d) - barW / 2)
  .attr("y", (d) => y(d.claims_m))
  .attr("width", barW)
  .attr("height", (d) => y(0) - y(d.claims_m))
  .attr("fill", "#F3D78A")
  .attr("stroke", "#8B6B3F")
  .attr("stroke-width", 1);

// --- Footnotes ---
svg
  .append("text")
  .attr("x", 12)
  .attr("y", outerH - 38)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#333333")
  .text("Note: Seasonally adjusted");

svg
  .append("text")
  .attr("x", 12)
  .attr("y", outerH - 22)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#333333")
  .text("Source: Labor Department");

svg
  .append("text")
  .attr("x", outerW - 12)
  .attr("y", outerH - 22)
  .attr("text-anchor", "end")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#333333")
  .text("THE WASHINGTON POST");

