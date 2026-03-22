const width = 600;
const height = 400;
const margin = {top: 10, right: 130, bottom: 40, left: 140};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const vegaCategory = ["#4c78a8","#f58518","#e45756","#72b7b2","#54a24b","#eeca3b","#b279a2","#ff9da6","#9d755d","#bab0ac"];

d3.csv("../../data/disasters.csv").then(raw => {
  const data = raw
    .filter(d => d.Entity !== "All natural disasters")
    .filter(d => d.Year && d.Deaths != null && isFinite(+d.Deaths))
    .map(d => ({...d, Year: new Date(d.Year), Deaths: +d.Deaths}));

  const entities = [...new Set(data.map(d => d.Entity))].sort();

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.Year))
    .range([0, width]);

  const y = d3.scalePoint()
    .domain(entities)
    .range([0, height])
    .padding(0.5);

  const color = d3.scaleOrdinal().domain(entities).range(vegaCategory);

  const size = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Deaths)])
    .range([4, 5000]);

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.Year))
    .attr("cy", d => y(d.Entity))
    .attr("r", d => Math.sqrt(size(d.Deaths) / Math.PI))
    .attr("fill", d => color(d.Entity))
    .attr("stroke", "black")
    .attr("stroke-width", 1)
    .attr("opacity", 0.8);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Year");

  g.append("g")
    .call(d3.axisLeft(y));

  const legendVals = [0, 500000, 1000000, 2000000].filter(v => v > 0);
  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 20})`);

  legendG.append("text")
    .attr("font-weight", "bold").attr("font-size", "11px")
    .text("Annual Global Deaths");

  legendVals.forEach((v, i) => {
    const r = Math.sqrt(size(v) / Math.PI);
    const row = legendG.append("g").attr("transform", `translate(10,${25 + i * 30})`);
    row.append("circle")
      .attr("r", Math.min(r, 12))
      .attr("fill", "black")
      .attr("stroke", "black")
      .attr("opacity", 0.8);
    row.append("text")
      .attr("x", 18).attr("dy", "0.35em")
      .attr("font-size", "10px")
      .text(d3.format(",")(v));
  });
});
