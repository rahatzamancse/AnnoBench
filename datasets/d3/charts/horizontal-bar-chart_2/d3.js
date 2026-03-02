// Horizontal Bar Chart (static) — Observable → plain D3
// Assumes D3 is already loaded on the page (e.g., via <script src="https://d3js.org/d3.v7.min.js"></script>)

// Load the CSV (place alphabet.csv next to your HTML, or update the path)
d3.csv("alphabet.csv", d3.autoType).then((alphabet) => {
  // Dimensions (match Observable example)
  const barHeight = 25;
  const marginTop = 30;
  const marginRight = 0;
  const marginBottom = 10;
  const marginLeft = 30;
  const width = 928;
  const height = Math.ceil((alphabet.length + 0.1) * barHeight) + marginTop + marginBottom;

  // Sort by frequency (descending) for y-domain
  const alphabetSorted = [...alphabet].sort((a, b) => d3.descending(a.frequency, b.frequency));

  // Scales
  const x = d3
    .scaleLinear()
    .domain([0, d3.max(alphabetSorted, (d) => d.frequency) || 0])
    .range([marginLeft, width - marginRight]);

  const y = d3
    .scaleBand()
    .domain(alphabetSorted.map((d) => d.letter))
    .rangeRound([marginTop, height - marginBottom])
    .padding(0.1);

  // Value format (like Observable: x.tickFormat(20, "%"))
  const format = x.tickFormat(20, "%");

  // SVG
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("style", "max-width: 100%; height: auto; font: 10px sans-serif;");

  // Bars
  svg
    .append("g")
    .attr("fill", "steelblue")
    .selectAll("rect")
    .data(alphabetSorted)
    .join("rect")
    .attr("x", x(0))
    .attr("y", (d) => y(d.letter))
    .attr("width", (d) => x(d.frequency) - x(0))
    .attr("height", y.bandwidth());

  // Labels
  const labels = svg
    .append("g")
    .attr("fill", "white")
    .attr("text-anchor", "end")
    .selectAll("text")
    .data(alphabetSorted)
    .join("text")
    .attr("x", (d) => x(d.frequency))
    .attr("y", (d) => y(d.letter) + y.bandwidth() / 2)
    .attr("dy", "0.35em")
    .attr("dx", -4)
    .text((d) => format(d.frequency));

  // Short bars: flip label to start + black fill
  labels
    .filter((d) => x(d.frequency) - x(0) < 20)
    .attr("dx", +4)
    .attr("fill", "black")
    .attr("text-anchor", "start");

  // Axes
  svg
    .append("g")
    .attr("transform", `translate(0,${marginTop})`)
    .call(d3.axisTop(x).ticks(width / 80, "%"))
    .call((g) => g.select(".domain").remove());

  svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(y).tickSizeOuter(0));
});
