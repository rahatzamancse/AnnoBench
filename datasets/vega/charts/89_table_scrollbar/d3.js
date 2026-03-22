const width = 300;
const height = 400;
const padding = 5;
const rowsToDisplay = 10;
const rowHeight = 40;
const scrollBarWidth = 12;
const totalRows = 250;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2)
  .attr("height", height + padding * 2 + 30)
  .style("background", "#FFFFFF")
  .style("font-family", "Tahoma");

const g = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

g.append("text")
  .attr("x", width / 2)
  .attr("y", 18)
  .attr("text-anchor", "middle")
  .attr("font-size", 18)
  .attr("font-family", "Tahoma")
  .text("Scrollbar Example");

const tableG = g.append("g")
  .attr("transform", "translate(0,30)");

const scrollAreaHeight = rowHeight * rowsToDisplay;
const tableWidth = width - scrollBarWidth - 3;

for (let i = 0; i < rowsToDisplay; i++) {
  const rowId = i + 1;
  const isEven = rowId % 2 === 0;
  tableG.append("rect")
    .attr("x", 0)
    .attr("y", i * rowHeight)
    .attr("width", tableWidth)
    .attr("height", rowHeight)
    .attr("fill", isEven ? "#EAEAEA" : "#FFFFFF");

  tableG.append("text")
    .attr("x", 5)
    .attr("y", i * rowHeight + rowHeight / 2)
    .attr("dominant-baseline", "middle")
    .attr("font-size", 16)
    .attr("font-family", "Tahoma")
    .text(`Test Row #${rowId}`);
}

const scrollTrackX = tableWidth + 1;

tableG.append("line")
  .attr("x1", scrollTrackX).attr("x2", scrollTrackX)
  .attr("y1", 0).attr("y2", scrollAreaHeight)
  .attr("stroke", "black").attr("stroke-width", 0.2);

tableG.append("line")
  .attr("x1", scrollTrackX + scrollBarWidth + 1)
  .attr("x2", scrollTrackX + scrollBarWidth + 1)
  .attr("y1", 0).attr("y2", scrollAreaHeight)
  .attr("stroke", "black").attr("stroke-width", 0.2);

const scrollBarHeight = Math.max(30, Math.min(600, scrollAreaHeight * rowsToDisplay / totalRows));
tableG.append("rect")
  .attr("x", scrollTrackX + 1)
  .attr("y", 0)
  .attr("width", scrollBarWidth)
  .attr("height", scrollBarHeight)
  .attr("fill", "#666666")
  .attr("fill-opacity", 0.3);
