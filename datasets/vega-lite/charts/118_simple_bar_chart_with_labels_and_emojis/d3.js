const width = 400;
const yStep = 20;
const data = [
  {name: "\u{1F34A}", count: 21}, {name: "\u{1F347}", count: 13},
  {name: "\u{1F34F}", count: 8}, {name: "\u{1F34C}", count: 5},
  {name: "\u{1F350}", count: 3}, {name: "\u{1F34B}", count: 2},
  {name: "\u{1F34E}", count: 1}, {name: "\u{1F349}", count: 1}
];

const yDomain = data.slice().sort((a, b) => b.count - a.count).map(d => d.name);
const n = yDomain.length;
const height = (n - 0.1 + 0.1) * yStep;
const margin = {top: 5, right: 80, bottom: 25, left: 30};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const maxCount = d3.max(data, d => d.count);
const x = d3.scaleLinear()
  .domain([0, maxCount]).nice()
  .range([0, width]);

const y = d3.scaleBand()
  .domain(yDomain)
  .range([0, height])
  .paddingInner(0.1)
  .paddingOuter(0.05);

const color = d3.scaleSequential(d3.interpolateBlues)
  .domain([d3.min(data, d => d.count), maxCount]);

g.append("g")
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
  .attr("transform", `translate(0,${height})`)
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.selectAll(".bar")
  .data(data)
  .join("rect")
  .attr("x", 0)
  .attr("y", d => y(d.name))
  .attr("width", d => x(d.count))
  .attr("height", y.bandwidth())
  .attr("fill", d => color(d.count));

g.selectAll(".label")
  .data(data)
  .join("text")
  .attr("x", d => x(d.count) - 4)
  .attr("y", d => y(d.name) + y.bandwidth() / 2)
  .attr("text-anchor", "end")
  .attr("dominant-baseline", "middle")
  .attr("font-size", 10)
  .attr("fill", d => d.count > 10 ? "white" : "black")
  .text(d => d.count);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)));

g.append("g")
  .call(d3.axisLeft(y));

const legendHeight = Math.min(height, 200);
const legendWidth = 15;
const legendX = width + 20;
const legendScale = d3.scaleLinear()
  .domain(color.domain())
  .range([legendHeight, 0]);

const legendAxis = d3.axisRight(legendScale).ticks(5);

const defs = svg.append("defs");
const gradient = defs.append("linearGradient")
  .attr("id", "color-gradient")
  .attr("x1", "0%").attr("y1", "100%")
  .attr("x2", "0%").attr("y2", "0%");
gradient.append("stop").attr("offset", "0%").attr("stop-color", color(color.domain()[0]));
gradient.append("stop").attr("offset", "100%").attr("stop-color", color(color.domain()[1]));

const lg = svg.append("g")
  .attr("transform", `translate(${margin.left + legendX},${margin.top})`);
lg.append("rect")
  .attr("width", legendWidth).attr("height", legendHeight)
  .style("fill", "url(#color-gradient)");
lg.append("g")
  .attr("transform", `translate(${legendWidth},0)`)
  .call(legendAxis);
lg.append("text")
  .attr("x", 0).attr("y", -8)
  .attr("font-size", 10)
  .text("Number of fruit");
