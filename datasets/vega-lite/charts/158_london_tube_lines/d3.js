const width = 700;
const height = 500;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

(async () => {
  const [boroughs, centroids, tubeLines] = await Promise.all([
    d3.json("../../data/londonBoroughs.json"),
    d3.json("../../data/londonCentroids.json"),
    d3.json("../../data/londonTubeLines.json")
  ]);

  const boroughFeatures = topojson.feature(boroughs, boroughs.objects.boroughs);
  const tubeLineFeatures = topojson.feature(tubeLines, tubeLines.objects.line);

  const allFeatures = {
    type: "FeatureCollection",
    features: [
      ...boroughFeatures.features,
      ...tubeLineFeatures.features
    ]
  };

  const projection = d3.geoTransverseMercator()
    .fitSize([width, height], allFeatures);

  const path = d3.geoPath().projection(projection);

  g.selectAll("path.borough")
    .data(boroughFeatures.features)
    .join("path")
    .attr("class", "borough")
    .attr("d", path)
    .attr("fill", "#eee")
    .attr("stroke", "white")
    .attr("stroke-width", 2);

  const centroidData = centroids.map(d => ({
    ...d,
    bLabel: d.name.indexOf(" ") > 0 ? d.name.substring(0, d.name.indexOf(" ")) : d.name
  }));

  g.selectAll("text.borough-label")
    .data(centroidData)
    .join("text")
    .attr("class", "borough-label")
    .attr("x", d => {
      const p = projection([+d.cx, +d.cy]);
      return p ? p[0] : -9999;
    })
    .attr("y", d => {
      const p = projection([+d.cx, +d.cy]);
      return p ? p[1] : -9999;
    })
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "middle")
    .attr("font-size", "8px")
    .attr("fill", "black")
    .attr("opacity", 0.6)
    .text(d => d.bLabel);

  const tubeColorDomain = [
    "Bakerloo", "Central", "Circle", "District", "DLR",
    "Hammersmith & City", "Jubilee", "Metropolitan", "Northern",
    "Piccadilly", "Victoria", "Waterloo & City"
  ];
  const tubeColorRange = [
    "rgb(137,78,36)", "rgb(220,36,30)", "rgb(255,206,0)", "rgb(1,114,41)",
    "rgb(0,175,173)", "rgb(215,153,175)", "rgb(106,114,120)", "rgb(114,17,84)",
    "rgb(0,0,0)", "rgb(0,24,168)", "rgb(0,160,226)", "rgb(106,187,170)"
  ];

  const colorScale = d3.scaleOrdinal()
    .domain(tubeColorDomain)
    .range(tubeColorRange);

  g.selectAll("path.tube")
    .data(tubeLineFeatures.features)
    .join("path")
    .attr("class", "tube")
    .attr("d", path)
    .attr("fill", "transparent")
    .attr("stroke", d => colorScale(d.id))
    .attr("stroke-width", 2);

  const legendG = svg.append("g")
    .attr("transform", `translate(${width - 130},${height - tubeColorDomain.length * 18 - 10})`);

  tubeColorDomain.forEach((name, i) => {
    legendG.append("circle")
      .attr("cx", 6)
      .attr("cy", i * 18)
      .attr("r", 5)
      .attr("fill", "transparent")
      .attr("stroke", colorScale(name))
      .attr("stroke-width", 2);

    legendG.append("text")
      .attr("x", 16)
      .attr("y", i * 18 + 4)
      .attr("font-size", "10px")
      .text(name);
  });
})();
