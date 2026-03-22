const width = 300;
const height = 300;
const margin = {top: 10, right: 100, bottom: 40, left: 50};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

d3.json("../../data/cars.json").then(raw => {
  const data = raw.filter(d =>
    d.Horsepower != null && isFinite(+d.Horsepower) &&
    d.Miles_per_Gallon != null && isFinite(+d.Miles_per_Gallon) &&
    d.Acceleration != null && isFinite(+d.Acceleration)
  );

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.Horsepower)]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.Miles_per_Gallon)]).nice()
    .range([height, 0]);

  const size = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.Acceleration)])
    .range([4, 361]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(+d.Horsepower))
    .attr("cy", d => y(+d.Miles_per_Gallon))
    .attr("r", d => Math.sqrt(size(+d.Acceleration) / Math.PI))
    .attr("fill", "transparent")
    .attr("stroke", "#4c78a8")
    .attr("opacity", 0.7);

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
    .attr("x", -height / 2).attr("y", -35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Miles_per_Gallon");

  const legendVals = [5, 10, 15, 20];
  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 20})`);

  legendG.append("text")
    .attr("font-weight", "bold").attr("font-size", "11px")
    .text("Acceleration");

  legendVals.forEach((v, i) => {
    const r = Math.sqrt(size(v) / Math.PI);
    const row = legendG.append("g").attr("transform", `translate(10,${25 + i * 25})`);
    row.append("circle")
      .attr("r", r)
      .attr("fill", "transparent")
      .attr("stroke", "#4c78a8")
      .attr("opacity", 0.7);
    row.append("text")
      .attr("x", 15).attr("dy", "0.35em")
      .attr("font-size", "10px")
      .text(v);
  });
});
