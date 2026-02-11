// D3.js reproduction (plain chart, no annotations). Assumes d3 is already loaded globally.

(() => {
  // -----------------------------
  // Data (same values as spec)
  // -----------------------------
  const data = [
    { date: "2020-12-01", cases: 0.7, deaths: 0.52, hosp: 0.62 },
    { date: "2020-12-15", cases: 0.82, deaths: 0.63, hosp: 0.72 },
    { date: "2020-12-29", cases: 0.88, deaths: 0.72, hosp: 0.8 },
    { date: "2021-01-12", cases: 1.0, deaths: 0.86, hosp: 0.96 },
    { date: "2021-01-26", cases: 0.84, deaths: 0.96, hosp: 1.02 },
    { date: "2021-02-09", cases: 0.62, deaths: 0.98, hosp: 0.96 },
    { date: "2021-02-23", cases: 0.46, deaths: 0.9, hosp: 0.82 },
    { date: "2021-03-09", cases: 0.36, deaths: 0.74, hosp: 0.62 },
    { date: "2021-03-23", cases: 0.3, deaths: 0.58, hosp: 0.48 },
    { date: "2021-04-06", cases: 0.28, deaths: 0.46, hosp: 0.4 },
    { date: "2021-04-20", cases: 0.26, deaths: 0.38, hosp: 0.34 },
    { date: "2021-05-04", cases: 0.24, deaths: 0.32, hosp: 0.3 },
    { date: "2021-05-18", cases: 0.21, deaths: 0.28, hosp: 0.27 },
    { date: "2021-06-01", cases: 0.18, deaths: 0.24, hosp: 0.23 },
    { date: "2021-06-15", cases: 0.14, deaths: 0.2, hosp: 0.19 },
    { date: "2021-06-29", cases: 0.12, deaths: 0.18, hosp: 0.17 },
    { date: "2021-07-13", cases: 0.14, deaths: 0.17, hosp: 0.18 },
    { date: "2021-07-27", cases: 0.2, deaths: 0.18, hosp: 0.22 },
    { date: "2021-08-10", cases: 0.32, deaths: 0.22, hosp: 0.34 },
    { date: "2021-08-24", cases: 0.46, deaths: 0.3, hosp: 0.48 },
    { date: "2021-09-07", cases: 0.54, deaths: 0.38, hosp: 0.56 },
    { date: "2021-09-21", cases: 0.5, deaths: 0.46, hosp: 0.52 },
    { date: "2021-10-05", cases: 0.42, deaths: 0.5, hosp: 0.46 },
    { date: "2021-10-19", cases: 0.36, deaths: 0.48, hosp: 0.4 },
    { date: "2021-11-02", cases: 0.32, deaths: 0.44, hosp: 0.36 },
    { date: "2021-11-16", cases: 0.34, deaths: 0.42, hosp: 0.38 },
    { date: "2021-11-30", cases: 0.4, deaths: 0.44, hosp: 0.42 },
    { date: "2021-12-07", cases: 0.38, deaths: 0.4, hosp: 0.4 },
    { date: "2021-12-14", cases: 0.55, deaths: 0.4, hosp: 0.52 },
    { date: "2021-12-21", cases: 0.95, deaths: 0.42, hosp: 0.7 },
    { date: "2021-12-28", cases: 1.6, deaths: 0.44, hosp: 0.86 },
    { date: "2022-01-04", cases: 2.5, deaths: 0.46, hosp: 0.98 },
    { date: "2022-01-10", cases: 3.07, deaths: 0.49, hosp: 1.05 }
  ];

  const parseDate = d3.timeParse("%Y-%m-%d");
  data.forEach(d => (d.dateObj = parseDate(d.date)));

  // -----------------------------
  // Layout
  // -----------------------------
  const innerWidth = 980;
  const innerHeight = 420;

  // Keep captions in the border (top padding area)
  const margin = { top: 175, right: 25, bottom: 55, left: 80 };

  const outerWidth = innerWidth + margin.left + margin.right;
  const outerHeight = innerHeight + margin.top + margin.bottom;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", outerWidth)
    .attr("height", outerHeight)
    .style("background", "white")
    .style("font-family", "sans-serif");

  // -----------------------------
  // Title + subtitle (border area)
  // -----------------------------
  const titleX = margin.left;
  const titleY = 32;

  const titleLines = [
    "Hospitalizations and cases break records as the omicron",
    "wave continues"
  ];

  const subtitleLines = [
    "Omicron's higher infection rate means hospitalizations are more than double their previous",
    "peak. Currently, the seven-day average of new daily cases is more than triple its previous",
    "peak, but the seven-day average of new daily deaths is about 49 percent of its previous peak."
  ];

  svg
    .append("text")
    .attr("x", titleX)
    .attr("y", titleY)
    .attr("fill", "#111")
    .style("font-size", "26px")
    .style("font-weight", "700")
    .selectAll("tspan")
    .data(titleLines)
    .join("tspan")
    .attr("x", titleX)
    .attr("dy", (d, i) => (i === 0 ? 0 : 30))
    .text(d => d);

  svg
    .append("text")
    .attr("x", titleX)
    .attr("y", titleY + 58)
    .attr("fill", "#333")
    .style("font-size", "14px")
    .style("font-weight", "400")
    .selectAll("tspan")
    .data(subtitleLines)
    .join("tspan")
    .attr("x", titleX)
    .attr("dy", (d, i) => (i === 0 ? 0 : 18))
    .text(d => d);

  // -----------------------------
  // Legend (border area)
  // -----------------------------
  const colors = new Map([
    ["Cases", "#ff6a3a"],
    ["Deaths", "#5a2a7a"],
    ["Hospitalizations", "#e6b5d8"]
  ]);

  const legendItems = ["Cases", "Deaths", "Hospitalizations"];
  const legendY = titleY + 58 + 18 * subtitleLines.length + 18; // under subtitle

  const legend = svg.append("g").attr("transform", `translate(${titleX},${legendY})`);

  const legendItem = legend
    .selectAll("g")
    .data(legendItems)
    .join("g")
    .attr("transform", (d, i) => `translate(${i * 135},0)`);

  legendItem
    .append("circle")
    .attr("r", 6.5)
    .attr("cx", 0)
    .attr("cy", 0)
    .attr("fill", d => colors.get(d));

  legendItem
    .append("text")
    .attr("x", 14)
    .attr("y", 5)
    .attr("fill", "#333")
    .style("font-size", "14px")
    .text(d => d);

  // -----------------------------
  // Plot group
  // -----------------------------
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Scales
  const x = d3
    .scaleTime()
    .domain(d3.extent(data, d => d.dateObj))
    .range([0, innerWidth]);

  const y = d3.scaleLinear().domain([0, 3.1]).range([innerHeight, 0]);

  // Y gridlines
  const yTicks = [0, 1, 2, 3];

  g.append("g")
    .attr("class", "grid")
    .call(
      d3
        .axisLeft(y)
        .tickValues(yTicks)
        .tickSize(-innerWidth)
        .tickFormat("")
    )
    .call(sel => sel.select(".domain").remove())
    .call(sel => sel.selectAll("line").attr("stroke", "#dedede").attr("stroke-opacity", 1));

  // Y axis labels
  g.append("g")
    .attr("class", "y-axis")
    .call(
      d3
        .axisLeft(y)
        .tickValues(yTicks)
        .tickSize(0)
        .tickFormat(d => `${Math.round(d * 100)}%`)
    )
    .call(sel => sel.select(".domain").remove())
    .call(sel => sel.selectAll("text").attr("fill", "#666").style("font-size", "13px"))
    .call(sel => sel.selectAll("line").remove());

  // Remove x-axis entirely (no ticks, no labels)
  // (We still use x scale for geometry.)

  // Line generator
  const line = d3
    .line()
    .x(d => x(d.dateObj))
    .y(d => y(d.value))
    .curve(d3.curveMonotoneX);

  const series = [
    { name: "Cases", key: "cases" },
    { name: "Deaths", key: "deaths" },
    { name: "Hospitalizations", key: "hosp" }
  ].map(s => ({
    name: s.name,
    values: data.map(d => ({ dateObj: d.dateObj, value: d[s.key] }))
  }));

  g.selectAll(".series-line")
    .data(series)
    .join("path")
    .attr("class", "series-line")
    .attr("fill", "none")
    .attr("stroke", d => colors.get(d.name))
    .attr("stroke-width", 2.5)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", d => line(d.values));
})();

