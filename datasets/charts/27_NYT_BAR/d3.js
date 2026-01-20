// D3.js recreation (no annotations). Assumes d3 is already loaded in the page.

const data = [
  { income: 0, current: 0, older: 3000, younger: 3600 },
  { income: 2500, current: 0, older: 3000, younger: 3600 },
  { income: 5000, current: 350, older: 3000, younger: 3600 },
  { income: 7500, current: 730, older: 3000, younger: 3600 },
  { income: 10000, current: 1110, older: 3000, younger: 3600 },
  { income: 12500, current: 1480, older: 3000, younger: 3600 },
  { income: 19400, current: 1990, older: 3000, younger: 3600 },
  { income: 21000, current: 1990, older: 3000, younger: 3600 },
  { income: 23000, current: 1990, older: 3000, younger: 3600 },
  { income: 30000, current: 1990, older: 3000, younger: 3600 },
  { income: 60000, current: 1990, older: 3000, younger: 3600 },
  { income: 90000, current: 1990, older: 3000, younger: 3600 },
  { income: 112500, current: 1990, older: 3000, younger: 3600 },
  { income: 117500, current: 1990, older: 3000, younger: 3600 },
  { income: 122500, current: 1990, older: 3000, younger: 3600 },
  { income: 127500, current: 1990, older: 2850, younger: 2850 },
  { income: 132500, current: 1990, older: 2840, younger: 2840 },
  { income: 137500, current: 1990, older: 2650, younger: 2650 },
  { income: 142500, current: 1990, older: 2510, younger: 2510 },
  { income: 147500, current: 1990, older: 2510, younger: 2510 },
  { income: 200000, current: 1990, older: 1990, younger: 1990 },
  { income: 205000, current: 1840, older: 1840, younger: 1840 },
  { income: 210000, current: 1690, older: 1690, younger: 1690 },
  { income: 215000, current: 1540, older: 1540, younger: 1540 },
  { income: 220000, current: 1260, older: 1260, younger: 1260 },
  { income: 225000, current: 990, older: 990, younger: 990 },
  { income: 230000, current: 730, older: 730, younger: 730 },
  { income: 235000, current: 470, older: 470, younger: 470 },
  { income: 240000, current: 220, older: 220, younger: 220 }
];

const margin = { top: 58, right: 18, bottom: 22, left: 96 };
const innerWidth = 375;
const innerHeight = 392;
const width = innerWidth + margin.left + margin.right;
const height = innerHeight + margin.top + margin.bottom;

const ticksX = [500, 1000, 1500, 2000, 2500, 3000, 3600];

const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white")
  .style("font-family", "sans-serif");

const titleG = svg.append("g");

// Title
titleG
  .append("text")
  .attr("x", margin.left)
  .attr("y", 18)
  .attr("text-anchor", "start")
  .style("font-size", "14px")
  .style("font-weight", 600)
  .text("How a New Credit Would Look With a Pandemic-Like Expansion");

// Subtitle (two lines)
const subtitle = [
  "Democrats say they are modeling a new child tax credit proposal after the 2021",
  "expansion, but their proposal is likely to be more modest."
];

const subtitleText = titleG
  .append("text")
  .attr("x", margin.left)
  .attr("y", 36)
  .attr("text-anchor", "start")
  .style("font-size", "10.5px")
  .style("fill", "#6a6a6a");

subtitleText
  .selectAll("tspan")
  .data(subtitle)
  .enter()
  .append("tspan")
  .attr("x", margin.left)
  .attr("dy", (d, i) => (i === 0 ? 0 : 13))
  .text(d => d);

const plotG = svg
  .append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear().domain([0, 3600]).range([0, innerWidth]);
const y = d3
  .scaleBand()
  .domain(data.map(d => d.income))
  .range([0, innerHeight])
  .paddingInner(0.12)
  .paddingOuter(0.02);

// Vertical gridlines
plotG
  .append("g")
  .selectAll("line")
  .data(ticksX)
  .enter()
  .append("line")
  .attr("x1", d => x(d))
  .attr("x2", d => x(d))
  .attr("y1", 0)
  .attr("y2", innerHeight)
  .attr("stroke", "#d9d9d9")
  .attr("stroke-width", 1);

// Bars (three layered segments)
const rowG = plotG
  .append("g")
  .selectAll("g")
  .data(data)
  .enter()
  .append("g")
  .attr("transform", d => `translate(0,${y(d.income)})`);

const barH = y.bandwidth();

rowG
  .append("rect")
  .attr("x", x(0))
  .attr("y", 0)
  .attr("width", d => Math.max(0, x(d.current) - x(0)))
  .attr("height", barH)
  .attr("fill", "#8ca19d")
  .attr("stroke", "white")
  .attr("stroke-width", 1);

rowG
  .filter(d => d.older > d.current)
  .append("rect")
  .attr("x", d => x(d.current))
  .attr("y", 0)
  .attr("width", d => Math.max(0, x(d.older) - x(d.current)))
  .attr("height", barH)
  .attr("fill", "#bc8ebc")
  .attr("stroke", "white")
  .attr("stroke-width", 1);

rowG
  .filter(d => d.younger > d.older)
  .append("rect")
  .attr("x", d => x(d.older))
  .attr("y", 0)
  .attr("width", d => Math.max(0, x(d.younger) - x(d.older)))
  .attr("height", barH)
  .attr("fill", "#d2b6d4")
  .attr("stroke", "white")
  .attr("stroke-width", 1);

// Top X axis
const xAxis = d3
  .axisTop(x)
  .tickValues(ticksX)
  .tickSize(0)
  .tickPadding(6)
  .tickFormat(d => `$${d3.format(",")(d)}`);

const xAxisG = plotG.append("g").attr("transform", "translate(0,0)").call(xAxis);

// remove domain line
xAxisG.select(".domain").remove();

// X axis title
plotG
  .append("text")
  .attr("x", 0)
  .attr("y", -34)
  .attr("text-anchor", "start")
  .style("font-size", "11px")
  .style("fill", "#111")
  .text("Credit per child");

// Left Y axis
const yAxis = d3
  .axisLeft(y)
  .tickSize(0)
  .tickPadding(6)
  .tickFormat(d => `$${d3.format(",")(d)}`);

const yAxisG = plotG.append("g").call(yAxis);
yAxisG.select(".domain").remove();

// Y axis title (two lines)
const yTitle = plotG
  .append("text")
  .attr("x", -margin.left + 8)
  .attr("y", 10)
  .attr("text-anchor", "start")
  .style("font-size", "11px")
  .style("fill", "#111");

yTitle.append("tspan").attr("x", -margin.left + 8).attr("dy", 0).text("Single-parent");
yTitle.append("tspan").attr("x", -margin.left + 8).attr("dy", 13).text("income");

