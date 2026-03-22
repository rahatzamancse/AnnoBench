const rawData = [
  {x: 0.01}, {x: 0.1}, {x: 1}, {x: 1}, {x: 1}, {x: 1},
  {x: 10}, {x: 10}, {x: 100}, {x: 500}, {x: 800}
];

const width = 300, height = 300;
const margin = {top: 10, right: 20, bottom: 35, left: 50};

const logValues = rawData.map(d => Math.log10(d.x));
const logExtent = d3.extent(logValues);

const binner = d3.bin()
  .domain(logExtent)
  .thresholds(10);

const logBins = binner(logValues);

const bins = logBins.map(b => ({
  x1: Math.pow(10, b.x0),
  x2: Math.pow(10, b.x1),
  count: b.length
})).filter(b => b.count > 0);

const x = d3.scaleLog()
  .domain([
    d3.min(bins, d => d.x1),
    d3.max(bins, d => d.x2)
  ]).nice()
  .range([0, width])
  .base(10);

const y = d3.scaleLinear()
  .domain([0, d3.max(bins, d => d.count)]).nice()
  .range([height, 0]);

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

g.append("g")
  .attr("class", "grid-x")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x)
    .ticks(5)
    .tickSize(-height)
    .tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.append("g")
  .attr("class", "grid-y")
  .call(d3.axisLeft(y)
    .ticks(Math.ceil(height / 40))
    .tickSize(-width)
    .tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.selectAll(".bar")
  .data(bins)
  .join("rect")
  .attr("x", d => x(d.x1))
  .attr("y", d => y(d.count))
  .attr("width", d => x(d.x2) - x(d.x1))
  .attr("height", d => height - y(d.count))
  .attr("fill", "#4c78a8");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(5))
  .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
  .append("text")
  .attr("x", width / 2)
  .attr("y", 30)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("x1, x2");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2)
  .attr("y", -35)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("Count of Records");
