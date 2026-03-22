const padding = 5;
const width = 300;
const yStep = 20;
const margin = { top: 10, right: 20, bottom: 40, left: 30 };

const sourceData = [
  { a: "A", b: -28 },
  { a: "B", b: 55 },
  { a: "C", b: -33 },
  { a: "D", b: 91 },
  { a: "E", b: 81 },
  { a: "F", b: 53 },
  { a: "G", b: -19 },
  { a: "H", b: 87 },
  { a: "I", b: 52 }
];

const data = sourceData.filter(d => d.b != null && isFinite(d.b));
const aDomain = data.map(d => d.a).sort();
const height = aDomain.length * yStep;

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const xMin = d3.min(data, d => d.b);
const xMax = d3.max(data, d => d.b);
const x = d3.scaleLinear()
  .domain([xMin, xMax]).nice()
  .range([0, width])
  .nice();

const y = d3.scaleBand()
  .domain(aDomain)
  .range([0, height])
  .paddingInner(0.1)
  .paddingOuter(0.05);

g.append("g")
  .selectAll("line")
  .data(x.ticks(Math.ceil(width / 40)))
  .join("line")
  .attr("x1", d => x(d))
  .attr("x2", d => x(d))
  .attr("y1", 0)
  .attr("y2", height)
  .attr("stroke", d => d === 0 ? "black" : "#ddd")
  .attr("stroke-width", 1);

g.selectAll(".bar")
  .data(data)
  .join("rect")
  .attr("class", "bar")
  .attr("x", d => x(Math.min(0, d.b)))
  .attr("width", d => Math.abs(x(d.b) - x(0)))
  .attr("y", d => y(d.a))
  .attr("height", y.bandwidth())
  .attr("fill", "#4c78a8");

g.selectAll(".label")
  .data(data)
  .join("text")
  .attr("class", "label")
  .attr("x", d => x(d.b))
  .attr("dx", d => d.b < 0 ? -2 : 2)
  .attr("y", d => y(d.a) + y.bandwidth() / 2)
  .attr("dy", "0.35em")
  .attr("text-anchor", d => d.b < 0 ? "end" : "start")
  .attr("fill", "black")
  .style("font-size", "11px")
  .text(d => d.b);

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)));

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .append("text")
  .attr("x", width / 2)
  .attr("y", 30)
  .attr("fill", "black")
  .attr("text-anchor", "middle")
  .style("font-size", "11px")
  .text("b");

g.append("g")
  .call(d3.axisLeft(y).tickSize(0))
  .call(g => g.select(".domain").remove())
  .selectAll("text")
  .attr("text-anchor", "end")
  .style("font-size", "11px");

g.select(".tick:first-of-type").select("text")
  .clone(true)
  .attr("x", -25)
  .attr("text-anchor", "end")
  .attr("font-weight", "bold");
