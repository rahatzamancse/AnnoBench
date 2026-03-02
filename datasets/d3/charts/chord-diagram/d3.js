// Chord diagram (static) — converted from Observable to plain D3.
// Assumes your HTML imports D3 (v7+) before this file.

(function () {
  const width = 928;
  const height = width;

  // ---- Data (inline, as in Observable) ----
  const data = Object.assign(
    [
      [0.096899, 0.008859, 0.000554, 0.00443, 0.025471, 0.024363, 0.005537, 0.025471],
      [0.001107, 0.018272, 0.0, 0.004983, 0.011074, 0.01052, 0.002215, 0.004983],
      [0.000554, 0.002769, 0.002215, 0.002215, 0.003876, 0.008306, 0.000554, 0.003322],
      [0.000554, 0.001107, 0.000554, 0.012182, 0.011628, 0.006645, 0.004983, 0.01052],
      [0.002215, 0.00443, 0.0, 0.002769, 0.104097, 0.012182, 0.004983, 0.028239],
      [0.011628, 0.026024, 0.0, 0.013843, 0.087486, 0.168328, 0.017165, 0.055925],
      [0.000554, 0.004983, 0.0, 0.003322, 0.00443, 0.008859, 0.017719, 0.00443],
      [0.002215, 0.007198, 0.0, 0.003322, 0.016611, 0.01495, 0.001107, 0.054264],
    ],
    {
      names: ["Apple", "HTC", "Huawei", "LG", "Nokia", "Samsung", "Sony", "Other"],
      colors: ["#c4c4c4", "#69b40f", "#ec1d25", "#c8125c", "#008fc8", "#10218b", "#134b24", "#737373"],
    }
  );

  const { names, colors } = data;

  // ---- Helpers ----
  function groupTicks(d, step) {
    const k = (d.endAngle - d.startAngle) / d.value;
    return d3.range(0, d.value, step).map((value) => ({ value, angle: value * k + d.startAngle }));
  }

  // ---- Layout + scales ----
  const outerRadius = Math.min(width, height) * 0.5 - 60;
  const innerRadius = outerRadius - 10;

  const tickStep = d3.tickStep(0, d3.sum(data.flat()), 100);
  const formatValue = d3.format(".1~%");

  const chord = d3
    .chord()
    .padAngle(10 / innerRadius)
    .sortSubgroups(d3.descending)
    .sortChords(d3.descending);

  const arc = d3.arc().innerRadius(innerRadius).outerRadius(outerRadius);

  const ribbon = d3
    .ribbon()
    .radius(innerRadius - 1)
    .padAngle(1 / innerRadius);

  const color = d3.scaleOrdinal(names, colors);

  // ---- SVG ----
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [-width / 2, -height / 2, width, height])
    .attr("style", "width: 100%; height: auto; font: 10px sans-serif;");

  const chords = chord(data);

  // ---- Groups (outer arcs + ticks + group labels) ----
  const group = svg
    .append("g")
    .selectAll("g")
    .data(chords.groups)
    .join("g");

  group
    .append("path")
    .attr("fill", (d) => color(names[d.index]))
    .attr("d", arc);

  group
    .append("title")
    .text((d) => `${names[d.index]}\n${formatValue(d.value)}`);

  const groupTick = group
    .append("g")
    .selectAll("g")
    .data((d) => groupTicks(d, tickStep))
    .join("g")
    .attr("transform", (d) => `rotate(${(d.angle * 180) / Math.PI - 90}) translate(${outerRadius},0)`);

  groupTick.append("line").attr("stroke", "currentColor").attr("x2", 6);

  // Tick labels (then we convert the first tick label per group into the group name label, like Observable)
  groupTick
    .append("text")
    .attr("x", 8)
    .attr("dy", "0.35em")
    .attr("transform", (d) => (d.angle > Math.PI ? "rotate(180) translate(-16)" : null))
    .attr("text-anchor", (d) => (d.angle > Math.PI ? "end" : null))
    .text((d) => formatValue(d.value));

  // Replace the first tick label's text per group with the group name (bold + arrows),
  // matching Observable's `group.select("text")...`
  group.each(function (d) {
    const g = d3.select(this);
    const firstText = g.select("text");
    if (firstText.empty()) return;

    const anchor = firstText.attr("text-anchor");
    firstText
      .attr("font-weight", "bold")
      .text(anchor === "end" ? `↑ ${names[d.index]}` : `${names[d.index]} ↓`);
  });

  // ---- Ribbons (inner chords) ----
  svg
    .append("g")
    .attr("fill-opacity", 0.8)
    .selectAll("path")
    .data(chords)
    .join("path")
    .style("mix-blend-mode", "multiply")
    .attr("fill", (d) => color(names[d.source.index]))
    .attr("d", ribbon)
    .append("title")
    .text((d) => {
      const a = `${formatValue(d.source.value)} ${names[d.target.index]} → ${names[d.source.index]}`;
      if (d.source.index === d.target.index) return a;
      const b = `${formatValue(d.target.value)} ${names[d.source.index]} → ${names[d.target.index]}`;
      return `${a}\n${b}`;
    });
})();
