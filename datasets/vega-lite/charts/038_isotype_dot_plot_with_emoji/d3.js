const sourceData = [
  {"country": "Great Britain", "animal": "pigs"},
  {"country": "Great Britain", "animal": "pigs"},
  {"country": "Great Britain", "animal": "cattle"},
  {"country": "Great Britain", "animal": "cattle"},
  {"country": "Great Britain", "animal": "cattle"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "Great Britain", "animal": "sheep"},
  {"country": "United States", "animal": "pigs"},
  {"country": "United States", "animal": "pigs"},
  {"country": "United States", "animal": "pigs"},
  {"country": "United States", "animal": "pigs"},
  {"country": "United States", "animal": "pigs"},
  {"country": "United States", "animal": "pigs"},
  {"country": "United States", "animal": "cattle"},
  {"country": "United States", "animal": "cattle"},
  {"country": "United States", "animal": "cattle"},
  {"country": "United States", "animal": "cattle"},
  {"country": "United States", "animal": "cattle"},
  {"country": "United States", "animal": "cattle"},
  {"country": "United States", "animal": "cattle"},
  {"country": "United States", "animal": "cattle"},
  {"country": "United States", "animal": "cattle"},
  {"country": "United States", "animal": "sheep"},
  {"country": "United States", "animal": "sheep"},
  {"country": "United States", "animal": "sheep"},
  {"country": "United States", "animal": "sheep"},
  {"country": "United States", "animal": "sheep"},
  {"country": "United States", "animal": "sheep"},
  {"country": "United States", "animal": "sheep"}
];

const emojiMap = { cattle: "\u{1F404}", pigs: "\u{1F416}", sheep: "\u{1F40F}" };

const rankCounts = {};
const data = sourceData.map(d => {
  const key = `${d.country}|${d.animal}`;
  rankCounts[key] = (rankCounts[key] || 0) + 1;
  return { ...d, emoji: emojiMap[d.animal], rank: rankCounts[key] };
});

const childWidth = 800;
const childHeight = 200;
const padding = 5;
const facetGap = 20;
const countries = ["Great Britain", "United States"];
const animalDomain = [...new Set(data.map(d => d.animal))];
const rankDomain = [...new Set(data.map(d => d.rank))].sort((a, b) => a - b);

const x = d3.scalePoint()
  .domain(rankDomain)
  .range([0, childWidth])
  .padding(0.5);

const y = d3.scalePoint()
  .domain(animalDomain)
  .range([0, childHeight])
  .padding(0.5);

const labelWidth = 100;
const totalWidth = labelWidth + childWidth;
const totalHeight = countries.length * childHeight + (countries.length - 1) * facetGap;

const svg = d3.select("body").append("svg")
  .attr("width", totalWidth + padding * 2)
  .attr("height", totalHeight + padding * 2)
  .style("background", "white");

const root = svg.append("g")
  .attr("transform", `translate(${padding},${padding})`);

countries.forEach((country, i) => {
  const yOff = i * (childHeight + facetGap);
  const facetData = data.filter(d => d.country === country);

  root.append("text")
    .attr("x", labelWidth - 10)
    .attr("y", yOff + childHeight / 2)
    .attr("text-anchor", "end")
    .attr("dominant-baseline", "central")
    .style("font-size", "11px")
    .style("font-family", "sans-serif")
    .text(country);

  const panel = root.append("g")
    .attr("transform", `translate(${labelWidth},${yOff})`);

  panel.selectAll("text.emoji")
    .data(facetData)
    .join("text")
    .attr("class", "emoji")
    .attr("x", d => x(d.rank))
    .attr("y", d => y(d.animal))
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "central")
    .attr("fill", "black")
    .style("font-size", "65px")
    .text(d => d.emoji);
});
