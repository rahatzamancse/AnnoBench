function _1(md){return(
md`<div style="color: grey; font: 13px/25.5px var(--sans-serif); text-transform: uppercase;"><h1 style="display: none;">Clipped map tiles</h1><a href="https://d3js.org/">D3</a> › <a href="/@d3/gallery">Gallery</a></div>

# Clipped map tiles

This map clips Mapbox Natural Earth II tiles to the contiguous United States. To avoid aliasing artifacts (thin white lines) between tiles, two layers of tiles are drawn, with the lower layer’s tiles enlarged by one pixel.`
)}

function _map(svg,width,height,path,land,location,tile,url){return(
svg`<svg viewBox="0 0 ${width} ${height}">
  <defs>
    <path id="land" d="${path(land)}"/>
    <clipPath id="clip"><use xlink:href="${location}#land" /></clipPath>
  </defs>
  <g clip-path="url(${location}#clip)">
    ${tile().map(([x, y, z], i, {translate: [tx, ty], scale: k}) => svg`<image xlink:href="${url(x, y, z)}" x="${(x + tx) * k - 0.5}" y="${(y + ty) * k - 0.5}" width="${k + 1}" height="${k + 1}">`)}
    ${tile().map(([x, y, z], i, {translate: [tx, ty], scale: k}) => svg`<image xlink:href="${url(x, y, z)}" x="${(x + tx) * k}" y="${(y + ty) * k}" width="${k}" height="${k}">`)}
  </g>
  <use xlink:href="${location}#land" fill="none" stroke="black" stroke-width="0.5" />
</svg>`
)}

function _url(){return(
(x, y, z) => `https://${"abc"[Math.abs(x + y) % 3]}.tiles.mapbox.com/v4/mapbox.natural-earth-2/${z}/${x}/${y}${devicePixelRatio > 1 ? "@2x" : ""}.png?access_token=pk.eyJ1IjoibWJvc3RvY2siLCJhIjoiY2s5ZWRlbTM4MDE0eDNocWJ2aXR2amNmeiJ9.LEyjnNDr_BrxRmI4UDyJAQ`
)}

function _projection(d3){return(
d3.geoMercator()
)}

function _path(d3,projection){return(
d3.geoPath(projection)
)}

function _tile(d3,width,height,projection){return(
d3.tile()
    .size([width, height])
    .scale(projection.scale() * 2 * Math.PI)
    .translate(projection([0, 0]))
)}

function _width(){return(
928
)}

function _height(d3,projection,width,land)
{
  const [[x0, y0], [x1, y1]] = d3.geoPath(projection.fitWidth(width, land)).bounds(land);
  const dy = Math.ceil(y1 - y0), l = Math.min(Math.ceil(x1 - x0), dy);
  projection.scale(projection.scale() * (l - 1) / l).precision(0.2);
  return dy;
}


function _land(FileAttachment,topojson){return(
FileAttachment("us.json").json()
  .then(topology => topojson.feature(topology, topology.objects.land))
  .then(land => ({type: "Polygon", coordinates: land.geometry.coordinates[0]}))
)}

function _d3(require){return(
require("d3-geo@3", "d3-tile@1")
)}

export default function define(runtime, observer) {
  const main = runtime.module();
  function toString() { return this.url; }
  const fileAttachments = new Map([
    ["us.json", {url: new URL("./files/14c365e67f11e89186673ac56deaa53a9e8fc8068eab0114fefdfec01ee16547d856b893ad765f2ac4f1932c76e31c19a3588a11182017224e74b053b053cdfa.json", import.meta.url), mimeType: "application/json", toString}]
  ]);
  main.builtin("FileAttachment", runtime.fileAttachments(name => fileAttachments.get(name)));
  main.variable(observer()).define(["md"], _1);
  main.variable(observer("map")).define("map", ["svg","width","height","path","land","location","tile","url"], _map);
  main.variable(observer("url")).define("url", _url);
  main.variable(observer("projection")).define("projection", ["d3"], _projection);
  main.variable(observer("path")).define("path", ["d3","projection"], _path);
  main.variable(observer("tile")).define("tile", ["d3","width","height","projection"], _tile);
  main.variable(observer("width")).define("width", _width);
  main.variable(observer("height")).define("height", ["d3","projection","width","land"], _height);
  main.variable(observer("land")).define("land", ["FileAttachment","topojson"], _land);
  main.variable(observer("d3")).define("d3", ["require"], _d3);
  return main;
}
