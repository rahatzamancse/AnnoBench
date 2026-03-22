const svg = d3.select("body").append("svg");

const padding = 5;
const width = 300;
const height = 200;

svg.attr("width", width + padding * 2 + 180)
  .attr("height", height + padding * 2 + 50)
  .style("background", "white");

const g = svg.append("g").attr("transform", `translate(${padding + 40},${padding + 5})`);

(async () => {
  const rawData = await d3.json("../../data/unemployment-across-industries.json");
  const parseDate = d3.timeParse("%Y-%m-%dT%H:%M:%S");

  const data = rawData.map(d => ({
    ...d,
    date: typeof d.date === "string" ? parseDate(d.date) || new Date(d.date) : d.date,
    count: +d.count,
    series: d.series
  }));

  const grouped = d3.rollups(
    data,
    v => d3.sum(v, d => d.count),
    d => d3.timeMonth(d.date),
    d => d.series
  );

  const allSeries = [...new Set(data.map(d => d.series))].sort();
  const colorScale = d3.scaleOrdinal().domain(allSeries).range(d3.schemeCategory20b || d3.schemePaired.concat(d3.schemeSet3));

  const pivoted = [];
  grouped.forEach(([date, seriesMap]) => {
    const sm = new Map(seriesMap);
    allSeries.forEach(s => {
      pivoted.push({ date, series: s, count: sm.get(s) || 0 });
    });
  });

  pivoted.sort((a, b) => a.date - b.date);

  const stackedData = d3.stack()
    .keys(allSeries)
    .value((group, key) => {
      const item = group[1].find(d => d.series === key);
      return item ? item.count : 0;
    })
    .offset(d3.stackOffsetSilhouette)
    .order(d3.stackOrderDescending)(
      d3.groups(pivoted, d => +d.date).map(([key, values]) => [new Date(+key), values])
    );

  const dates = d3.groups(pivoted, d => +d.date).map(([key]) => new Date(+key)).sort((a, b) => a - b);
  const xScale = d3.scaleTime().domain(d3.extent(dates)).range([0, width]);

  const allY = stackedData.flatMap(s => s.flatMap(d => [d[0], d[1]]));
  const yScale = d3.scaleLinear().domain(d3.extent(allY)).range([height, 0]).nice();

  const area = d3.area()
    .x((d, i) => xScale(dates[i]))
    .y0(d => yScale(d[0]))
    .y1(d => yScale(d[1]));

  g.selectAll("path")
    .data(stackedData)
    .join("path")
    .attr("d", area)
    .attr("fill", d => colorScale(d.key))
    .attr("opacity", 1);

  // Grid lines
  g.append("g")
    .call(d3.axisBottom(xScale).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .attr("stroke-opacity", 0.1)
    .select(".domain").remove();

  // X axis
  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xScale).tickFormat(d3.timeFormat("%Y")).ticks(Math.ceil(width / 40)));

  g.append("text")
    .attr("x", width / 2)
    .attr("y", height + 35)
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("date (year-month)");

  // Legend
  const legend = g.append("g").attr("transform", `translate(${width + 15}, 0)`);
  legend.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text("series");

  allSeries.forEach((s, i) => {
    const row = legend.append("g").attr("transform", `translate(0,${15 + i * 15})`);
    row.append("circle")
      .attr("r", 5)
      .attr("fill", colorScale(s));
    row.append("text")
      .attr("x", 10)
      .attr("dy", "0.35em")
      .attr("font-size", "9px")
      .text(s);
  });
})();
