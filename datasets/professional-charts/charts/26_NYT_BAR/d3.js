// D3.js (v7+) — renders the chart only (no annotations).
// Assumes d3 is already loaded globally.

(function () {
  const width = 420;
  const height = 700;
  const margin = { top: 50, right: 20, bottom: 40, left: 60 };

  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const years = [
    "2001","2002","2003","2004","2005","2006","2007",
    "2008","2009","2010","2011","2012","2013","2014","2015","2016","2017","2018","2019","2020","2021","2022","2023"
  ];

  const data = [
    {year:"2001",order:1,value:1.2,shade:"light"},
    {year:"2002",order:1,value:0.8,shade:"light"},
    {year:"2003",order:1,value:0.6,shade:"light"},
    {year:"2004",order:1,value:0.7,shade:"light"},
    {year:"2005",order:1,value:0.5,shade:"light"},
    {year:"2006",order:1,value:0.8,shade:"light"},
    {year:"2007",order:1,value:1.0,shade:"light"},

    {year:"2008",order:1,value:16,shade:"light"},
    {year:"2008",order:2,value:14,shade:"light"},
    {year:"2008",order:3,value:13,shade:"light"},
    {year:"2008",order:4,value:12,shade:"light"},
    {year:"2008",order:5,value:12,shade:"light"},
    {year:"2008",order:6,value:11,shade:"light"},
    {year:"2008",order:7,value:11,shade:"light"},
    {year:"2008",order:8,value:10,shade:"light"},
    {year:"2008",order:9,value:10,shade:"light"},
    {year:"2008",order:10,value:10,shade:"light"},
    {year:"2008",order:11,value:9,shade:"light"},
    {year:"2008",order:12,value:9,shade:"light"},
    {year:"2008",order:13,value:9,shade:"light"},
    {year:"2008",order:14,value:9,shade:"light"},
    {year:"2008",order:15,value:8,shade:"light"},
    {year:"2008",order:16,value:8,shade:"light"},
    {year:"2008",order:17,value:8,shade:"light"},
    {year:"2008",order:18,value:8,shade:"light"},
    {year:"2008",order:19,value:7,shade:"light"},
    {year:"2008",order:20,value:7,shade:"light"},
    {year:"2008",order:21,value:7,shade:"light"},
    {year:"2008",order:22,value:7,shade:"light"},
    {year:"2008",order:23,value:6,shade:"light"},
    {year:"2008",order:24,value:6,shade:"light"},
    {year:"2008",order:25,value:6,shade:"light"},
    {year:"2008",order:26,value:6,shade:"light"},
    {year:"2008",order:27,value:5,shade:"light"},
    {year:"2008",order:28,value:5,shade:"light"},
    {year:"2008",order:29,value:5,shade:"light"},
    {year:"2008",order:30,value:5,shade:"light"},
    {year:"2008",order:31,value:4,shade:"light"},
    {year:"2008",order:32,value:4,shade:"light"},
    {year:"2008",order:33,value:4,shade:"light"},
    {year:"2008",order:34,value:4,shade:"light"},
    {year:"2008",order:35,value:10,shade:"mid"},
    {year:"2008",order:36,value:9,shade:"mid"},
    {year:"2008",order:37,value:8,shade:"mid"},
    {year:"2008",order:38,value:8,shade:"mid"},
    {year:"2008",order:39,value:7,shade:"dark"},
    {year:"2008",order:40,value:7,shade:"dark"},
    {year:"2008",order:41,value:6,shade:"dark"},
    {year:"2008",order:42,value:6,shade:"dark"},
    {year:"2008",order:43,value:6,shade:"dark"},
    {year:"2008",order:44,value:6,shade:"dark"},
    {year:"2008",order:45,value:6,shade:"dark"},
    {year:"2008",order:46,value:6,shade:"dark"},
    {year:"2008",order:47,value:6,shade:"dark"},
    {year:"2008",order:48,value:6,shade:"dark"},

    {year:"2009",order:1,value:14,shade:"light"},
    {year:"2009",order:2,value:13,shade:"light"},
    {year:"2009",order:3,value:12,shade:"light"},
    {year:"2009",order:4,value:12,shade:"light"},
    {year:"2009",order:5,value:11,shade:"light"},
    {year:"2009",order:6,value:11,shade:"light"},
    {year:"2009",order:7,value:10,shade:"mid"},
    {year:"2009",order:8,value:10,shade:"mid"},
    {year:"2009",order:9,value:10,shade:"mid"},
    {year:"2009",order:10,value:9,shade:"mid"},
    {year:"2009",order:11,value:9,shade:"mid"},
    {year:"2009",order:12,value:8,shade:"mid"},
    {year:"2009",order:13,value:8,shade:"mid"},
    {year:"2009",order:14,value:8,shade:"mid"},
    {year:"2009",order:15,value:7,shade:"mid"},
    {year:"2009",order:16,value:7,shade:"mid"},
    {year:"2009",order:17,value:6,shade:"dark"},
    {year:"2009",order:18,value:6,shade:"dark"},
    {year:"2009",order:19,value:6,shade:"dark"},
    {year:"2009",order:20,value:6,shade:"dark"},
    {year:"2009",order:21,value:6,shade:"dark"},
    {year:"2009",order:22,value:6,shade:"dark"},
    {year:"2009",order:23,value:6,shade:"dark"},
    {year:"2009",order:24,value:6,shade:"dark"},

    {year:"2010",order:1,value:14,shade:"light"},
    {year:"2010",order:2,value:13,shade:"light"},
    {year:"2010",order:3,value:12,shade:"light"},
    {year:"2010",order:4,value:11,shade:"light"},
    {year:"2010",order:5,value:10,shade:"mid"},
    {year:"2010",order:6,value:10,shade:"mid"},
    {year:"2010",order:7,value:9,shade:"mid"},
    {year:"2010",order:8,value:9,shade:"mid"},
    {year:"2010",order:9,value:8,shade:"mid"},
    {year:"2010",order:10,value:8,shade:"mid"},
    {year:"2010",order:11,value:8,shade:"dark"},
    {year:"2010",order:12,value:8,shade:"dark"},
    {year:"2010",order:13,value:7,shade:"dark"},
    {year:"2010",order:14,value:7,shade:"dark"},
    {year:"2010",order:15,value:6,shade:"dark"},

    {year:"2011",order:1,value:10,shade:"light"},
    {year:"2011",order:2,value:9,shade:"light"},
    {year:"2011",order:3,value:9,shade:"mid"},
    {year:"2011",order:4,value:8,shade:"mid"},
    {year:"2011",order:5,value:8,shade:"mid"},
    {year:"2011",order:6,value:7,shade:"dark"},

    {year:"2012",order:1,value:6,shade:"mid"},
    {year:"2012",order:2,value:5,shade:"mid"},
    {year:"2012",order:3,value:4,shade:"dark"},

    {year:"2013",order:1,value:4,shade:"mid"},
    {year:"2013",order:2,value:3,shade:"dark"},

    {year:"2014",order:1,value:2,shade:"light"},
    {year:"2015",order:1,value:6,shade:"light"},
    {year:"2016",order:1,value:2.5,shade:"light"},
    {year:"2017",order:1,value:4.0,shade:"light"},
    {year:"2018",order:1,value:0.8,shade:"light"},
    {year:"2019",order:1,value:0.6,shade:"light"},
    {year:"2020",order:1,value:0.4,shade:"light"},
    {year:"2021",order:1,value:0.3,shade:"light"},
    {year:"2022",order:1,value:0.4,shade:"light"},

    {year:"2023",order:1,value:320,shade:"light"},
    {year:"2023",order:2,value:95,shade:"light"},
    {year:"2023",order:3,value:70,shade:"light"},
    {year:"2023",order:4,value:45,shade:"light"}
  ];

  const shadeColor = d3
    .scaleOrdinal()
    .domain(["light", "mid", "dark"])
    .range(["#d7e1ee", "#b7c6db", "#2f475f"]);

  // Compute stacked extents (y0/y1) per year, ordered by `order`
  const byYear = d3.group(data, d => d.year);
  const stacked = [];
  for (const y of years) {
    const arr = (byYear.get(y) || []).slice().sort((a, b) => d3.ascending(a.order, b.order));
    let acc = 0;
    for (const d of arr) {
      const y0 = acc;
      acc += d.value;
      const y1 = acc;
      stacked.push({ ...d, y0, y1 });
    }
  }

  const x = d3
    .scaleBand()
    .domain(years)
    .range([0, innerW])
    .paddingInner(0.35)
    .paddingOuter(0.15);

  const y = d3.scaleLinear().domain([0, 550]).range([innerH, 0]);

  const yTicks = [50, 100, 150, 200, 250, 300, 350, 400, 450, 500];

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .style("background", "white");

  // Title (2 lines)
  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 20)
    .attr("text-anchor", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 12)
    .attr("font-weight", "bold")
    .attr("fill", "#000")
    .text("U.S. bank failures in each year, sized by total assets and");

  svg
    .append("text")
    .attr("x", width / 2)
    .attr("y", 36)
    .attr("text-anchor", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 12)
    .attr("font-weight", "bold")
    .attr("fill", "#000")
    .text("adjusted for inflation");

  // Small top-left label
  svg
    .append("text")
    .attr("x", margin.left - 48)
    .attr("y", margin.top + 2)
    .attr("text-anchor", "start")
    .attr("dominant-baseline", "hanging")
    .attr("font-family", "sans-serif")
    .attr("font-size", 10)
    .attr("fill", "#111111")
    .text("$550 billion");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  // Gridlines (dashed)
  const grid = d3
    .axisLeft(y)
    .tickValues(yTicks)
    .tickSize(-innerW)
    .tickFormat("");

  g.append("g")
    .attr("class", "grid")
    .call(grid)
    .call(g => g.select(".domain").remove())
    .call(g =>
      g
        .selectAll("line")
        .attr("stroke", "#cfcfcf")
        .attr("stroke-width", 1)
        .attr("stroke-dasharray", "2,2")
    );

  // Bars (stacked segments)
  g.append("g")
    .selectAll("rect")
    .data(stacked)
    .join("rect")
    .attr("x", d => x(d.year))
    .attr("width", x.bandwidth())
    .attr("y", d => y(d.y1))
    .attr("height", d => Math.max(0, y(d.y0) - y(d.y1)))
    .attr("fill", d => shadeColor(d.shade))
    .attr("stroke", "#5b6f86")
    .attr("stroke-width", 0.7);

  // Y axis labels (no domain, no tick marks)
  const yAxis = d3.axisLeft(y).tickValues(yTicks).tickSize(0);

  g.append("g")
    .attr("class", "y-axis")
    .call(yAxis)
    .call(g => g.select(".domain").remove())
    .call(g =>
      g
        .selectAll("text")
        .attr("font-family", "sans-serif")
        .attr("font-size", 10)
        .attr("fill", "#222222")
        .attr("dx", -2)
    );

  // X axis
  const xAxis = d3
    .axisBottom(x)
    .tickSize(0)
    .tickFormat(d => "'" + d.slice(2));

  g.append("g")
    .attr("class", "x-axis")
    .attr("transform", `translate(0,${innerH})`)
    .call(xAxis)
    .call(g =>
      g
        .selectAll("text")
        .attr("font-family", "sans-serif")
        .attr("font-size", 10)
        .attr("fill", "#111111")
        .attr("dy", "0.9em")
    )
    .call(g =>
      g
        .select(".domain")
        .attr("stroke", "#333333")
        .attr("stroke-width", 1)
    );
})();

