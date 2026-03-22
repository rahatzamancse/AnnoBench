const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 40, left: 55};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

d3.json("../../data/cars.json").then(raw => {
  const data = raw.filter(d =>
    d.Horsepower != null && isFinite(+d.Horsepower) &&
    d.Miles_per_Gallon != null && isFinite(+d.Miles_per_Gallon)
  );

  const mpgValues = raw.map(d => +d.Miles_per_Gallon).filter(isFinite);
  const meanMpg = d3.mean(mpgValues);
  const stdevMpg = d3.deviation(mpgValues);
  const upperMpg = meanMpg + stdevMpg;
  const lowerMpg = meanMpg - stdevMpg;

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.Horsepower)]).nice()
    .range([0, width]);

  const yDomainMin = 0;
  const yDomainMax = d3.max([d3.max(data, d => +d.Miles_per_Gallon), upperMpg, meanMpg]);

  const y = d3.scaleLinear()
    .domain([yDomainMin, yDomainMax]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("rect")
    .attr("x", 0)
    .attr("width", width)
    .attr("y", y(upperMpg))
    .attr("height", y(lowerMpg) - y(upperMpg))
    .attr("fill", "#4c78a8")
    .attr("opacity", 0.2);

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(+d.Horsepower))
    .attr("cy", d => y(+d.Miles_per_Gallon))
    .attr("r", Math.sqrt(20 / Math.PI))
    .attr("fill", "transparent")
    .attr("stroke", "#4c78a8")
    .attr("opacity", 0.7);

  g.append("line")
    .attr("x1", 0)
    .attr("x2", width)
    .attr("y1", y(meanMpg))
    .attr("y2", y(meanMpg))
    .attr("stroke", "black")
    .attr("stroke-width", 1);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Horsepower");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Miles per Gallon");
});
