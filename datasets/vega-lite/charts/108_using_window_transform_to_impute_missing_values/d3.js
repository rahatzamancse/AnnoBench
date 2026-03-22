const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 40, left: 50};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const rawData = [
  {a: "Jan 1, 2000", b: 28},
  {a: "Jan 2, 2000", b: 55},
  {a: "Jan 3, 2000", b: null},
  {a: "Jan 4, 2000", b: 65},
  {a: "Jan 5, 2000", b: 43},
  {a: "Jan 6, 2000", b: null},
  {a: "Jan 7, 2000", b: 55},
  {a: "Jan 8, 2000", b: 43}
];

const origB = rawData.map(d => d.b);
const data = rawData.map((d, i) => {
  const prev = i > 0 ? origB[i - 1] : null;
  const next = i < origB.length - 1 ? origB[i + 1] : null;
  return {
    a: new Date(d.a),
    b: d.b !== null ? d.b : (prev + next) / 2
  };
});

const x = d3.scaleTime()
  .domain(d3.extent(data, d => d.a))
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([0, d3.max(data, d => d.b)]).nice()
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

g.append("path")
  .datum(data)
  .attr("fill", "none")
  .attr("stroke", "#4c78a8")
  .attr("stroke-width", 2)
  .attr("d", d3.line().x(d => x(d.a)).y(d => y(d.b)));

g.selectAll("circle")
  .data(data)
  .join("circle")
  .attr("cx", d => x(d.a))
  .attr("cy", d => y(d.b))
  .attr("r", Math.sqrt(67 / Math.PI))
  .attr("fill", "#4c78a8");

g.append("g")
  .attr("transform", `translate(0,${height})`)
  .call(d3.axisBottom(x).tickFormat(d3.timeFormat("%d %b")).ticks(Math.ceil(width / 40)))
  .append("text")
  .attr("x", width / 2).attr("y", 30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("a (year-month-date)");

g.append("g")
  .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -height / 2).attr("y", -35)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("b");
