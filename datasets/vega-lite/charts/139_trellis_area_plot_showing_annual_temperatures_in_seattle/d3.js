(async () => {
  const raw = await d3.csv("../../data/seattle-weather-hourly-normals.csv", d3.autoType);

  raw.forEach(d => {
    d.order = (d.date.getHours() + 18) % 24;
    const m = d.date.getMonth();
    const day = d.date.getDate();
    d.monthdate = new Date(2001, m, day);
    d.hour = d.date.getHours();
  });

  const hourGroups = d3.rollup(raw, v => v, d => d.hour);
  const hoursOrdered = [...hourGroups.keys()]
    .sort((a, b) => ((a + 18) % 24) - ((b + 18) % 24));

  const aggData = d3.rollup(raw,
    v => d3.mean(v, d => d.temperature),
    d => d.hour, d => d.monthdate.getTime()
  );

  const hourLabel = h => {
    if (h === 0) return "Midnight";
    if (h === 12) return "Noon";
    const d = new Date(2000, 0, 1, h);
    return d3.timeFormat("%I:%M %p")(d);
  };

  const childWidth = 800;
  const childHeight = 25;
  const margin = { top: 40, right: 20, bottom: 40, left: 85 };
  const rowPadding = 1;

  const totalWidth = margin.left + childWidth + margin.right;
  const totalHeight = margin.top + hoursOrdered.length * childHeight + (hoursOrdered.length - 1) * rowPadding + margin.bottom;

  const svg = d3.select("body").append("svg")
    .attr("width", totalWidth)
    .attr("height", totalHeight)
    .style("background", "white");

  svg.append("text")
    .attr("x", margin.left)
    .attr("y", 16)
    .attr("font-size", "13px")
    .attr("font-weight", "bold")
    .text("Seattle Temperature Normals");

  const allMonthdates = [...new Set(raw.map(d => d.monthdate.getTime()))].sort((a, b) => a - b);
  const allTemps = raw.map(d => d.temperature);

  const x = d3.scaleTime()
    .domain([new Date(d3.min(allMonthdates)), new Date(d3.max(allMonthdates))])
    .range([0, childWidth]);

  const y = d3.scaleLinear()
    .domain(d3.extent(allTemps)).nice()
    .range([childHeight, 0]);

  svg.append("text")
    .attr("transform", `translate(${12},${margin.top + hoursOrdered.length * (childHeight + rowPadding) / 2}) rotate(-90)`)
    .attr("text-anchor", "middle")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("date (hours)");

  hoursOrdered.forEach((h, i) => {
    const yOff = margin.top + i * (childHeight + rowPadding);
    const g = svg.append("g")
      .attr("transform", `translate(${margin.left},${yOff})`);

    const hourAgg = aggData.get(h);
    if (!hourAgg) return;
    const areaData = [...hourAgg.entries()]
      .map(([t, temp]) => ({ monthdate: new Date(t), temp }))
      .sort((a, b) => a.monthdate - b.monthdate);

    const baseline = d3.min(y.domain());
    const area = d3.area()
      .x(d => x(d.monthdate))
      .y0(y(baseline))
      .y1(d => y(d.temp))
      .defined(d => d.temp != null);

    g.append("path")
      .datum(areaData)
      .attr("d", area)
      .attr("fill", "#4c78a8");

    svg.append("text")
      .attr("x", margin.left - 5)
      .attr("y", yOff + childHeight / 2)
      .attr("text-anchor", "end")
      .attr("dominant-baseline", "middle")
      .attr("font-size", "9px")
      .text(hourLabel(h));
  });

  const lastY = margin.top + (hoursOrdered.length - 1) * (childHeight + rowPadding);
  svg.append("g")
    .attr("transform", `translate(${margin.left},${lastY + childHeight})`)
    .call(d3.axisBottom(x).tickFormat(d3.timeFormat("%b")).ticks(Math.ceil(childWidth / 40)))
    .call(g => g.selectAll("text").style("font-size", "10px"))
    .append("text")
    .attr("x", childWidth / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Month");
})();
