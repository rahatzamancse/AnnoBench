const data = [
  {team: "Germany", matchday: 1, point: 0, diff: -1},
  {team: "Mexico", matchday: 1, point: 3, diff: 1},
  {team: "South Korea", matchday: 1, point: 0, diff: -1},
  {team: "Sweden", matchday: 1, point: 3, diff: 1},
  {team: "Germany", matchday: 2, point: 3, diff: 0},
  {team: "Mexico", matchday: 2, point: 6, diff: 2},
  {team: "South Korea", matchday: 2, point: 0, diff: -2},
  {team: "Sweden", matchday: 2, point: 3, diff: 0},
  {team: "Germany", matchday: 3, point: 3, diff: -2},
  {team: "Mexico", matchday: 3, point: 6, diff: -1},
  {team: "South Korea", matchday: 3, point: 3, diff: 0},
  {team: "Sweden", matchday: 3, point: 6, diff: 3}
];

const matchdays = [...new Set(data.map(d => d.matchday))].sort((a, b) => a - b);
const ranked = [];
matchdays.forEach(md => {
  const group = data.filter(d => d.matchday === md)
    .sort((a, b) => b.point - a.point || b.diff - a.diff);
  group.forEach((d, i) => {
    ranked.push({...d, rank: i + 1});
  });
});

const ranks = [...new Set(ranked.map(d => d.rank))].sort((a, b) => a - b);

const xStep = 20;
const yStep = 20;
const xWidth = (matchdays.length - 1 + 2 * 0.5) * xStep;
const yHeight = (ranks.length - 1 + 2 * 0.5) * yStep;
const margin = {top: 30, right: 120, bottom: 40, left: 50};

const svg = d3.select("body").append("svg")
  .attr("width", xWidth + margin.left + margin.right)
  .attr("height", yHeight + margin.top + margin.bottom)
  .style("background", "white");

svg.append("text")
  .attr("x", (xWidth + margin.left + margin.right) / 2)
  .attr("y", 18)
  .attr("text-anchor", "middle")
  .style("font-size", "13px")
  .style("font-weight", "bold")
  .text("World Cup 2018: Group F Rankings");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

const x = d3.scalePoint()
  .domain(matchdays)
  .range([0, xWidth])
  .padding(0.5);

const y = d3.scalePoint()
  .domain(ranks)
  .range([0, yHeight])
  .padding(0.5);

const color = d3.scaleOrdinal()
  .domain(["Germany", "Mexico", "South Korea", "Sweden"])
  .range(["black", "#127153", "#C91A3C", "#0C71AB"]);

const line = d3.line()
  .x(d => x(d.matchday))
  .y(d => y(d.rank));

const teams = d3.groups(ranked, d => d.team);

teams.forEach(([team, values]) => {
  g.append("path")
    .datum(values.sort((a, b) => a.matchday - b.matchday))
    .attr("fill", "none")
    .attr("stroke", color(team))
    .attr("stroke-width", 2)
    .attr("d", line);
});

g.append("g")
  .attr("transform", `translate(0,${yHeight})`)
  .call(d3.axisBottom(x))
  .call(g => g.selectAll("text")
    .style("font-size", "11px")
    .attr("text-anchor", "end")
    .attr("transform", "rotate(-90)")
    .attr("dx", "-0.5em").attr("dy", "-0.5em"))
  .append("text")
  .attr("x", xWidth / 2).attr("y", 35)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("matchday");

g.append("g")
  .call(d3.axisLeft(y))
  .call(g => g.selectAll("text").style("font-size", "11px"))
  .append("text")
  .attr("transform", "rotate(-90)")
  .attr("x", -yHeight / 2).attr("y", -30)
  .attr("fill", "black").attr("text-anchor", "middle")
  .style("font-size", "11px").text("rank");

const legend = svg.append("g")
  .attr("transform", `translate(${margin.left + xWidth + 15},${margin.top + 10})`);

legend.append("text").attr("font-weight", "bold").style("font-size", "11px").text("team");

["Germany", "Mexico", "South Korea", "Sweden"].forEach((t, i) => {
  const row = legend.append("g").attr("transform", `translate(0,${(i + 1) * 18})`);
  row.append("line").attr("x1", 0).attr("x2", 15).attr("y1", 0).attr("y2", 0)
    .attr("stroke", color(t)).attr("stroke-width", 2);
  row.append("text").attr("x", 20).attr("y", 4).text(t).style("font-size", "10px");
});
