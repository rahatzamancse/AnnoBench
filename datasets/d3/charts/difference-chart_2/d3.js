// Difference chart (static) — D3.js
// Fix: color the *difference between the two series* (NY vs SF) and draw the black line for SF,
// so it matches the Observable example (blue when NY > SF, orange when NY < SF).

(() => {
  const DATA_URL = "weather.tsv";

  // Chart dimensions & margins.
  const width = 928;
  const height = 600;
  const marginTop = 20;
  const marginRight = 20;
  const marginBottom = 30;
  const marginLeft = 30;

  // Colors to match the Observable text.
  const BLUE = "#91bfdb";   // NY warmer than SF
  const ORANGE = "#fc8d59"; // NY colder than SF

  const svg = d3
    .select("body")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("style", "max-width: 100%; height: auto; font: 10px sans-serif;");

  // Unique IDs so multiple charts don't collide.
  const uid = `diff-${Math.random().toString(16).slice(2)}`;
  const clipAboveId = `${uid}-above-sf`;
  const clipBelowId = `${uid}-below-sf`;

  const parseDate = d3.timeParse("%Y%m%d");

  d3.tsv(DATA_URL, (d) => ({
    date: parseDate(d.date),
    sf: +d["San Francisco"], // baseline (black line)
    ny: +d["New York"],      // comparison (colored difference)
  }))
    .then((data) => {
      const clean = data
        .filter(
          (d) =>
            d.date instanceof Date &&
            !Number.isNaN(d.date.valueOf()) &&
            Number.isFinite(d.sf) &&
            Number.isFinite(d.ny)
        )
        .sort((a, b) => a.date - b.date);

      if (!clean.length) {
        svg.append("text").attr("x", 10).attr("y", 20).text("No valid data found in weather.tsv.");
        return;
      }

      // Scales.
      const x = d3
        .scaleTime()
        .domain(d3.extent(clean, (d) => d.date))
        .range([marginLeft, width - marginRight]);

      const y = d3
        .scaleLinear()
        .domain([
          d3.min(clean, (d) => Math.min(d.sf, d.ny)),
          d3.max(clean, (d) => Math.max(d.sf, d.ny)),
        ])
        .nice()
        .range([height - marginBottom, marginTop]);

      // Axes.
      svg
        .append("g")
        .attr("transform", `translate(0,${height - marginBottom})`)
        .call(d3.axisBottom(x).ticks(width / 80).tickSizeOuter(0))
        .call((g) => g.select(".domain").remove());

      const yAxis = svg
        .append("g")
        .attr("transform", `translate(${marginLeft},0)`)
        .call(d3.axisLeft(y))
        .call((g) => g.select(".domain").remove());

      yAxis
        .selectAll(".tick line")
        .clone()
        .attr("x2", width - marginLeft - marginRight)
        .attr("stroke-opacity", 0.1);

      yAxis
        .select(".tick:last-of-type text")
        .clone()
        .attr("x", -marginLeft)
        .attr("y", -30)
        .attr("fill", "currentColor")
        .attr("text-anchor", "start")
        .text("↑ Temperature (°F)");

      // Generators (step like the Observable example).
      const sfClipAreaAbove = d3
        .area()
        .curve(d3.curveStep)
        .x((d) => x(d.date))
        .y0(0)
        .y1((d) => y(d.sf));

      const sfClipAreaBelow = d3
        .area()
        .curve(d3.curveStep)
        .x((d) => x(d.date))
        .y0(height)
        .y1((d) => y(d.sf));

      // Area between NY and SF (the “difference”).
      const diffArea = d3
        .area()
        .curve(d3.curveStep)
        .x((d) => x(d.date))
        .y0((d) => y(d.sf))
        .y1((d) => y(d.ny));

      const sfLine = d3
        .line()
        .curve(d3.curveStep)
        .x((d) => x(d.date))
        .y((d) => y(d.sf));

      // Clip paths based on the SF baseline:
      // - "above" keeps only pixels above the SF line (so NY>SF shows up)
      // - "below" keeps only pixels below the SF line (so NY<SF shows up)
      const defs = svg.append("defs");

      defs
        .append("clipPath")
        .attr("id", clipAboveId)
        .append("path")
        .attr("d", sfClipAreaAbove(clean));

      defs
        .append("clipPath")
        .attr("id", clipBelowId)
        .append("path")
        .attr("d", sfClipAreaBelow(clean));

      // Draw the difference twice, clipped above/below the SF baseline.
      svg
        .append("path")
        .attr("clip-path", `url(#${clipAboveId})`)
        .attr("fill", BLUE)
        .attr("d", diffArea(clean));

      svg
        .append("path")
        .attr("clip-path", `url(#${clipBelowId})`)
        .attr("fill", ORANGE)
        .attr("d", diffArea(clean));

      // SF baseline (black).
      svg
        .append("path")
        .attr("fill", "none")
        .attr("stroke", "black")
        .attr("stroke-width", 1.5)
        .attr("stroke-linejoin", "round")
        .attr("stroke-linecap", "round")
        .attr("d", sfLine(clean));
    })
    .catch((err) => {
      console.error(err);
      svg.append("text").attr("x", 10).attr("y", 20).text("Failed to load weather.tsv (see console).");
    });
})();
