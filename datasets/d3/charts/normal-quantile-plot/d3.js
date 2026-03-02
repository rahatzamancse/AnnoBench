// Normal quantile plot (static)
// Assumptions:
// - D3 v6+ is loaded globally as `d3` (e.g., via <script src="https://d3js.org/d3.v7.min.js"></script>)
// - The data file "JAHANMI2.DAT" is served in the same directory as your HTML (or update DATA_URL below)

(() => {
  const DATA_URL = "JAHANMI2.DAT";

  // --- math helpers (no external libs) ---

  // Approximation of inverse error function (erfinv), from Winitzki-style approximation.
  function erfinv(x) {
    // Domain: x in (-1, 1)
    const a = (8 * (Math.PI - 3)) / (3 * Math.PI * (4 - Math.PI));
    const b = Math.log(1 - x * x);
    const c = b / 2 + 2 / (Math.PI * a);
    const inside = Math.sqrt(c * c - b / a) - c;
    return Math.sign(x) * Math.sqrt(Math.max(0, inside));
  }

  // Standard normal quantile function
  function qnorm(p) {
    // p in (0, 1)
    const x = 2 * p - 1;
    return Math.SQRT2 * erfinv(x);
  }

  function computeA(n) {
    return n <= 10 ? 5 / 8 : 0.5;
  }

  function zFunc(n) {
    const a = computeA(n);
    return (i) => qnorm((i + a) / (n + 1 - 2 * a));
  }

  // Simple linear regression y = m x + b
  function linearRegression(points) {
    // points: Array<[x,y]>
    const n = points.length;
    let sumX = 0,
      sumY = 0,
      sumXX = 0,
      sumXY = 0;

    for (const [x, y] of points) {
      sumX += x;
      sumY += y;
      sumXX += x * x;
      sumXY += x * y;
    }

    const denom = n * sumXX - sumX * sumX;
    // If denom == 0, fall back to horizontal line at mean
    if (!isFinite(denom) || denom === 0) {
      const ybar = sumY / n;
      return { m: 0, b: ybar };
    }

    const m = (n * sumXY - sumX * sumY) / denom;
    const b = (sumY - m * sumX) / n;
    return { m, b };
  }

  function regressionLineY(reg, x) {
    return reg.m * x + reg.b;
  }

  // --- data loading / parsing ---

  async function loadStrengthColumn(url) {
    const text = await fetch(url).then((r) => {
      if (!r.ok) throw new Error(`Failed to fetch ${url}: ${r.status} ${r.statusText}`);
      return r.text();
    });

    // Observable version:
    // text.split("\r\n").slice(50, -1).map(l => +l.trim().split(/\s+/g)[4])
    // We'll support both CRLF and LF robustly.
    const lines = text.split(/\r?\n/);
    const body = lines.slice(50).filter((l) => l.trim().length > 0);

    const values = [];
    for (const line of body) {
      const parts = line.trim().split(/\s+/g);
      if (parts.length >= 5) {
        const v = Number(parts[4]);
        if (Number.isFinite(v)) values.push(v);
      }
    }

    return values;
  }

  // --- render ---

  function render(data) {
    const qy = Float64Array.from(data).sort((a, b) => a - b);
    const n = qy.length;
    const z = zFunc(n);

    const width = 640;
    const height = 640;
    const marginTop = 20;
    const marginRight = 40;
    const marginBottom = 30;
    const marginLeft = 40;

    // regression over (z(i), qy[i])
    const pts = Array.from({ length: n }, (_, i) => [z(i), qy[i]]);
    const reg = linearRegression(pts);

    // x scale fixed like Observable
    const x = d3
      .scaleLinear()
      .domain([-3, 3])
      .nice()
      .range([marginLeft, width - marginRight]);

    // y domain from regression line endpoints on x.domain()
    const xdom = x.domain();
    const regY0 = regressionLineY(reg, xdom[0]);
    const regY1 = regressionLineY(reg, xdom[1]);

    const y = d3
      .scaleLinear()
      .domain([regY0, regY1])
      .nice()
      .range([height - marginBottom, marginTop]);

    const svg = d3
      .select("body")
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .style("max-width", `${width}px`)
      .style("height", "auto")
      .style("display", "block");

    // X axis
    svg
      .append("g")
      .attr("transform", `translate(0,${height - marginBottom + 6})`)
      .call(d3.axisBottom(x.copy().interpolate(d3.interpolateRound)))
      .call((g) => g.select(".domain").remove())
      .call((g) =>
        g
          .selectAll(".tick line")
          .clone()
          .attr("stroke-opacity", 0.1)
          .attr("y1", -height)
      )
      .call((g) =>
        g
          .append("text")
          .attr("x", width - marginRight)
          .attr("y", -3)
          .attr("fill", "currentColor")
          .attr("font-weight", "bold")
          .text("z")
      );

    // Y axis
    svg
      .append("g")
      .attr("transform", `translate(${marginLeft - 6},0)`)
      .call(d3.axisLeft(y.copy().interpolate(d3.interpolateRound)))
      .call((g) => g.select(".domain").remove())
      .call((g) =>
        g
          .selectAll(".tick line")
          .clone()
          .attr("stroke-opacity", 0.1)
          .attr("x1", width)
      )
      .call((g) =>
        g
          .select(".tick:last-of-type text")
          .clone()
          .attr("x", 3)
          .attr("text-anchor", "start")
          .attr("font-weight", "bold")
          .text("Strength")
      );

    // Regression line
    svg
      .append("line")
      .attr("stroke", "currentColor")
      .attr("stroke-opacity", 0.3)
      .attr("x1", x.range()[0])
      .attr("x2", x.range()[1])
      .attr("y1", y(regY0))
      .attr("y2", y(regY1));

    // Points
    svg
      .append("g")
      .attr("fill", "none")
      .attr("stroke", "steelblue")
      .attr("stroke-width", 1.5)
      .selectAll("circle")
      .data(d3.range(n))
      .join("circle")
      .attr("cx", (i) => x(z(i)))
      .attr("cy", (i) => y(qy[i]))
      .attr("r", 3);
  }

  // --- boot ---
  loadStrengthColumn(DATA_URL)
    .then((data) => {
      if (!data.length) {
        throw new Error(
          `No numeric values parsed from "${DATA_URL}". Make sure it’s accessible and matches the expected format.`
        );
      }
      render(data);
    })
    .catch((err) => {
      // Minimal visible error output
      console.error(err);
      d3.select("body")
        .append("pre")
        .style("white-space", "pre-wrap")
        .style("font", "12px/1.4 sans-serif")
        .text(String(err && err.stack ? err.stack : err));
    });
})();
