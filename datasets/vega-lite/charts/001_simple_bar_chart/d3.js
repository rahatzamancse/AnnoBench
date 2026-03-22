const data = [
  {a: "A", b: 28}, {a: "B", b: 55}, {a: "C", b: 43},
  {a: "D", b: 91}, {a: "E", b: 81}, {a: "F", b: 53},
  {a: "G", b: 19}, {a: "H", b: 87}, {a: "I", b: 52}
];

const step = 20;
const paddingInner = 0.1;
const paddingOuter = 0.05;
const height = 300;
const margin = {top: 10, right: 20, bottom: 35, left: 40};

const n = data.length;
const width = step * (n - paddingInner + 2 * paddingOuter);

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleBand()
  .domain(data.map(d => d.a).sort())
  .range([0, width])
  .paddingInner(paddingInner)
  .paddingOuter(paddingOuter);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.b)]).nice()
  .range([height, 0]);

g.append("g")
  .attr("class", "grid")
  .call(d3.axisLeft(y)
    .ticks(Math.ceil(height / 40))
    .tickSize(-width)
    .tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.selectAll(".bar")
  .data(data)
  .join("rect")
  .attr("x", d => x(d.a))
  .attr("y", d => y(d.b))
  .attr("width", x.bandwidth())
  .attr("height", d => height - y(d.b))
  .attr("fill", "#4c78a8");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).tickSizeOuter(0))
  .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
  .append("text")
  .attr("x", width / 2)
  .attr("y", 30)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("a");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2)
  .attr("y", -30)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("b");
