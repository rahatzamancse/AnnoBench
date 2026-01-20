// D3.js (v6/v7) recreation of the CPI YoY change chart (no annotation callouts; no gray shaded band)

const data = [
  { date: "2020-01-01", prev: 2.3, value: 2.4 },
  { date: "2020-02-01", prev: 2.4, value: 2.3 },
  { date: "2020-03-01", prev: 2.3, value: 1.5 },
  { date: "2020-04-01", prev: 1.5, value: 0.3 },
  { date: "2020-05-01", prev: 0.3, value: 0.1 },
  { date: "2020-06-01", prev: 0.1, value: 0.6 },
  { date: "2020-07-01", prev: 0.6, value: 0.9 },
  { date: "2020-08-01", prev: 0.9, value: 1.2 },
  { date: "2020-09-01", prev: 1.2, value: 1.3 },
  { date: "2020-10-01", prev: 1.3, value: 1.2 },
  { date: "2020-11-01", prev: 1.2, value: 1.1 },
  { date: "2020-12-01", prev: 1.1, value: 1.2 },
  { date: "2021-01-01", prev: 1.2, value: 1.3 },
  { date: "2021-02-01", prev: 1.3, value: 1.7 },
  { date: "2021-03-01", prev: 1.7, value: 2.6 },
  { date: "2021-04-01", prev: 2.6, value: 4.2 },
  { date: "2021-05-01", prev: 4.2, value: 5.0 }
];

const parseDate = d3.timeParse("%Y-%m-%d");
data.forEach(d => {
  d.t = parseDate(d.date);
  d.dir = d.value >= d.prev ? "rose" : "fell";
  d.y0 = Math.min(d.prev, d.value);
  d.y1 = Math.max(d.prev, d.value);
});

const pinkFill = "#e7bccb";
const pinkStroke = "#c2185b";
const gridCol = "#e6e6e6";

const outerW = 640;
const outerH = 340;
const margin = { left: 55, right: 25, top: 75, bottom: 45 };
const w = outerW - margin.left - margin.right;
const h = outerH - margin.top - margin.bottom;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", outerW)
  .attr("height", outerH)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// --- defs: hatch pattern for "fell" bars
const defs = svg.append("defs");

defs
  .append("pattern")
  .attr("id", "diagHatch")
  .attr("patternUnits", "userSpaceOnUse")
  .attr("width", 8)
  .attr("height", 8)
  .attr("patternTransform", "rotate(45)")
  .append("line")
  .attr("x1", 0)
  .attr("y1", 0)
  .attr("x2", 0)
  .attr("y2", 8)
  .attr("stroke", pinkStroke)
  .attr("stroke-opacity", 0.55)
  .attr("stroke-width", 2);

// --- title
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 20)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "hanging")
  .style("font-family", "sans-serif")
  .style("font-size", "18px")
  .style("font-weight", "700")
  .style("fill", "#222")
  .text("Change in consumer-price index from a year earlier");

