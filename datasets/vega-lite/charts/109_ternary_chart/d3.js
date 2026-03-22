const width = 625;
const height = 541.25;
const pad = 50;

const svg = d3.select("body").append("svg")
  .attr("width", width + pad * 2)
  .attr("height", height + pad * 2 + 60)
  .style("background", "white");

svg.append("text")
  .attr("x", pad)
  .attr("y", pad + 10)
  .attr("font-size", 15)
  .attr("fill", "#000")
  .text("Population Distribution by Socioeconomic Level in Fictional Cities");

const g = svg.append("g")
  .attr("transform", `translate(${pad},${pad + 60})`);

const triangles = [
  {pts: [[0.25,0.433],[0.75,0.433],[0.5,0]], fill: "#c8edf1a2"},
  {pts: [[0,0],[0.25,0.433],[0.5,0]], fill: "#f7b7b7"},
  {pts: [[0,0],[0.1,0.1732],[0.2,0]], fill: "#ff7a7a"},
  {pts: [[1,0],[0.75,0.433],[0.5,0]], fill: "#d1ffdb"},
  {pts: [[1,0],[0.9,0.1732],[0.8,0]], fill: "#7cff98"},
  {pts: [[0.5,0.866],[0.25,0.433],[0.75,0.433]], fill: "#ffd26f"},
  {pts: [[0.5,0.866],[0.4,0.6928],[0.6,0.6928]], fill: "#fff0cf"}
];

const labels = [
  {x: -0.05, y: -0.05, label: "High 100%"},
  {x: 1.05, y: -0.05, label: "Low 100%"},
  {x: 0.5, y: 0.888, label: "Medium 100%"}
];

const gridLines = [
  {x:0.1,y:0,x2:0.05,y2:0.0866},{x:0.2,y:0,x2:0.1,y2:0.1732},
  {x:0.3,y:0,x2:0.15,y2:0.2598},{x:0.4,y:0,x2:0.2,y2:0.3464},
  {x:0.5,y:0,x2:0.25,y2:0.433},{x:0.6,y:0,x2:0.3,y2:0.5196},
  {x:0.7,y:0,x2:0.35,y2:0.6062},{x:0.8,y:0,x2:0.4,y2:0.6928},
  {x:0.9,y:0,x2:0.45,y2:0.7794},
  {x:0.9,y:0,x2:0.95,y2:0.0866},{x:0.8,y:0,x2:0.9,y2:0.1732},
  {x:0.7,y:0,x2:0.85,y2:0.2598},{x:0.6,y:0,x2:0.8,y2:0.3464},
  {x:0.5,y:0,x2:0.75,y2:0.433},{x:0.4,y:0,x2:0.7,y2:0.5196},
  {x:0.3,y:0,x2:0.65,y2:0.6062},{x:0.2,y:0,x2:0.6,y2:0.6928},
  {x:0.1,y:0,x2:0.55,y2:0.7794},
  {x:0.05,y:0.0866,x2:0.95,y2:0.0866},{x:0.1,y:0.1732,x2:0.9,y2:0.1732},
  {x:0.15,y:0.2598,x2:0.85,y2:0.2598},{x:0.2,y:0.3464,x2:0.8,y2:0.3464},
  {x:0.25,y:0.433,x2:0.75,y2:0.433},{x:0.3,y:0.5196,x2:0.7,y2:0.5196},
  {x:0.35,y:0.6062,x2:0.65,y2:0.6062},{x:0.4,y:0.6928,x2:0.6,y2:0.6928},
  {x:0.45,y:0.7794,x2:0.55,y2:0.7794}
];

const cities = [
  {City:"Luminar",High:5,Medium:50,Low:30},
  {City:"Crystalport",High:35,Medium:60,Low:20},
  {City:"Stellaheim",High:115,Medium:40,Low:70},
  {City:"Mistral Heights",High:30,Medium:45,Low:252},
  {City:"Verdancia",High:120,Medium:35,Low:2},
  {City:"Aurelian City",High:28,Medium:48,Low:32},
  {City:"Solaris Bay",High:32,Medium:458,Low:55},
  {City:"Sandspire",High:12,Medium:30,Low:55},
  {City:"Azureon",High:40,Medium:50,Low:15},
  {City:"Goldcrest",High:18,Medium:28,Low:35}
];

