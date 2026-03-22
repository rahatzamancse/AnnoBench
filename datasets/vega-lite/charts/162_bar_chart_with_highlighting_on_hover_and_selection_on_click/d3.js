const svg = d3.select("body").append("svg");

const padding = 5;
const height = 300;
const data = [
  { a: "A", b: 28 }, { a: "B", b: 55 }, { a: "C", b: 43 },
  { a: "D", b: 91 }, { a: "E", b: 81 }, { a: "F", b: 53 },
  { a: "G", b: 19 }, { a: "H", b: 87 }, { a: "I", b: 52 }
];

const xStep = 20;
const categories = data.map(d => d.a).sort();

const xScale = d3.scaleBand()
  .domain(categories)
  .range([0, categories.length * xStep])
  .paddingInner(0.2)
  .paddingOuter(0.1);

const width = xScale.range()[1];

const yScale = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.b)])
  .range([height, 0])
  .nice();

svg.attr("width", width + padding * 2 + 40)
  .attr("height", height + padding * 2 + 50)
  .style("background", "white");

const g = svg.append("g").attr("transform", `translate(${padding + 35},${padding + 5})`);

// Grid lines
g.append("g")
  .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
  .selectAll("line").attr("stroke", "#ddd");
g.select(".domain").remove();

// Bars
g.selectAll("rect")
  .data(data)
  .join("rect")
  .attr("x", d => xScale(d.a))
  .attr("y", d => yScale(d.b))
  .attr("width", xScale.bandwidth())
  .attr("height", d => height - yScale(d.b))
  .attr("fill", "#4C78A8")
  .attr("stroke", "black")
  .attr("stroke-width", 0);

// X axis
g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(xScale))
  .selectAll("text")
  .attr("text-anchor", "end")
  .attr("transform", "rotate(-90)")
  .attr("dx", "-0.5em")
  .attr("dy", "-0.5em");

g.append("text")
  .attr("x", width / 2)
  .attr("y", height + 40)
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("a");

// Y axis
g.append("g")
  .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)));

g.append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2)
  .attr("y", -30)
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("b");
