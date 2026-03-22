const svg = d3.select("body").append("svg");

const padding = 5;
const mainWidth = 300;
const mainHeight = 300;
const histHeight = 60;
const histWidth = 60;
const gap = 15;

svg.attr("width", mainWidth + histWidth + gap + padding * 2 + 80)
  .attr("height", mainHeight + histHeight + gap + padding * 2)
  .style("background", "white");

const g = svg.append("g").attr("transform", `translate(${padding},${padding})`);

(async () => {
  const rawData = await d3.json("../../data/movies.json");
  const data = rawData.filter(d =>
    d["IMDB Rating"] != null && isFinite(+d["IMDB Rating"]) &&
    d["Rotten Tomatoes Rating"] != null && isFinite(+d["Rotten Tomatoes Rating"])
  );

  const imdbExtent = d3.extent(data, d => +d["IMDB Rating"]);
  const rtExtent = d3.extent(data, d => +d["Rotten Tomatoes Rating"]);

  const imdbBins = d3.bin().domain(imdbExtent).thresholds(10).value(d => +d["IMDB Rating"])(data);
  const rtBins = d3.bin().domain(rtExtent).thresholds(10).value(d => +d["Rotten Tomatoes Rating"])(data);

  const xScaleMain = d3.scaleLinear().domain(imdbExtent).range([0, mainWidth]);
  const yScaleMain = d3.scaleLinear().domain(rtExtent).range([mainHeight, 0]);

  const crossBins = [];
  imdbBins.forEach(ib => {
    rtBins.forEach(rb => {
      const count = data.filter(d =>
        +d["IMDB Rating"] >= ib.x0 && +d["IMDB Rating"] < ib.x1 &&
        +d["Rotten Tomatoes Rating"] >= rb.x0 && +d["Rotten Tomatoes Rating"] < rb.x1
      ).length;
      if (count > 0) crossBins.push({ ix0: ib.x0, ix1: ib.x1, rx0: rb.x0, rx1: rb.x1, count });
    });
  });

  const maxCount = d3.max(crossBins, d => d.count);
  const colorScale = d3.scaleSequential(d3.interpolateBlues).domain([0, maxCount]);

  // Top histogram (IMDB Rating)
  const topG = g.append("g");
  const topYScale = d3.scaleLinear().domain([0, 1000]).range([histHeight, 0]);

  topG.selectAll("rect")
    .data(imdbBins)
    .join("rect")
    .attr("x", d => xScaleMain(d.x0) + 1)
    .attr("width", d => Math.max(0, xScaleMain(d.x1) - xScaleMain(d.x0) - 1))
    .attr("y", d => topYScale(d.length))
    .attr("height", d => histHeight - topYScale(d.length))
    .attr("fill", "#4c78a8");

  topG.append("g")
    .call(d3.axisLeft(topYScale).ticks(2))
    .selectAll("text").style("font-size", "10px");

  // Main heatmap
  const mainG = g.append("g").attr("transform", `translate(0,${histHeight + gap})`);

  mainG.selectAll("rect")
    .data(crossBins)
    .join("rect")
    .attr("x", d => xScaleMain(d.ix0))
    .attr("width", d => xScaleMain(d.ix1) - xScaleMain(d.ix0))
    .attr("y", d => yScaleMain(d.rx1))
    .attr("height", d => yScaleMain(d.rx0) - yScaleMain(d.rx1))
    .attr("fill", d => colorScale(d.count));

  mainG.append("g")
    .attr("transform", `translate(0,${mainHeight})`)
    .call(d3.axisBottom(xScaleMain).ticks(Math.ceil(mainWidth / 10)));

  mainG.append("text")
    .attr("x", mainWidth / 2)
    .attr("y", mainHeight + 35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("IMDB Rating (binned)");

  mainG.append("g")
    .call(d3.axisLeft(yScaleMain).ticks(Math.ceil(mainHeight / 10)));

  mainG.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -mainHeight / 2)
    .attr("y", -35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Rotten Tomatoes Rating (binned)");

  // Right histogram (Rotten Tomatoes Rating)
  const rightG = g.append("g").attr("transform", `translate(${mainWidth + gap},${histHeight + gap})`);
  const rightXScale = d3.scaleLinear().domain([0, 1000]).range([0, histWidth]);

  rightG.selectAll("rect")
    .data(rtBins)
    .join("rect")
    .attr("x", 0)
    .attr("width", d => rightXScale(d.length))
    .attr("y", d => yScaleMain(d.x1))
    .attr("height", d => Math.max(0, yScaleMain(d.x0) - yScaleMain(d.x1) - 1))
    .attr("fill", "#4c78a8");

  rightG.append("g")
    .attr("transform", `translate(0,${mainHeight})`)
    .call(d3.axisBottom(rightXScale).ticks(2))
    .selectAll("text").style("font-size", "10px");

  // Legend
  const legendG = g.append("g").attr("transform", `translate(${mainWidth + gap + histWidth + 15},${histHeight + gap})`);
  const legendHeight = 200;
  const legendWidth = 15;
  const legendScale = d3.scaleLinear().domain([0, maxCount]).range([legendHeight, 0]);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "heatGrad")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");
  gradient.append("stop").attr("offset", "0%").attr("stop-color", colorScale(0));
  gradient.append("stop").attr("offset", "100%").attr("stop-color", colorScale(maxCount));

  legendG.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .attr("fill", "url(#heatGrad)");

  legendG.append("g")
    .attr("transform", `translate(${legendWidth},0)`)
    .call(d3.axisRight(legendScale).ticks(5));

  legendG.append("text")
    .attr("x", 0)
    .attr("y", -8)
    .style("font-size", "11px")
    .attr("font-weight", "bold")
    .text("Count of Records");
})();
