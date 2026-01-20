// D3.js recreation of the chart (no text annotations).
// Assumes D3 v6+ is already loaded in the HTML.

(function () {
  const data = [
    { series: "Kennedy", day: 0, value: 66 },
    { series: "Kennedy", day: 20, value: 63 },
    { series: "Kennedy", day: 40, value: 72 },
    { series: "Kennedy", day: 60, value: 74 },
    { series: "Kennedy", day: 80, value: 77 },
    { series: "Kennedy", day: 100, value: 77 },

    { series: "Other presidents", day: 10, value: 50 },
    { series: "Other presidents", day: 30, value: 55 },
    { series: "Other presidents", day: 50, value: 58 },
    { series: "Other presidents", day: 60, value: 62 },
    { series: "Other presidents", day: 75, value: 66 },
    { series: "Other presidents", day: 100, value: 66 },

    { series: "Obama", day: 0, value: 57 },
    { series: "Obama", day: 10, value: 53 },
    { series: "Obama", day: 25, value: 50 },
    { series: "Obama", day: 40, value: 58 },
    { series: "Obama", day: 50, value: 52 },
    { series: "Obama", day: 70, value: 51 },
    { series: "Obama", day: 90, value: 54 },
    { series: "Obama", day: 100, value: 64 },

    { series: "Bush", day: 0, value: 56 },
    { series: "Bush", day: 20, value: 56 },
    { series: "Bush", day: 30, value: 61 },
    { series: "Bush", day: 45, value: 62 },
    { series: "Bush", day: 50, value: 57 },
    { series: "Bush", day: 65, value: 53 },
    { series: "Bush", day: 80, value: 58 },
    { series: "Bush", day: 90, value: 60 },
    { series: "Bush", day: 100, value: 61 },

    { series: "Biden", day: 0, value: 56.5 },
    { series: "Biden", day: 20, value: 55.5 },
    { series: "Biden", day: 35, value: 54.5 },
    { series: "Biden", day: 50, value: 53.8 },
    { series: "Biden", day: 60, value: 55.0 },
    { series: "Biden", day: 75, value: 56.5 },
    { series: "Biden", day: 100, value: 56.5 },

    { series: "Clinton", day: 0, value: 56 },
    { series: "Clinton", day: 10, value: 54 },
    { series: "Clinton", day: 25, value: 61 },
    { series: "Clinton", day: 40, value: 63 },
    { series: "Clinton", day: 50, value: 61 },
    { series: "Clinton", day: 70, value: 60 },
    { series: "Clinton", day: 90, value: 61 },
    { series: "Clinton", day: 100, value: 54 },

    { series: "Trump", day: 0, value: 44 },
    { series: "Trump", day: 20, value: 40 },
    { series: "Trump", day: 30, value: 39 },
    { series: "Trump", day: 45, value: 42 },
    { series: "Trump", day: 60, value: 39 },
    { series: "Trump", day: 70, value: 37 },
    { series: "Trump", day: 80, value: 39 },
    { series: "Trump", day: 90, value: 39 },
    { series: "Trump", day: 100, value: 40 }
  ];

  const seriesOrder = [
    "Kennedy",
    "Other presidents",
    "Obama",
    "Bush",
    "Biden",
    "Clinton",
    "Trump"
  ];

  const colorRange = [
    "#8CC6EE",
    "#CFCFCF",
    "#66B5E8",
    "#F3A39A",
    "#007BC3",
    "#8CC6EE",
    "#F3A39A"
  ];

  const width = 780;
  const height = 560;
  const margin = { top: 40, right: 140, bottom: 50, left: 70 };

  const outerW = width + margin.left + margin.right;
  const outerH = height + margin.top + margin.bottom;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", outerW)
    .attr("height", outerH)
    .style("background", "white");

  // Title
  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 24) // visually similar to Vega title offset
    .attr("text-anchor", "start")
    .attr("font-family", "sans-serif")
    .attr("font-size", 18)
    .attr("font-weight", "bold")
    .attr("fill", "#333333")
    .text("Approval ratings in the first 100 days of each presidency");

  const g = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  // Scales
  const x = d3.scaleLinear().domain([0, 100]).range([0, width]);
  const y = d3.scaleLinear().domain([30, 80]).range([height, 0]);

  const color = d3
    .scaleOrdinal()
    .domain(seriesOrder)
    .range(colorRange);

  // Gridlines (y)
  const yGrid = d3
    .axisLeft(y)
    .tickValues([30, 40, 50, 60, 70, 80])
    .tickSize(-width)
    .tickFormat("");

  g.append("g")
    .attr("class", "grid grid-y")
    .call(yGrid)
    .call((sel) => {
      sel.select(".domain").remove();
      sel.selectAll("line")
        .attr("stroke", "#E6E6E6")
        .attr("stroke-width", 1);
    });

  // Y axis
  const yAxis = d3
    .axisLeft(y)
    .tickValues([30, 40, 50, 60, 70, 80])
    .tickSize(0)
    .tickFormat((d) => (d === 80 ? "80%" : d));

  g.append("g")
    .attr("class", "axis axis-y")
    .call(yAxis)
    .call((sel) => {
      sel.select(".domain").remove(); // Vega: domain false
      sel.selectAll("text")
        .attr("font-family", "sans-serif")
        .attr("font-size", 12)
        .attr("fill", "#333333");
    });

  // X axis
  const xAxis = d3
    .axisBottom(x)
    .tickValues([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100])
    .tickSize(6)
    .tickFormat((d) => (d === 0 ? "0 days" : d));

  g.append("g")
    .attr("class", "axis axis-x")
    .attr("transform", `translate(0,${height})`)
    .call(xAxis)
    .call((sel) => {
      sel.selectAll("text")
        .attr("font-family", "sans-serif")
        .attr("font-size", 12)
        .attr("fill", "#333333");
      sel.selectAll(".tick line").attr("stroke", "#333333");
      sel.select(".domain")
        .attr("stroke", "#333333")
        .attr("stroke-width", 1);
    });

  // Group data by series
  const bySeries = d3.group(data, (d) => d.series);

  // Line generator
  const line = d3
    .line()
    .x((d) => x(d.day))
    .y((d) => y(d.value))
    .curve(d3.curveLinear);

  // Lines
  g.append("g")
    .selectAll("path")
    .data(seriesOrder.filter((s) => bySeries.has(s)))
    .join("path")
    .attr("fill", "none")
    .attr("stroke", (s) => color(s))
    .attr("stroke-width", (s) => (s === "Biden" ? 3.5 : 2))
    .attr("stroke-linecap", "round")
    .attr("stroke-linejoin", "round")
    .attr("d", (s) => {
      const pts = (bySeries.get(s) || []).slice().sort((a, b) => a.day - b.day);
      return line(pts);
    });

  // Endpoints at day = 100
  const endpoints = data.filter((d) => d.day === 100);

  g.append("g")
    .selectAll("circle")
    .data(endpoints)
    .join("circle")
    .attr("cx", (d) => x(d.day))
    .attr("cy", (d) => y(d.value))
    .attr("r", Math.sqrt(80 / Math.PI)) // Vega size is area
    .attr("fill", (d) => color(d.series))
    .attr("stroke", "white")
    .attr("stroke-width", 0);
})();

