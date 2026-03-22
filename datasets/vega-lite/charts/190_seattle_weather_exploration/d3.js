const svg = d3.select("body").append("svg")
  .attr("width", 750)
  .attr("height", 500)
  .style("background", "white");

(async () => {
  const raw = await d3.csv("../../data/seattle-weather.csv", d => ({
    ...d,
    date: new Date(d.date),
    temp_max: +d.temp_max,
    precipitation: +d.precipitation,
    weather: d.weather
  }));

  const padding = 5, width = 600, scatterHeight = 300;
  const margin = { top: 30, right: 120, bottom: 40, left: 50 };
  const plotW = width - margin.left - margin.right;

  svg.append("text").attr("x", padding).attr("y", padding + 15).attr("font-size", 13).attr("font-weight", "bold").text("Seattle Weather, 2012-2015");

  const data = raw.filter(d => d.temp_max != null && d.precipitation != null && isFinite(d.temp_max) && isFinite(d.precipitation));
  data.forEach(d => {
    d.monthdate = new Date(2012, d.date.getMonth(), d.date.getDate());
  });

  const weatherDomain = ["sun", "fog", "drizzle", "rain", "snow"];
  const weatherColors = ["#e7ba52", "#a7a7a7", "#aec7e8", "#1f77b4", "#9467bd"];
  const color = d3.scaleOrdinal().domain(weatherDomain).range(weatherColors);
  const size = d3.scaleLinear().domain([-1, 50]).range([4, 361]);

  const gScatter = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + 30 + margin.top})`);

  const xTime = d3.scaleTime().domain(d3.extent(data, d => d.monthdate)).range([0, plotW]);
  const yTemp = d3.scaleLinear().domain([-5, 40]).range([scatterHeight, 0]);

  gScatter.append("g").attr("transform", `translate(0,${scatterHeight})`).call(d3.axisBottom(xTime).tickFormat(d3.timeFormat("%b")));
  gScatter.append("g").call(d3.axisLeft(yTemp));
  gScatter.append("text").attr("x", plotW / 2).attr("y", scatterHeight + 35).attr("text-anchor", "middle").attr("font-size", 11).text("Date");
  gScatter.append("text").attr("transform", "rotate(-90)").attr("x", -scatterHeight / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("Maximum Daily Temperature (C)");

  gScatter.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => xTime(d.monthdate))
    .attr("cy", d => yTemp(d.temp_max))
    .attr("r", d => Math.sqrt(size(d.precipitation)) / Math.PI)
    .attr("fill", "transparent")
    .attr("stroke", d => color(d.weather))
    .attr("opacity", 0.7);

  const barY = scatterHeight + margin.top + margin.bottom + 50;
  const weatherCounts = d3.rollups(data, v => v.length, d => d.weather)
    .map(([weather, count]) => ({ weather, count }))
    .sort((a, b) => a.weather.localeCompare(b.weather));

  const gBar = svg.append("g").attr("transform", `translate(${padding + margin.left},${padding + 30 + barY})`);
  const barHeight = weatherCounts.length * 20;

  const xBar = d3.scaleLinear().domain([0, d3.max(weatherCounts, d => d.count)]).nice().range([0, plotW]);
  const yBar = d3.scaleBand().domain(weatherCounts.map(d => d.weather)).range([0, barHeight]).paddingInner(0.1).paddingOuter(0.05);

  gBar.append("g").attr("transform", `translate(0,${barHeight})`).call(d3.axisBottom(xBar));
  gBar.append("g").call(d3.axisLeft(yBar));
  gBar.append("text").attr("x", plotW / 2).attr("y", barHeight + 30).attr("text-anchor", "middle").attr("font-size", 11).text("Count of Records");
  gBar.append("text").attr("transform", "rotate(-90)").attr("x", -barHeight / 2).attr("y", -35).attr("text-anchor", "middle").attr("font-size", 11).text("Weather");

  gBar.selectAll("rect")
    .data(weatherCounts)
    .join("rect")
    .attr("x", 0)
    .attr("y", d => yBar(d.weather))
    .attr("width", d => xBar(d.count))
    .attr("height", yBar.bandwidth())
    .attr("fill", d => color(d.weather));

  const legend = gScatter.append("g").attr("transform", `translate(${plotW + 15},0)`);
  legend.append("text").attr("font-size", 11).attr("font-weight", "bold").text("Weather");
  weatherDomain.forEach((w, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${15 + i * 18})`);
    row.append("circle").attr("r", 4).attr("cx", 5).attr("fill", color(w)).attr("stroke", color(w)).attr("opacity", 0.7);
    row.append("text").attr("x", 15).attr("y", 4).attr("font-size", 10).text(w);
  });

  const sizeLegend = gScatter.append("g").attr("transform", `translate(${plotW + 15},${120})`);
  sizeLegend.append("text").attr("font-size", 11).attr("font-weight", "bold").text("Precipitation");
  [0, 10, 25, 50].forEach((v, i) => {
    const r = Math.sqrt(size(v)) / Math.PI;
    const row = sizeLegend.append("g").attr("transform", `translate(0,${20 + i * 25})`);
    row.append("circle").attr("r", r).attr("cx", 10).attr("fill", "transparent").attr("stroke", "lightgray").attr("opacity", 0.7);
    row.append("text").attr("x", 25).attr("y", 4).attr("font-size", 10).text(v);
  });
})();
