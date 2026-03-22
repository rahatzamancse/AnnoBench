const width = 500;
const height = 300;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 80)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

(async () => {
  const raw = await d3.csv("../../data/zipcodes.csv");

  const data = raw.map(d => ({
    ...d,
    longitude: +d.longitude,
    latitude: +d.latitude,
    digit: String(d.zip_code).substring(0, 1)
  })).filter(d => isFinite(d.longitude) && isFinite(d.latitude));

  const geojson = {
    type: "FeatureCollection",
    features: data.map(d => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [d.longitude, d.latitude] }
    }))
  };

  const projection = d3.geoAlbersUsa()
    .fitSize([width, height], geojson);

  const digits = [...new Set(data.map(d => d.digit))].sort();
  const colorScale = d3.scaleOrdinal()
    .domain(digits)
    .range(d3.schemeCategory10);

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[0] : null;
    })
    .attr("cy", d => {
      const p = projection([d.longitude, d.latitude]);
      return p ? p[1] : null;
    })
    .attr("r", Math.sqrt(1 / Math.PI))
    .attr("fill", d => colorScale(d.digit))
    .attr("opacity", 0.7)
    .filter(d => projection([d.longitude, d.latitude]) == null)
    .remove();

  const legendG = svg.append("g")
    .attr("transform", `translate(${width + padding + 15},${padding + 10})`);

  legendG.append("text")
    .attr("font-size", "11px")
    .attr("font-weight", "bold")
    .text("digit");

  digits.forEach((d, i) => {
    legendG.append("circle")
      .attr("cx", 6)
      .attr("cy", 20 + i * 18)
      .attr("r", 5)
      .attr("fill", colorScale(d))
      .attr("opacity", 0.7);

    legendG.append("text")
      .attr("x", 16)
      .attr("y", 20 + i * 18 + 4)
      .attr("font-size", "10px")
      .text(d);
  });
})();
