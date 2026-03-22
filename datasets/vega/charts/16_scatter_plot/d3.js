const width = 200;
const height = 200;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + 80 + padding * 2)
  .attr("height", height + 60 + padding * 2);

const g = svg.append("g")
  .attr("transform", `translate(${40 + padding},${20 + padding})`);

(async () => {
  const raw = await d3.json("../../data/cars.json");
  const data = raw.filter(d => d.Horsepower != null && d.Miles_per_Gallon != null && d.Acceleration != null);

  const x = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Horsepower)]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Miles_per_Gallon)]).nice()
    .range([height, 0]);

  const size = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.Acceleration)])
    .range([4, 361]);

  const xAxis = d3.axisBottom(x).ticks(5);
  const yAxis = d3.axisLeft(y);

  g.append("g").attr("class", "grid")
    .attr("transform", `translate(0,${height})`)
    .call(xAxis.tickSize(-height).tickFormat(() => ""))
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"))
    .call(g => g.select(".domain").remove());

  g.append("g").attr("class", "grid")
    .call(yAxis.tickSize(-width).tickFormat(() => ""))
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
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .text("Horsepower");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -30)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .text("Miles_per_Gallon");

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.Horsepower))
    .attr("cy", d => y(d.Miles_per_Gallon))
    .attr("r", d => Math.sqrt(size(d.Acceleration) / Math.PI))
    .attr("fill", "transparent")
    .attr("stroke", "#4682b4")
    .attr("stroke-width", 2)
    .attr("opacity", 0.5);

  const legendG = svg.append("g")
    .attr("transform", `translate(${width + 50 + padding}, ${20 + padding})`);

  legendG.append("text")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Acceleration");

  const legendValues = [5, 10, 15, 20];
  legendValues.forEach((v, i) => {
    const r = Math.sqrt(size(v) / Math.PI);
    legendG.append("circle")
      .attr("cx", 10)
      .attr("cy", 25 + i * 25)
      .attr("r", r)
      .attr("fill", "transparent")
      .attr("stroke", "#4682b4")
      .attr("stroke-width", 2)
      .attr("opacity", 0.5);

    legendG.append("text")
      .attr("x", 25)
      .attr("y", 25 + i * 25 + 4)
      .attr("font-size", "10px")
      .text(v);
  });
})();
