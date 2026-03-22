(async () => {
  const raw = await d3.json("../../data/penguins.json");
  const data = raw.filter(d => d["Body Mass (g)"] != null && d.Species != null);

  const species = [...new Set(data.map(d => d.Species))].sort();

  function kde(kernel, thresholds, values) {
    return thresholds.map(t => [t, d3.mean(values, v => kernel(t - v))]);
  }
  function epanechnikov(bandwidth) {
    return x => Math.abs(x /= bandwidth) <= 1 ? 0.75 * (1 - x * x) / bandwidth : 0;
  }

  const extent = [2500, 6500];
  const thresholds = d3.range(extent[0], extent[1] + 1, 20);
  const bandwidth = 200;

  const densities = {};
  species.forEach(s => {
    const values = data.filter(d => d.Species === s).map(d => d["Body Mass (g)"]);
    densities[s] = kde(epanechnikov(bandwidth), thresholds, values);
  });

  const childWidth = 400;
  const childHeight = 80;
  const margin = { top: 40, right: 20, bottom: 50, left: 80 };
  const rowPadding = 20;

  const totalWidth = margin.left + childWidth + margin.right;
  const totalHeight = margin.top + species.length * childHeight + (species.length - 1) * rowPadding + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  svg.append("text")
    .attr("x", margin.left)
    .attr("y", 16)
    .attr("font-size", "13px")
    .attr("font-weight", "bold")
    .text("Distribution of Body Mass of Penguins");

  const x = d3.scaleLinear()
    .domain(extent).nice()
    .range([0, childWidth]);

  const maxDensity = d3.max(species, s => d3.max(densities[s], d => d[1]));
  const y = d3.scaleLinear()
    .domain([0, maxDensity]).nice()
    .range([childHeight, 0]);

  svg.append("text")
    .attr("transform", `translate(${12},${margin.top + species.length * (childHeight + rowPadding) / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Species");

  species.forEach((s, i) => {
    const yOff = margin.top + i * (childHeight + rowPadding);
    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${yOff})`);

    g.append("rect")
      .attr("width", childWidth).attr("height", childHeight)
      .attr("fill", "none").attr("stroke", "#ddd");

    g.append("g")
      .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)).tickSize(-childHeight).tickFormat(() => ""))
      .attr("transform", `translate(0,${childHeight})`)
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd").attr("transform", `translate(0,${-childHeight})`));

    g.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)).tickSize(-childWidth).tickFormat(() => ""))
      .call(g => g.select(".domain").remove())
      .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

    const area = d3.area()
      .x(d => x(d[0]))
      .y0(childHeight)
      .y1(d => y(d[1]));

    g.append("path")
      .datum(densities[s])
      .attr("d", area)
      .attr("fill", "#4c78a8");

    g.append("g")
      .call(d3.axisLeft(y).ticks(Math.ceil(childHeight / 40)))
      .call(g => g.selectAll("text").style("font-size", "9px"));

    if (i === 0) {
      g.append("g").call(d3.axisLeft(y).ticks(0))
        .append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -childHeight / 2).attr("y", -45)
        .attr("fill", "black").attr("text-anchor", "middle")
        .style("font-size", "11px").text("density");
    }

    svg.append("text")
      .attr("x", margin.left - 50)
      .attr("y", yOff + childHeight / 2)
      .attr("text-anchor", "middle")
      .attr("font-size", "11px")
      .attr("dominant-baseline", "middle")
      .text(s);
  });

  const lastY = margin.top + (species.length - 1) * (childHeight + rowPadding);
  svg.append("g")
    .attr("transform", `translate(${margin.left},${lastY + childHeight})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(childWidth / 40)))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("x", childWidth / 2).attr("y", 35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Body Mass (g)");
})();
