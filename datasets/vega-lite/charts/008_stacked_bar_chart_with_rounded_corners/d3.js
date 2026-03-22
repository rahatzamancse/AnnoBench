(async () => {
  const raw = await d3.csv("../../data/seattle-weather.csv", d3.autoType);

  const byMonth = d3.rollup(raw,
    v => d3.rollup(v, arr => arr.length, d => d.weather),
    d => d.date.getMonth()
  );

  const weatherTypes = [...new Set(raw.map(d => d.weather))].sort();
  const months = d3.range(0, 12);
  const monthLabels = months.map(m =>
    new Date(2000, m, 1).toLocaleString("en", {month: "short"})
  );

  const stackData = months.map(m => {
    const counts = byMonth.get(m) || new Map();
    const row = {month: monthLabels[m]};
    weatherTypes.forEach(w => { row[w] = counts.get(w) || 0; });
    return row;
  });

  const stack = d3.stack()
    .keys([...weatherTypes].reverse())
    .order(d3.stackOrderNone)
    .offset(d3.stackOffsetNone);

  const series = stack(stackData);

  const step = 20;
  const paddingInner = 0.1;
  const paddingOuter = 0.05;
  const n = 12;
  const width = step * (n - paddingInner + 2 * paddingOuter);
  const height = 300;
  const margin = {top: 10, right: 120, bottom: 40, left: 50};

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand()
    .domain(monthLabels)
    .range([0, width])
    .paddingInner(paddingInner)
    .paddingOuter(paddingOuter);

  const y = d3.scaleLinear()
    .domain([0, d3.max(series, s => d3.max(s, d => d[1]))]).nice()
    .range([height, 0]);

  const color = d3.scaleOrdinal()
    .domain(weatherTypes)
    .range(d3.schemeTableau10);

  g.append("g")
    .call(d3.axisLeft(y)
      .ticks(Math.ceil(height / 40))
      .tickSize(-width)
      .tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const topSeries = series[0].key;

  g.selectAll(".series")
    .data(series)
    .join("g")
    .attr("fill", d => color(d.key))
    .selectAll("rect")
    .data(d => d.map(pt => ({...pt, key: d.key})))
    .join("rect")
    .attr("x", d => x(d.data.month))
    .attr("y", d => y(d[1]))
    .attr("height", d => y(d[0]) - y(d[1]))
    .attr("width", x.bandwidth())
    .attr("rx", d => d.key === topSeries ? 3 : 0)
    .attr("ry", d => d.key === topSeries ? 3 : 0);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).tickSizeOuter(0))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2)
    .attr("y", 30)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("date (month)");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -35)
    .attr("fill", "black")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Count of Records");

  const legend = svg.append("g")
    .attr("transform", `translate(${width + margin.left + 10},${margin.top})`);

  legend.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text("weather");

  weatherTypes.forEach((w, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0,${15 + i * 18})`);
    row.append("rect")
      .attr("width", 15).attr("height", 15)
      .attr("fill", color(w));
    row.append("text")
      .attr("x", 20).attr("y", 12)
      .attr("font-size", "11px")
      .text(w);
  });
})();
