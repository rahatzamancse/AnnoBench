const width = 300;
const height = 300;
const margin = {top: 10, right: 100, bottom: 40, left: 50};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const vegaCategory = ["#4c78a8","#f58518","#e45756","#72b7b2","#54a24b","#eeca3b","#b279a2","#ff9da6","#9d755d","#bab0ac"];

d3.json("../../data/cars.json").then(raw => {
  const data = raw
    .filter(d =>
      d.Horsepower != null && isFinite(+d.Horsepower) &&
      d.Miles_per_Gallon != null && isFinite(+d.Miles_per_Gallon)
    )
    .map(d => ({...d, OriginInitial: d.Origin[0]}));

  const origins = [...new Set(data.map(d => d.Origin))].sort();

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.Horsepower)]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => +d.Miles_per_Gallon)]).nice()
    .range([height, 0]);

  const color = d3.scaleOrdinal().domain(origins).range(vegaCategory);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("text.mark")
    .data(data)
    .join("text")
    .attr("class", "mark")
    .attr("x", d => x(+d.Horsepower))
    .attr("y", d => y(+d.Miles_per_Gallon))
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "central")
    .attr("fill", d => color(d.Origin))
    .attr("font-size", "11px")
    .text(d => d.OriginInitial);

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

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 10})`);

  legend.append("text")
    .attr("font-weight", "bold").attr("font-size", "11px")
    .text("Origin");

  origins.forEach((o, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${18 + i * 18})`);
    row.append("circle")
      .attr("r", 5)
      .attr("fill", color(o));
    row.append("text")
      .attr("x", 12).attr("dy", "0.35em")
      .attr("font-size", "10px")
      .text(o);
  });
});
