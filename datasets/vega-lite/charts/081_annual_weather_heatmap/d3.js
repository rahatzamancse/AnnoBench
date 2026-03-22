(async () => {
  const raw = await d3.csv("../../data/seattle-weather.csv", d => ({
    date: new Date(d.date),
    temp_max: +d.temp_max
  }));

  const data = raw.filter(d => d.date && isFinite(d.temp_max));

  const grouped = d3.rollup(data,
    v => d3.max(v, d => d.temp_max),
    d => d.date.getDate(),
    d => d.date.getMonth()
  );

  const processed = [];
  grouped.forEach((months, day) => {
    months.forEach((maxTemp, month) => {
      processed.push({ day, month, max_temp_max: maxTemp });
    });
  });

  const days = [...new Set(processed.map(d => d.day))].sort((a, b) => a - b);
  const months = [...new Set(processed.map(d => d.month))].sort((a, b) => a - b);

  const xStep = 13;
  const yStep = 13;
  const width = days.length * xStep;
  const height = months.length * yStep;
  const margin = { top: 30, right: 80, bottom: 30, left: 50 };

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  svg.append("text")
    .attr("x", margin.left + width / 2)
    .attr("y", 16)
    .attr("text-anchor", "middle")
    .style("font-size", "13px")
    .style("font-family", "sans-serif")
    .text("Daily Max Temperatures (C) in Seattle, WA");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(days)
    .range([0, width])
    .paddingInner(0)
    .paddingOuter(0);

  const y = d3.scaleBand()
    .domain(months)
    .range([0, height])
    .paddingInner(0)
    .paddingOuter(0);

  const tempExtent = d3.extent(processed, d => d.max_temp_max);
  const color = d3.scaleSequential(d3.interpolateYlGnBu)
    .domain(tempExtent);

  g.selectAll("rect")
    .data(processed)
    .join("rect")
    .attr("x", d => x(d.day))
    .attr("y", d => y(d.month))
    .attr("width", x.bandwidth())
    .attr("height", y.bandwidth())
    .attr("fill", d => color(d.max_temp_max));

  const tickDays = days.filter(d => d % 2 === 1);
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickValues(tickDays))
    .call(g => g.selectAll("text").style("font-size", "9px"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 25)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Day");

  const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  g.append("g")
    .call(d3.axisLeft(y).tickFormat(d => shortMonths[d]))
    .call(g => g.selectAll("text").style("font-size", "9px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -35)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Month");

  const legendHeight = Math.min(Math.max(height, 64), 200);
  const legendWidth = 15;
  const legendG = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 10}, ${margin.top + (height - legendHeight) / 2})`);

  const defs = svg.append("defs");
  const gradient = defs.append("linearGradient")
    .attr("id", "wh-grad")
    .attr("x1", "0%").attr("y1", "100%")
    .attr("x2", "0%").attr("y2", "0%");

  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    gradient.append("stop")
      .attr("offset", `${t * 100}%`)
      .attr("stop-color", color(tempExtent[0] + t * (tempExtent[1] - tempExtent[0])));
  }

  legendG.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .style("fill", "url(#wh-grad)");

  const legendScale = d3.scaleLinear()
    .domain(tempExtent)
    .range([legendHeight, 0]);

  legendG.append("g")
    .attr("transform", `translate(${legendWidth}, 0)`)
    .call(d3.axisRight(legendScale).ticks(5))
    .call(g => g.selectAll("text").style("font-size", "9px"));
})();
