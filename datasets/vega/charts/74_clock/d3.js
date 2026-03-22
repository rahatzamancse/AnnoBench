const width = 400;
const height = 400;
const centerX = width / 2;
const centerY = height / 2;
const radiusRef = Math.min(width, height) * 0.8;
const sizeFactor = radiusRef / 400;
const outerRadius = radiusRef / 2;
const innerRadius = outerRadius - 10 * sizeFactor;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

const g = svg.append("g");

g.append("circle")
  .attr("cx", centerX).attr("cy", centerY).attr("r", outerRadius + 14 * sizeFactor)
  .attr("fill", "#333").attr("stroke", "grey");

g.append("circle")
  .attr("cx", centerX).attr("cy", centerY).attr("r", outerRadius)
  .attr("fill", "transparent").attr("stroke", "black");

g.append("circle")
  .attr("cx", centerX).attr("cy", centerY).attr("r", innerRadius)
  .attr("fill", "#FCFCFC").attr("fill-opacity", 0.6).attr("stroke", "black");

for (let m = 0; m < 60; m++) {
  const angle = (m * 6 - 90) * Math.PI / 180;
  const r = outerRadius - (outerRadius - innerRadius) / 3;
  const x = centerX + r * Math.cos(angle);
  const y = centerY + r * Math.sin(angle);
  g.append("line")
    .attr("x1", x - 2 * Math.sin(angle)).attr("y1", y + 2 * Math.cos(angle))
    .attr("x2", x + 2 * Math.sin(angle)).attr("y2", y - 2 * Math.cos(angle))
    .attr("stroke", "black").attr("stroke-width", 0.5);
}

for (let h = 0; h < 12; h++) {
  const angle = (h * 30 - 90) * Math.PI / 180;
  const tickR = outerRadius - (outerRadius - innerRadius) / 2;
  const tx = centerX + tickR * Math.cos(angle);
  const ty = centerY + tickR * Math.sin(angle);
  g.append("path")
    .attr("d", `M ${tx} ${ty} l ${-3 * Math.cos(angle)} ${-3 * Math.sin(angle)} l ${3 * Math.sin(angle)} ${-3 * Math.cos(angle)} l ${3 * Math.cos(angle)} ${3 * Math.sin(angle)} Z`)
    .attr("fill", "black");

  const labelR = innerRadius - 25 * Math.max(sizeFactor, 0.4);
  const lx = centerX + labelR * Math.cos(angle);
  const ly = centerY + labelR * Math.sin(angle);
  g.append("text")
    .attr("x", lx).attr("y", ly)
    .attr("text-anchor", "middle").attr("dominant-baseline", "middle")
    .attr("font-size", 25 * Math.max(sizeFactor, 0.4))
    .text(h === 0 ? 12 : h);
}

const staticHour = 10 + 10 / 60;
const staticMinute = 10;
const staticSecond = 0;

const hourAngle = (staticHour * 30 - 90) * Math.PI / 180;
const hourLen = 80;
g.append("line")
  .attr("x1", centerX).attr("y1", centerY)
  .attr("x2", centerX + hourLen * Math.cos(hourAngle))
  .attr("y2", centerY + hourLen * Math.sin(hourAngle))
  .attr("stroke", "black").attr("stroke-width", 3 * Math.min(sizeFactor, 1))
  .attr("stroke-linecap", "round");

const minAngle = (staticMinute * 6 - 90) * Math.PI / 180;
const minLen = 120;
g.append("line")
  .attr("x1", centerX).attr("y1", centerY)
  .attr("x2", centerX + minLen * Math.cos(minAngle))
  .attr("y2", centerY + minLen * Math.sin(minAngle))
  .attr("stroke", "black").attr("stroke-width", 2 * Math.min(sizeFactor, 1))
  .attr("stroke-linecap", "round");

const secAngle = (staticSecond * 6 - 90) * Math.PI / 180;
const secLen = 140;
g.append("line")
  .attr("x1", centerX).attr("y1", centerY)
  .attr("x2", centerX + secLen * Math.cos(secAngle))
  .attr("y2", centerY + secLen * Math.sin(secAngle))
  .attr("stroke", "red").attr("stroke-width", 1)
  .attr("stroke-linecap", "round");

g.append("circle")
  .attr("cx", centerX).attr("cy", centerY).attr("r", 6 * sizeFactor)
  .attr("fill", "black").attr("stroke", "grey");
