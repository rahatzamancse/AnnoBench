const svg = d3.select("body").append("svg")
  .attr("width", 973)
  .attr("height", 260)
  .style("background", "white");

(async () => {
  const raw = await d3.json("../../data/flights-5k.json");
  const data = raw.map(d => {
    const dt = new Date(d.date);
    return { ...d, time: dt.getHours() + dt.getMinutes() / 60 };
  });

  const width = 963, childHeight = 100, padding = 5, gap = 20;
  const margin = { top: 10, right: 10, bottom: 30, left: 50 };
  const plotW = width - margin.left - margin.right;

  const timeExtent = d3.extent(data, d => d.time);
  const bins = d3.bin().domain(timeExtent).thresholds(30).value(d => d.time)(data);

  function drawHistogram(parent, bins, yOffset) {
    const g = parent.append("g").attr("transform", `translate(${padding + margin.left},${padding + yOffset})`);

    const x = d3.scaleLinear().domain([bins[0].x0, bins[bins.length - 1].x1]).range([0, plotW]);
    const y = d3.scaleLinear().domain([0, d3.max(bins, d => d.length)]).nice().range([childHeight, 0]);

    g.selectAll("rect")
      .data(bins)
      .join("rect")
      .attr("x", d => x(d.x0) + 0.5)
      .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
      .attr("y", d => y(d.length))
      .attr("height", d => childHeight - y(d.length))
      .attr("fill", "#4c78a8");

    g.append("g").attr("transform", `translate(0,${childHeight})`).call(d3.axisBottom(x));
    g.append("g").call(d3.axisLeft(y).ticks(childHeight / 40));
    g.append("text").attr("x", plotW / 2).attr("y", childHeight + 25).attr("text-anchor", "middle").attr("font-size", 11).text("time (binned)");
    g.append("text").attr("transform", "rotate(-90)").attr("x", -childHeight / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("Count of Records");
  }

  drawHistogram(svg, bins, 0);
  drawHistogram(svg, bins, childHeight + margin.top + margin.bottom + gap);
})();
