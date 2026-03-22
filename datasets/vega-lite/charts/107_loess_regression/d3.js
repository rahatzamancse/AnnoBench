const width = 300;
const height = 300;
const margin = {top: 10, right: 20, bottom: 40, left: 60};

const svg = d3.select("body").append("svg")
  .attr("width", width + margin.left + margin.right)
  .attr("height", height + margin.top + margin.bottom)
  .style("background", "white");

const g = svg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);

function loess(xVals, yVals, bandwidth) {
  const n = xVals.length;
  const bw = bandwidth || 0.3;
  const indices = d3.range(n);
  indices.sort((a, b) => xVals[a] - xVals[b]);
  const sx = indices.map(i => xVals[i]);
  const sy = indices.map(i => yVals[i]);
  const xMin = sx[0], xMax = sx[n - 1];
  const steps = 50;
  const result = [];
  for (let s = 0; s <= steps; s++) {
    const xp = xMin + (xMax - xMin) * s / steps;
    const dists = sx.map(x => Math.abs(x - xp));
    const sorted = dists.slice().sort(d3.ascending);
    const h = sorted[Math.min(Math.floor(bw * n), n - 1)] || 1;
    let sumW = 0, sumWX = 0, sumWY = 0, sumWX2 = 0, sumWXY = 0;
    for (let i = 0; i < n; i++) {
      const u = dists[i] / (h * 1.0001);
      if (u >= 1) continue;
      const w = Math.pow(1 - u * u * u, 3);
      sumW += w;
      sumWX += w * sx[i];
      sumWY += w * sy[i];
      sumWX2 += w * sx[i] * sx[i];
      sumWXY += w * sx[i] * sy[i];
    }
    if (sumW === 0) continue;
    const det = sumW * sumWX2 - sumWX * sumWX;
    let yp;
    if (Math.abs(det) < 1e-10) {
      yp = sumWY / sumW;
    } else {
      const b = (sumW * sumWXY - sumWX * sumWY) / det;
      const a = (sumWY - b * sumWX) / sumW;
      yp = a + b * xp;
    }
    result.push({x: xp, y: yp});
  }
  return result;
}

d3.json("../../data/movies.json").then(raw => {
  const data = raw.filter(d =>
    d["Rotten Tomatoes Rating"] != null && isFinite(+d["Rotten Tomatoes Rating"]) &&
    d["IMDB Rating"] != null && isFinite(+d["IMDB Rating"])
  );

  const xVals = data.map(d => +d["Rotten Tomatoes Rating"]);
  const yVals = data.map(d => +d["IMDB Rating"]);
  const loessData = loess(xVals, yVals, 0.3);

  const allX = [...xVals, ...loessData.map(d => d.x)];
  const allY = [...yVals, ...loessData.map(d => d.y)];

  const x = d3.scaleLinear()
    .domain([0, d3.max(allX)]).nice()
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain([0, d3.max(allY)]).nice()
    .range([height, 0]);

  g.append("g")
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)).tickSize(height).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)).tickSize(-width).tickFormat(() => ""))
    .call(g => g.select(".domain").remove())
    .call(g => g.selectAll(".tick line").attr("stroke", "#ddd"));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(+d["Rotten Tomatoes Rating"]))
    .attr("cy", d => y(+d["IMDB Rating"]))
    .attr("r", Math.sqrt(20 / Math.PI))
    .attr("fill", "#4c78a8")
    .attr("opacity", 0.7);

  const line = d3.line()
    .x(d => x(d.x))
    .y(d => y(d.y));

  g.append("path")
    .datum(loessData)
    .attr("fill", "none")
    .attr("stroke", "firebrick")
    .attr("stroke-width", 2)
    .attr("d", line);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x).ticks(Math.ceil(width / 40)))
    .append("text")
    .attr("x", width / 2).attr("y", 30)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("Rotten Tomatoes Rating");

  g.append("g")
    .call(d3.axisLeft(y).ticks(Math.ceil(height / 40)))
    .append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -45)
    .attr("fill", "black").attr("text-anchor", "middle")
    .style("font-size", "11px")
    .text("IMDB Rating");
});
