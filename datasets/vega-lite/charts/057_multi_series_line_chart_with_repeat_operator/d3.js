const width = 300;
const height = 300;
const margin = {top: 10, right: 140, bottom: 35, left: 80};
const categoryColors = ["#4c78a8", "#f58518", "#e45756", "#72b7b2", "#54a24b", "#eeca3b", "#b279a2", "#ff9da6", "#9d755d", "#bab0ac"];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const raw = await d3.json("../../data/movies.json");

  const parsed = raw
    .filter(d => d["IMDB Rating"] != null && !isNaN(+d["IMDB Rating"]))
    .map(d => ({...d, "IMDB Rating": +d["IMDB Rating"]}));

  const ratings = parsed.map(d => d["IMDB Rating"]);
  const extent = d3.extent(ratings);
  const thresholds = d3.ticks(extent[0], extent[1], 10);
  const binGen = d3.bin().domain(extent).thresholds(thresholds);
  const bins = binGen(ratings);

  const binMap = new Map();
  parsed.forEach(d => {
    const r = d["IMDB Rating"];
    const bin = bins.find(b => r >= b.x0 && r < b.x1) || bins[bins.length - 1];
    const key = `${bin.x0}-${bin.x1}`;
    if (!binMap.has(key)) binMap.set(key, {x0: bin.x0, x1: bin.x1, usGross: [], worldGross: []});
    const entry = binMap.get(key);
    if (d["US Gross"] != null && !isNaN(+d["US Gross"])) entry.usGross.push(+d["US Gross"]);
    if (d["Worldwide Gross"] != null && !isNaN(+d["Worldwide Gross"])) entry.worldGross.push(+d["Worldwide Gross"]);
  });

  const data = [...binMap.values()].map(d => ({
    binMid: (d.x0 + d.x1) / 2,
    "mean_US Gross": d.usGross.length ? d3.mean(d.usGross) : null,
    "mean_Worldwide Gross": d.worldGross.length ? d3.mean(d.worldGross) : null
  })).sort((a, b) => a.binMid - b.binMid);

  const seriesNames = ["US Gross", "Worldwide Gross"];
  const color = d3.scaleOrdinal().domain(seriesNames).range(categoryColors);

  const xDomain = [thresholds[0] ?? extent[0], thresholds[thresholds.length - 1] ?? extent[1]];
  const x = d3.scaleLinear()
    .domain(xDomain)
    .range([0, width]);

  const allValues = data.flatMap(d => [d["mean_US Gross"], d["mean_Worldwide Gross"]]).filter(v => v != null);
  const y = d3.scaleLinear()
    .domain([0, d3.max(allValues)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const lineUS = d3.line()
    .defined(d => d["mean_US Gross"] != null)
    .x(d => x(d.binMid))
    .y(d => y(d["mean_US Gross"]));

  const lineWorld = d3.line()
    .defined(d => d["mean_Worldwide Gross"] != null)
    .x(d => x(d.binMid))
    .y(d => y(d["mean_Worldwide Gross"]));

  g.append("path")
    .datum(data)
    .attr("fill", "none")
    .attr("stroke", color("US Gross"))
    .attr("stroke-width", 2)
    .attr("d", lineUS);

  g.append("path")
    .datum(data)
    .attr("fill", "none")
    .attr("stroke", color("Worldwide Gross"))
    .attr("stroke-width", 2)
    .attr("d", lineWorld);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 10)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("IMDB Rating (binned)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -60)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Mean of US and Worldwide Gross");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 10})`);

  seriesNames.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${i * 20})`);
    row.append("line").attr("x1", 0).attr("x2", 15).attr("y1", 0).attr("y2", 0)
      .attr("stroke", color(s)).attr("stroke-width", 2);
    row.append("text").attr("x", 20).attr("y", 4).text(s).style("font-size", "11px");
  });
})();
