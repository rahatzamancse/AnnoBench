const width = 720;
const height = 720;
const padding = 5;
const radius = 280;
const tension = 0.85;
const textSize = 8;
const textOffset = 2;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${width / 2 + padding},${height / 2 + padding})`);

(async () => {
  const flareData = await d3.json("../../data/flare.json");
  const depData = await d3.json("../../data/flare-dependencies.json");

  const stratify = d3.stratify()
    .id(d => d.id)
    .parentId(d => d.parent);

  const root = stratify(flareData);

  const cluster = d3.cluster()
    .size([360, radius]);

  cluster(root);

  const leaves = root.leaves();
  const idToNode = new Map();
  leaves.forEach(d => {
    idToNode.set(d.data.id, d);
  });
  root.descendants().forEach(d => {
    idToNode.set(d.data.id, d);
  });

  function nodeAngle(d) {
    return (d.x + 270) % 360;
  }
  function nodeX(d) {
    const angle = nodeAngle(d) * Math.PI / 180;
    return d.y * Math.cos(angle);
  }
  function nodeY(d) {
    const angle = nodeAngle(d) * Math.PI / 180;
    return d.y * Math.sin(angle);
  }

  const line = d3.lineRadial()
    .curve(d3.curveBundle.beta(tension))
    .radius(d => d.y)
    .angle(d => (d.x + 270) % 360 * Math.PI / 180);

  depData.forEach(dep => {
    const source = idToNode.get(dep.source);
    const target = idToNode.get(dep.target);
    if (!source || !target) return;
    const path = source.path(target);
    g.append("path")
      .datum(path)
      .attr("d", line)
      .attr("fill", "none")
      .attr("stroke", "steelblue")
      .attr("stroke-opacity", 0.2)
      .attr("stroke-width", 1.5);
  });

  leaves.forEach(d => {
    const angle = nodeAngle(d);
    const leftside = angle >= 90 && angle <= 270;
    const x = nodeX(d);
    const y = nodeY(d);
    const textAngle = leftside ? angle - 180 : angle;
    g.append("text")
      .attr("x", x)
      .attr("y", y)
      .attr("dx", textOffset * (leftside ? -1 : 1))
      .attr("text-anchor", leftside ? "end" : "start")
      .attr("dominant-baseline", "middle")
      .attr("font-size", textSize)
      .attr("fill", "black")
      .attr("transform", `rotate(${textAngle},${x},${y})`)
      .text(d.data.name);
  });

  const legendG = svg.append("g")
    .attr("transform", `translate(${width - 100 + padding},${height - 30 + padding})`);
  legendG.append("text").attr("font-size", 12).attr("font-weight", "bold").text("Dependencies");
  const items = [
    { label: "depends on", color: "firebrick" },
    { label: "imported by", color: "forestgreen" }
  ];
  items.forEach((item, i) => {
    const row = legendG.append("g").attr("transform", `translate(0,${15 + i * 15})`);
    row.append("line").attr("x1", 0).attr("x2", 15).attr("y1", 0).attr("y2", 0)
      .attr("stroke", item.color).attr("stroke-width", 2);
    row.append("text").attr("x", 20).attr("y", 4).attr("font-size", 10).text(item.label);
  });
})();
