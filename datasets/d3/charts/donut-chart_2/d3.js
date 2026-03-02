// donut-chart.js
// Assumes d3 is available globally (e.g., via <script src="https://d3js.org/d3.v7.min.js"></script>)
// and this file is imported after it.

// --- Chart setup ---
const width = 928;
const height = Math.min(width, 500);
const radius = Math.min(width, height) / 2;

// --- Data loading ---
// Put population-by-age.csv in the SAME directory as your HTML (or update the path below).
d3.csv("population-by-age.csv", d3.autoType).then((data) => {
  // Normalize fields defensively (Observable's typed: true gives {name, value} already).
  data = data
    .map((d) => ({
      name: d.name ?? d.Name ?? d.age ?? d.Age ?? d.group ?? d.Group,
      value: +(
        d.value ??
        d.Value ??
        d.population ??
        d.Population ??
        d.count ??
        d.Count ??
        0
      ),
    }))
    .filter((d) => d.name != null && Number.isFinite(d.value));

  // --- Scales / generators ---
  const arc = d3
    .arc()
    .innerRadius(radius * 0.67)
    .outerRadius(radius - 1);

  const pie = d3
    .pie()
    .padAngle(1 / radius)
    .sort(null)
    .value((d) => d.value);

  const color = d3
    .scaleOrdinal()
    .domain(data.map((d) => d.name))
    .range(
      d3
        .quantize((t) => d3.interpolateSpectral(t * 0.8 + 0.1), data.length)
        .reverse()
    );

  // --- SVG ---
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [-width / 2, -height / 2, width, height])
    .style("max-width", "100%")
    .style("height", "auto");

  // --- Donut slices ---
  const arcs = pie(data);

  svg
    .append("g")
    .selectAll("path")
    .data(arcs)
    .join("path")
    .attr("fill", (d) => color(d.data.name))
    .attr("d", arc)
    .append("title")
    .text((d) => `${d.data.name}: ${d.data.value.toLocaleString("en-US")}`);

  // --- Labels ---
  const label = svg
    .append("g")
    .attr("font-family", "sans-serif")
    .attr("font-size", 12)
    .attr("text-anchor", "middle");

  const texts = label
    .selectAll("text")
    .data(arcs)
    .join("text")
    .attr("transform", (d) => `translate(${arc.centroid(d)})`);

  texts
    .append("tspan")
    .attr("y", "-0.4em")
    .attr("font-weight", "bold")
    .text((d) => d.data.name);

  // Only show values for sufficiently large slices (same threshold as Observable).
  texts
    .filter((d) => d.endAngle - d.startAngle > 0.25)
    .append("tspan")
    .attr("x", 0)
    .attr("y", "0.7em")
    .attr("fill-opacity", 0.7)
    .text((d) => d.data.value.toLocaleString("en-US"));
}).catch((err) => {
  console.error("Failed to load data for donut chart:", err);
});
