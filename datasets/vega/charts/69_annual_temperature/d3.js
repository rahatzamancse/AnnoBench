(async () => {
  const chartWidth = 800;
  const rangeStep = 25;
  const hourOrder = [6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,0,1,2,3,4,5];
  const totalHeight = rangeStep * hourOrder.length;
  const padding = 5;
  const margin = { top: 30, right: padding, bottom: 30, left: 90 };

  const svg = d3.select("body").append("svg")
    .attr("width", chartWidth + margin.left + margin.right)
    .attr("height", totalHeight + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  svg.append("text")
    .attr("x", margin.left)
    .attr("y", 18)
    .attr("font-size", 14)
    .attr("font-weight", "bold")
    .text("Seattle Annual Temperatures");

  const raw = await d3.csv("../../data/seattle-weather-hourly-normals.csv", d => ({
    date: new Date(d.date),
    temperature: +d.temperature
  }));

  const data = raw.map(d => ({
    temperature: d.temperature,
    hour: d.date.getHours(),
    date: new Date(d.date.getFullYear(), d.date.getMonth(), d.date.getDate())
  }));

  const rowScale = d3.scaleBand()
    .domain(hourOrder)
    .range([0, totalHeight]);

  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, chartWidth]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => d.temperature))
    .range([rangeStep, 1]);

  const area = d3.area()
    .x(d => x(d.date))
    .y0(rangeStep)
    .y1(d => y(d.temperature));

  const grouped = d3.group(data, d => d.hour);

  hourOrder.forEach(hour => {
    const hourData = grouped.get(hour);
    if (!hourData) return;
    hourData.sort((a, b) => a.date - b.date);

    const rowG = g.append("g")
      .attr("transform", `translate(0,${rowScale(hour)})`);

    rowG.append("path")
      .datum(hourData)
      .attr("d", area)
      .attr("fill", "#4682b4");
  });

  g.append("g")
    .attr("transform", `translate(0,${totalHeight})`)
    .call(d3.axisBottom(x).tickFormat(d3.timeFormat("%b")))
    .call(ax => ax.select(".domain").remove())
    .append("text")
    .attr("x", chartWidth / 2)
    .attr("y", 25)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .text("Month");

  function hourLabel(h) {
    if (h === 0) return "Midnight";
    if (h === 12) return "Noon";
    if (h < 12) return `${h}:00 am`;
    return `${h - 12}:00 pm`;
  }

  const leftAxis = g.append("g")
    .call(d3.axisLeft(rowScale).tickSize(0).tickFormat(hourLabel))
    .call(ax => ax.select(".domain").remove());

  leftAxis.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -totalHeight / 2)
    .attr("y", -50)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .text("Hour");
})();
