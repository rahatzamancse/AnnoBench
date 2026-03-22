(async () => {
  const movies = await d3.json("../../data/movies.json");

  const width = 300, height = 200;
  const margin = {top: 10, right: 80, bottom: 35, left: 60};

  const valid = movies.filter(d =>
    d["IMDB Rating"] != null && isFinite(d["IMDB Rating"]) &&
    d["Rotten Tomatoes Rating"] != null && isFinite(d["Rotten Tomatoes Rating"])
  );

  const imdbVals = valid.map(d => d["IMDB Rating"]);
  const rtVals = valid.map(d => d["Rotten Tomatoes Rating"]);

  const imdbExtent = d3.extent(imdbVals);
  const rtExtent = d3.extent(rtVals);

  const imdbBinner = d3.bin().domain(imdbExtent).thresholds(60);
  const tempImdbBins = imdbBinner(imdbVals);
  const imdbStep = tempImdbBins[0].x1 - tempImdbBins[0].x0;
  const imdbStart = tempImdbBins[0].x0;
  const imdbStop = tempImdbBins[tempImdbBins.length - 1].x1;

  const rtBinner = d3.bin().domain(rtExtent).thresholds(40);
  const tempRtBins = rtBinner(rtVals);
  const rtStep = tempRtBins[0].x1 - tempRtBins[0].x0;
  const rtStart = tempRtBins[0].x0;
  const rtStop = tempRtBins[tempRtBins.length - 1].x1;

  const binMap = new Map();
  valid.forEach(d => {
    const bx = Math.floor((d["IMDB Rating"] - imdbStart) / imdbStep);
    const by = Math.floor((d["Rotten Tomatoes Rating"] - rtStart) / rtStep);
    const x0 = imdbStart + bx * imdbStep;
    const y0 = rtStart + by * rtStep;
    const key = `${x0},${y0}`;
    binMap.set(key, (binMap.get(key) || 0) + 1);
  });

  const binned = [];
  binMap.forEach((count, key) => {
    const [bx, by] = key.split(",").map(Number);
    binned.push({
      imdb0: bx, imdb1: bx + imdbStep,
      rt0: by, rt1: by + rtStep,
      count
    });
  });

  const x = d3.scaleLinear()
    .domain([imdbStart, imdbStop])
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([rtStart, rtStop])
    .range([height, 0]);

  const maxCount = d3.max(binned, d => d.count);
  const color = d3.scaleSequential(d3.interpolateViridis)
    .domain([0, maxCount]);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  g.selectAll("rect")
    .data(binned)
    .join("rect")
    .attr("x", d => x(d.imdb0))
    .attr("y", d => y(d.rt1))
    .attr("width", d => x(d.imdb1) - x(d.imdb0))
    .attr("height", d => y(d.rt0) - y(d.rt1))
    .attr("fill", d => color(d.count));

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

  const legendHeight = Math.min(height, 200);
  const legendWidth = 15;
  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15}, ${margin.top + (height - legendHeight) / 2})`);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "heatmap-gradient")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");

  const nStops = 10;
  for (let i = 0; i <= nStops; i++) {
    const t = i / nStops;
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", color(t * maxCount));
  }

  legendG.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .style("fill", "url(#heatmap-gradient)");

  const legendScale = d3.scaleLinear()
    .domain([0, maxCount])
    .range([legendHeight, 0]);

  legendG.append("g")
    .attr("transform", `translate(${legendWidth}, 0)`)
    .call(d3.axisRight(legendScale).ticks(5))
    .call(g => g.selectAll("text").style("font-size", "10px").style("font-family", "sans-serif"));

  legendG.append("text")
    .attr("x", legendWidth / 2)
    .attr("y", -8)
    .attr("text-anchor", "middle")
    .style("font-size", "10px")
    .style("font-family", "sans-serif")
    .text("Count of Records");
})();
