const width = 300;
const height = 300;
const margin = {top: 10, right: 10, bottom: 40, left: 50};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

(async () => {
  const movies = await d3.json("../../data/movies.json");
  const ratings = movies.filter(d => d["IMDB Rating"] != null).map(d => +d["IMDB Rating"]);

  const meanRating = d3.mean(ratings);

  const binGen = d3.bin().thresholds(10);
  const bins = binGen(ratings);

  const x = d3.scaleLinear()
    .domain([bins[0].x0, bins[bins.length - 1].x1]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(bins, d => d.length)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll(".bar")
    .data(bins)
    .join("rect")
    .attr("x", d => x(d.x0) + 0.5)
    .attr("y", d => y(d.length))
    .attr("width", d => Math.max(0, x(d.x1) - x(d.x0) - 1))
    .attr("height", d => height - y(d.length))
    .attr("fill", "#4c78a8");

  g.append("line")
    .attr("x1", x(meanRating)).attr("x2", x(meanRating))
    .attr("y1", 0).attr("y2", height)
    .attr("stroke", "red")
    .attr("stroke-width", 5);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 10)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("IMDB Rating (binned), Mean of IMDB Rating");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -35)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px").text("Count of Records");
})();
