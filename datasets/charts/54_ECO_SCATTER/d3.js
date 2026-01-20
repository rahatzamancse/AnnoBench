// D3.js recreation of the chart (no annotations). Assumes d3 is loaded globally.

const data = [
  { maker: "Goldman Sachs", yearMade: 2003, overtakeYear: 2041 },
  { maker: "Goldman Sachs", yearMade: 2008, overtakeYear: 2027 },
  { maker: "Goldman Sachs", yearMade: 2009, overtakeYear: 2027 },
  { maker: "Goldman Sachs", yearMade: 2011, overtakeYear: 2026 },
  { maker: "Goldman Sachs", yearMade: 2022, overtakeYear: 2035 },

  { maker: "OECD", yearMade: 2018, overtakeYear: 2025 },
  { maker: "OECD", yearMade: 2021, overtakeYear: 2030 },

  { maker: "EIU", yearMade: 2012, overtakeYear: 2021 },
  { maker: "EIU", yearMade: 2014, overtakeYear: 2024 },
  { maker: "EIU", yearMade: 2015, overtakeYear: 2032 },
  { maker: "EIU", yearMade: 2020, overtakeYear: 2029 },
  { maker: "EIU", yearMade: 2021, overtakeYear: 2032 },
  { maker: "EIU", yearMade: 2022, overtakeYear: 2037 },
  { maker: "EIU", yearMade: 2023, overtakeYear: 2039 },

  { maker: "The Economist", yearMade: 2010, overtakeYear: 2019 }
];

const colors = new Map([
  ["Goldman Sachs", "#6b6a58"],
  ["OECD", "#bdb9ad"],
  ["EIU", "#f44336"],
  ["The Economist", "#f3a3a4"]
]);

const W = 1472;
const H = 768;

const margin = { top: 180, right: 125, bottom: 140, left: 70 };
const innerW = W - margin.left - margin.right;
const innerH = H - margin.top - margin.bottom;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", W)
  .attr("height", H)
  .attr("viewBox", `0 0 ${W} ${H}`)
  .style("background", "white")
  .style("font-family", "sans-serif");

const x = d3.scaleLinear().domain([2003, 2023]).range([0, innerW]);
const y = d3.scaleLinear().domain([2015, 2045]).range([innerH, 0]);

const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

// ---- Title block (top) ----
svg
  .append("rect")
  .attr("x", 52)
  .attr("y", 18)
  .attr("width", 92)
  .attr("height", 8)
  .attr("fill", "#e11c1c");

svg
  .append("text")
  .attr("x", 52)
  .attr("y", 58)
  .attr("font-size", 36)
  .attr("font-weight", 700)
  .attr("fill", "#000")
  .text("(Probably) right the first time");

svg
  .append("text")
  .attr("x", 52)
  .attr("y", 102)
  .attr("font-size", 34)
  .attr("font-weight", 400)
  .attr("fill", "#000")
  .text("Forecasts of year China’s GDP will overtake the United States’");

// Divider line under header area
svg
  .append("line")
  .attr("x1", margin.left)
  .attr("x2", W - margin.right + 10)
  .attr("y1", margin.top)
  .attr("y2", margin.top)
  .attr("stroke", "#d8d8d8")
  .attr("stroke-width", 2);

// ---- Legend (manual, matches layout) ----
const legendY = 142;
svg
  .append("text")
  .attr("x", 52)
  .attr("y", legendY)
  .attr("font-size", 26)
  .attr("font-weight", 500)
  .attr("fill", "#000")
  .attr("dominant-baseline", "middle")
  .text("Made by:");

const legend = svg.append("g").attr("transform", `translate(${155},${legendY})`);

function legendItem(g0, x0, y0, label, color, italic = false) {
  g0.append("circle").attr("cx", x0).attr("cy", y0).attr("r", 7.5).attr("fill", color);
  g0
    .append("text")
    .attr("x", x0 + 18)
    .attr("y", y0 + 1)
    .attr("font-size", 26)
    .attr("fill", "#000")
    .attr("dominant-baseline", "middle")
    .style("font-style", italic ? "italic" : "normal")
    .text(label);
}

