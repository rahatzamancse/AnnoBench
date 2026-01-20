// D3.js recreation of the chart (no annotations, same aesthetics)

const width = 410;
const height = 360;

const margin = {
  top: 60,
  right: 28,
  bottom: 90,
  left: 70
};

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// --------------------
// Data
// --------------------
const data = [
  { day: 0, series: "Covid-19", cases: 0 },
  { day: 5, series: "Covid-19", cases: 0 },
  { day: 10, series: "Covid-19", cases: 0 },
  { day: 15, series: "Covid-19", cases: 0 },
  { day: 18, series: "Covid-19", cases: 300 },
  { day: 20, series: "Covid-19", cases: 1200 },
  { day: 22, series: "Covid-19", cases: 3200 },
  { day: 24, series: "Covid-19", cases: 7000 },
  { day: 26, series: "Covid-19", cases: 12000 },
  { day: 28, series: "Covid-19", cases: 18500 },
  { day: 30, series: "Covid-19", cases: 25000 },
  { day: 32, series: "Covid-19", cases: 31500 },
  { day: 34, series: "Covid-19", cases: 38000 },
  { day: 36, series: "Covid-19", cases: 43500 },
  { day: 38, series: "Covid-19", cases: 47000 },
  { day: 40, series: "Covid-19", cases: 50500 },
  { day: 42, series: "Covid-19", cases: 51500 },
  { day: 44, series: "Covid-19", cases: 52000 },
  { day: 45, series: "Covid-19", cases: 68000 },
  { day: 46, series: "Covid-19", cases: 70000 },
  { day: 47, series: "Covid-19", cases: 72000 },
  { day: 48, series: "Covid-19", cases: 74000 },
  { day: 49, series: "Covid-19", cases: 76000 },
  { day: 50, series: "Covid-19", cases: 78000 },
  { day: 55, series: "Covid-19", cases: 82000 },

  { day: 0, series: "SARS", cases: 0 },
  { day: 10, series: "SARS", cases: 80 },
  { day: 20, series: "SARS", cases: 220 },
  { day: 30, series: "SARS", cases: 520 },
  { day: 40, series: "SARS", cases: 900 },
  { day: 50, series: "SARS", cases: 1400 },
  { day: 60, series: "SARS", cases: 1900 },
  { day: 70, series: "SARS", cases: 2600 },
  { day: 80, series: "SARS", cases: 3600 },
  { day: 90, series: "SARS", cases: 4600 },
  { day: 100, series: "SARS", cases: 5400 },
  { day: 110, series: "SARS", cases: 6000 },
  { day: 120, series: "SARS", cases: 6400 },
  { day: 130, series: "SARS", cases: 6700 },
  { day: 140, series: "SARS", cases: 6900 },
  { day: 150, series: "SARS", cases: 7000 }
];

// --------------------
// Scales
// --------------------
const x = d3.scaleLinear().domain([0, 150]).range([0, width]);
const y = d3.scaleLinear().domain([0, 80000]).range([height, 0]);

const color = d3.scaleOrdinal()
  .domain(["Covid-19", "SARS"])
  .range(["#d61c1c", "#bdbdbd"]);

// --------------------
// Axes
// --------------------
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(
    d3.axisBottom(x)
      .tickValues([20, 40, 60, 80, 100, 120, 140])
      .tickSize(0)
      .tickFormat(d => (d === 20 ? "Day 20" : d))
  )
  .call(g => g.selectAll("text").style("fill", "#7a7a7a").style("font-size", "11px"))
  .call(g => g.select(".domain").attr("stroke", "#333").attr("stroke-width", 1));

g.append("g")
  .call(
    d3.axisLeft(y)
      .tickValues([0, 25000, 50000, 75000])
      .tickSize(0)
      .tickFormat(d3.format(","))
  )
  .call(g => g.selectAll("text").style("fill", "#7a7a7a").style("font-size", "11px"))
  .call(g => g.select(".domain").remove())
  .call(g =>
    g.selectAll(".tick")
      .append("line")
      .attr("x2", width)
      .attr("stroke", "#e6e6e6")
  );

// --------------------
// Lines
// --------------------
const line = d3.line()
  .x(d => x(d.day))
  .y(d => y(d.cases))
  .curve(d3.curveLinear);

["SARS", "Covid-19"].forEach(series => {
  g.append("path")
    .datum(data.filter(d => d.series === series))
    .attr("fill", "none")
    .attr("stroke", color(series))
    .attr("stroke-width", series === "Covid-19" ? 3.2 : 2.2)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", line);
});

// --------------------
// Endpoints
// --------------------
const endpoints = d3.rollups(
  data,
  v => v.sort((a, b) => b.day - a.day)[0],
  d => d.series
).map(d => d[1]);

g.selectAll(".endpoint")
  .data(endpoints)
  .enter()
  .append("circle")
  .attr("cx", d => x(d.day))
  .attr("cy", d => y(d.cases))
  .attr("r", 4.5)
  .attr("fill", d => color(d.series));

// --------------------
// Title
// --------------------
svg.append("text")
  .attr("x", margin.left)
  .attr("y", 30)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "18px")
  .style("font-weight", "700")
  .style("fill", "#111")
  .text("Coronavirus cases have far surpassed the rate of new SARS cases");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", 52)
  .attr("text-anchor", "start")
  .style("font-family", "sans-serif")
  .style("font-size", "18px")
  .style("font-weight", "700")
  .style("fill", "#111")
  .text("in 2003:");

// --------------------
// Labels
// --------------------
g.append("text")
  .attr("x", -2)
  .attr("y", y(75000))
  .attr("text-anchor", "start")
  .style("font-size", "11px")
  .style("fill", "#9a9a9a")
  .text("75,000 reported cases");

g.append("text")
  .attr("x", x(33))
  .attr("y", y(36000))
  .style("font-size", "12px")
  .style("font-weight", "600")
  .style("fill", "#d61c1c")
  .text("Covid-19");

g.append("text")
  .attr("x", x(121))
  .attr("y", y(7600))
  .style("font-size", "12px")
  .style("font-weight", "600")
  .style("fill", "#9a9a9a")
  .text("SARS");

// --------------------
// Bottom notes
// --------------------
svg.append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + 32)
  .style("font-size", "11px")
  .style("font-weight", "700")
  .style("fill", "#111")
  .text("The first day that W.H.O. received reports of the outbreaks");

svg.append("text")
  .attr("x", margin.left)
  .attr("y", height + margin.top + 58)
  .style("font-size", "9.5px")
  .style("fill", "#8a8a8a")
  .selectAll("tspan")
  .data([
    "Notes: The official World Health Organization case count for SARS was delayed at the beginning of the outbreak.",
    "Some cases were suspected but not confirmed; SARS is a diagnosis

