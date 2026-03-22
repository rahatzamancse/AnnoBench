const width = 300;
const height = 200;
const margin = {top: 10, right: 160, bottom: 35, left: 20};

const category20b = [
  "#393b79","#5254a3","#6b6ecf","#9c9ede",
  "#637939","#8ca252","#b5cf6b","#cedb9c",
  "#8c6d31","#bd9e39","#e7ba52","#e7cb94",
  "#843c39","#ad494a","#d6616b","#e7969c",
  "#7b4173","#a55194","#ce6dbd","#de9ed6"
];

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const raw = await d3.json("../../data/unemployment-across-industries.json");
  raw.forEach(d => { d.date = new Date(d.date); });

  const nested = d3.rollup(raw,
    v => d3.sum(v, d => d.count),
    d => d3.timeMonth(d.date).getTime(),
    d => d.series
  );

  const seriesNames = [...new Set(raw.map(d => d.series))].sort();
  const times = [...nested.keys()].sort((a, b) => a - b);

  const pivoted = times.map(t => {
    const row = {yearmonth_date: new Date(t)};
    const seriesMap = nested.get(t);
    seriesNames.forEach(s => { row[s] = seriesMap?.get(s) || 0; });
    return row;
  });

  const stackKeys = seriesNames.slice().reverse();
  const stacked = d3.stack()
    .keys(stackKeys)
    .offset(d3.stackOffsetSilhouette)(pivoted);

  const color = d3.scaleOrdinal().domain(seriesNames).range(category20b);

  const x = d3.scaleTime()
    .domain(d3.extent(pivoted, d => d.yearmonth_date))
    .range([0, width]);

  const yMin = d3.min(stacked, layer => d3.min(layer, d => d[0]));
  const yMax = d3.max(stacked, layer => d3.max(layer, d => d[1]));

  const y = d3.scaleLinear()
    .domain([yMin, yMax]).nice()
    .range([height, 0]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(-height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  const area = d3.area()
    .x(d => x(d.data.yearmonth_date))
    .y0(d => y(d[0]))
    .y1(d => y(d[1]));

  g.selectAll(".layer")
    .data(stacked)
    .join("path")
    .attr("fill", d => color(d.key))
    .attr("d", area);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x)
      .ticks(Math.ceil(width / 40))
      .tickFormat(d3.timeFormat("%Y"))
      .tickSize(0))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll("text").style("font-size", "11px"))
    .append("text")
    .attr("x", width / 2).attr("y", 25)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("date (year-month)");

  const legend = svg.append("g")
    .attr("transform", `translate(${margin.left + width + 10},${margin.top})`);

  legend.append("text")
    .attr("font-weight", "bold")
    .attr("font-size", "11px")
    .text("series");

  seriesNames.forEach((s, i) => {
    const row = legend.append("g")
      .attr("transform", `translate(0,${15 + i * 15})`);
    row.append("circle").attr("r", 5).attr("fill", color(s));
    row.append("text").attr("x", 10).attr("y", 4)
      .attr("font-size", "10px").text(s);
  });
})();
