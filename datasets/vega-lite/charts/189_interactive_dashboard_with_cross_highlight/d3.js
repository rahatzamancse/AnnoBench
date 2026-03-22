const svg = d3.select("body").append("svg")
  .attr("width", 500)
  .attr("height", 550)
  .style("background", "white");

(async () => {
  const raw = await d3.json("../../data/movies.json");
  const data = raw.filter(d => d["IMDB Rating"] != null && d["Rotten Tomatoes Rating"] != null && isFinite(+d["IMDB Rating"]) && isFinite(+d["Rotten Tomatoes Rating"]));

  const padding = 5;
  const heatW = 300, heatH = 300;
  const barW = 330, barH = 120;
  const margin = { top: 10, right: 10, bottom: 35, left: 50 };
  const plotHeatW = heatW - margin.left - margin.right;
  const plotHeatH = heatH - margin.top - margin.bottom;

  const imdbExtent = d3.extent(data, d => +d["IMDB Rating"]);
  const rtExtent = d3.extent(data, d => +d["Rotten Tomatoes Rating"]);

  const imdbBinner = d3.bin().domain(imdbExtent).thresholds(10).value(d => +d["IMDB Rating"]);
  const imdbBins = imdbBinner(data);

  const rtBinner = d3.bin().domain(rtExtent).thresholds(10).value(d => +d["Rotten Tomatoes Rating"]);

  const heatData = [];
  imdbBins.forEach(iBin => {
    const rtBins = rtBinner(iBin);
    rtBins.forEach(rBin => {
      if (rBin.length > 0) {
        heatData.push({
          imdb0: iBin.x0, imdb1: iBin.x1,
          rt0: rBin.x0, rt1: rBin.x1,
          count: rBin.length
        });
      }
    });
  });

  const gHeat = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + margin.top})`);

  const xH = d3.scaleLinear().domain(imdbExtent).range([0, plotHeatW]);
  const yH = d3.scaleLinear().domain(rtExtent).range([plotHeatH, 0]);
  const colorH = d3.scaleSequential(d3.interpolateOranges).domain([0, d3.max(heatData, d => d.count)]);

  gHeat.selectAll("rect")
    .data(heatData)
    .join("rect")
    .attr("x", d => xH(d.imdb0))
    .attr("width", d => Math.max(0, xH(d.imdb1) - xH(d.imdb0)))
    .attr("y", d => yH(d.rt1))
    .attr("height", d => Math.max(0, yH(d.rt0) - yH(d.rt1)))
    .attr("fill", d => colorH(d.count));

  const sizeScale = d3.scaleSqrt().domain([0, d3.max(heatData, d => d.count)]).range([0, Math.min(plotHeatW / 10, plotHeatH / 10) * 0.8]);

  gHeat.selectAll("circle")
    .data(heatData)
    .join("circle")
    .attr("cx", d => (xH(d.imdb0) + xH(d.imdb1)) / 2)
    .attr("cy", d => (yH(d.rt0) + yH(d.rt1)) / 2)
    .attr("r", d => sizeScale(d.count))
    .attr("fill", "transparent")
    .attr("stroke", "#666");

  gHeat.append("g").attr("transform", `translate(0,${plotHeatH})`).call(d3.axisBottom(xH));
  gHeat.append("g").call(d3.axisLeft(yH));
  gHeat.append("text").attr("x", plotHeatW / 2).attr("y", plotHeatH + 30).attr("text-anchor", "middle").attr("font-size", 11).text("IMDB Rating (binned)");
  gHeat.append("text").attr("transform", "rotate(-90)").attr("x", -plotHeatH / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("Rotten Tomatoes Rating (binned)");

  const genreCounts = d3.rollups(raw.filter(d => d["Major Genre"]), v => v.length, d => d["Major Genre"])
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => a.genre.localeCompare(b.genre));

  const barTop = heatH + margin.top + margin.bottom + 20;
  const plotBarW = barW - margin.left - margin.right;
  const plotBarH = barH - margin.top - margin.bottom;
  const gBar = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + barTop})`);

  const xBar = d3.scaleBand().domain(genreCounts.map(d => d.genre)).range([0, plotBarW]).paddingInner(0.1).paddingOuter(0.05);
  const yBar = d3.scaleLinear().domain([0, d3.max(genreCounts, d => d.count)]).nice().range([plotBarH, 0]);

  gBar.selectAll("rect")
    .data(genreCounts)
    .join("rect")
    .attr("x", d => xBar(d.genre))
    .attr("width", xBar.bandwidth())
    .attr("y", d => yBar(d.count))
    .attr("height", d => plotBarH - yBar(d.count))
    .attr("fill", "steelblue");

  gBar.append("g").attr("transform", `translate(0,${plotBarH})`)
    .call(d3.axisBottom(xBar))
    .selectAll("text")
    .attr("transform", "rotate(-40)")
    .attr("text-anchor", "end")
    .attr("font-size", 8);

  gBar.append("g").call(d3.axisLeft(yBar).ticks(plotBarH / 40));
  gBar.append("text").attr("x", plotBarW / 2).attr("y", plotBarH + 55).attr("text-anchor", "middle").attr("font-size", 11).text("Major Genre");
  gBar.append("text").attr("transform", "rotate(-90)").attr("x", -plotBarH / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("Count of Records");
})();
