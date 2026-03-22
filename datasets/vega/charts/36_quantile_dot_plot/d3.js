(() => {
  const width = 400;
  const height = 90;
  const padding = 5;
  const margin = { top: padding, right: padding, bottom: 25, left: padding };
  const numQuantiles = 20;
  const mean = Math.log(11.4);
  const sd = 0.2;
  const dotStep = 1.25 * Math.sqrt(20 / numQuantiles);

  function normalQuantile(p) {
    const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
               1.383577518672690e2, -3.066479806614716e1, 2.506628277459239e0];
    const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
               6.680131188771972e1, -1.328068155288572e1];
    const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838e0,
               -2.549732539343734e0, 4.374664141464968e0, 2.938163982698783e0];
    const d = [7.784695709041462e-3, 3.224671290700398e-1,
               2.445134137142996e0, 3.754408661907416e0];
    const pLow = 0.02425;
    const pHigh = 1 - pLow;
    let q;
    if (p < pLow) {
      const t = Math.sqrt(-2 * Math.log(p));
      q = (((((c[0]*t+c[1])*t+c[2])*t+c[3])*t+c[4])*t+c[5]) /
          ((((d[0]*t+d[1])*t+d[2])*t+d[3])*t+1);
    } else if (p <= pHigh) {
      const t = p - 0.5;
      const r = t * t;
      q = (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*t /
          (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
    } else {
      const t = Math.sqrt(-2 * Math.log(1 - p));
      q = -(((((c[0]*t+c[1])*t+c[2])*t+c[3])*t+c[4])*t+c[5]) /
           ((((d[0]*t+d[1])*t+d[2])*t+d[3])*t+1);
    }
    return q;
  }

  function quantileLogNormal(p, mu, sigma) {
    return Math.exp(mu + sigma * normalQuantile(p));
  }

  function normalCDF(x) {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989422804014327;
    const p = d * Math.exp(-0.5 * x * x) *
      (t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.8212560 + t * 1.3302744)))));
    return x > 0 ? 1 - p : p;
  }

  function cumulativeLogNormal(x, mu, sigma) {
    if (x <= 0) return 0;
    return normalCDF((Math.log(x) - mu) / sigma);
  }

  const data = [];
  for (let i = 0; i < numQuantiles; i++) {
    const p = (i + 0.5) / numQuantiles;
    data.push({ p, value: quantileLogNormal(p, mean, sd) });
  }

  data.sort((a, b) => a.value - b.value);
  let lastBin = -Infinity;
  data.forEach(d => {
    if (d.value >= lastBin + dotStep) {
      lastBin = d.value;
    }
    d.bin = lastBin;
  });

  const binGroups = d3.group(data, d => d.bin);
  binGroups.forEach(items => {
    items.forEach((d, i) => {
      d.y0 = i;
      d.y1 = i + 1;
    });
  });

  const x = d3.scaleLinear().domain([0, 30]).range([0, width]);

  const size = x(dotStep) - x(0);
  const area = size * size;
  const radius = Math.sqrt(area / Math.PI);

  const yMax = height / size;
  const y = d3.scaleLinear().domain([0, yMax]).range([height, 0]);

  const selectVal = quantileLogNormal(0.05, mean, sd);

  const svg = d3.select("body").append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom);

  const g = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  g.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(x));

  g.selectAll("circle")
    .data(data)
    .join("circle")
    .attr("cx", d => x(d.bin))
    .attr("cy", d => y(d.y0 + 0.5))
    .attr("r", radius)
    .attr("fill", d => d.bin < selectVal ? "firebrick" : "steelblue");

  g.append("line")
    .attr("x1", x(selectVal))
    .attr("x2", x(selectVal))
    .attr("y1", 0)
    .attr("y2", height)
    .attr("stroke", "#ccc")
    .attr("stroke-width", 1);

  const pctText = (cumulativeLogNormal(selectVal, mean, sd) * 100).toFixed(1) + "%";
  g.append("text")
    .attr("x", x(selectVal) + 3)
    .attr("y", 12)
    .attr("font-size", 11)
    .attr("font-family", "sans-serif")
    .text(pctText);
})();
