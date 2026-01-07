// D3.js recreation (no annotations)

// ---- Data (approx. from original graphic) ----
const data = [
  { month: "JAN.",  total: 0.3, used: 0.02, capType: "other" },
  { month: "FEB.",  total: 0.4, used: 0.03, capType: "other" },
  { month: "MARCH", total: 0.6, used: 0.02, capType: "spring" },
  { month: "APRIL", total: 0.8, used: 0.28, capType: "spring" },
  { month: "MAY",   total: 0.6, used: 0.22, capType: "spring" },
  { month: "JUNE",  total: 0.9, used: 0.34, capType: "spring" },
  { month: "JULY",  total: 0.5, used: 0.02, capType: "spring" },
  { month: "AUG.",  total: 0.3, used: 0.04, capType: "other" },
  { month: "SEPT.", total: 0.4, used: 0.02, capType: "other" }
].map(d => ({ ...d, excluding: d.total - d.used }));

// ---- Layout ----
const width = 560;
const height = 430;
const margin = { top: 70, right: 18, bottom: 58, left: 68 };
const innerW = width - margin.left - margin.right;
const innerH = height - margin.top - margin.bottom;

// ---- Colors ----
const cBase = "#e9e9e9";
const cSpring = "#f7da86";
const cOther = "#9fb6bc";
const gridColor = "#dedede";
const textGray = "#4a4a4a";

// ---- SVG ----
const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white")
  .style("font-family", "sans-serif");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// ---- Title + Subtitle ----
svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 32)
  .attr("text-anchor", "start")
  .style("font-size", "22px")
  .style("font-weight", 600)
  .style("fill", "#111")
  .text("Used cars and trucks drove spring inflation spike");

svg
  .append("text")
  .attr("x", margin.left)
  .attr("y", 54)
  .attr("text-anchor", "start")
  .style("font-size", "13px")
  .style("fill", textGray)
  .text("Change in consumer price index from prior month, seasonally adjusted");

// ---- Scales ----
const x = d3
  .scaleBand()
  .domain(data.map(d => d.month))
  .range([0, innerW])
  .paddingInner(0.45)
  .paddingOuter(0.12);

const y = d3
  .scaleLinear()
  .domain([0, 0.95])
  .range([innerH, 0]);

// ---- Gridlines + Y axis labels ----
const yTicks = [0, 0.25, 0.5, 0.75];

g.append("g")
  .selectAll("line.grid")
  .data(yTicks)
  .join("line")
  .attr("class", "grid")
  .attr("x1", 0)
  .attr("x2", innerW)
  .attr("y1", d => y(d))
  .attr("y2", d => y(d))
  .attr("stroke", gridColor)
  .attr("stroke-width", 1);

const yAxis = g.append("g");

yAxis
  .selectAll("text.ytick")
  .data(yTicks)
  .join("text")
  .attr("class", "ytick")
  .attr("x", -14)
  .attr("y", d => y(d))
  .attr("dy", "0.35em")
  .attr("text-anchor", "end")
  .style("font-size", "12px")
  .style("fill", textGray)
  .text(d => (d === 0 ? "0" : d3.format(".2f")(d).replace(/0$/, ""))); // 0.50 -> 0.5-ish

// ---- X axis labels ----
g.append("g")
  .selectAll("text.xtick")
  .data(data.map(d => d.month))
  .join("text")
  .attr("class", "xtick")
  .attr("x", d => x(d) + x.bandwidth() / 2)
  .attr("y", innerH + 26)
  .attr("text-anchor", "middle")
  .style("font-size", "12px")
  .style("fill", "#111")
  .text(d => d);

// ---- Bars: base (excluding used vehicles) ----
g.append("g")
  .selectAll("rect.base")
  .data(data)
  .join("rect")
  .attr("class", "base")
  .attr("x", d => x(d.month))
  .attr("width", x.bandwidth())
  .attr("y", d => y(d.excluding))
  .attr("height", d => y(0) - y(d.excluding))
  .attr("fill", cBase);

// ---- Bars: cap (used vehicles component) ----
g.append("g")
  .selectAll("rect.cap")
  .data(data)
  .join("rect")
  .attr("class", "cap")
  .attr("x", d => x(d.month))
  .attr("width", x.bandwidth())
  .attr("y", d => y(d.total))
  .attr("height", d => y(d.excluding) - y(d.total))
  .attr("fill", d => (d.capType === "spring" ? cSpring : cOther));

// ---- Value labels above bars ----
g.append("g")
  .selectAll("text.val")
  .data(data)
  .join("text")
  .attr("class", "val")
  .attr("x", d => x(d.month) + x.bandwidth() / 2)
  .attr("y", d => y(d.total) - 8)
  .attr("text-anchor", "middle")
  .style("font-size", "14px")
  .style("fill", "#111")
  .text(d => `${d3.format(".1f")(d.total)}%`);

// ---- Center italic label ----
g.append("text")
  .attr("x", innerW / 2)
  // place a bit above baseline like original (over lower third)
  .attr("y", y(0.12))
  .attr("text-anchor", "middle")
  .style("font-size", "16px")
  .style("font-style", "italic")
  .style("letter-spacing", "2px")
  .style("fill", "#8a8a8a")
  .text("INFLATION EXCLUDING USED VEHICLES");

// ---- Footer ----
svg.append("text")
  .attr("x", margin.left)
  .attr("y", height - 14)
  .attr("text-anchor", "start")
  .style("font-size", "12px")
  .style("fill", "#333")
  .text("Source: Bureau of Labor Statistics");

svg.append("text")
  .attr("x", width - margin.right)
  .attr("y", height - 14)
  .attr("text-anchor", "end")
  .style("font-size", "12px")
  .style("fill", "#333")
  .text("THE WASHINGTON POST");

