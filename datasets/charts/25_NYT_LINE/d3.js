// d3.js script to recreate the chart (no annotations, no shaded projection region)
// Assumes d3 is already loaded in the HTML.

(function () {
  const data = [
    // India
    { year: 1950, series: "India", value: 5.9 },
    { year: 1955, series: "India", value: 6.0 },
    { year: 1960, series: "India", value: 5.9 },
    { year: 1965, series: "India", value: 5.7 },
    { year: 1970, series: "India", value: 5.3 },
    { year: 1975, series: "India", value: 4.8 },
    { year: 1980, series: "India", value: 4.5 },
    { year: 1985, series: "India", value: 4.2 },
    { year: 1990, series: "India", value: 3.8 },
    { year: 1995, series: "India", value: 3.5 },
    { year: 2000, series: "India", value: 3.2 },
    { year: 2005, series: "India", value: 2.8 },
    { year: 2010, series: "India", value: 2.5 },
    { year: 2015, series: "India", value: 2.2 },
    { year: 2020, series: "India", value: 2.0 },
    { year: 2030, series: "India", value: 1.85 },
    { year: 2040, series: "India", value: 1.78 },
    { year: 2050, series: "India", value: 1.73 },
    { year: 2060, series: "India", value: 1.70 },
    { year: 2070, series: "India", value: 1.68 },
    { year: 2080, series: "India", value: 1.67 },
    { year: 2090, series: "India", value: 1.66 },
    { year: 2100, series: "India", value: 1.65 },

    // China
    { year: 1950, series: "China", value: 6.1 },
    { year: 1955, series: "China", value: 6.3 },
    { year: 1960, series: "China", value: 7.6 },
    { year: 1965, series: "China", value: 6.2 },
    { year: 1970, series: "China", value: 5.6 },
    { year: 1975, series: "China", value: 3.1 },
    { year: 1980, series: "China", value: 2.7 },
    { year: 1985, series: "China", value: 2.5 },
    { year: 1990, series: "China", value: 2.2 },
    { year: 1995, series: "China", value: 1.8 },
    { year: 2000, series: "China", value: 1.6 },
    { year: 2005, series: "China", value: 1.7 },
    { year: 2010, series: "China", value: 1.7 },
    { year: 2015, series: "China", value: 1.6 },
    { year: 2020, series: "China", value: 1.4 },
    { year: 2030, series: "China", value: 1.50 },
    { year: 2040, series: "China", value: 1.58 },
    { year: 2050, series: "China", value: 1.62 },
    { year: 2060, series: "China", value: 1.64 },
    { year: 2070, series: "China", value: 1.65 },
    { year: 2080, series: "China", value: 1.66 },
    { year: 2090, series: "China", value: 1.66 },
    { year: 2100, series: "China", value: 1.67 }
  ];

  const colors = new Map([
    ["India", "#f07f2a"],
    ["China", "#5aa6a6"]
  ]);

  const margin = { top: 35, right: 30, bottom: 45, left: 60 };
  const width = 680;
  const height = 380;
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const axisLabelColor = "#7a7a7a";
  const tickColor = "#cfcfcf";
  const gridColor = "#e6e6e6";
  const domainColor = "#6f6f6f";
  const refColor = "#bdbdbd";

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([1950, 2100]).range([0, innerW]);
  const y = d3.scaleLinear().domain([0, 8]).range([innerH, 0]);

  // Gridlines (y)
  const yTicks = [0, 2, 4, 6, 8];
  g.append("g")
    .attr("class", "y-grid")
    .call(
      d3
        .axisLeft(y)
        .tickValues(yTicks)
        .tickSize(-innerW)
        .tickFormat("")
    )
    .call((sel) => sel.selectAll("line").attr("stroke", gridColor).attr("stroke-width", 1))
    .call((sel) => sel.selectAll("path").attr("stroke", "none"));

  // Axes
  const xTicks = [1960, 1980, 2000, 2020, 2040, 2060, 2080, 2100];

  const xAxis = d3
    .axisBottom(x)
    .tickValues(xTicks)
    .tickSize(6)
    .tickPadding(8);

  const yAxis = d3
    .axisLeft(y)
    .tickValues(yTicks)
    .tickSize(6)
    .tickPadding(8);

  const gx = g
    .append("g")
    .attr("transform", `translate(0,${innerH})`)
    .call(xAxis);

  gx.selectAll("text")
    .attr("fill", axisLabelColor)
    .style("font-family", "sans-serif")
    .style("font-size", "12px");

  gx.selectAll("line").attr("stroke", tickColor);
  gx.select(".domain").attr("stroke", domainColor).attr("stroke-width", 1);

  const gy = g.append("g").call(yAxis);

  gy.selectAll("text")
    .attr("fill", axisLabelColor)
    .style("font-family", "sans-serif")
    .style("font-size", "12px");

  gy.selectAll("line").attr("stroke", tickColor);
  gy.select(".domain").remove(); // no y-domain line

  // Reference line at 2.1 (dotted)
  g.append("line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", y(2.1))
    .attr("y2", y(2.1))
    .attr("stroke", refColor)
    .attr("stroke-width", 1)
    .attr("stroke-dasharray", "2,4");

  // Vertical divider at 2020
  g.append("line")
    .attr("x1", x(2020))
    .attr("x2", x(2020))
    .attr("y1", 0)
    .attr("y2", innerH)
    .attr("stroke", refColor)
    .attr("stroke-width", 1);

  // Title + subtitle (top-left)
  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 16)
    .text("Fertility rate")
    .attr("fill", domainColor)
    .style("font-family", "sans-serif")
    .style("font-size", "14px")
    .style("font-weight", "600")
    .attr("text-anchor", "start");

  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 34)
    .text("8 children per woman")
    .attr("fill", "#8a8a8a")
    .style("font-family", "sans-serif")
    .style("font-size", "12px")
    .attr("text-anchor", "start");

  // Line generator
  const line = d3
    .line()
    .x((d) => x(d.year))
    .y((d) => y(d.value))
    .curve(d3.curveLinear);

  // Group by series
  const bySeries = d3.group(data, (d) => d.series);

  // Draw solid and projected segments separately
  for (const [series, pts] of bySeries) {
    const sorted = pts.slice().sort((a, b) => d3.ascending(a.year, b.year));
    const solid = sorted.filter((d) => d.year <= 2020);
    const proj = sorted.filter((d) => d.year >= 2020);

    // Solid
    g.append("path")
      .datum(solid)
      .attr("fill", "none")
      .attr("stroke", colors.get(series))
      .attr("stroke-width", 3)
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round")
      .attr("d", line);

    // Projected (dotted)
    g.append("path")
      .datum(proj)
      .attr("fill", "none")
      .attr("stroke", colors.get(series))
      .attr("stroke-width", 3)
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round")
      // small dots similar to the image
      .attr("stroke-dasharray", "1,6")
      .attr("d", line);
  }
})();

