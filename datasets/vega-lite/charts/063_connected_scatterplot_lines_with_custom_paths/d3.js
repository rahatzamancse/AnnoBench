const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 40, left: 50};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

d3.json("../../data/driving.json").then(raw => {
  const sorted = raw.slice().sort((a, b) => +a.year - +b.year);
  const data = sorted.filter(d =>
    d.miles != null && isFinite(+d.miles) && d.gas != null && isFinite(+d.gas)
  );

  const allMiles = raw.map(d => +d.miles).filter(isFinite);
  const allGas = raw.map(d => +d.gas).filter(isFinite);

  const x = d3.scaleLinear()
    .domain(d3.extent(allMiles)).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(allGas)).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const line = d3.line()
    .x(d => x(+d.miles))
    .y(d => y(+d.gas))
    .defined(d => d.miles != null && isFinite(+d.miles) && d.gas != null && isFinite(+d.gas));

  g.append("path")
    .datum(sorted)
    .attr("fill", "none")
    .attr("stroke", "#4c78a8")
    .attr("stroke-width", 2)
    .attr("d", line);

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(+d.miles))
    .attr("cy", d => y(+d.gas))
    .attr("r", Math.sqrt(20 / Math.PI))
    .attr("fill", "#4c78a8")
    .attr("opacity", 1);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("miles");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("gas");
});
