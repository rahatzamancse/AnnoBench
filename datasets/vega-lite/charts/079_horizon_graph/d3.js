const width = 300;
const height = 50;
const margin = {top: 10, right: 20, bottom: 35, left: 40};

const data = [
  {x: 1, y: 28}, {x: 2, y: 55}, {x: 3, y: 43}, {x: 4, y: 91}, {x: 5, y: 81},
  {x: 6, y: 53}, {x: 7, y: 19}, {x: 8, y: 87}, {x: 9, y: 52}, {x: 10, y: 48},
  {x: 11, y: 24}, {x: 12, y: 49}, {x: 13, y: 87}, {x: 14, y: 66}, {x: 15, y: 17},
  {x: 16, y: 27}, {x: 17, y: 68}, {x: 18, y: 16}, {x: 19, y: 49}, {x: 20, y: 15}
];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const defs = svg.append("defs");
defs.append("clipPath")
  .attr("id", "chart-clip")
  .append("rect")
  .attr("width", width)
  .attr("height", height);

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear()
  .domain(d3.extent(data, d => d.x))
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, 50])
  .range([height, 0]);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

const area0 = d3.area()
  .curve(d3.curveMonotoneX)
  .x(d => x(d.x))
  .y0(y(0))
  .y1(d => y(d.y));

g.append("g")
  .attr("clip-path", "url(#chart-clip)")
  .append("path")
  .datum(data)
  .attr("fill", "#4c78a8")
  .attr("opacity", 0.6)
  .attr("d", area0);

const data2 = data.map(d => ({x: d.x, ny: d.y - 50}));

const area1 = d3.area()
  .curve(d3.curveMonotoneX)
  .x(d => x(d.x))
  .y0(y(0))
  .y1(d => y(d.ny));

g.append("g")
  .attr("clip-path", "url(#chart-clip)")
  .append("path")
  .datum(data2)
  .attr("fill", "#4c78a8")
  .attr("opacity", 0.3)
  .attr("d", area1);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("x", width / 2).attr("y", 30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("x");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -25)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("y");
