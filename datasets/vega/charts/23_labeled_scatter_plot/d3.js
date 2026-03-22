const width = 800;
const height = 600;
const padding = 5;

const svg = d3.select("body").append("svg")
  .attr("width", width + padding * 2 + 60)
  .attr("height", height + padding * 2 + 50);

const g = svg.append("g")
  .attr("transform", `translate(${padding + 50},${padding + 10})`);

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

  g.append("text")
    .attr("x", width / 2).attr("y", height + 35)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text("Rotten Tomatoes Rating");

  g.append("g")
    .call(d3.axisLeft(y));

  g.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2).attr("y", -35)
    .attr("text-anchor", "middle").attr("font-size", "11px")
    .text("IMDB Rating");

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d["Rotten Tomatoes Rating"]))
    .attr("cy", d => y(d["IMDB Rating"]))
    .attr("r", Math.sqrt(25 / Math.PI))
    .attr("fill", "black")
    .attr("fill-opacity", 0.5);

  const xVals = data.map(d => d["Rotten Tomatoes Rating"]);
  const yVals = data.map(d => d["IMDB Rating"]);
  const n = xVals.length;
  const sumX = d3.sum(xVals);
  const sumY = d3.sum(yVals);
  const sumX2 = d3.sum(xVals.map(xi => xi * xi));
  const sumX3 = d3.sum(xVals.map(xi => xi ** 3));
  const sumX4 = d3.sum(xVals.map(xi => xi ** 4));
  const sumXY = d3.sum(xVals.map((xi, i) => xi * yVals[i]));
  const sumX2Y = d3.sum(xVals.map((xi, i) => xi * xi * yVals[i]));

  const M = [
    [n, sumX, sumX2],
    [sumX, sumX2, sumX3],
    [sumX2, sumX3, sumX4]
  ];
  const B = [sumY, sumXY, sumX2Y];

  function solve3x3(M, B) {
    const a = M.map((row, i) => [...row, B[i]]);
    for (let col = 0; col < 3; col++) {
      let maxRow = col;
      for (let row = col + 1; row < 3; row++) {
        if (Math.abs(a[row][col]) > Math.abs(a[maxRow][col])) maxRow = row;
      }
      [a[col], a[maxRow]] = [a[maxRow], a[col]];
      for (let row = col + 1; row < 3; row++) {
        const f = a[row][col] / a[col][col];
        for (let j = col; j < 4; j++) a[row][j] -= f * a[col][j];
      }
    }
    const x = [0, 0, 0];
    for (let i = 2; i >= 0; i--) {
      x[i] = a[i][3];
      for (let j = i + 1; j < 3; j++) x[i] -= a[i][j] * x[j];
      x[i] /= a[i][i];
    }
    return x;
  }

  const [a0, a1, a2] = solve3x3(M, B);

  const xDomain = x.domain();
  const steps = 100;
  const trendData = [];
  for (let i = 0; i <= steps; i++) {
    const xv = xDomain[0] + (xDomain[1] - xDomain[0]) * i / steps;
    trendData.push({ u: xv, v: a0 + a1 * xv + a2 * xv * xv });
  }

  const line = d3.line()
    .x(d => x(d.u))
    .y(d => y(d.v));

  g.append("path")
    .datum(trendData)
    .attr("fill", "none")
    .attr("stroke", "firebrick")
    .attr("stroke-width", 2)
    .attr("d", line);

  const sample = data.filter((_, i) => i % 20 === 0);
  g.selectAll(".label")
    .data(sample)
    .join("text")
    .attr("x", d => x(d["Rotten Tomatoes Rating"]) + 3)
    .attr("y", d => y(d["IMDB Rating"]) - 3)
    .attr("font-size", "8px")
    .text(d => d.Title || "");
})();
