const padding = 5;
const width = 300;
const height = 300;
const margin = { top: 10, right: 10, bottom: 40, left: 60 };

(async () => {
  const raw = await d3.csv("../../data/seattle-weather.csv", d => ({
    ...d,
    date: new Date(d.date),
    precipitation: +d.precipitation
  }));

  const byMonth = d3.rollups(raw, v => d3.mean(v, d => d.precipitation), d => d.date.getMonth());
  const data = byMonth.map(([month, mean]) => {
    const monthStart = new Date(2001, month, 1);
    const monthEnd = new Date(2001, month + 1, 1);
    const prevMonthMid = new Date((new Date(2001, month - 1, 1).getTime() + monthStart.getTime()) / 2);
    const nextMonthMid = new Date((monthStart.getTime() + monthEnd.getTime()) / 2);
    return {
      month,
      rectStart: prevMonthMid,
      rectEnd: nextMonthMid,
      monthStart,
      monthEnd,
      mean_precipitation: mean
    };
  }).filter(d => d.mean_precipitation != null && isFinite(d.mean_precipitation));

  data.sort((a, b) => a.month - b.month);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const allDates = data.flatMap(d => [d.rectStart, d.rectEnd]);
  const x = d3.scaleTime()
    .domain(d3.extent(allDates))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, d => d.mean_precipitation)]).nice()
    .range([height, 0]);

  g.append("g")
    .selectAll("line")
    .data(y.ticks(Math.ceil(height / 40)))
    .join("line")
    .attr("x1", 0).attr("x2", width)
    .attr("y1", d => y(d)).attr("y2", d => y(d))
    .attr("stroke", "#ddd");

  g.selectAll("rect")
    .data(data)
    .join("rect")
    .attr("x", d => x(d.rectStart))
    .attr("width", d => Math.max(0.25, x(d.rectEnd) - x(d.rectStart)))
    .attr("y", d => y(d.mean_precipitation))
    .attr("height", d => height - y(d.mean_precipitation))
    .attr("fill", "#4c78a8");

  const xAxis = g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x)
      .ticks(d3.timeMonth.every(1))
      .tickFormat(d3.timeFormat("%b"))
    );

  xAxis.append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("date (month)");

  const yAxis = g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)));

  yAxis.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -45)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Mean of precipitation");
})();
