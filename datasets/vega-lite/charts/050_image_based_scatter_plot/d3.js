const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 40, left: 40};

const data = [
  {x: 0.5, y: 0.5, img: "../../data/ffox.png"},
  {x: 1.5, y: 1.5, img: "../../data/gimp.png"},
  {x: 2.5, y: 2.5, img: "../../data/7zip.png"}
];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.x)]).nice()
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.y)]).nice()
  .range([height, 0]);

g.append("g")
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.selectAll("image")
  .data(data)
  .join("image")
  .attr("x", d => x(d.x) - 25)
  .attr("y", d => y(d.y) - 25)
  .attr("width", 50)
  .attr("height", 50)
  .attr("href", d => d.img);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
  .append("text")
  .attr("x", width / 2).attr("y", 30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("x");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -25)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("y");
