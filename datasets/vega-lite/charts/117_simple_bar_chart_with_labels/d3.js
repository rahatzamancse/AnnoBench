const width = 300;
const yStep = 20;
const data = [{a: "A", b: 28}, {a: "B", b: 55}, {a: "C", b: 43}];
const yDomain = data.map(d => d.a).sort();
const height = (yDomain.length - 0.1 + 0.1) * yStep;
const margin = {top: 5, right: 25, bottom: 35, left: 30};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scaleLinear()
  .domain([0, 60])
  .range([0, width]);

const y = d3.scaleBand()
  .domain(yDomain)
  .range([0, height])
  .paddingInner(0.1)
  .paddingOuter(0.05);

g.append("g")
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
  .attr("transform", `translate(0,${height})`)
  .call(g => g.select(".domain").remove())
  .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

g.selectAll(".bar")
  .data(data)
  .join("rect")
  .attr("x", 0)
  .attr("y", d => y(d.a))
  .attr("width", d => x(d.b))
  .attr("height", y.bandwidth())
  .attr("fill", "#4c78a8");

g.selectAll(".label")
  .data(data)
  .join("text")
  .attr("x", d => x(d.b) + 3)
  .attr("y", d => y(d.a) + y.bandwidth() / 2)
  .attr("dominant-baseline", "middle")
  .attr("font-size", 10)
  .attr("fill", "black")
  .text(d => d.b);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
  .append("text")
  .attr("x", width / 2).attr("y", 30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("b");

g.append("g")
  .call(d3.axisLeft(y))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -20)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("a");
