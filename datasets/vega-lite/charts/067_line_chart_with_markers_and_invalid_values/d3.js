const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 35, left: 40};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const data = [
  {x: 1, y: 10}, {x: 2, y: 30}, {x: 3, y: null},
  {x: 4, y: 15}, {x: 5, y: null}, {x: 6, y: 40}, {x: 7, y: 20}
];

const x = d3.scaleLinear()
  .domain(d3.extent(data, d => d.x)).nice()
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.y)]).nice()
  .range([height, 0]);

g.append("g")
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
  .attr("transform", `translate(0,${height})`)
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

const line = d3.line()
  .defined(d => d.y != null && isFinite(d.y))
  .x(d => x(d.x))
  .y(d => y(d.y));

g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#4c78a8")
  .attr("stroke-width", 2)
  .attr("d", line);

const validData = data.filter(d => d.y != null && isFinite(d.y));
g.selectAll(".point")
  .data(validData)
  .enter().append("circle")
  .attr("cx", d => x(d.x))
  .attr("cy", d => y(d.y))
  .attr("r", 4)
  .attr("fill", "#4c78a8");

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
  .attr("x", -height / 2).attr("y", -30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("y");
