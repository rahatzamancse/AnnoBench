const WIDTH = 928;
const HEIGHT = 581;

const svg = d3
  .select("body")
  .append("svg")
  .attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`)
  .attr("width", WIDTH)
  .attr("height", HEIGHT)
  .style("max-width", "100%")
  .style("height", "auto");

const projection = d3
  .geoAlbersUsa()
  .scale((4 / 3) * WIDTH)
  .translate([WIDTH / 2, HEIGHT / 2]);

const path = d3.geoPath(projection);

const parseDate = d3.utcParse("%m/%d/%Y");

Promise.all([
  d3.json("./us-counties-10m.json"),
  d3.text("./walmart.tsv")
]).then(([us, tsvText]) => {

  const stateMesh = topojson.mesh(us, us.objects.states);

  const rows = d3.dsvFormat("\t").parseRows(tsvText);

  const walmarts = rows.slice(1).map(r => ({
    longitude: +r[0],
    latitude: +r[1],
    date: parseDate(r[2])
  }));

  const projected = walmarts
    .map(d => {
      const p = projection([d.longitude, d.latitude]);
      if (!p || !d.date) return null;
      return { xy: p, date: d.date };
    })
    .filter(Boolean);

  const hex = d3.hexbin()
    .extent([[0, 0], [WIDTH, HEIGHT]])
    .radius(10)
    .x(d => d.xy[0])
    .y(d => d.xy[1]);

  const bins = hex(projected)
    .map(bin => {
      bin.date = new Date(d3.median(bin, d => +d.date));
      return bin;
    })
    .sort((a, b) => b.length - a.length);

  const color = d3.scaleSequential(
    d3.extent(bins, d => d.date),
    d3.interpolateSpectral
  );

  const radius = d3.scaleSqrt()
    .domain([0, d3.max(bins, d => d.length)])
    .range([0, hex.radius() * Math.SQRT2]);

  svg.append("g")
    .attr("transform", "translate(580,20)")
    .append(() => legend({
      color,
      title: "Median opening year",
      width: 260,
      tickValues: d3.utcYear.every(5).range(...color.domain()),
      tickFormat: d3.utcFormat("%Y")
    }));

  svg.append("path")
    .datum(stateMesh)
    .attr("fill", "none")
    .attr("stroke", "#777")
    .attr("stroke-width", 0.5)
    .attr("stroke-linejoin", "round")
    .attr("d", path);

  svg.append("g")
    .selectAll("path")
    .data(bins)
    .join("path")
    .attr("transform", d => `translate(${d.x},${d.y})`)
    .attr("d", d => hex.hexagon(radius(d.length)))
    .attr("fill", d => color(d.date))
    .attr("stroke", d => d3.lab(color(d.date)).darker());

});
