const width = 200;
const height = 200;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 100)
  .attr("height", height + padding * 2 + 60);

const g = svg.append("g")
  .attr("transform", `translate(${padding + 40},${padding + 10})`);

(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Horsepower != null && d.Miles_per_Gallon != null && d.Origin != null);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Horsepower)]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Miles_per_Gallon)]).nice()
    .range([height, 0]);

  const origins = [...new Set(data.map(d => d.Origin))];
  const color = d3.scaleOrdinal()
    .domain(origins)
    .range(d3.schemeCategory10);

  g.append("g").attr("class", "grid")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5).tickSize(-height).tickFormat(() => ""))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  g.append("g").attr("class", "grid")
    .call(d3.axisLeft(y).tickSize(-width).tickFormat(() => ""))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(5))
    .call(g => g.select(".domain").remove());

  g.append("g")
    .call(d3.axisLeft(y))
    .call(g => g.select(".domain").remove());

  g.append("text")
    .attr("x", width / 2).attr("y", height + 35)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text("Horsepower");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -30)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text("Miles_per_Gallon");

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.Horsepower))
    .attr("cy", d => y(d.Miles_per_Gallon))
    .attr("r", Math.sqrt(64 / Math.PI))
    .attr("fill", "transparent")
    .attr("stroke", d => color(d.Origin))
    .attr("stroke-width", 2)
    .attr("opacity", 0.7);

  const legendG = svg.append("g")
    .attr("transform", `translate(${width + 55 + padding}, ${padding + 10})`);

  legendG.append("text")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Origin");

  origins.forEach((o, i) => {
    legendG.append("circle")
      .attr("cx", 8)
      .attr("cy", 20 + i * 20)
      .attr("r", Math.sqrt(64 / Math.PI))
      .attr("fill", "transparent")
      .attr("stroke", color(o))
      .attr("stroke-width", 2)
      .attr("opacity", 0.7);

    legendG.append("text")
      .attr("x", 22)
      .attr("y", 20 + i * 20 + 4)
      .attr("font-size", "10px")
      .text(o);
  });
})();
