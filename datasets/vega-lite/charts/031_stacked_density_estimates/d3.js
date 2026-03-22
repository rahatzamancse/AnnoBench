(async () => {
  const penguins = await d3.json("../../data/penguins.json");

  const width = 400, height = 80;
  const margin = {top: 30, right: 120, bottom: 35, left: 50};

  const bandwidth = 30;
  const extentRange = [2500, 6500];
  const nSteps = 200;
  const step = (extentRange[1] - extentRange[0]) / nSteps;
  const thresholds = d3.range(extentRange[0], extentRange[1] + step, step);

  function kde(kernel, thresholds, data) {
    return thresholds.map(t => [t, d3.mean(data, d => kernel(t - d))]);
  }

  function epanechnikov(bw) {
    return x => {
      x = x / bw;
      return Math.abs(x) <= 1 ? 0.75 * (1 - x * x) / bw : 0;
    };
  }

  const species = [...new Set(penguins.map(d => d.Species).filter(Boolean))].sort();
  const colorScale = d3.scaleOrdinal()
    .domain(species)
    .range(d3.schemeCategory10);

  const densityBySpecies = {};
  species.forEach(sp => {
    const vals = penguins
      .filter(d => d.Species === sp && d["Body Mass (g)"] != null)
      .map(d => d["Body Mass (g)"]);
    densityBySpecies[sp] = kde(epanechnikov(bandwidth), thresholds, vals);
  });

  const stackData = thresholds.map((t, i) => {
    const row = {value: t};
    species.forEach(sp => {
      row[sp] = densityBySpecies[sp][i][1];
    });
    return row;
  });

  const stack = d3.stack()
    .keys(species)
    .order(d3.stackOrderReverse)
    .offset(d3.stackOffsetNone);

  const series = stack(stackData);

  const x = d3.scaleLinear()
    .domain(d3.extent(thresholds)).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(series, s => d3.max(s, d => d[1]))]).nice()
    .range([height, 0]);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  svg.append("text")
    .attr("x", margin.left + width / 2)
    .attr("y", 18)
    .attr("text-anchor", "middle")
    .style("font-size", "13px")
    .style("font-family", "sans-serif")
    .text("Distribution of Body Mass of Penguins");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  g.append("g")
    .attr("class", "grid-x")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x)
      .ticks(Math.ceil(width / 40))
      .tickSize(-height)
      .tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .attr("class", "grid-y")
    .call(d3.axisLeft(y)
      .ticks(Math.ceil(height / 40))
      .tickSize(-width)
      .tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const area = d3.area()
    .x(d => x(d.data.value))
    .y0(d => y(d[0]))
    .y1(d => y(d[1]));

  g.selectAll(".layer")
    .data(series)
    .join("path")
    .attr("d", area)
    .attr("fill", d => colorScale(d.key));

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Body Mass (g)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -35)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("density");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15}, ${margin.top + 5})`);

  legend.append("text")
    .attr("x", 0)
    .attr("y", 0)
    .style("font-size", "11px")
    .style("font-weight", "bold")
    .style("font-family", "sans-serif")
    .text("Species");

  species.forEach((sp, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0, ${15 + i * 16})`);
    row.append("circle")
      .attr("cx", 5)
      .attr("cy", 0)
      .attr("r", 5)
      .attr("fill", colorScale(sp));
    row.append("text")
      .attr("x", 14)
      .attr("y", 4)
      .style("font-size", "10px")
      .style("font-family", "sans-serif")
      .text(sp);
  });
})();
