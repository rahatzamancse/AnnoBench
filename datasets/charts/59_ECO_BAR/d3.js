// d3.js file (assumes D3 v7+ is loaded in the HTML)

(function () {
  const W = 1180;
  const H = 520;

  const margin = { top: 120, right: 70, bottom: 70, left: 60 };
  const innerW = W;
  const innerH = H;

  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", W + margin.left + margin.right)
    .attr("height", H + margin.top + margin.bottom)
    .style("background", "white");

  const g = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  // ---------- Title block ----------
  // small red rule above title (as in Economist style)
  svg
    .append("rect")
    .attr("x", margin.left)
    .attr("y", 12)
    .attr("width", 55)
    .attr("height", 7)
    .attr("fill", "#e31a1c");

  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 70)
    .attr("text-anchor", "start")
    .attr("font-family", "sans-serif")
    .attr("font-size", 38)
    .attr("font-weight", 800)
    .attr("fill", "#111")
    .text("Anglovision");

  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", 105)
    .attr("text-anchor", "start")
    .attr("font-family", "sans-serif")
    .attr("font-size", 26)
    .attr("font-weight", 500)
    .attr("fill", "#111")
    .text("Eurovision final songs by language, %");

  // ---------- Legend ----------
  const legendItems = [
    { key: "English", color: "#1f5f9a" },
    { key: "Partly English", color: "#3ec1d6" },
    { key: "French", color: "#b1003a" },
    { key: "German", color: "#e4a3a3" },
    { key: "Other", color: "#e9e4db" }
  ];

  const legendG = svg
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top - 44})`);

  const leg = legendG
    .selectAll("g.item")
    .data(legendItems)
    .enter()
    .append("g")
    .attr("class", "item")
    .attr("transform", (d, i) => `translate(${i * 175},0)`);

  leg
    .append("rect")
    .attr("x", 0)
    .attr("y", -14)
    .attr("width", 16)
    .attr("height", 16)
    .attr("fill", (d) => d.color);

  leg
    .append("text")
    .attr("x", 24)
    .attr("y", 0)
    .attr("dominant-baseline", "middle")
    .attr("font-family", "sans-serif")
    .attr("font-size", 22)
    .attr("fill", "#111")
    .text((d) => d.key);

  // ---------- Background panel ----------
  g.append("rect")
    .attr("x", 0)
    .attr("y", 0)
    .attr("width", innerW)
    .attr("height", innerH)
    .attr("fill", "#f1ede5");

  // ---------- Data (synthetic, mirroring the Vega/VL transforms) ----------
  const years = d3.range(1956, 2024);

  function clampMin(x, m) {
    return Math.max(m, x);
  }

  const rows = years.map((year) => {
    const bEnglish =
      year < 1965
        ? 6 + 2.5 * Math.sin(year * 1.7)
        : year < 1973
        ? 12 + 4 * Math.sin(year * 1.35) + 2 * Math.cos(year * 0.9)
        : year < 1977
        ? 32 + 10 * Math.sin(year * 1.15) + 8 * Math.cos(year * 0.7)
        : year < 1999
        ? 9 + 3 * Math.sin(year * 1.4) + 2 * Math.cos(year * 0.55)
        : 62 + 12 * Math.sin(year * 0.85) + 10 * Math.cos(year * 0.33);

    const bPartly =
      year < 1973
        ? year < 1965
          ? 0
          : 1.5 + 1.5 * Math.cos(year * 1.1)
        : year < 1999
        ? 2 + 1.2 * Math.sin(year * 1.25) + 0.8 * Math.cos(year * 0.6)
        : 16 + 7 * Math.cos(year * 0.55) + 3 * Math.sin(year * 0.95);

    const bFrench =
      year < 1965
        ? 34 + 10 * Math.cos(year * 0.65) + 6 * Math.sin(year * 1.1)
        : year < 1977
        ? 26 + 8 * Math.cos(year * 0.7) + 5 * Math.sin(year * 1.05)
        : year < 1999
        ? 13 + 4 * Math.cos(year * 0.8) + 3 * Math.sin(year * 1.3)
        : 5 + 2.2 * Math.cos(year * 0.9) + 1.2 * Math.sin(year * 1.15);

    const bGerman =
      year < 1965
        ? 22 + 7 * Math.sin(year * 0.75) + 5 * Math.cos(year * 1.05)
        : year < 1977
        ? 18 + 6 * Math.sin(year * 0.7) + 4 * Math.cos(year * 0.95)
        : year < 1999
        ? 15 + 5 * Math.sin(year * 0.9) + 3 * Math.cos(year * 1.2)
        : 3.5 + 1.7 * Math.sin(year * 0.8) + 1.2 * Math.cos(year * 0.5);

    const bOther =
      year < 1965
        ? 28 + 6 * Math.sin(year * 0.55) + 5 * Math.cos(year * 0.85)
        : year < 1977
        ? 22 + 5 * Math.sin(year * 0.6) + 4 * Math.cos(year * 0.9)
        : year < 1999
        ? 60 + 10 * Math.sin(year * 0.45) + 7 * Math.cos(year * 0.7)
        : 14 + 4 * Math.sin(year * 0.5) + 4 * Math.cos(year * 0.8);

    const E = clampMin(bEnglish, 0.2);
    const P = clampMin(bPartly, 0.0);
    const F = clampMin(bFrench, 0.2);
    const G = clampMin(bGerman, 0.2);
    const O = clampMin(bOther, 0.2);

    const total = E + P + F + G + O;

    return {
      year,
      English: (100 * E) / total,
      "Partly English": (100 * P) / total,
      French: (100 * F) / total,
      German: (100 * G) / total,
      Other: (100 * O) / total
    };
  });

  const stackOrder = ["English", "Partly English", "French", "German", "Other"];

  const stack = d3.stack().keys(stackOrder);
  const series = stack(rows);

  // ---------- Scales ----------
  const x = d3
    .scaleBand()
    .domain(years)
    .range([0, innerW])
    .paddingInner(0)
    .paddingOuter(0);

  const y = d3.scaleLinear().domain([0, 100]).range([innerH, 0]);

  const color = d3
    .scaleOrdinal()
    .domain(stackOrder)
    .range(["#1f5f9a", "#3ec1d6", "#b1003a", "#e4a3a3", "#e9e4db"]);

  // ---------- Gridlines + right axis ----------
  const yTicks = [0, 25, 50, 75, 100];

  g.append("g")
    .selectAll("line.grid")
    .data(yTicks)
    .enter()
    .append("line")
    .attr("x1", 0)
    .attr("x2", innerW)
    .attr("y1", (d) => y(d))
    .attr("y2", (d) => y(d))
    .attr("stroke", "#d6d6d6")
    .attr("stroke-width", 2);

  const yAxis = d3
    .axisRight(y)
    .tickValues(yTicks)
    .tickSize(0)
    .tickPadding(10);

  g.append("g")
    .attr("transform", `translate(${innerW},0)`)
    .call(yAxis)
    .call((sel) => sel.select(".domain").remove())
    .call((sel) =>
      sel
        .selectAll("text")
        .attr("font-family", "sans-serif")
        .attr("font-size", 22)
        .attr("fill", "#111")
    );

  // ---------- Bottom axis with custom labels ----------
  const xTickYears = [1956, 1960, 1965, 1970, 1975, 1980, 1985, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2023];

  function xLabel(d) {
    if (d === 1956) return "1956";
    if (d === 2000) return "2000";
    if (d === 2020) return "20*";
    return String(d).slice(2);
  }

  const xAxis = d3
    .axisBottom(x)
    .tickValues(xTickYears)
    .tickFormat(xLabel)
    .tickSize(10)
    .tickPadding(10);

  g.append("g")
    .attr("transform", `translate(0,${innerH})`)
    .call(xAxis)
    .call((sel) => sel.select(".domain").remove())
    .call((sel) =>
      sel
        .selectAll("text")
        .attr("font-family", "sans-serif")
        .attr("font-size", 22)
        .attr("fill", "#111")
    )
    .call((sel) =>
      sel
        .selectAll("line")
        .attr("stroke", "#111")
        .attr("stroke-width", 2)
    );

  // ---------- Stacked bars ----------
  const layer = g
    .selectAll("g.layer")
    .data(series)
    .enter()
    .append("g")
    .attr("class", "layer")
    .attr("fill", (d) => color(d.key));

  layer
    .selectAll("rect")
    .data((d) => d)
    .enter()
    .append("rect")
    .attr("x", (d) => x(d.data.year))
    .attr("width", x.bandwidth())
    .attr("y", (d) => y(d[1]))
    .attr("height", (d) => Math.max(0, y(d[0]) - y(d[1])));

  // ---------- Footnotes ----------
  svg
    .append("text")
    .attr("x", margin.left)
    .attr("y", margin.top + innerH + 62)
    .attr("text-anchor", "start")
    .attr("font-family", "sans-serif")
    .attr("font-size", 20)
    .attr("fill", "#8f8f8f")
    .text("Sources: Kaggle; The Economist");

  svg
    .append("text")
    .attr("x", margin.left + innerW)
    .attr("y", margin.top + innerH + 62)
    .attr("text-anchor", "end")
    .attr("font-family", "sans-serif")
    .attr("font-size", 20)
    .attr("fill", "#8f8f8f")
    .text("*Includes all entries, not just finalists");
})();

