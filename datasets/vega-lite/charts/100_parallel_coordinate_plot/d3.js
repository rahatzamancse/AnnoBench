(async () => {
  const raw = await d3.json("../../data/penguins.json");
  const filtered = raw.filter(d => d["Beak Length (mm)"]);

  const dimensions = ["Beak Depth (mm)", "Beak Length (mm)", "Body Mass (g)", "Flipper Length (mm)"];
  const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

  const stats = {};
  dimensions.forEach(dim => {
    const vals = filtered.map(d => +d[dim]).filter(v => isFinite(v));
    stats[dim] = {min: d3.min(vals), max: d3.max(vals)};
    stats[dim].mid = (stats[dim].min + stats[dim].max) / 2;
  });

  const species = [...new Set(filtered.map(d => d.Species))].sort();
  const colorScale = d3.scaleOrdinal().domain(species).range(categoryColors);

  const width = 600;
  const height = 300;
  const margin = {top: 20, right: 100, bottom: 30, left: 40};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(dimensions)
    .range([0, width])
    .paddingInner(0)
    .paddingOuter(0);

  const yScale = d3.scaleLinear().domain([0, 1]).range([height, 0]);

  const axisCenter = dim => x(dim) + x.bandwidth() / 2;

  dimensions.forEach(dim => {
    g.append("line")
      .attr("x1", axisCenter(dim))
      .attr("x2", axisCenter(dim))
      .attr("y1", 0)
      .attr("y2", height)
      .attr("stroke", "#ccc");
  });

  const normalize = (val, dim) => (val - stats[dim].min) / (stats[dim].max - stats[dim].min);

  filtered.forEach((penguin, idx) => {
    const points = dimensions.map(dim => {
      const nv = normalize(+penguin[dim], dim);
      return [axisCenter(dim), yScale(nv)];
    });
    g.append("path")
      .attr("d", d3.line()(points))
      .attr("fill", "none")
      .attr("stroke", colorScale(penguin.Species))
      .attr("opacity", 0.3);
  });

  dimensions.forEach(dim => {
    const cx = axisCenter(dim);

    g.append("text")
      .attr("x", cx - 5).attr("y", 0)
      .attr("text-anchor", "end")
      .attr("dominant-baseline", "middle")
      .style("font-size", "11px")
      .text(d3.format(",")(stats[dim].max));

    g.append("rect")
      .attr("x", cx - 4).attr("y", -0.5)
      .attr("width", 8).attr("height", 1)
      .attr("fill", "#ccc").attr("opacity", 0.7);

    g.append("text")
      .attr("x", cx - 5).attr("y", height / 2)
      .attr("text-anchor", "end")
      .attr("dominant-baseline", "middle")
      .style("font-size", "11px")
      .text(d3.format(",")(stats[dim].mid));

    g.append("rect")
      .attr("x", cx - 4).attr("y", height / 2 - 0.5)
      .attr("width", 8).attr("height", 1)
      .attr("fill", "#ccc").attr("opacity", 0.7);

    g.append("text")
      .attr("x", cx - 5).attr("y", height)
      .attr("text-anchor", "end")
      .attr("dominant-baseline", "middle")
      .style("font-size", "11px")
      .text(d3.format(",")(stats[dim].min));

    g.append("rect")
      .attr("x", cx - 4).attr("y", height - 0.5)
      .attr("width", 8).attr("height", 1)
      .attr("fill", "#ccc").attr("opacity", 0.7);
  });

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickSize(0))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll("text")
      .attr("dy", "0.8em")
      .style("font-size", "11px"));

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top})`);

  legend.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text("Species");

  species.forEach((sp, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0,${15 + i * 18})`);
    row.append("line")
      .attr("x1", 0).attr("x2", 15)
      .attr("y1", 6).attr("y2", 6)
      .attr("stroke", colorScale(sp))
      .attr("opacity", 0.3);
    row.append("text")
      .attr("x", 20).attr("y", 10)
      .attr("font-size", "11px")
      .text(sp);
  });
})();
