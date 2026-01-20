// D3.js recreation (no text annotations beyond axes)
// Assumes D3 v6+ is loaded on the page.

const W = 1280;
const H = 560;

const margin = { top: 40, right: 170, bottom: 70, left: 90 };
const width = W - margin.left - margin.right;
const height = H - margin.top - margin.bottom;

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", W)
  .attr("height", H)
  .style("background", "white");

const g = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

// --- Data (points only; no text labels) ---
const cloud = [
  { x: 5.0, y: 1390 }, { x: 6.2, y: 1230 }, { x: 7.1, y: 1440 },
  { x: 8.0, y: 1415 }, { x: 8.7, y: 1465 }, { x: 9.2, y: 1350 },
  { x: 9.8, y: 1490 }, { x: 10.5, y: 1325 }, { x: 11.2, y: 1450 },
  { x: 11.9, y: 1405 }, { x: 12.6, y: 1335 }, { x: 13.1, y: 1470 },
  { x: 13.7, y: 1375 }, { x: 14.2, y: 1420 }, { x: 14.9, y: 1280 },
  { x: 15.3, y: 1395 }, { x: 15.9, y: 1440 }, { x: 16.4, y: 1510 },
  { x: 16.9, y: 1400 }, { x: 17.3, y: 1355 }, { x: 17.9, y: 1460 },
  { x: 18.4, y: 1385 }, { x: 18.9, y: 1495 }, { x: 19.4, y: 1425 },
  { x: 19.9, y: 1335 }, { x: 20.3, y: 1475 }, { x: 20.8, y: 1405 },
  { x: 21.2, y: 1525 }, { x: 21.8, y: 1450 }, { x: 22.3, y: 1365 },
  { x: 22.9, y: 1485 }, { x: 23.4, y: 1410 }, { x: 23.9, y: 1345 },
  { x: 24.3, y: 1520 }, { x: 24.9, y: 1460 }, { x: 25.3, y: 1370 },
  { x: 25.9, y: 1445 }, { x: 26.4, y: 1395 }, { x: 27.1, y: 1450 },
  { x: 27.6, y: 1375 }, { x: 28.2, y: 1420 }, { x: 29.1, y: 1440 },
  { x: 30.2, y: 1410 }, { x: 31.0, y: 1365 }, { x: 32.0, y: 1455 },
  { x: 33.1, y: 1470 }, { x: 34.0, y: 1350 }, { x: 35.2, y: 1500 }
];

const sites = [
  { x: 2.0, y: 1110 },
  { x: 3.2, y: 1230 },
  { x: 6.0, y: 1295 },
  { x: 7.0, y: 1360 },
  { x: 10.2, y: 1540 },
  { x: 11.2, y: 1625 },
  { x: 13.6, y: 1560 },
  { x: 11.0, y: 1190 },
  { x: 12.0, y: 1150 },
  { x: 13.8, y: 970 },
  { x: 15.0, y: 1265 },
  { x: 15.8, y: 1340 },
  { x: 16.6, y: 1200 },
  { x: 16.2, y: 1130 },
  { x: 16.4, y: 1475 },
  { x: 18.6, y: 1335 },
  { x: 19.8, y: 1610 },
  { x: 21.0, y: 1585 },
  { x: 23.0, y: 1470 },
  { x: 23.0, y: 1400 },
  { x: 26.8, y: 1290 },
  { x: 28.2, y: 1515 },
  { x: 29.0, y: 1400 },
  { x: 32.0, y: 1360 },
  { x: 34.0, y: 1260 },
  { x: 33.0, y: 1470 },
  { x: 35.0, y: 1510 }
];

// --- Scales ---
const x = d3.scaleLinear().domain([0, 40]).range([0, width]);
const y = d3.scaleLinear().domain([850, 1625]).range([height, 0]);

// --- Dashed horizontal guide rules ---
const guides = [1050, 1300, 1450];
g.append("g")
  .selectAll("line.guide")
  .data(guides)
  .join("line")
  .attr("class", "guide")
  .attr("x1", 0)
  .attr("x2", width)
  .attr("y1", d => y(d))
  .attr("y2", d => y(d))
  .attr("stroke", "#d9d9d9")
  .attr("stroke-width", 1)
  .attr("stroke-dasharray", "4,5");

// --- Points ---
const rSmall = Math.sqrt(55 / Math.PI);   // ~4.2
const rOuter = Math.sqrt(260 / Math.PI);  // ~9.1
const rInner = Math.sqrt(40 / Math.PI);   // ~3.6

// cloud (small black dots)
g.append("g")
  .selectAll("circle.cloud")
  .data(cloud)
  .join("circle")
  .attr("class", "cloud")
  .attr("cx", d => x(d.x))
  .attr("cy", d => y(d.y))
  .attr("r", rSmall)
  .attr("fill", "#111");

// highlighted/selected sites (ring + inner dot)
const siteG = g.append("g");

siteG.selectAll("circle.siteOuter")
  .data(sites)
  .join("circle")
  .attr("class", "siteOuter")
  .attr("cx", d => x(d.x))
  .attr("cy", d => y(d.y))
  .attr("r", rOuter)
  .attr("fill", "white")
  .attr("stroke", "#666")
  .attr("stroke-width", 2);

siteG.selectAll("circle.siteInner")
  .data(sites)
  .join("circle")
  .attr("class", "siteInner")
  .attr("cx", d => x(d.x))
  .attr("cy", d => y(d.y))
  .attr("r", rInner)
  .attr("fill", "#111");

// --- Axes ---
const axisColor = "#cfcfcf";
const font = "sans-serif";

const yAxis = d3.axisLeft(y)
  .tickValues([900, 1000, 1100, 1200, 1300, 1400, 1500, 1600])
  .tickSize(0);

const yAxisG = g.append("g").call(yAxis);

yAxisG.selectAll("text")
  .style("font-family", font)
  .style("font-size", "14px")
  .style("fill", "#111")
  .attr("dy", "0.32em")
  .attr("x", -8);

yAxisG.selectAll("path.domain")
  .attr("stroke", axisColor)
  .attr("stroke-width", 1);

yAxisG.selectAll("line")
  .attr("stroke", axisColor);

// Y-axis title (kept as axis title, not a chart annotation)
g.append("text")
  .attr("x", -70)
  .attr("y", -30)
  .attr("text-anchor", "start")
  .style("font-family", font)
  .style("font-size", "16px")
  .style("font-weight", 400)
  .style("fill", "#111")
  .text("Readability score");

const xAxis = d3.axisBottom(x)
  .tickValues([0, 10, 20, 30, 40])
  .tickSize(0)
  .tickFormat(d => (d === 0 ? "0 minutes to read" : String(d)));

const xAxisG = g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(xAxis);

xAxisG.selectAll("text")
  .style("font-family", font)
  .style("font-size", "14px")
  .style("fill", "#111")
  .attr("dy", "1.2em");

xAxisG.selectAll("path.domain")
  .attr("stroke", axisColor)
  .attr("stroke-width", 1);

xAxisG.selectAll("line")
  .attr("stroke", axisColor);

