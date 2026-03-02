// Chord dependency diagram (static)
// Assumes D3 v7+ is loaded globally as `d3` and that `flare-imports.csv`
// is available relative to the HTML file (same folder unless you change the path).

(async function () {
  const width = 1080;
  const height = width;
  const innerRadius = Math.min(width, height) * 0.5 - 90;
  const outerRadius = innerRadius + 10;

  // Load data (Observable FileAttachment -> d3.csv here)
  const data = await d3.csv("flare-imports.csv", d3.autoType);

  // Compute a dense matrix from the weighted links in data.
  const names = d3.sort(d3.union(data.map(d => d.source), data.map(d => d.target)));
  const index = new Map(names.map((name, i) => [name, i]));
  const matrix = Array.from(index, () => new Array(names.length).fill(0));
  for (const { source, target, value } of data) {
    matrix[index.get(source)][index.get(target)] += value;
  }

  const chord = d3.chordDirected()
    .padAngle(10 / innerRadius)
    .sortSubgroups(d3.descending)
    .sortChords(d3.descending);

  const arc = d3.arc()
    .innerRadius(innerRadius)
    .outerRadius(outerRadius);

  const ribbon = d3.ribbonArrow()
    .radius(innerRadius - 1)
    .padAngle(1 / innerRadius);

  const colors = d3.quantize(d3.interpolateRainbow, names.length);

  // Create SVG in the empty body.
  const svg = d3.select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [-width / 2, -height / 2, width, height])
    .attr("style", "width: 100%; height: auto; font: 10px sans-serif;");

  const chords = chord(matrix);

  const group = svg.append("g")
    .selectAll("g")
    .data(chords.groups)
    .join("g");

  group.append("path")
    .attr("fill", d => colors[d.index])
    .attr("d", arc);

  group.append("text")
    .each(d => (d.angle = (d.startAngle + d.endAngle) / 2))
    .attr("dy", "0.35em")
    .attr("transform", d => {
      const a = (d.angle * 180 / Math.PI - 90);
      const flip = d.angle > Math.PI ? "rotate(180)" : "";
      return `rotate(${a}) translate(${outerRadius + 5}) ${flip}`;
    })
    .attr("text-anchor", d => (d.angle > Math.PI ? "end" : null))
    .text(d => names[d.index]);

  group.append("title")
    .text(d => {
      const outgoing = d3.sum(chords, c => (c.source.index === d.index) * c.source.value);
      const incoming = d3.sum(chords, c => (c.target.index === d.index) * c.source.value);
      return `${names[d.index]}\n${outgoing} outgoing →\n${incoming} incoming ←`;
    });

  svg.append("g")
    .attr("fill-opacity", 0.75)
    .selectAll("path")
    .data(chords)
    .join("path")
    .style("mix-blend-mode", "multiply")
    .attr("fill", d => colors[d.target.index])
    .attr("d", ribbon)
    .append("title")
    .text(d => `${names[d.source.index]} → ${names[d.target.index]} ${d.source.value}`);
})();
