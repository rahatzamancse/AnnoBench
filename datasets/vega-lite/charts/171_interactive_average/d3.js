const svg = d3.select("body").append("svg");

const padding = 5;
const height = 300;

svg.style("background", "white");

(async () => {
  const rawData = await d3.csv("../../data/seattle-weather.csv");

  const data = rawData.map(d => ({
    ...d,
    date: new Date(d.date),
    precipitation: +d.precipitation
  }));

  const monthData = d3.rollups(
    data,
    v => d3.mean(v, d => d.precipitation),
    d => d.date.getMonth()
  ).map(([month, mean]) => ({
    month: new Date(2001, month, 1),
    mean_precipitation: mean
  })).sort((a, b) => a.month - b.month);

  const xStep = 20;
  const xScale = d3.scaleBand()
    .domain(monthData.map(d => d.month))
    .range([0, monthData.length * xStep])
    .paddingInner(0.1)
    .paddingOuter(0.05);

  const width = xScale.range()[1];

  const overallMean = d3.mean(data, d => d.precipitation);

  const yMax = Math.max(d3.max(monthData, d => d.mean_precipitation), overallMean);
  const yScale = d3.scaleLinear()
    .domain([0, yMax])
    .range([height, 0])
    .nice();

  svg.attr("width", width + padding * 2 + 60)
    .attr("height", height + padding * 2 + 60);

  const g = svg.append("g").attr("transform", `translate(${padding + 45},${padding + 5})`);

  // Grid
  g.append("g")
    .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .selectAll("line").attr("stroke", "#ddd");
  g.select(".domain").remove();

  // Bars
  g.selectAll("rect")
    .data(monthData)
    .join("rect")
    .attr("x", d => xScale(d.month))
    .attr("width", xScale.bandwidth())
    .attr("y", d => yScale(d.mean_precipitation))
    .attr("height", d => height - yScale(d.mean_precipitation))
    .attr("fill", "#4c78a8");

  // Average line (over all data, no brush = all data selected)
  g.append("line")
    .attr("x1", 0)
    .attr("x2", width)
    .attr("y1", yScale(overallMean))
    .attr("y2", yScale(overallMean))
    .attr("stroke", "firebrick")
    .attr("stroke-width", 3);

  // X axis
  const monthFormat = d3.timeFormat("%b");
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xScale).tickFormat(d => monthFormat(d)));

  g.append("text")
    .attr("x", width / 2)
    .attr("y", height + 40)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("date (month)");

  // Y axis
  g.append("g")
    .call(d3.axisLeft(yScale).ticks(Math.ceil(height / 40)));

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Mean of precipitation");
})();
