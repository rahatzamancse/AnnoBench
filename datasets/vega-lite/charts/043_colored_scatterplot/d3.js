const width = 300;
const height = 300;
const margin = {top: 10, right: 120, bottom: 40, left: 60};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const vegaCategory = ["#4c78a8","#f58518","#e45756","#72b7b2","#54a24b","#eeca3b","#b279a2","#ff9da6","#9d755d","#bab0ac"];
const vegaShapes = [d3.symbolCircle, d3.symbolSquare, d3.symbolCross, d3.symbolDiamond, d3.symbolTriangle, d3.symbolStar];

d3.json("../../data/penguins.json").then(raw => {
  const data = raw.filter(d =>
    d["Flipper Length (mm)"] != null && isFinite(+d["Flipper Length (mm)"]) &&
    d["Body Mass (g)"] != null && isFinite(+d["Body Mass (g)"])
  );

  const species = [...new Set(data.map(d => d.Species))].sort();

  const x = d3.scaleLinear()
    .domain(d3.extent(data, d => +d["Flipper Length (mm)"])).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => +d["Body Mass (g)"])).nice()
    .range([height, 0]);

  const color = d3.scaleOrdinal().domain(species).range(vegaCategory);
  const shape = d3.scaleOrdinal().domain(species).range(vegaShapes);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".point")
    .data(data)
    .join("path")
    .attr("transform", d => `translate(${x(+d["Flipper Length (mm)"])},${y(+d["Body Mass (g)"])})`)
    .attr("d", d => d3.symbol().type(shape(d.Species)).size(20)())
    .attr("fill", "transparent")
    .attr("stroke", d => color(d.Species))
    .attr("opacity", 0.7);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Flipper Length (mm)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -40)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Body Mass (g)");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 10})`);

  legend.append("text")
    .attr("font-weight", "bold").attr("font-size", "11px")
    .text("Species");

  species.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${18 + i * 18})`);
    row.append("path")
      .attr("d", d3.symbol().type(shape(s)).size(40)())
      .attr("fill", "transparent")
      .attr("stroke", color(s))
      .attr("opacity", 0.7);
    row.append("text")
      .attr("x", 12).attr("dy", "0.35em")
      .attr("font-size", "10px")
      .text(s);
  });
});
