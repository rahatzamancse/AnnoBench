// Directed chord diagram (static, no imports)
// REQUIREMENT: Your HTML must load D3 globally first, e.g.
// <script src="https://d3js.org/d3.v7.min.js"></script>
// and then load this file.
//
// Also requires debt.csv to be accessible at "debt.csv" relative to the HTML.

(async function () {
  if (typeof d3 === "undefined") {
    throw new Error(
      "D3 was not found on window. Load https://d3js.org/d3.v7.min.js before this script."
    );
  }

  const width = 1080;
  const height = width;
  const innerRadius = Math.min(width, height) * 0.5 - 20;
  const outerRadius = innerRadius + 6;

  const colors = d3.schemeCategory10;
  const formatValue = (x) => `${Number(x).toFixed(0)}B`;

  // Load CSV
  const data = await d3.csv("debt.csv", d3.autoType);

  // Compute a dense matrix from the weighted links in data.
  const names = Array.from(d3.union(data.flatMap((d) => [d.source, d.target])));
  const index = new Map(names.map((name, i) => [name, i]));
  const matrix = Array.from({ length: names.length }, () => new Array(names.length).fill(0));

  for (const d of data) {
    const i = index.get(d.source);
    const j = index.get(d.target);
    if (i == null || j == null) continue;
    matrix[i][j] += +d.value;
  }

  const chord = d3
    .chordDirected()
    .padAngle(12 / innerRadius)
    .sortSubgroups(d3.descending)
    .sortChords(d3.descending);

  const arc = d3.arc().innerRadius(innerRadius).outerRadius(outerRadius);

  const ribbon = d3
    .ribbonArrow()
    .radius(innerRadius - 0.5)
    .padAngle(1 / innerRadius);

  // Create SVG
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [-width / 2, -height / 2, width, height].join(" "))
    .style("width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif");

  const chords = chord(matrix);

  // Circular guide path for labels (unique id)
  const textPathId = `textpath-${Math.random().toString(16).slice(2)}`;

  svg
    .append("path")
    .attr("id", textPathId)
    .attr("fill", "none")
    .attr(
      "d",
      d3.arc()({
        innerRadius: outerRadius,
        outerRadius: outerRadius,
        startAngle: 0,
        endAngle: 2 * Math.PI,
      })
    );

  // Ribbons (debts)
  svg
    .append("g")
    .attr("fill-opacity", 0.75)
    .selectAll("path")
    .data(chords)
    .join("path")
    .attr("d", ribbon)
    .attr("fill", (d) => colors[d.target.index % colors.length])
    .style("mix-blend-mode", "multiply")
    .append("title")
    .text(
      (d) =>
        `${names[d.source.index]} owes ${names[d.target.index]} ${formatValue(d.source.value)}`
    );

  // Groups (countries)
  const g = svg.append("g").selectAll("g").data(chords.groups).join("g");

  g.append("path")
    .attr("d", arc)
    .attr("fill", (d) => colors[d.index % colors.length])
    .attr("stroke", "#fff");

  g.append("text")
    .attr("dy", -3)
    .append("textPath")
    .attr("href", `#${textPathId}`) // modern
    .attr("xlink:href", `#${textPathId}`) // legacy fallback
    // Keep Observable's mapping (angle * radius) for offset positioning
    .attr("startOffset", (d) => d.startAngle * outerRadius)
    .text((d) => names[d.index]);

  g.append("title").text((d) => {
    const owes = d3.sum(matrix[d.index]);
    const isOwed = d3.sum(matrix, (row) => row[d.index]);
    return `${names[d.index]}\nowes ${formatValue(owes)}\nis owed ${formatValue(isOwed)}`;
  });
})();
