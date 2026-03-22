(async () => {
  const raw = await d3.json("../../data/movies.json");
  const data = raw.filter(d => d["IMDB Rating"] != null);

  data.forEach(d => { d["IMDB Rating"] = +d["IMDB Rating"]; });

  const binGen = d3.bin()
    .value(d => d["IMDB Rating"])
    .thresholds(10);
  const bins = binGen(data);

  const plotData = bins
    .filter(b => b.x0 != null && b.x1 != null && b.length > 0)
    .map(b => {
      const midpoint = (b.x0 + b.x1) / 2;
      const usVals = b.filter(d => d["US Gross"] != null).map(d => +d["US Gross"]);
      const wwVals = b.filter(d => d["Worldwide Gross"] != null).map(d => +d["Worldwide Gross"]);
      return {
        midpoint,
        meanUS: usVals.length ? d3.mean(usVals) : null,
        meanWW: wwVals.length ? d3.mean(wwVals) : null
      };
    })
    .filter(d => d.meanUS != null || d.meanWW != null);

  const width = 300;
  const height = 300;
  const margin = { top: 10, right: 120, bottom: 40, left: 70 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const xExtent = d3.extent(plotData, d => d.midpoint);
  const x = d3.scaleLinear()
    .domain(xExtent)
    .range([0, width]);

  const yMax = d3.max(plotData, d => Math.max(d.meanUS || 0, d.meanWW || 0));
  const y = d3.scaleLinear()
    .domain([0, yMax]).nice()
    .range([height, 0]);

  const category10 = ["#1f77b4","#ff7f0e","#2ca02c","#d62728","#9467bd"];
  const color = d3.scaleOrdinal()
    .domain(["US Gross", "Worldwide Gross"])
    .range(category10);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("rect")
    .attr("width", width).attr("height", height)
    .attr("fill", "none").attr("stroke", "#ddd");

  const lineUS = d3.line()
    .defined(d => d.meanUS != null)
    .x(d => x(d.midpoint))
    .y(d => y(d.meanUS));

  const lineWW = d3.line()
    .defined(d => d.meanWW != null)
    .x(d => x(d.midpoint))
    .y(d => y(d.meanWW));

  g.append("path")
    .datum(plotData)
    .attr("d", lineUS)
    .attr("fill", "none")
    .attr("stroke", color("US Gross"))
    .attr("stroke-width", 2);

  g.append("path")
    .datum(plotData)
    .attr("d", lineWW)
    .attr("fill", "none")
    .attr("stroke", color("Worldwide Gross"))
    .attr("stroke-width", 2);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 10)))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("IMDB Rating (binned)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -55)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Mean of US and Worldwide Gross");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 15},${margin.top + 10})`);
  ["US Gross", "Worldwide Gross"].forEach((label, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${i * 20})`);
    row.append("line").attr("x1", 0).attr("x2", 20).attr("y1", 0).attr("y2", 0)
      .attr("stroke", color(label)).attr("stroke-width", 2);
    row.append("text").attr("x", 25).attr("y", 4).attr("font-size", "10px").text(label);
  });
})();
