function _1(md){return(
md`<div style="color: grey; font: 13px/25.5px var(--sans-serif); text-transform: uppercase;"><h1 style="display: none;">U.S. airports Voronoi</h1><a href="https://d3js.org/">D3</a> › <a href="/@d3/gallery">Gallery</a></div>

# U.S. airports Voronoi

This [Voronoi diagram](https://github.com/Fil/d3-geo-voronoi) shows the region that is closest to each airport.`
)}

function _chart(d3,topojson,us,data,projection)
{
  const svg = d3.create("svg")
      .attr("viewBox", [0, 0, 975, 610])
      .attr("width", 975)
      .attr("height", 610)
      .attr("style", "max-width: 100%; height: auto;");

  svg.append("path")
      .datum(topojson.merge(us, us.objects.states.geometries.filter(d => d.id !== "02" && d.id !== "15")))
      .attr("fill", "#ddd")
      .attr("d", d3.geoPath());

  svg.append("path")
      .datum(topojson.mesh(us, us.objects.states, (a, b) => a !== b))
      .attr("fill", "none")
      .attr("stroke", "white")
      .attr("stroke-linejoin", "round")
      .attr("d", d3.geoPath());

  svg.append("g")
      .attr("fill", "none")
      .attr("stroke", "red")
      .attr("pointer-events", "all")
    .selectAll("path")
    .data(d3.geoVoronoi().polygons(data).features)
    .join("path")
      .attr("d", d3.geoPath(projection))
    .append("title")
      .text(d => {
        const p = d.properties.site.properties;
        return `${p.name} Airport
${p.city}, ${p.state}`;
      });

  svg.append("path")
      .datum({type: "FeatureCollection", features: data})
      .attr("d", d3.geoPath(projection).pointRadius(1.5));

  return svg.node();
}


function _data(FileAttachment){return(
FileAttachment("airports.csv").csv({ typed: true })
  .then((data) =>
    data.map((d) => ({
      type: "Feature",
      properties: d,
      geometry: {
        type: "Point",
        coordinates: [+d.longitude, +d.latitude]
      }
    }))
  )
)}

function _projection(d3){return(
d3.geoAlbers().scale(1300).translate([487.5, 305])
)}

function _us(FileAttachment){return(
FileAttachment("states-albers-10m.json").json()
)}

function _d3(require){return(
require.alias({"d3-array": "d3@7", "d3-delaunay": "d3@7", "d3-geo": "d3@7"})("d3@7", "d3-geo-voronoi@2")
)}

export default function define(runtime, observer) {
  const main = runtime.module();
  function toString() { return this.url; }
  const fileAttachments = new Map([
    ["airports.csv", {url: new URL("./files/23dec0da6db8a58b85078f0cba241b01e98de90f0a38112ef1d7382d79daff167084a2d838fc129186eea15adacd5a9e183cbac018688aa1c6a6c0afb1b15da4.csv", import.meta.url), mimeType: "text/csv", toString}],
    ["states-albers-10m.json", {url: new URL("./files/0d8fa65dce2397df03b75fb4fabbc7d79e2794ef64f018bdd1dd43460bc3795743e69dbf1d7456791cbef424e272d5cd33f49e3e445ce78f9a53ef5e5755e16e.json", import.meta.url), mimeType: "application/json", toString}]
  ]);
  main.builtin("FileAttachment", runtime.fileAttachments(name => fileAttachments.get(name)));
  main.variable(observer()).define(["md"], _1);
  main.variable(observer("chart")).define("chart", ["d3","topojson","us","data","projection"], _chart);
  main.variable(observer("data")).define("data", ["FileAttachment"], _data);
  main.variable(observer("projection")).define("projection", ["d3"], _projection);
  main.variable(observer("us")).define("us", ["FileAttachment"], _us);
  main.variable(observer("d3")).define("d3", ["require"], _d3);
  return main;
}
