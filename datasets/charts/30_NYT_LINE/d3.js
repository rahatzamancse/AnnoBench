// D3.js (assumes d3 is already loaded on the page)

(function () {
  const data = [
    { date: "2022-01-01", gwh: 1600 },
    { date: "2022-01-10", gwh: 1580 },
    { date: "2022-01-20", gwh: 1620 },
    { date: "2022-02-01", gwh: 1600 },
    { date: "2022-02-10", gwh: 1680 },
    { date: "2022-02-20", gwh: 1560 },
    { date: "2022-03-01", gwh: 1720 },
    { date: "2022-03-10", gwh: 1700 },
    { date: "2022-03-20", gwh: 1200 },
    { date: "2022-03-28", gwh: 1680 },
    { date: "2022-04-05", gwh: 1720 },
    { date: "2022-04-15", gwh: 1700 },
    { date: "2022-05-01", gwh: 1720 },
    { date: "2022-05-20", gwh: 1720 },
    { date: "2022-06-01", gwh: 1700 },
    { date: "2022-06-10", gwh: 1550 },
    { date: "2022-06-15", gwh: 1200 },
    { date: "2022-06-20", gwh: 600 },
    { date: "2022-07-05", gwh: 600 },
    { date: "2022-07-10", gwh: 600 },
    { date: "2022-07-11", gwh: 0 },
    { date: "2022-07-20", gwh: 0 },
    { date: "2022-07-21", gwh: 700 },
    { date: "2022-07-26", gwh: 250 },
    { date: "2022-08-01", gwh: 250 },
    { date: "2022-08-10", gwh: 250 },
    { date: "2022-08-20", gwh: 250 },
    { date: "2022-09-01", gwh: 0 },
    { date: "2022-09-08", gwh: 0 }
  ];

  const parseDate = d3.timeParse("%Y-%m-%d");
  data.forEach(d => (d.date = parseDate(d.date)));

  const innerW = 440;
  const innerH = 220;

  // Match the Vega padding used earlier
  const margin = { top: 42, right: 16, bottom: 44, left: 58 };
  const svgW = innerW + margin.left + margin.right;
  const svgH = innerH + margin.top + margin.bottom;

  const lineColor = "#8b3a2b";
  const axisColor = "#999999";
  const tickLabelColor = "#666666";
  const gridColor = "#e6e6e6";

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", svgW)
    .attr("height", svgH)
    .style("background", "white");

  // ---- Title + subtitle (top-left) ----
  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 18)
    .attr("text-anchor", "start")
    .style("font-family", "Helvetica")
    .style("font-size", "16px")
    .style("font-weight", "700")
    .text("Russia has been restricting gas supplies to Germany");

  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 34)
    .attr("text-anchor", "start")
    .style("font-family", "Helvetica")
    .style("font-size", "11px")
    .style("font-weight", "400")
    .style("fill", "#555555")
    .text("Daily flow of natural gas via Nord Stream 1 pipeline.");

  // ---- Plot group ----
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3
    .scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, innerW]);

  const y = d3.scaleLinear().domain([0, 2000]).range([innerH, 0]);

  // ---- Y gridlines ----
  const yTicks = [0, 500, 1000, 1500, 2000];

  g.append("g")
    .attr("class", "y-grid")
    .call(
      d3
        .axisLeft(y)
        .tickValues(yTicks)
        .tickSize(-innerW)
        .tickFormat("")
    )
    .call(sel => sel.select(".domain").remove())
    .call(sel =>
      sel
        .selectAll("line")
        .attr("stroke", gridColor)
        .attr("stroke-width", 1)
    );

  // ---- Axes ----
  const yAxis = d3.axisLeft(y).tickValues(yTicks).tickSize(3).tickFormat(d3.format(","));

  g.append("g")
    .attr("class", "y-axis")
    .call(yAxis)
    .call(sel => sel.selectAll("text").style("font-family", "Helvetica").style("font-size", "10px").attr("fill", tickLabelColor))
    .call(sel => sel.selectAll("line").attr("stroke", tickLabelColor))
    .call(sel => sel.select(".domain").attr("stroke", axisColor));

  // Month ticks Jan–Sep 2022, formatted "Jan."
  const xTickDates = [
    new Date(2022, 0, 1),
    new Date(2022, 1, 1),
    new Date(2022, 2, 1),
    new Date(2022, 3, 1),
    new Date(2022, 4, 1),
    new Date(2022, 5, 1),
    new Date(2022, 6, 1),
    new Date(2022, 7, 1),
    new Date(2022, 8, 1)
  ];

  const xAxis = d3
    .axisBottom(x)
    .tickValues(xTickDates)
    .tickSize(3)
    .tickFormat(d => d3.timeFormat("%b")(d) + ".");

  g.append("g")
    .attr("class", "x-axis")
    .attr("transform", `translate(0,${innerH})`)
    .call(xAxis)
    .call(sel => sel.selectAll("text").style("font-family", "Helvetica").style("font-size", "10px").attr("fill", tickLabelColor))
    .call(sel => sel.selectAll("line").attr("stroke", tickLabelColor))
    .call(sel => sel.select(".domain").attr("stroke", axisColor));

  // ---- Line ----
  const line = d3
    .line()
    .x(d => x(d.date))
    .y(d => y(d.gwh))
    .curve(d3.curveLinear);

  g.append("path")
    .datum(data)
    .attr("fill", "none")
    .attr("stroke", lineColor)
    .attr("stroke-width", 1.6)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", line);

  // ---- Last point dot ----
  const last = data.reduce((a, b) => (a.date > b.date ? a : b));
  g.append("circle")
    .attr("cx", x(last.date))
    .attr("cy", y(last.gwh))
    .attr("r", 3.2)
    .attr("fill", lineColor)
    .attr("stroke", lineColor);

  // ---- Small label near top-left: "2,000 gigawatt hours per day" ----
  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", margin.top - 6)
    .attr("text-anchor", "start")
    .style("font-family", "Helvetica")
    .style("font-size", "10px")
    .style("fill", tickLabelColor)
    .text("2,000 gigawatt hours per day");

  // ---- Footer ----
  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", margin.top + innerH + 34)
    .attr("text-anchor", "start")
    .style("font-family", "Helvetica")
    .style("font-size", "10px")
    .style("fill", tickLabelColor)
    .text("Source: Nord Stream  •  By Jason Karaian");
})();

