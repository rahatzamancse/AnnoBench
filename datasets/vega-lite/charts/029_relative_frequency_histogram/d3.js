(async () => {
  const cars = await d3.json("../../data/cars.json");

  const width = 300, height = 300;
  const margin = {top: 10, right: 20, bottom: 35, left: 55};

  const hp = cars
    .map(d => d.Horsepower)
    .filter(d => d != null && isFinite(d));

  const extent = d3.extent(hp);

  const binner = d3.bin()
    .domain(extent)
    .thresholds(d3.range(extent[0], extent[1] + 60, 60).slice(0, -1))
    .value(d => d);

  const bins = binner(hp);
  const total = d3.sum(bins, b => b.length);
  const relBins = bins.map(b => ({
    x0: b.x0,
    x1: b.x1,
    freq: b.length / total
  }));

  const x = d3.scaleLinear()
    .domain([d3.min(relBins, d => d.x0), d3.max(relBins, d => d.x1)])
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(relBins, d => d.freq)]).nice()
    .range([height, 0]);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  g.append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y)
      .ticks(Math.ceil(height / 40))
      .tickSize(-width)
      .tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".bar")
    .data(relBins)
    .join("rect")
    .attr("x", d => x(d.x0) + 0.5)
    .attr("y", d => y(d.freq))
    .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
    .attr("height", d => height - y(d.freq))
    .attr("fill", "#4c78a8");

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
    .text("Horsepower");

  g.append("g")
    .call(d3.axisLeft(y)
      .ticks(Math.ceil(height / 40))
      .tickFormat(d3.format(".1~%")))
    .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -40)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Relative Frequency");
})();