legendItem(legend, 0, -18, "Goldman Sachs", colors.get("Goldman Sachs"));
legendItem(legend, 0, 18, "OECD", colors.get("OECD"));
legendItem(legend, 240, -18, "EIU", colors.get("EIU"));
legendItem(legend, 240, 18, "The Economist", colors.get("The Economist"), true);

// ---- Right-side header label ----
svg
  .append("text")
  .attr("x", W - margin.right + 5)
  .attr("y", margin.top - 30)
  .attr("font-size", 28)
  .attr("font-weight", 600)
  .attr("fill", "#000")
  .attr("text-anchor", "end")
  .text("Predicted overtake year");

// ---- Gridlines (horizontal) ----
const yTicks = [2015, 2020, 2025, 2030, 2035, 2040, 2045];

g.append("g")
  .selectAll("line.grid")
  .data(yTicks)
  .join("line")
  .attr("class", "grid")
  .attr("x1", 0)
  .attr("x2", innerW)
  .attr("y1", (d) => y(d))
  .attr("y2", (d) => y(d))
  .attr("stroke", "#d8d8d8")
  .attr("stroke-width", 1);

// ---- Axes ----
const allYears = d3.range(2003, 2024);

const xAxis = d3
  .axisBottom(x)
  .tickValues(allYears)
  .tickSize(12)
  .tickPadding(14)
  .tickFormat((d) => {
    if (d === 2003) return "2003";
    if (d % 5 === 0 || d === 2023) return String(d).slice(2);
    return "";
  });

const xAxisG = g
  .append("g")
  .attr("transform", `translate(0,${innerH})`)
  .call(xAxis);

xAxisG.selectAll(".domain").attr("stroke", "#000").attr("stroke-width", 2);
xAxisG.selectAll(".tick line").attr("stroke", "#000").attr("stroke-width", 2);
xAxisG.selectAll(".tick text").attr("fill", "#000").attr("font-size", 28);

g.append("text")
  .attr("x", innerW / 2)
  .attr("y", innerH + 78)
  .attr("text-anchor", "middle")
  .attr("font-size", 30)
  .attr("font-weight", 500)
  .attr("fill", "#000")
  .text("Year forecast was made");

const yAxis = d3
  .axisRight(y)
  .tickValues(yTicks)
  .tickSize(0)
  .tickPadding(12)
  .tickFormat((d) => d);

const yAxisG = g.append("g").attr("transform", `translate(${innerW},0)`).call(yAxis);
yAxisG.selectAll(".domain").remove();
yAxisG.selectAll(".tick text").attr("fill", "#000").attr("font-size", 30);

// ---- Trend line (kernel-smoothed) ----
function kernelRegress(x0, pts, bw) {
  // Gaussian kernel regression for y(x0)
  let num = 0;
  let den = 0;
  for (const p of pts) {
    const u = (x0 - p.yearMade) / bw;
    const w = Math.exp(-0.5 * u * u);
    num += w * p.overtakeYear;
    den += w;
  }
  return den === 0 ? NaN : num / den;
}

const bw = 2.6;
const yearsForLine = d3.range(2003, 2023.001, 0.15);
const linePts = yearsForLine.map((yr) => ({
  yearMade: yr,
  overtakeYear: kernelRegress(yr, data, bw)
}));

const lineGen = d3
  .line()
  .defined((d) => Number.isFinite(d.overtakeYear))
  .x((d) => x(d.yearMade))
  .y((d) => y(d.overtakeYear))
  .curve(d3.curveMonotoneX);

g.append("path")
  .datum(linePts)
  .attr("d", lineGen)
  .attr("fill", "none")
  .attr("stroke", "#b6b6b6")
  .attr("stroke-width", 6)
  .attr("stroke-linecap", "round")
  .attr("stroke-linejoin", "round");

// ---- Points ----
g.append("g")
  .selectAll("circle.dot")
  .data(data)
  .join("circle")
  .attr("class", "dot")
  .attr("cx", (d) => x(d.yearMade))
  .attr("cy", (d) => y(d.overtakeYear))
  .attr("r", 9.5)
  .attr("fill", (d) => colors.get(d.maker));

// ---- Sources footer ----
svg
  .append("text")
  .attr("x", 52)
  .attr("y", H - 42)
  .attr("font-size", 26)
  .attr("fill", "#8c8c8c")
  .text("Sources: Goldman Sachs; OECD; EIU; The Economist");