// --- legend (top-left under title)
const legend = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${45})`);

legend
  .append("rect")
  .attr("x", 0)
  .attr("y", 4)
  .attr("width", 12)
  .attr("height", 12)
  .attr("fill", pinkFill)
  .attr("opacity", 0.95);

legend
  .append("text")
  .attr("x", 18)
  .attr("y", 5)
  .attr("dominant-baseline", "hanging")
  .style("font-family", "sans-serif")
  .style("font-size", "14px")
  .style("fill", "#555")
  .text("Inflation rose");

const fellKey = legend.append("g").attr("transform", "translate(140,0)");

fellKey
  .append("rect")
  .attr("x", 0)
  .attr("y", 4)
  .attr("width", 12)
  .attr("height", 12)
  .attr("fill", "white");

fellKey
  .append("rect")
  .attr("x", 0)
  .attr("y", 4)
  .attr("width", 12)
  .attr("height", 12)
  .attr("fill", "url(#diagHatch)")
  .attr("opacity", 1);

legend
  .append("text")
  .attr("x", 170)
  .attr("y", 5)
  .attr("dominant-baseline", "hanging")
  .style("font-family", "sans-serif")
  .style("font-size", "14px")
  .style("fill", "#555")
  .text("Inflation fell");

// --- scales
const x = d3
  .scaleBand()
  .domain(data.map(d => +d.t))
  .range([0, w])
  .paddingInner(0.15)
  .paddingOuter(0.05);

const y = d3.scaleLinear().domain([0, 5]).range([h, 0]);

// --- y grid + axis
g.append("g")
  .attr("class", "grid")
  .call(
    d3.axisLeft(y)
      .ticks(5)
      .tickSize(-w)
      .tickFormat("")
  )
  .call(sel => sel.selectAll("line").attr("stroke", gridCol).attr("stroke-opacity", 1))
  .call(sel => sel.select(".domain").remove());

g.append("g")
  .attr("class", "y-axis")
  .call(
    d3.axisLeft(y)
      .ticks(5)
      .tickSize(0)
      .tickFormat(d => (d === 5 ? "" : d.toString()))
  )
  .call(sel => sel.select(".domain").remove())
  .call(sel => sel.selectAll("text")
    .style("font-family", "sans-serif")
    .style("font-size", "12px")
    .style("fill", "#555"))
  .call(sel => sel.selectAll("line").remove());

// small "5%" label near top-left like the source
svg.append("text")
  .attr("x", margin.left - 30)
  .attr("y", margin.top + y(5) - 5)
  .attr("text-anchor", "start")
  .attr("dominant-baseline", "hanging")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#555")
  .text("5%");

// --- x axis (only 2020 and '21)
const tickVals = [parseDate("2020-01-01"), parseDate("2021-01-01")].map(d => +d);

g.append("g")
  .attr("class", "x-axis")
  .attr("transform", `translate(0,${h})`)
  .call(
    d3.axisBottom(x)
      .tickValues(tickVals)
      .tickFormat(v => {
        const dt = new Date(+v);
        const yr = dt.getUTCFullYear();
        return yr === 2020 ? "2020" : "'21";
      })
      .tickSize(4)
      .tickPadding(6)
  )
  .call(sel => sel.select(".domain").attr("stroke", "#444").attr("stroke-width", 1))
  .call(sel => sel.selectAll("line").attr("stroke", "#444"))
  .call(sel => sel.selectAll("text")
    .style("font-family", "sans-serif")
    .style("font-size", "12px")
    .style("fill", "#555"));

// --- target line at 2% + label
g.append("line")
  .attr("x1", 0)
  .attr("x2", w)
  .attr("y1", y(2))
  .attr("y2", y(2))
  .attr("stroke", "#333")
  .attr("stroke-width", 1)
  .attr("stroke-dasharray", "2,3");

g.append("text")
  .attr("x", w / 2)
  .attr("y", y(2))
  .attr("dy", -8)
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "alphabetic")
  .style("font-family", "sans-serif")
  .style("font-size", "12px")
  .style("fill", "#555")
  .text("Target rate: 2%");

// --- bars
const barG = g.append("g");

const bars = barG
  .selectAll("g.bar")
  .data(data)
  .enter()
  .append("g")
  .attr("class", "bar")
  .attr("transform", d => `translate(${x(+d.t)},0)`);

bars
  .append("rect")
  .attr("x", 0)
  .attr("width", x.bandwidth())
  .attr("y", d => y(d.y1))
  .attr("height", d => Math.max(0, y(d.y0) - y(d.y1)))
  .attr("fill", d => (d.dir === "rose" ? pinkFill : "white"))
  .attr("opacity", d => (d.dir === "rose" ? 0.85 : 1));

// overlay hatch ONLY for "fell" bars (clipped to bar bounds)
bars
  .filter(d => d.dir === "fell")
  .append("rect")
  .attr("x", 0)
  .attr("width", x.bandwidth())
  .attr("y", d => y(d.y1))
  .attr("height", d => Math.max(0, y(d.y0) - y(d.y1)))
  .attr("fill", "url(#diagHatch)");

// --- step line (annual inflation)
const line = d3
  .line()
  .x(d => x(+d.t) + x.bandwidth() / 2)
  .y(d => y(d.value))
  .curve(d3.curveStepAfter);

g.append("path")
  .datum(data)
  .attr("d", line)
  .attr("fill", "none")
  .attr("stroke", pinkStroke)
  .attr("stroke-width", 2);

