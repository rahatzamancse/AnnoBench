(async () => {
  const movies = await d3.json("../../data/movies.json");

  const width = 300, height = 300;
  const margin = {top: 10, right: 100, bottom: 35, left: 60};

  const valid = movies.filter(d =>
    d["IMDB Rating"] != null && isFinite(d["IMDB Rating"]) &&
    d["Rotten Tomatoes Rating"] != null && isFinite(d["Rotten Tomatoes Rating"])
  );

  const imdbVals = valid.map(d => d["IMDB Rating"]);
  const rtVals = valid.map(d => d["Rotten Tomatoes Rating"]);

  const imdbExtent = d3.extent(imdbVals);
  const rtExtent = d3.extent(rtVals);

  const imdbBinner = d3.bin().domain(imdbExtent).thresholds(10);
  const imdbBins = imdbBinner(imdbVals);
  const imdbStep = imdbBins[0].x1 - imdbBins[0].x0;

  const rtBinner = d3.bin().domain(rtExtent).thresholds(10);
  const rtBins = rtBinner(rtVals);
  const rtStep = rtBins[0].x1 - rtBins[0].x0;

  const binMap = new Map();
  valid.forEach(d => {
    const ix = Math.floor((d["IMDB Rating"] - imdbExtent[0]) / imdbStep) * imdbStep + imdbExtent[0];
    const iy = Math.floor((d["Rotten Tomatoes Rating"] - rtExtent[0]) / rtStep) * rtStep + rtExtent[0];
    const key = `${ix},${iy}`;
    binMap.set(key, (binMap.get(key) || 0) + 1);
  });

  const binned = [];
  binMap.forEach((count, key) => {
    const [ix, iy] = key.split(",").map(Number);
    binned.push({
      imdb0: ix, imdb1: ix + imdbStep,
      rt0: iy, rt1: iy + rtStep,
      count
    });
  });

  const x = d3.scaleLinear()
    .domain([imdbBins[0].x0, imdbBins[imdbBins.length - 1].x1])
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([rtBins[0].x0, rtBins[rtBins.length - 1].x1])
    .range([height, 0]);

  const maxCount = d3.max(binned, d => d.count);
  const cellW = width / ((imdbBins[imdbBins.length - 1].x1 - imdbBins[0].x0) / imdbStep);
  const cellH = height / ((rtBins[rtBins.length - 1].x1 - rtBins[0].x0) / rtStep);
  const maxR = Math.min(cellW, cellH) * 0.95 / 2;

  const size = d3.scaleLinear()
    .domain([0, maxCount])
    .range([2, maxR]);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  g.selectAll("circle")
    .data(binned)
    .join("circle")
    .attr("cx", d => x((d.imdb0 + d.imdb1) / 2))
    .attr("cy", d => y((d.rt0 + d.rt1) / 2))
    .attr("r", d => size(d.count))
    .attr("fill", "#4c78a8");

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 10)))
    .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("IMDB Rating (binned)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 10)))
    .call(g => g.selectAll("text").style("font-size", "11px").style("font-family", "sans-serif"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -45)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Rotten Tomatoes Rating (binned)");

  const legendValues = [
    Math.round(maxCount * 0.2),
    Math.round(maxCount * 0.5),
    maxCount
  ];

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15}, ${margin.top + 20})`);

  legend.append("text")
    .attr("x", 0)
    .attr("y", -5)
    .style("font-size", "11px")
    .style("font-weight", "bold")
    .style("font-family", "sans-serif")
    .text("Count of Records");

  legendValues.forEach((v, i) => {
    const yOff = 15 + i * 30;
    legend.append("circle")
      .attr("cx", 10)
      .attr("cy", yOff)
      .attr("r", size(v))
      .attr("fill", "#4c78a8");
    legend.append("text")
      .attr("x", 25)
      .attr("y", yOff + 4)
      .style("font-size", "10px")
      .style("font-family", "sans-serif")
      .text(v);
  });
})();
