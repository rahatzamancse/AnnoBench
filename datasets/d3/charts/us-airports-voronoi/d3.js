// US Airports Voronoi (static)
// Assumes an empty <body> and that this script is included via <script src="..."></script>.
// This script self-loads required libraries (d3, topojson-client, d3-geo-voronoi).
// Data files expected alongside this JS file:
//   - airports.csv
//   - states-albers-10m.json

(function () {
  const WIDTH = 975;
  const HEIGHT = 610;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load script: ${src}`));
      document.head.appendChild(s);
    });
  }

  async function ensureLibs() {
    // If you already include these libs in your HTML, you can remove this function.
    if (!window.d3) {
      await loadScript("https://cdn.jsdelivr.net/npm/d3@7/dist/d3.min.js");
    }
    if (!window.topojson) {
      await loadScript("https://cdn.jsdelivr.net/npm/topojson-client@3/dist/topojson-client.min.js");
    }
    // d3-geo-voronoi UMD attaches geoVoronoi to global in most builds; keep fallback below.
    if (!window.geoVoronoi && !(window.d3 && typeof window.d3.geoVoronoi === "function")) {
      await loadScript("https://cdn.jsdelivr.net/npm/d3-geo-voronoi@2/dist/d3-geo-voronoi.min.js");
    }
  }

  function getGeoVoronoi() {
    // Prefer d3.geoVoronoi if present; otherwise look for global geoVoronoi().
    if (window.d3 && typeof window.d3.geoVoronoi === "function") return window.d3.geoVoronoi;
    if (typeof window.geoVoronoi === "function") return window.geoVoronoi;
    // Some UMD builds attach as d3GeoVoronoi; try to be robust.
    if (window.d3GeoVoronoi && typeof window.d3GeoVoronoi.geoVoronoi === "function") {
      return window.d3GeoVoronoi.geoVoronoi;
    }
    throw new Error("d3-geo-voronoi not available (geoVoronoi).");
  }

  async function loadData() {
    // Airports CSV -> GeoJSON points
    const rows = await d3.csv("airports.csv", d3.autoType);
    const airports = rows.map((d) => ({
      type: "Feature",
      properties: d,
      geometry: {
        type: "Point",
        coordinates: [+d.longitude, +d.latitude]
      }
    }));

    // US states topojson (already in Albers projected coords for this dataset)
    const us = await d3.json("states-albers-10m.json");
    return { airports, us };
  }

  function render({ airports, us }) {
    const projection = d3.geoAlbers().scale(1300).translate([487.5, 305]);

    const pathDefault = d3.geoPath(); // for the pre-projected states file (albers)
    const pathProjected = d3.geoPath(projection); // for lon/lat points + voronoi polygons

    const svg = d3
      .select("body")
      .append("svg")
      .attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`)
      .attr("width", WIDTH)
      .attr("height", HEIGHT)
      .style("max-width", "100%")
      .style("height", "auto");

    // Background: lower-48 land mass (exclude Alaska=02 and Hawaii=15)
    svg
      .append("path")
      .datum(
        topojson.merge(
          us,
          us.objects.states.geometries.filter((d) => d.id !== "02" && d.id !== "15")
        )
      )
      .attr("fill", "#ddd")
      .attr("d", pathDefault);

    // State borders
    svg
      .append("path")
      .datum(topojson.mesh(us, us.objects.states, (a, b) => a !== b))
      .attr("fill", "none")
      .attr("stroke", "white")
      .attr("stroke-linejoin", "round")
      .attr("d", pathDefault);

    // Voronoi polygons (static; no pointer events / tooltips)
    const geoVoronoi = getGeoVoronoi();
    const polygons = geoVoronoi().polygons(airports).features;

    svg
      .append("g")
      .attr("fill", "none")
      .attr("stroke", "red")
      .attr("stroke-width", 1)
      .selectAll("path")
      .data(polygons)
      .join("path")
      .attr("d", pathProjected);

    // Airport points
    svg
      .append("path")
      .datum({ type: "FeatureCollection", features: airports })
      .attr("fill", "black")
      .attr("d", pathProjected.pointRadius(1.5));
  }

  (async function main() {
    await ensureLibs();
    const { airports, us } = await loadData();
    render({ airports, us });
  })().catch((err) => {
    console.error(err);
    d3.select("body")
      .append("pre")
      .style("color", "crimson")
      .style("white-space", "pre-wrap")
      .text(String(err && err.stack ? err.stack : err));
  });
})();
