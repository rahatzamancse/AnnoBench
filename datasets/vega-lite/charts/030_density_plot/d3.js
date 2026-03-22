(async () => {
  const movies = await d3.json("../../data/movies.json");

  const width = 400, height = 100;
  const margin = {top: 10, right: 20, bottom: 35, left: 50};

  const ratings = movies
    .map(d => d["IMDB Rating"])
    .filter(d => d != null && isFinite(d));

  const bandwidth = 0.3;
  const extent = d3.extent(ratings);
  const pad = bandwidth * 3;
  const lo = extent[0] - pad;
  const hi = extent[1] + pad;
  const nSteps = 200;
  const step = (hi - lo) / nSteps;

  function kde(kernel, thresholds, data) {
    return thresholds.map(t => [t, d3.mean(data, d => kernel(t - d))]);
  }

  function epanechnikov(bw) {
    return x => {
      x = x / bw;
      return Math.abs(x) <= 1 ? 0.75 * (1 - x * x) / bw : 0;
    };
  }

  const thresholds = d3.range(lo, hi, step);
  const density = kde(epanechnikov(bandwidth), thresholds, ratings);

  const x = d3.scaleLinear()
    .domain(d3.extent(density, d => d[0])).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(density, d => d[1])]).nice()
    .range([height, 0]);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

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
    .x(d => x(d[0]))
    .y0(y(0))
    .y1(d => y(d[1]))
    .defined(d => d[1] != null && isFinite(d[1]));

  g.append("path")
    .datum(density)
    .attr("d", area)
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
    .text("IMDB Rating");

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
})();
