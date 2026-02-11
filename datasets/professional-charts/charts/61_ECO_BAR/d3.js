// D3.js recreation of the chart (no annotations)
// Assumes d3 is already loaded on the page.

(function () {
  const dataWide = [
    { date: "2018-01", Rapeseed: 1.3, "Sunflower seeds": 1.9, "Sunflower oil": 11.1, Wheat: 1.4, Maize: 0.0 },
    { date: "2018-02", Rapeseed: 7.0, "Sunflower seeds": 1.3, "Sunflower oil": 4.4, Wheat: 0.8, Maize: 0.0 },
    { date: "2018-03", Rapeseed: 0.4, "Sunflower seeds": 1.7, "Sunflower oil": 5.7, Wheat: 0.7, Maize: 1.5 },
    { date: "2018-04", Rapeseed: 1.7, "Sunflower seeds": 4.9, "Sunflower oil": 3.8, Wheat: 0.8, Maize: 2.7 },
    { date: "2018-05", Rapeseed: 1.7, "Sunflower seeds": 2.0, "Sunflower oil": 5.1, Wheat: 1.5, Maize: 4.3 },
    { date: "2018-06", Rapeseed: 0.3, "Sunflower seeds": 2.3, "Sunflower oil": 4.2, Wheat: 0.0, Maize: 2.2 },
    { date: "2018-07", Rapeseed: 1.8, "Sunflower seeds": 5.7, "Sunflower oil": 6.0, Wheat: 1.0, Maize: 2.0 },
    { date: "2018-08", Rapeseed: 0.0, "Sunflower seeds": 2.4, "Sunflower oil": 7.4, Wheat: 0.8, Maize: 2.5 },
    { date: "2018-09", Rapeseed: 0.4, "Sunflower seeds": 0.0, "Sunflower oil": 8.9, Wheat: 0.0, Maize: 2.2 },
    { date: "2018-10", Rapeseed: 0.0, "Sunflower seeds": 1.6, "Sunflower oil": 5.4, Wheat: 0.0, Maize: 0.4 },
    { date: "2018-11", Rapeseed: 3.1, "Sunflower seeds": 5.1, "Sunflower oil": 2.0, Wheat: 0.3, Maize: 2.0 },
    { date: "2018-12", Rapeseed: 0.0, "Sunflower seeds": 1.0, "Sunflower oil": 2.4, Wheat: 0.0, Maize: 0.0 },

    { date: "2019-01", Rapeseed: 0.9, "Sunflower seeds": 0.0, "Sunflower oil": 2.9, Wheat: 0.0, Maize: 2.2 },
    { date: "2019-02", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 2.2, Wheat: 0.3, Maize: 3.1 },
    { date: "2019-03", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 5.1, Wheat: 0.0, Maize: 2.6 },
    { date: "2019-04", Rapeseed: 0.0, "Sunflower seeds": 1.8, "Sunflower oil": 4.2, Wheat: 0.3, Maize: 1.0 },
    { date: "2019-05", Rapeseed: 1.3, "Sunflower seeds": 1.8, "Sunflower oil": 8.1, Wheat: 0.0, Maize: 0.0 },
    { date: "2019-06", Rapeseed: 8.0, "Sunflower seeds": 4.4, "Sunflower oil": 6.0, Wheat: 0.0, Maize: 0.0 },
    { date: "2019-07", Rapeseed: 12.6, "Sunflower seeds": 0.0, "Sunflower oil": 2.2, Wheat: 0.0, Maize: 0.7 },
    { date: "2019-08", Rapeseed: 8.7, "Sunflower seeds": 0.0, "Sunflower oil": 0.4, Wheat: 0.0, Maize: 0.0 },
    { date: "2019-09", Rapeseed: 10.2, "Sunflower seeds": 1.4, "Sunflower oil": 1.0, Wheat: 0.0, Maize: 0.0 },
    { date: "2019-10", Rapeseed: 7.7, "Sunflower seeds": 0.0, "Sunflower oil": 1.0, Wheat: 0.6, Maize: 0.0 },
    { date: "2019-11", Rapeseed: 7.0, "Sunflower seeds": 1.0, "Sunflower oil": 2.4, Wheat: 0.0, Maize: 0.0 },
    { date: "2019-12", Rapeseed: 8.7, "Sunflower seeds": 2.3, "Sunflower oil": 1.9, Wheat: 0.0, Maize: 0.0 },

    { date: "2020-01", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 3.5, Wheat: 0.0, Maize: 0.3 },
    { date: "2020-02", Rapeseed: 0.0, "Sunflower seeds": 1.5, "Sunflower oil": 8.8, Wheat: 0.0, Maize: 2.2 },
    { date: "2020-03", Rapeseed: 0.0, "Sunflower seeds": 3.5, "Sunflower oil": 14.2, Wheat: 0.0, Maize: 2.9 },
    { date: "2020-04", Rapeseed: 0.0, "Sunflower seeds": 2.8, "Sunflower oil": 18.2, Wheat: 0.0, Maize: 2.6 },
    { date: "2020-05", Rapeseed: 0.0, "Sunflower seeds": 1.8, "Sunflower oil": 17.6, Wheat: 0.0, Maize: 1.6 },
    { date: "2020-06", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 10.5, Wheat: 0.0, Maize: 1.5 },
    { date: "2020-07", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 4.7, Wheat: 0.0, Maize: 0.3 },
    { date: "2020-08", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 4.1, Wheat: 0.0, Maize: 0.0 },
    { date: "2020-09", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 3.1, Wheat: 0.0, Maize: 0.0 },
    { date: "2020-10", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 2.7, Wheat: 0.0, Maize: 0.0 },
    { date: "2020-11", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 4.8, Wheat: 0.0, Maize: 0.0 },
    { date: "2020-12", Rapeseed: 0.0, "Sunflower seeds": 0.0, "Sunflower oil": 6.3, Wheat: 0.0, Maize: 0.0 },

    { date: "2021-01", Rapeseed: 0.0, "Sunflower seeds": 1.8, "Sunflower oil": 12.5, Wheat: 0.0, Maize: 1.7 },
    { date: "2021-02", Rapeseed: 0.0, "Sunflower seeds": 4.4, "Sunflower oil": 11.7, Wheat: 0.0, Maize: 1.2 },
    { date: "2021-03", Rapeseed: 0.0, "Sunflower seeds": 4.0, "Sunflower oil": 13.9, Wheat: 0.0, Maize: 4.8 },
    { date: "2021-04", Rapeseed: 0.0, "Sunflower seeds": 6.8, "Sunflower oil": 10.8, Wheat: 0.0, Maize: 2.0 },
    { date: "2021-05", Rapeseed: 0.0, "Sunflower seeds": 6.3, "Sunflower oil": 17.4, Wheat: 0.0, Maize: 8.6 },
    { date: "2021-06", Rapeseed: 0.0, "Sunflower seeds": 6.6, "Sunflower oil": 19.0, Wheat: 0.0, Maize: 5.0 },
    { date: "2021-07", Rapeseed: 0.0, "Sunflower seeds": 2.2, "Sunflower oil": 16.0, Wheat: 0.0, Maize: 8.9 },
    { date: "2021-08", Rapeseed: 4.6, "Sunflower seeds": 12.3, "Sunflower oil": 14.6, Wheat: 0.0, Maize: 6.0 },
    { date: "2021-09", Rapeseed: 13.6, "Sunflower seeds": 17.4, "Sunflower oil": 13.2, Wheat: 0.0, Maize: 7.8 },
    { date: "2021-10", Rapeseed: 12.3, "Sunflower seeds": 14.8, "Sunflower oil": 12.3, Wheat: 0.0, Maize: 6.5 },
    { date: "2021-11", Rapeseed: 10.7, "Sunflower seeds": 12.5, "Sunflower oil": 9.8, Wheat: 0.0, Maize: 4.7 },
    { date: "2021-12", Rapeseed: 9.1, "Sunflower seeds": 11.0, "Sunflower oil": 10.1, Wheat: 0.0, Maize: 4.2 },

    { date: "2022-01", Rapeseed: 6.6, "Sunflower seeds": 41.8, "Sunflower oil": 110.0, Wheat: 13.2, Maize: 48.4 },
    { date: "2022-02", Rapeseed: 9.8, "Sunflower seeds": 49.7, "Sunflower oil": 122.6, Wheat: 16.8, Maize: 57.9 },
    { date: "2022-03", Rapeseed: 12.8, "Sunflower seeds": 54.5, "Sunflower oil": 125.6, Wheat: 19.6, Maize: 63.8 },
    { date: "2022-04", Rapeseed: 16.1, "Sunflower seeds": 59.3, "Sunflower oil": 127.3, Wheat: 22.5, Maize: 69.7 },
    { date: "2022-05", Rapeseed: 21.0, "Sunflower seeds": 68.4, "Sunflower oil": 136.9, Wheat: 27.4, Maize: 80.9 },
    { date: "2022-06", Rapeseed: 25.8, "Sunflower seeds": 78.2, "Sunflower oil": 146.8, Wheat: 32.4, Maize: 92.4 },
    { date: "2022-07", Rapeseed: 33.2, "Sunflower seeds": 93.4, "Sunflower oil": 165.9, Wheat: 39.7, Maize: 109.7 },
    { date: "2022-08", Rapeseed: 40.4, "Sunflower seeds": 99.8, "Sunflower oil": 157.9, Wheat: 45.5, Maize: 119.6 },
    { date: "2022-09", Rapeseed: 43.7, "Sunflower seeds": 100.2, "Sunflower oil": 145.5, Wheat: 47.4, Maize: 120.6 },
    { date: "2022-10", Rapeseed: 50.3, "Sunflower seeds": 108.2, "Sunflower oil": 143.5, Wheat: 53.0, Maize: 130.7 },
    { date: "2022-11", Rapeseed: 60.3, "Sunflower seeds": 122.0, "Sunflower oil": 147.0, Wheat: 61.7, Maize: 147.9 },
    { date: "2022-12", Rapeseed: 68.1, "Sunflower seeds": 130.4, "Sunflower oil": 141.8, Wheat: 68.1, Maize: 158.8 }
  ];

  const colors = new Map([
    ["Rapeseed", "#b9cfe0"],
    ["Sunflower seeds", "#b7b09c"],
    ["Sunflower oil", "#6b685a"],
    ["Wheat", "#3bb7cf"],
    ["Maize", "#1f5a9d"]
  ]);

  const stackKeys = ["Maize", "Wheat", "Sunflower oil", "Sunflower seeds", "Rapeseed"]; // bottom -> top
  const legendKeys = ["Rapeseed", "Sunflower seeds", "Sunflower oil", "Wheat", "Maize"]; // top -> bottom

  const parseYM = d3.timeParse("%Y-%m");
  const monthAdd = d3.timeMonth.offset;

  const data = dataWide.map(d => ({
    ...d,
    t: parseYM(d.date)
  }));

  const svgW = 1250 + 80 + 95;
  const svgH = 420 + 85 + 70;

  const margin = { left: 80, right: 95, top: 85, bottom: 70 };
  const innerW = 1250;
  const innerH = 420;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", svgW)
    .attr("height", svgH)
    .style("background", "white");

  // Title + subtitle
  svg.append("rect")
    .attr("x", 20)
    .attr("y", 12)
    .attr("width", 65)
    .attr("height", 7)
    .attr("fill", "#d91515");

  svg.append("text")
    .attr("x", 20)
    .attr("y", 58)
    .attr("fill", "#111")
    .style("font-family", "sans-serif")
    .style("font-size", "36px")
    .style("font-weight", 700)
    .text("Against the grain");

  svg.append("text")
    .attr("x", 20)
    .attr("y", 96)
    .attr("fill", "#111")
    .style("font-family", "sans-serif")
    .style("font-size", "28px")
    .style("font-weight", 400)
    .text("Ukraine, selected food exports to neighbouring countries*, $m");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Scales
  const x = d3.scaleTime()
    .domain(d3.extent(data, d => d.t))
    .range([0, innerW]);

  const y = d3.scaleLinear()
    .domain([0, 600])
    .range([innerH, 0]);

  // Gridlines (y)
  const yTicks = d3.range(0, 601, 100);

  g.append("g")
    .selectAll("line")
    .data(yTicks)
    .join("line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", d => y(d))
    .attr("y2", d => y(d))
    .attr("stroke", "#d9d9d9")
    .attr("stroke-width", 2);

  // Stacked data
  const stack = d3.stack().keys(stackKeys);
  const stacked = stack(data);

  // Bars: [t, t + 1 month] to match Vega x2 behavior
  const barLayer = g.append("g");

  barLayer
    .selectAll("g.layer")
    .data(stacked)
    .join("g")
    .attr("class", "layer")
    .attr("fill", s => colors.get(s.key))
    .selectAll("rect")
    .data(s => s.map(v => ({ key: s.key, d: v.data, y0: v[0], y1: v[1] })))
    .join("rect")
    .attr("x", v => x(v.d.t))
    .attr("width", v => Math.max(0.5, x(monthAdd(v.d.t, 1)) - x(v.d.t)))
    .attr("y", v => y(v.y1))
    .attr("height", v => Math.max(0, y(v.y0) - y(v.y1)));

  // Bottom axis baseline
  const axisG = g.append("g").attr("transform", `translate(0,${innerH})`);

  axisG.append("line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", 0)
    .attr("y2", 0)
    .attr("stroke", "#111")
    .attr("stroke-width", 2);

  // Monthly ticks (no labels)
  const monthStart = d3.timeMonth.floor(d3.min(data, d => d.t));
  const monthEnd = d3.timeMonth.ceil(d3.max(data, d => d.t));
  const months = d3.timeMonth.range(monthStart, monthEnd);

  axisG.append("g")
    .selectAll("line.monthTick")
    .data(months)
    .join("line")
    .attr("class", "monthTick")
    .attr("x1", d => x(d))
    .attr("x2", d => x(d))
    .attr("y1", 0)
    .attr("y2", 8)
    .attr("stroke", "#111")
    .attr("stroke-width", 1);

  // Year ticks + labels
  const years = d3.timeYear.range(d3.timeYear.floor(monthStart), d3.timeYear.ceil(monthEnd));
  const yearStarts = years.filter(d => d.getFullYear() >= 2019 && d.getFullYear() <= 2022);

  axisG.append("g")
    .selectAll("line.yearTick")
    .data(yearStarts)
    .join("line")
    .attr("class", "yearTick")
    .attr("x1", d => x(d))
    .attr("x2", d => x(d))
    .attr("y1", 0)
    .attr("y2", 18)
    .attr("stroke", "#111")
    .attr("stroke-width", 1.5);

  axisG.append("g")
    .selectAll("text.yearLabel")
    .data(yearStarts)
    .join("text")
    .attr("class", "yearLabel")
    .attr("x", d => x(d))
    .attr("y", 18 + 32) // label padding feel
    .attr("text-anchor", "middle")
    .attr("fill", "#111")
    .style("font-family", "sans-serif")
    .style("font-size", "26px")
    .text(d => (d.getFullYear() === 2019 ? "2019" : String(d.getFullYear()).slice(2)));

  // Right y labels (no ticks, no domain)
  const yAxisG = g.append("g").attr("transform", `translate(${innerW},0)`);

  yAxisG
    .selectAll("text.yLabel")
    .data(yTicks)
    .join("text")
    .attr("class", "yLabel")
    .attr("x", 10)
    .attr("y", d => y(d))
    .attr("dy", "0.35em")
    .attr("text-anchor", "start")
    .attr("fill", "#111")
    .style("font-family", "sans-serif")
    .style("font-size", "26px")
    .text(d => d);

  // Legend (left)
  const legendX = 20;
  const legendY = 145;
  const legend = svg.append("g").attr("transform", `translate(${legendX},${legendY})`);

  const itemH = 34;
  const sw = 18;

  const legendItem = legend
    .selectAll("g.item")
    .data(legendKeys)
    .join("g")
    .attr("class", "item")
    .attr("transform", (d, i) => `translate(0,${i * itemH})`);

  legendItem.append("rect")
    .attr("x", 0)
    .attr("y", -sw + 4)
    .attr("width", sw)
    .attr("height", sw)
    .attr("fill", d => colors.get(d));

  legendItem.append("text")
    .attr("x", sw + 10)
    .attr("y", 0)
    .attr("dy", "0.2em")
    .attr("fill", "#111")
    .style("font-family", "sans-serif")
    .style("font-size", "26px")
    .text(d => d);

  // Footnotes
  svg.append("text")
    .attr("x", 20)
    .attr("y", svgH - 18)
    .attr("fill", "#8d8d8d")
    .style("font-family", "sans-serif")
    .style("font-size", "22px")
    .style("font-weight", 400)
    .text("Source: UN Comtrade");

  svg.append("text")
    .attr("x", svgW - 20)
    .attr("y", svgH - 18)
    .attr("text-anchor", "end")
    .attr("fill", "#8d8d8d")
    .style("font-family", "sans-serif")
    .style("font-size", "22px")
    .style("font-weight", 400)
    .text("*Poland, Hungary, Slovakia, Bulgaria and Romania");
})();

