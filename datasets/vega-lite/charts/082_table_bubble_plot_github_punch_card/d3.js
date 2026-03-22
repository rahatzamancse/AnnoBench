(async () => {
  const raw = await d3.csv("../../data/github.csv", d => {
    const t = new Date(d.time);
    return { time: t, count: +d.count };
  });

  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const dayOrder = [1, 2, 3, 4, 5, 6, 0];

  const grouped = d3.rollups(
    raw,
    v => d3.sum(v, d => d.count),
    d => d.time.getHours(),
    d => d.time.getDay()
  );

  const data = [];
  for (const [hour, days] of grouped) {
    for (const [day, sum] of days) {
      data.push({ hour, day, sum_count: sum });
    }
  }

  const hours = d3.range(0, 24);
  const step = 20;
  const padding = 5;

  const width = hours.length * step;
  const height = dayOrder.length * step;
  const margin = { top: 10, right: 120, bottom: 40, left: 60 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right + padding * 2)
    .attr("height", height + margin.top + margin.bottom + padding * 2)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left + padding},${margin.top + padding})`);

  const x = d3.scalePoint()
    .domain(hours)
    .range([0, width - step])
    .padding(0.5);

  const y = d3.scalePoint()
    .domain(dayOrder)
    .range([0, height - step])
    .padding(0.5);

  const maxCount = d3.max(data, d => d.sum_count);
  const size = d3.scaleLinear()
    .domain([0, maxCount])
    .range([4, 361]);

  g.selectAll("circle")
    .data(data.filter(d => d.sum_count > 0))
    .join("circle")
    .attr("cx", d => x(d.hour))
    .attr("cy", d => y(d.day))
    .attr("r", d => Math.sqrt(size(d.sum_count) / Math.PI))
    .attr("fill", "#4c78a8");

  g.append("g")
    .attr("transform", `translate(0,${height - step / 2})`)
    .call(d3.axisBottom(x)
      .tickValues(hours)
      .tickFormat(d => `${d}:00`)
      .tickSize(0))
    .call(g => g.select(".domain").attr("stroke", "#ddd"))
    .selectAll("text")
    .style("font-size", "10px")
    .attr("dy", "1em");

  g.append("text")
    .attr("x", (width - step) / 2)
    .attr("y", height + 10)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("time (hours)");

  g.append("g")
    .call(d3.axisLeft(y)
      .tickFormat(d => dayNames[dayOrder.indexOf(d)])
      .tickSize(0))
    .call(g => g.select(".domain").attr("stroke", "#ddd"))
    .selectAll("text")
    .style("font-size", "10px");

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -(height - step) / 2)
    .attr("y", -45)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("time (day)");

  const legendX = width + 20;
  const legendTitle = g.append("text")
    .attr("x", legendX)
    .attr("y", 0)
    .style("font-size", "11px")
    .style("font-weight", "bold")
    .text("Sum of count");

  const legendValues = [0, Math.round(maxCount / 4), Math.round(maxCount / 2), Math.round(3 * maxCount / 4), maxCount];
  const legendG = g.append("g").attr("transform", `translate(${legendX},15)`);

  legendG.selectAll("g")
    .data(legendValues.filter(v => v > 0))
    .join("g")
    .attr("transform", (d, i) => `translate(0,${i * 25 + 10})`)
    .each(function(d) {
      const el = d3.select(this);
      el.append("circle")
        .attr("r", Math.sqrt(size(d) / Math.PI))
        .attr("fill", "#4c78a8");
      el.append("text")
        .attr("x", 15)
        .attr("dy", "0.35em")
        .style("font-size", "10px")
        .text(d);
    });
})();
