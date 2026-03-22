const data = [
  {Day: 1, Value: 54.8}, {Day: 2, Value: 112.1}, {Day: 3, Value: 63.6},
  {Day: 4, Value: 37.6}, {Day: 5, Value: 79.7}, {Day: 6, Value: 137.9},
  {Day: 7, Value: 120.1}, {Day: 8, Value: 103.3}, {Day: 9, Value: 394.8},
  {Day: 10, Value: 199.5}, {Day: 11, Value: 72.3}, {Day: 12, Value: 51.1},
  {Day: 13, Value: 112}, {Day: 14, Value: 174.5}, {Day: 15, Value: 130.5}
];

const xStep = 20;
const n = data.length;
const width = (n - 0.1 + 0.1) * xStep;
const height = 300;
const margin = {top: 10, right: 10, bottom: 35, left: 55};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const xDomain = data.map(d => String(d.Day)).sort((a, b) => +a - +b);
const x = d3.scaleBand()
  .domain(xDomain)
  .range([0, width])
  .paddingInner(0.1)
  .paddingOuter(0.05);

const yMax = Math.max(d3.max(data, d => d.Value), 300);
const y = d3.scaleLinear()
  .domain([0, yMax]).nice()
  .range([height, 0]);

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.selectAll(".bar-blue")
  .data(data)
  .join("rect")
  .attr("x", d => x(String(d.Day)))
  .attr("y", d => y(d.Value))
  .attr("width", x.bandwidth())
  .attr("height", d => height - y(d.Value))
  .attr("fill", "#4c78a8");

const hazardous = data.filter(d => d.Value >= 300);
g.selectAll(".bar-red")
  .data(hazardous)
  .join("rect")
  .attr("x", d => x(String(d.Day)))
  .attr("y", d => y(d.Value))
  .attr("width", x.bandwidth())
  .attr("height", d => y(300) - y(d.Value))
  .attr("fill", "#e45755");

g.append("line")
  .attr("x1", 0).attr("x2", width)
  .attr("y1", y(300)).attr("y2", y(300))
  .attr("stroke", "black");

g.append("text")
  .attr("x", width - 2).attr("y", y(300) - 2)
  .attr("text-anchor", "end")
  .attr("dominant-baseline", "auto")
  .attr("font-size", 10)
  .attr("fill", "black")
  .text("hazardous");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).tickSizeOuter(0))
  .append("text")
  .attr("x", width / 2).attr("y", 30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("Day");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -40)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("PM2.5 Value");