cities.forEach(d => {
  d.TotalLevel = d.High + d.Medium + d.Low;
  d.high_percent = d.High / d.TotalLevel;
  d.medium_percent = d.Medium / d.TotalLevel;
  d.low_percent = d.Low / d.TotalLevel;
  d.x = 0.5 * (2 * d.low_percent + d.medium_percent);
  d.y = 0.866 * d.medium_percent;
  const hp = d.high_percent, mp = d.medium_percent, lp = d.low_percent;
  d.color = hp > 0.8 ? '#FF0F0F' : mp > 0.8 ? '#FFC333' : lp > 0.8 ? '#32F95D'
    : hp > 0.5 && mp > lp ? '#ff3c18' : hp > 0.5 && mp < lp ? '#cb4922'
    : mp > 0.5 && hp > lp ? '#ff962a' : mp > 0.5 && hp < lp ? '#cbd03d'
    : lp > 0.5 && mp < hp ? '#65be49' : lp > 0.5 && mp > hp ? '#65eb52' : '#43c1ce';
  d.dy_val = mp > 0.9 ? 15 : -15;
});

const allX = [
  ...triangles.flatMap(t => t.pts.map(p => p[0])),
  ...labels.map(l => l.x),
  ...gridLines.flatMap(l => [l.x, l.x2]),
  ...cities.map(d => d.x)
];
const allY = [
  ...triangles.flatMap(t => t.pts.map(p => p[1])),
  ...labels.map(l => l.y),
  ...gridLines.flatMap(l => [l.y, l.y2]),
  ...cities.map(d => d.y)
];

const x = d3.scaleLinear()
  .domain(d3.extent(allX)).nice()
  .range([0, width]);

const y = d3.scaleLinear()
  .domain([Math.min(0, d3.min(allY)), d3.max(allY)]).nice()
  .range([height, 0]);

const sizeScale = d3.scaleLinear()
  .domain([0, d3.max(cities, d => d.TotalLevel)])
  .range([50, 500]);

triangles.forEach(tri => {
  g.append("polygon")
    .attr("points", tri.pts.map(p => `${x(p[0])},${y(p[1])}`).join(" "))
    .attr("fill", tri.fill)
    .attr("stroke", tri.fill)
    .attr("stroke-width", 0.2);
});

g.selectAll(".grid-line")
  .data(gridLines)
  .join("line")
  .attr("x1", d => x(d.x)).attr("y1", d => y(d.y))
  .attr("x2", d => x(d.x2)).attr("y2", d => y(d.y2))
  .attr("stroke", "#696969")
  .attr("stroke-dasharray", "2,2");

g.selectAll(".corner-label")
  .data(labels)
  .join("text")
  .attr("x", d => x(d.x)).attr("y", d => y(d.y) - 10)
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "middle")
  .attr("font-size", 13)
  .attr("fill", "#000")
  .text(d => d.label);

g.selectAll(".city-point")
  .data(cities)
  .join("circle")
  .attr("cx", d => x(d.x)).attr("cy", d => y(d.y))
  .attr("r", d => Math.sqrt(sizeScale(d.TotalLevel) / Math.PI))
  .attr("fill", d => d.color)
  .attr("stroke", "#000")
  .attr("stroke-width", 1.5);

g.selectAll(".city-label")
  .data(cities)
  .join("text")
  .attr("x", d => x(d.x)).attr("y", d => y(d.y))
  .attr("dy", d => d.dy_val)
  .attr("text-anchor", "middle")
  .attr("dominant-baseline", "middle")
  .attr("font-family", "Verdana")
  .attr("font-size", 13)
  .attr("font-weight", 100)
  .attr("fill", "#000")
  .text(d => d.City);
