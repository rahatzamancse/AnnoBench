const width = 400;
const height = 400;
const centerX = width / 2;
const centerY = height / 2;
const radiusRef = Math.min(width, height) * 0.95;
const sizeFactor = radiusRef / 400;
const outerRadius = radiusRef / 2;
const innerRadiusMinutes = outerRadius - 18 * sizeFactor;
const innerRadiusHours = outerRadius - 36 * sizeFactor;

const svg = d3.select("body").append("svg")
  .attr("width", width)
  .attr("height", height)
  .style("background", "white");

const g = svg.append("g");

g.append("circle")
  .attr("cx", centerX).attr("cy", centerY).attr("r", outerRadius)
  .attr("fill", "black").attr("stroke", "black");

for (let m = 0; m < 60; m++) {
  const angle = (m * 6 - 90) * Math.PI / 180;
  const x1 = centerX + outerRadius * Math.cos(angle);
  const y1 = centerY + outerRadius * Math.sin(angle);
  const x2 = centerX + innerRadiusMinutes * Math.cos(angle);
  const y2 = centerY + innerRadiusMinutes * Math.sin(angle);
  g.append("line")
    .attr("x1", x1).attr("y1", y1)
    .attr("x2", x2).attr("y2", y2)
    .attr("stroke", "white")
    .attr("stroke-width", Math.pow(2 * sizeFactor, 0.2));
}

for (let h = 0; h < 12; h++) {
  const angle = (h * 30 - 90) * Math.PI / 180;
  const x1 = centerX + outerRadius * Math.cos(angle);
  const y1 = centerY + outerRadius * Math.sin(angle);
  const x2 = centerX + innerRadiusHours * Math.cos(angle);
  const y2 = centerY + innerRadiusHours * Math.sin(angle);
  g.append("line")
    .attr("x1", x1).attr("y1", y1)
    .attr("x2", x2).attr("y2", y2)
    .attr("stroke", "white")
    .attr("stroke-width", Math.pow(2 * sizeFactor, 2));

  const labelR = innerRadiusHours - 26 * Math.max(sizeFactor, 0.4);
  const lx = centerX + labelR * Math.cos(angle);
  const ly = centerY + labelR * Math.sin(angle);
  g.append("text")
    .attr("x", lx).attr("y", ly)
    .attr("text-anchor", "middle").attr("dominant-baseline", "middle")
    .attr("fill", "white")
    .attr("font-size", 28 * Math.max(sizeFactor, 0.4))
    .attr("font-weight", 100)
    .text(h === 0 ? 12 : h);
}

const staticHour = 10 + 10 / 60;
const staticMinute = 10;
const staticSecond = 0;

const hourAngle = (staticHour * 30 - 90) * Math.PI / 180;
const hourLen = innerRadiusHours - 50 * sizeFactor;
g.append("line")
  .attr("x1", centerX).attr("y1", centerY)
  .attr("x2", centerX + hourLen * Math.cos(hourAngle))
  .attr("y2", centerY + hourLen * Math.sin(hourAngle))
  .attr("stroke", "white").attr("stroke-width", Math.pow(2 * sizeFactor, 3))
  .attr("stroke-linecap", "round");

const minAngle = (staticMinute * 6 - 90) * Math.PI / 180;
const minLen = innerRadiusHours + (innerRadiusMinutes - innerRadiusHours) / 2;
g.append("line")
  .attr("x1", centerX).attr("y1", centerY)
  .attr("x2", centerX + minLen * Math.cos(minAngle))
  .attr("y2", centerY + minLen * Math.sin(minAngle))
  .attr("stroke", "white").attr("stroke-width", Math.pow(2 * sizeFactor, 2))
  .attr("stroke-linecap", "round");

const secAngle = (staticSecond * 6 - 90) * Math.PI / 180;
const secLen = innerRadiusHours + (innerRadiusMinutes - innerRadiusHours) / 2;
g.append("line")
  .attr("x1", centerX).attr("y1", centerY)
  .attr("x2", centerX + secLen * Math.cos(secAngle))
  .attr("y2", centerY + secLen * Math.sin(secAngle))
  .attr("stroke", "goldenrod").attr("stroke-width", Math.pow(2 * sizeFactor, 1.5))
  .attr("stroke-linecap", "round");

const secTailAngle = secAngle + Math.PI;
const secTailLen = 24 * sizeFactor;
g.append("line")
  .attr("x1", centerX).attr("y1", centerY)
  .attr("x2", centerX + secTailLen * Math.cos(secTailAngle))
  .attr("y2", centerY + secTailLen * Math.sin(secTailAngle))
  .attr("stroke", "goldenrod").attr("stroke-width", Math.pow(2 * sizeFactor, 3.5))
  .attr("stroke-linecap", "round");

g.append("circle")
  .attr("cx", centerX).attr("cy", centerY).attr("r", 10 * sizeFactor)
  .attr("fill", "goldenrod").attr("stroke", "goldenrod");
