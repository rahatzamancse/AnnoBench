const width = 500;
const height = 500;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 60)
  .attr("height", height + padding * 2 + 50);

const g = svg.append("g")
  .attr("transform", `translate(${padding + 40},${padding + 10})`);

function loess(xData, yData, bandwidth) {
  const n = xData.length;
  const sorted = xData.map((x, i) => ({ x, y: yData[i] })).sort((a, b) => a.x - b.x);
  const xs = sorted.map(d => d.x);
  const ys = sorted.map(d => d.y);
  const xMin = d3.min(xs);
  const xMax = d3.max(xs);
  const steps = 100;
  const result = [];

  for (let s = 0; s <= steps; s++) {
    const xp = xMin + (xMax - xMin) * s / steps;
    const dists = xs.map(xi => Math.abs(xi - xp));
    const maxDist = d3.quantile([...dists].sort(d3.ascending), bandwidth) || d3.max(dists);
    const h = Math.max(maxDist, 1e-6);

    let w0 = 0, w1 = 0, w2 = 0, wy = 0, wxy = 0;
    for (let i = 0; i < n; i++) {
      const u = dists[i] / h;
      if (u > 1) continue;
      const w = (1 - u * u * u) ** 3;
      w0 += w;
      w1 += w * xs[i];
      w2 += w * xs[i] * xs[i];
      wy += w * ys[i];
      wxy += w * xs[i] * ys[i];
    }

    const det = w0 * w2 - w1 * w1;
    if (Math.abs(det) < 1e-12) {
      result.push({ x: xp, y: w0 > 0 ? wy / w0 : 0 });
    } else {
      const a = (w2 * wy - w1 * wxy) / det;
      const b = (w0 * wxy - w1 * wy) / det;
      result.push({ x: xp, y: a + b * xp });
    }
  }
  return result;
}

(async () => {
  const raw = await d3.json("../../data/movies.json");
  const data = raw.filter(d => d["Rotten Tomatoes Rating"] != null && d["IMDB Rating"] != null);

  const x = d3.scaleLinear()
    .domain(d3.extent(data, d => d["Rotten Tomatoes Rating"]))
    .range([0, width]);

  const y = d3.scaleLinear()
    .domain(d3.extent(data, d => d["IMDB Rating"]))
    .range([height, 0]);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  g.append("g")
    .call(d3.axisLeft(y));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d["Rotten Tomatoes Rating"]))
    .attr("cy", d => y(d["IMDB Rating"]))
    .attr("r", Math.sqrt(16 / Math.PI))
    .attr("fill", "black")
    .attr("fill-opacity", 0.5);

  const xVals = data.map(d => d["Rotten Tomatoes Rating"]);
  const yVals = data.map(d => d["IMDB Rating"]);
  const curve = loess(xVals, yVals, 0.3);

  const line = d3.line()
    .x(d => x(d.x))
    .y(d => y(d.y));

  g.append("path")
    .datum(curve)
    .attr("fill", "none")
    .attr("stroke", "firebrick")
    .attr("stroke-width", 2)
    .attr("d", line);
})();
