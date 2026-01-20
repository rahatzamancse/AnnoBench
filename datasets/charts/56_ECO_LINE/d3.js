// d3.js script to recreate the chart (no annotations)
// Assumes an empty HTML body that imports this file and D3 (v6+).

(function () {
  const data = [
    { year: 1980, deaths: 46.0 },
    { year: 1981, deaths: 46.1 },
    { year: 1982, deaths: 46.3 },
    { year: 1983, deaths: 46.8 },
    { year: 1984, deaths: 47.0 },
    { year: 1985, deaths: 47.3 },
    { year: 1986, deaths: 47.6 },
    { year: 1987, deaths: 47.5 },
    { year: 1988, deaths: 47.7 },
    { year: 1989, deaths: 48.4 },
    { year: 1990, deaths: 48.2 },
    { year: 1991, deaths: 48.7 },
    { year: 1992, deaths: 49.2 },
    { year: 1993, deaths: 49.4 },
    { year: 1994, deaths: 50.0 },
    { year: 1995, deaths: 50.7 },
    { year: 1996, deaths: 50.6 },
    { year: 1997, deaths: 50.7 },
    { year: 1998, deaths: 50.7 },
    { year: 1999, deaths: 51.0 },
    { year: 2000, deaths: 51.2 },
    { year: 2001, deaths: 51.3 },
    { year: 2002, deaths: 51.3 },
    { year: 2003, deaths: 51.7 },
    { year: 2004, deaths: 52.0 },
    { year: 2005, deaths: 52.2 },
    { year: 2006, deaths: 52.0 },
    { year: 2007, deaths: 52.4 },
    { year: 2008, deaths: 53.0 },
    { year: 2009, deaths: 52.9 },
    { year: 2010, deaths: 53.2 },
    { year: 2011, deaths: 53.3 },
    { year: 2012, deaths: 53.6 },
    { year: 2013, deaths: 53.8 },
    { year: 2014, deaths: 54.0 },
    { year: 2015, deaths: 54.5 },
    { year: 2016, deaths: 54.7 },
    { year: 2017, deaths: 55.2 },
    { year: 2018, deaths: 55.6 },
    { year: 2019, deaths: 56.0 },
    { year: 2020, deaths: 62.5 },
    { year: 2021, deaths: 68.5 },
    { year: 2022, deaths: 66.5 }
  ];

  const width = 1400;
  const height = 430;
  const margin = { top: 70, right: 85, bottom: 70, left: 60 };

  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("background", "white");

  // Title
  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 40)
    .attr("text-anchor", "start")
    .style("font-family", "sans-serif")
    .style("font-size", "34px")
    .style("font-weight", "700")
    .style("fill", "#111111")
    .text("world, estimated deaths per year, m");

  // Small horizontal rule above the title (like the source image)
  svg
    .append("line")
    .attr("x1", margin.left)
    .attr("x2", margin.left + 60)
    .attr("y1", 10)
    .attr("y2", 10)
    .attr("stroke", "#111111")
    .attr("stroke-width", 3);

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([1980, 2022]).range([0, innerW]);
  const y = d3.scaleLinear().domain([40, 70]).range([innerH, 0]);

  // Horizontal gridlines at 40/50/60/70
  const gridVals = [40, 50, 60, 70];
  g.append("g")
    .selectAll("line.grid")
    .data(gridVals)
    .enter()
    .append("line")
    .attr("class", "grid")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", (d) => y(d))
    .attr("y2", (d) => y(d))
    .attr("stroke", "#d9d9d9")
    .attr("stroke-width", 2);

  // X axis (bottom) with custom labels like the image:
  // show 1980, then 85,90,95,2000,05,10,15,20,22
  const xTicks = [1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2022];

  const xAxis = d3
    .axisBottom(x)
    .tickValues(xTicks)
    .tickSize(10)
    .tickFormat((d) => {
      if (d === 1980 || d === 2000) return String(d);
      const v = d % 100;
      return String(v).padStart(2, "0");
    });

  const gx = g
    .append("g")
    .attr("transform", `translate(0,${innerH})`)
    .call(xAxis);

  gx.select(".domain").remove();
  gx.selectAll("text")
    .style("font-family", "sans-serif")
    .style("font-size", "22px")
    .style("fill", "#111111")
    .attr("dy", "1.2em");

  gx.selectAll("line")
    .attr("stroke", "#111111")
    .attr("stroke-width", 2);

  // Y axis (right), labels only (no ticks, no domain), values 40/50/60/70
  const yAxis = d3
    .axisRight(y)
    .tickValues(gridVals)
    .tickSize(0)
    .tickFormat((d) => d);

  const gy = g
    .append("g")
    .attr("transform", `translate(${innerW},0)`)
    .call(yAxis);

  gy.select(".domain").remove();
  gy.selectAll("text")
    .style("font-family", "sans-serif")
    .style("font-size", "24px")
    .style("fill", "#111111")
    .attr("dx", "0.9em");

  // Line
  const line = d3
    .line()
    .x((d) => x(d.year))
    .y((d) => y(d.deaths))
    .curve(d3.curveLinear);

  g.append("path")
    .datum(data)
    .attr("fill", "none")
    .attr("stroke", "#ff3b30")
    .attr("stroke-width", 6)
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", line);
})();

