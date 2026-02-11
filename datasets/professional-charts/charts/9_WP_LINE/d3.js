// D3.js (v6+)
// Recreates the plain chart (lines + axes + end dots + end labels + title/subtitle)

(function () {
  const data = [
    // Used-vehicle prices
    { date: "2021-08-01", series: "Used-vehicle prices", value: 0.0 },
    { date: "2021-09-01", series: "Used-vehicle prices", value: -0.5 },
    { date: "2021-10-01", series: "Used-vehicle prices", value: 2.5 },
    { date: "2021-11-01", series: "Used-vehicle prices", value: 5.0 },
    { date: "2021-12-01", series: "Used-vehicle prices", value: 8.6 },
    { date: "2022-01-01", series: "Used-vehicle prices", value: 9.7 },
    { date: "2022-02-01", series: "Used-vehicle prices", value: 9.5 },
    { date: "2022-03-01", series: "Used-vehicle prices", value: 5.0 },
    { date: "2022-04-01", series: "Used-vehicle prices", value: 4.6 },
    { date: "2022-05-01", series: "Used-vehicle prices", value: 6.9 },
    { date: "2022-06-01", series: "Used-vehicle prices", value: 8.7 },
    { date: "2022-07-01", series: "Used-vehicle prices", value: 8.3 },
    { date: "2022-08-01", series: "Used-vehicle prices", value: 8.1 },

    // New-vehicle prices
    { date: "2021-08-01", series: "New-vehicle prices", value: 0.0 },
    { date: "2021-09-01", series: "New-vehicle prices", value: 1.0 },
    { date: "2021-10-01", series: "New-vehicle prices", value: 2.2 },
    { date: "2021-11-01", series: "New-vehicle prices", value: 3.6 },
    { date: "2021-12-01", series: "New-vehicle prices", value: 4.8 },
    { date: "2022-01-01", series: "New-vehicle prices", value: 4.8 },
    { date: "2022-02-01", series: "New-vehicle prices", value: 5.0 },
    { date: "2022-03-01", series: "New-vehicle prices", value: 5.2 },
    { date: "2022-04-01", series: "New-vehicle prices", value: 6.2 },
    { date: "2022-05-01", series: "New-vehicle prices", value: 7.5 },
    { date: "2022-06-01", series: "New-vehicle prices", value: 8.3 },
    { date: "2022-07-01", series: "New-vehicle prices", value: 9.0 },
    { date: "2022-08-01", series: "New-vehicle prices", value: 10.0 },

    // Rental companies
    { date: "2021-08-01", series: "Rental companies", value: 0.0 },
    { date: "2021-09-01", series: "Rental companies", value: -0.8 },
    { date: "2021-10-01", series: "Rental companies", value: -2.0 },
    { date: "2021-11-01", series: "Rental companies", value: -2.0 },
    { date: "2021-12-01", series: "Rental companies", value: -4.0 },
    { date: "2022-01-01", series: "Rental companies", value: -10.0 },
    { date: "2022-02-01", series: "Rental companies", value: -7.2 },
    { date: "2022-03-01", series: "Rental companies", value: 4.0 },
    { date: "2022-04-01", series: "Rental companies", value: 4.6 },
    { date: "2022-05-01", series: "Rental companies", value: 6.9 },
    { date: "2022-06-01", series: "Rental companies", value: 4.2 },
    { date: "2022-07-01", series: "Rental companies", value: -5.5 },
    { date: "2022-08-01", series: "Rental companies", value: -6.0 }
  ];

  const parseDate = d3.timeParse("%Y-%m-%d");
  data.forEach(d => (d.date = parseDate(d.date)));

  const colors = new Map([
    ["New-vehicle prices", "#6B8F3F"],
    ["Used-vehicle prices", "#2D4C93"],
    ["Rental companies", "#9D56A5"]
  ]);

  // Match the Vega/Vega-Lite canvas sizing
  const outerWidth = 610 + 64 + 58;  // width + left + right padding
  const outerHeight = 330 + 52 + 44; // height + top + bottom padding

  const margin = { top: 52, right: 58, bottom: 44, left: 64 };
  const width = outerWidth - margin.left - margin.right;
  const height = outerHeight - margin.top - margin.bottom;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", outerWidth)
    .attr("height", outerHeight)
    .attr("viewBox", `0 0 ${outerWidth} ${outerHeight}`)
    .attr("style", "background:white; font-family:sans-serif;");

  // Title + subtitle (left aligned)
  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 22)
    .attr("text-anchor", "start")
    .style("font-size", "18px")
    .style("font-weight", "700")
    .text("Cars and trucks show different pressures on prices");

  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 22 + 22)
    .attr("text-anchor", "start")
    .style("font-size", "12px")
    .style("font-weight", "400")
    .text("Percent change in consumer price index since August 2021, seasonally adjusted");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3
    .scaleTime()
    .domain(d3.extent(data, d => d.date))
    .range([0, width]);

  const y = d3
    .scaleLinear()
    .domain([-10, 10])
    .range([height, 0]);

  // Y gridlines at -10, 0, 10
  const yTicks = [-10, 0, 10];
  g.append("g")
    .selectAll("line.grid")
    .data(yTicks)
    .join("line")
    .attr("class", "grid")
    .attr("x1", 0)
    .attr("x2", width)
    .attr("y1", d => y(d))
    .attr("y2", d => y(d))
    .attr("stroke", "#E6E6E6")
    .attr("stroke-width", 1);

  // Zero rule (darker/thicker)
  g.append("line")
    .attr("x1", 0)
    .attr("x2", width)
    .attr("y1", y(0))
    .attr("y2", y(0))
    .attr("stroke", "#8C8C8C")
    .attr("stroke-width", 1.5);

  // Axes (no domains, no tick lines)
  const yAxis = d3
    .axisLeft(y)
    .tickValues(yTicks)
    .tickSize(0)
    .tickFormat(d => `${d}%`);

  const yAxisG = g.append("g").call(yAxis);
  yAxisG.select(".domain").remove();
  yAxisG.selectAll("text").style("font-size", "11px").attr("dx", "-0.2em");

  // X ticks: Aug 2021, Nov, Feb 2022, May (labels like the source)
  const xTickDates = [
    parseDate("2021-08-01"),
    parseDate("2021-11-01"),
    parseDate("2022-02-01"),
    parseDate("2022-05-01")
  ];

  const xAxis = d3.axisBottom(x).tickValues(xTickDates).tickSize(0).tickFormat(() => "");

  const xAxisG = g.append("g").attr("transform", `translate(0,${height})`).call(xAxis);
  xAxisG.select(".domain").remove();

  // Custom tick labels with multi-line for Aug 2021 and Feb 2022
  const monthFmt = d3.timeFormat("%b.");
  const yearFmt = d3.timeFormat("%Y");

  xAxisG
    .selectAll("g.tick")
    .append("text")
    .attr("fill", "#000")
    .attr("y", 10)
    .attr("dy", "0.71em")
    .attr("text-anchor", "middle")
    .style("font-size", "11px")
    .each(function (d) {
      const t = d3.select(this);
      const m = monthFmt(d);
      const isAug = m === "Aug.";
      const isFeb = m === "Feb.";

      t.append("tspan").attr("x", 0).text(m);

      if (isAug || isFeb) {
        t.append("tspan").attr("x", 0).attr("dy", "1.15em").text(yearFmt(d));
      }
    });

  // Line generator
  const line = d3
    .line()
    .x(d => x(d.date))
    .y(d => y(d.value))
    .curve(d3.curveLinear);

  const series = d3.group(data, d => d.series);

  // Draw lines
  g.append("g")
    .selectAll("path.series-line")
    .data(Array.from(series, ([key, values]) => ({ key, values: values.slice().sort((a, b) => a.date - b.date) })))
    .join("path")
    .attr("class", "series-line")
    .attr("fill", "none")
    .attr("stroke", d => colors.get(d.key))
    .attr("stroke-width", 2.8)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", d => line(d.values));

  // Last points + end labels
  const lastPoints = Array.from(series, ([key, values]) => {
    const v = values.slice().sort((a, b) => a.date - b.date);
    const last = v[v.length - 1];
    const endLabel =
      key === "New-vehicle prices" ? "10%" : key === "Used-vehicle prices" ? "8%" : "-6%";
    return { key, ...last, endLabel };
  });

  // End dots
  g.append("g")
    .selectAll("circle.end-dot")
    .data(lastPoints)
    .join("circle")
    .attr("class", "end-dot")
    .attr("cx", d => x(d.date))
    .attr("cy", d => y(d.value))
    .attr("r", 6) // size ~ 85 in Vega; this is visually close
    .attr("fill", d => colors.get(d.key))
    .attr("stroke", "none");

  // End labels
  g.append("g")
    .selectAll("text.end-label")
    .data(lastPoints)
    .join("text")
    .attr("class", "end-label")
    .attr("x", d => x(d.date) + 18)
    .attr("y", d => y(d.value))
    .attr("text-anchor", "start")
    .attr("dominant-baseline", "middle")
    .style("font-size", "12px")
    .style("font-weight", "700")
    .attr("fill", d => colors.get(d.key))
    .text(d => d.endLabel);
})();

