const width = 500;
const height = 300;
const margin = {top: 10, right: 100, bottom: 40, left: 55};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

d3.csv("../../data/gapminder-health-income.csv").then(raw => {
  const data = raw.filter(d =>
    d.income != null && isFinite(+d.income) &&
    d.health != null && isFinite(+d.health) &&
    d.population != null && isFinite(+d.population)
  );

  const x = d3.scaleLog()
    .domain(d3.extent(data, d => +d.income)).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => +d.health)).nice()
    .range([height, 0]);

  const size = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.population)])
    .range([4, 361]);

  g.append("g")
    .call(d3.axisBottom(x).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(+d.income))
    .attr("cy", d => y(+d.health))
    .attr("r", d => Math.sqrt(size(+d.population) / Math.PI))
    .attr("fill", "#000")
    .attr("opacity", 0.7);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("income");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("health");

  const legendVals = size.ticks(4).filter(v => v > 0);
  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 20})`);

  legendG.append("text")
    .attr("font-weight", "bold").attr("font-size", "11px")
    .text("population");

  legendVals.forEach((v, i) => {
    const r = Math.sqrt(size(v) / Math.PI);
    const row = legendG.append("g").attr("transform", `translate(10,${25 + i * 25})`);
    row.append("circle")
      .attr("r", r)
      .attr("fill", "#000")
      .attr("opacity", 0.7)
      .attr("stroke", "transparent");
    row.append("text")
      .attr("x", 15).attr("dy", "0.35em")
      .attr("font-size", "10px")
      .text(d3.format(".2s")(v));
  });
});
