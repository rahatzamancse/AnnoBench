// Spilhaus shoreline map (Observable -> plain D3.js)
//
// Assumptions:
// - Your HTML loads D3 (with d3-geo included) and topojson-client BEFORE this file.
//   e.g. <script src="https://cdn.jsdelivr.net/npm/d3@7"></script>
//        <script src="https://cdn.jsdelivr.net/npm/topojson-client@3"></script>
// - land TopoJSON is available at "./land-50m.json" relative to the HTML page.
//
// This file appends an <svg> to <body> (as requested) and embeds a <canvas> via <foreignObject>.

(() => {
  const width = 928;
  const height = width;

  if (typeof d3 === "undefined") {
    throw new Error("D3 was not found. Make sure you load D3 before this script.");
  }
  if (typeof topojson === "undefined") {
    throw new Error(
      "topojson-client was not found. Make sure you load topojson-client before this script."
    );
  }

  // --- SVG container (required by prompt) ---
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("style", "display:block;");

  // --- Embed a canvas inside the SVG ---
  // Note: foreignObject works in modern browsers; if you need maximum compatibility,
  // you can instead append the canvas directly to body (but you asked for the svg).
  const fo = svg
    .append("foreignObject")
    .attr("x", 0)
    .attr("y", 0)
    .attr("width", width)
    .attr("height", height);

  const canvas = fo
    .append("xhtml:canvas")
    .attr("width", width)
    .attr("height", height)
    .style("width", `${width}px`)
    .style("height", `${height}px`)
    .style("display", "block")
    .node();

  const context = canvas.getContext("2d");

  // --- Projection/path (matches Observable) ---
  const projection = d3
    .geoStereographic()
    .rotate([95, 45])
    .translate([width / 2, height / 2])
    .scale(width / 10.1)
    .center([30, -5])
    .clipAngle(166);

  const path = d3.geoPath(projection, context);

  function draw(world) {
    const land = topojson.feature(world, world.objects.land);

    context.lineJoin = "round";
    context.lineCap = "round";

    // background
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.restore();

    // outline sphere + land, then clip (evenodd)
    context.beginPath();
    path({ type: "Sphere" });
    path(land);
    context.lineWidth = 0.5;
    context.strokeStyle = "#000";
    context.globalAlpha = 1;
    context.stroke();
    context.clip("evenodd");

    // blurred land shadow
    context.save();
    context.beginPath();
    path(land);
    context.filter = "blur(12px)";
    context.fillStyle = "#aaa";
    context.fill("evenodd");
    context.restore();

    // graticule
    context.beginPath();
    path(d3.geoGraticule10());
    context.globalAlpha = 0.2;
    context.strokeStyle = "#000";
    context.lineWidth = 1;
    context.stroke();

    // reset state
    context.globalAlpha = 1;
    context.filter = "none";
  }

  // --- Load data and render ---
  fetch("./land-50m.json")
    .then((r) => {
      if (!r.ok) throw new Error(`Failed to load land-50m.json (${r.status} ${r.statusText})`);
      return r.json();
    })
    .then(draw)
    .catch((err) => {
      // Minimal on-canvas error so you see something in an empty page.
      console.error(err);
      context.clearRect(0, 0, width, height);
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.fillStyle = "#000";
      context.font = "14px sans-serif";
      context.fillText("Error loading ./land-50m.json", 16, 28);
      context.fillText(String(err.message || err), 16, 48);
    });
})();
