const svg = d3.select("body").append("svg")
  .attr("width", 1000)
  .attr("height", 360)
  .style("background", "white");

(async () => {
  const raw = await d3.json("../../data/flights-2k.json");
  const data = raw.map(d => {
    const dt = new Date(d.date);
    return { ...d, time: dt.getHours(), delay: +d.delay, distance: +d.distance };
  });

  const padding = 5, childWidth = 300, childHeight = 300, gap = 20;
  const margin = { top: 10, right: 10, bottom: 35, left: 45 };
  const plotW = childWidth - margin.left - margin.right;
  const plotH = childHeight - margin.top - margin.bottom;

  const fields = [
    { name: "distance", accessor: d => d.distance },
    { name: "delay", accessor: d => d.delay },
    { name: "time", accessor: d => d.time }
  ];

  fields.forEach((field, i) => {
    const xOffset = padding + i * (childWidth + gap) + margin.left;
    const g = svg.append("g").attr("transform", `translate(${xOffset},${padding + margin.top})`);

    const values = data.map(field.accessor).filter(v => isFinite(v));
    const extent = d3.extent(values);
    const bins = d3.bin().domain(extent).thresholds(20)(values);

    const x = d3.scaleLinear().domain([bins[0].x0, bins[bins.length - 1].x1]).range([0, plotW]);
    const yMax = d3.max(bins, b => b.length);
    const y = d3.scaleLinear().domain([0, yMax]).nice().range([plotH, 0]);

    g.selectAll("rect.bg")
      .data(bins)
      .join("rect")
      .attr("class", "bg")
      .attr("x", d => x(d.x0) + 0.5)
      .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
      .attr("y", d => y(d.length))
      .attr("height", d => plotH - y(d.length))
      .attr("fill", "#ddd");

    g.selectAll("rect.fg")
      .data(bins)
      .join("rect")
      .attr("class", "fg")
      .attr("x", d => x(d.x0) + 0.5)
      .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
      .attr("y", d => y(d.length))
      .attr("height", d => plotH - y(d.length))
      .attr("fill", "#4c78a8");

    g.append("g").attr("transform", `translate(0,${plotH})`).call(d3.axisBottom(x));
    g.append("text").attr("x", plotW / 2).attr("y", plotH + 30).attr("text-anchor", "middle").attr("font-size", 11).text(`${field.name} (binned)`);

    if (i === 0) {
      g.append("g").call(d3.axisLeft(y).ticks(plotH / 40));
      g.append("text").attr("transform", "rotate(-90)").attr("x", -plotH / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("Count of Records");
    }
  });
})();
