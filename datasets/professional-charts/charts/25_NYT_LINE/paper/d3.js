const data = [ ... ];
const colors = new Map([
  ["India", "#f07f2a"],
  ["China", "#5aa6a6"]
]);
...
const svg = d3
  .select("body")
  .append("svg")
  .attr("width", width + ...)
  .attr("height", height + ...)
  .style("background", "white");
...