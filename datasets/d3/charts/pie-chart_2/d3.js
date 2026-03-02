// pie-chart.js
// Assumes D3 (v7+) is already loaded by the HTML page.
// Creates a static pie chart equivalent to the Observable example.

(async function main() {
  // ---------------------------
  // Chart dimensions
  // ---------------------------
  const width = 928;
  const height = Math.min(width, 500);

  // ---------------------------
  // Load data (expects population-by-age.csv next to the HTML or this JS)
  // CSV columns (as in Observable dataset): name,value
  // ---------------------------
  let data;
  try {
    data = await d3.csv("population-by-age.csv", d3.autoType);
  } catch (err) {
    console.error("Failed to load population-by-age.csv. Place it next to your HTML/JS.", err);

    // Fallback tiny dataset so something renders if the CSV is missing.
    data = [
      { name: "0–19", value: 80000000 },
      { name: "20–39", value: 85000000 },
      { name: "40–59", value: 82000000 },
      { name: "60+", value: 65000000 }
    ];
  }

  // Basic validation / cleanup
  data = data
    .filter(d => d && typeof d.name === "string" && d.name.length && Number.isFinite(+d.value))
    .map(d => ({ name: d.name, value: +d.value }));

  // ---------------------------
  // Scales & generators
  // ---------------------------
  const color = d3.scaleOrdinal()
    .domain(data.map(d => d.name))
    .range(d3.quantize(t => d3.interpolateSpectral(t * 0.8 + 0.1), data.length).reverse());

  const pie = d3.pie()
    .sort(null)
    .value(d => d.value);

  const arc = d3.arc()
    .innerRadius(0)
    .outerRadius(Math.min(width, height) / 2 - 1);

  const labelRadius = arc.outerRadius()() * 0.8;

  const arcLabel = d3.arc()
    .innerRadius(labelRadius)
    .outerRadius(labelRadius);

  const arcs = pie(data);

  // ---------------------------
  // SVG container (append to body)
  // ---------------------------
  const svg = d3.select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [-width / 2, -height / 2, width, height])
    .style("max-width", "100%")
    .style("height", "auto")
    .style("font", "10px sans-serif");

  // ---------------------------
  // Draw slices
  // ---------------------------
  svg.append("g")
    .attr("stroke", "white")
    .selectAll("path")
    .data(arcs)
    .join("path")
    .attr("fill", d => color(d.data.name))
    .attr("d", arc)
    .append("title")
    .text(d => `${d.data.name}: ${d.data.value.toLocaleString("en-US")}`);

  // ---------------------------
  // Labels
  // ---------------------------
  const labels = svg.append("g")
    .attr("text-anchor", "middle")
    .selectAll("text")
    .data(arcs)
    .join("text")
    .attr("transform", d => `translate(${arcLabel.centroid(d)})`);

  labels.append("tspan")
    .attr("y", "-0.4em")
    .attr("font-weight", "bold")
    .text(d => d.data.name);

  labels
    .filter(d => (d.endAngle - d.startAngle) > 0.25)
    .append("tspan")
    .attr("x", 0)
    .attr("y", "0.7em")
    .attr("fill-opacity", 0.7)
    .text(d => d.data.value.toLocaleString("en-US"));

  // ---------------------------
  // Title/subtitle (optional, static text)
  // ---------------------------
  const total = d3.sum(data, d => d.value);
  d3.select("body")
    .insert("div", ":first-child")
    .style("font", "13px/1.4 var(--sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif)")
    .style("margin", "0 0 8px 0")
    .html(
      `<div style="color: grey; text-transform: uppercase; font-size: 13px; margin-bottom: 6px;">
         <span>Pie chart</span>
       </div>
       <div style="font-size: 18px; font-weight: 600; margin-bottom: 6px;">Pie chart</div>
       <div style="color: #333; max-width: 928px;">
         Estimated U.S. population by age (2015). Total: ${total.toLocaleString("en-US")}.
       </div>`
    );
})();
