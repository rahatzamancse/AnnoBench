// Hertzsprung–Russell diagram (static)
// Assumes d3 is loaded globally and catalog.csv is available next to this script.

(async function main() {
  // ---- helpers (from Observable) ----
  function bv2rgb(bv) {
    bv = Math.max(-0.4, Math.min(2, bv));
    let t;
    const rgb = [
      bv < 0
        ? ((t = (bv + 0.4) / 0.4), 0.61 + 0.11 * t + 0.1 * t * t)
        : bv < 0.4
          ? ((t = bv / 0.4), 0.83 + 0.17 * t)
          : 1,
      bv < 0
        ? ((t = (bv + 0.4) / 0.4), 0.70 + 0.07 * t + 0.1 * t * t)
        : bv < 0.4
          ? ((t = bv / 0.4), 0.87 + 0.11 * t)
          : bv < 1.6
            ? ((t = (bv - 0.4) / 1.2), 0.98 - 0.16 * t)
            : ((t = (bv - 1.6) / 0.4), 0.82 - 0.5 * t * t),
      bv < 0.4
        ? 1
        : bv < 1.5
          ? ((t = (bv - 0.4) / 1.1), 1 - 0.47 * t + 0.1 * t * t)
          : bv < 1.94
            ? ((t = (bv - 1.5) / 0.44), 0.63 - 0.6 * t * t)
            : 0
    ];
    return (
      "#" +
      rgb
        .map((v) => Math.round(v * 255).toString(16).padStart(2, "0"))
        .join("")
    );
  }

  // Temperature K -> B-V color index (used for top axis tick positions)
  function colorFromTemperature(temperature) {
    const u = 8464 / temperature;
    return (u - 2.1344 + Math.hypot(0.9936, u)) / 1.6928;
  }

  // ---- data ----
  const data = await d3.csv("catalog.csv", d3.autoType);

  // ---- chart dimensions ----
  const width = 928;
  const height = Math.round(width * 1.2);
  const marginTop = 40;
  const marginRight = 40;
  const marginBottom = 40;
  const marginLeft = 40;

  // ---- scales ----
  const x = d3.scaleLinear([-0.39, 2.19], [marginLeft, width - marginRight]); // B-V color index
  const y = d3.scaleLinear([-7, 19], [marginTop, height - marginBottom]); // absolute magnitude (brighter up)
  const z = bv2rgb;

  // Left axis: luminosity scale derived from magnitude (L/Lsun = 10^(4.83 - M))
  const yLumDomain = y.domain().map((m) => Math.pow(10, 4.83 - m)); // [bright, dim]
  const yLum = d3.scaleLog(yLumDomain, y.range());

  // ---- svg ----
  const svg = d3
    .select("body")
    .append("svg")
    .attr("width", width + 28)
    .attr("height", height)
    .attr("viewBox", [-14, 0, width + 28, height])
    .attr("fill", "currentColor")
    .attr("font-family", "sans-serif")
    .attr("font-size", 10)
    .style("max-width", "calc(100% + 28px)")
    .style("height", "auto")
    .style("margin", "0 -14px")
    .style("background", "#000")
    .style("color", "#fff")
    .style("display", "block");

  // ---- stars (sub-pixel rects) ----
  svg
    .append("g")
    .selectAll("rect")
    .data(data)
    .join("rect")
    .attr("x", (d) => x(d.color))
    .attr("y", (d) => y(d.absolute_magnitude))
    .attr("fill", (d) => z(d.color))
    .attr("width", 0.75)
    .attr("height", 0.75);

  // ---- axes ----
  svg
    .append("g")
    .attr("transform", `translate(${marginLeft},0)`)
    .call(d3.axisLeft(yLum));

  svg
    .append("g")
    .attr("transform", `translate(${width - marginRight},0)`)
    .call(d3.axisRight(y).ticks(null, "+"));

  svg
    .append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x).ticks(null, "+f"));

  const temperatures = d3.range(3000, 10001, 1000).concat(20000);
  svg
    .append("g")
    .attr("transform", `translate(0,${marginTop})`)
    .call(
      d3
        .axisTop(x)
        .tickValues(temperatures.map(colorFromTemperature))
        .tickFormat((_, i) => temperatures[i].toLocaleString("en"))
    );

  // Remove axis domain lines to match Observable styling
  svg.selectAll(".domain").remove();

  // ---- axis labels (as in Observable) ----
  svg
    .append("text")
    .attr("dy", 12)
    .attr("text-anchor", "middle")
    .attr(
      "transform",
      `translate(${marginLeft},${(marginTop + height - marginBottom) / 2}) rotate(-90)`
    )
    .call((text) =>
      text
        .append("tspan")
        .attr("fill-opacity", 0.8)
        .text("← darker\u00a0")
    )
    .call((text) =>
      text.append("tspan").attr("font-weight", "bold").text("\u00a0Luminosity L☉\u00a0")
    )
    .call((text) =>
      text
        .append("tspan")
        .attr("fill-opacity", 0.8)
        .text("\u00a0brighter →")
    );

  svg
    .append("text")
    .attr("dy", -6)
    .attr("text-anchor", "middle")
    .attr(
      "transform",
      `translate(${width - marginRight},${(marginTop + height - marginBottom) / 2}) rotate(-90)`
    )
    .call((text) =>
      text
        .append("tspan")
        .attr("fill-opacity", 0.8)
        .text("← darker\u00a0")
    )
    .call((text) =>
      text.append("tspan").attr("font-weight", "bold").text("\u00a0Absolute magnitude M\u00a0")
    )
    .call((text) =>
      text
        .append("tspan")
        .attr("fill-opacity", 0.8)
        .text("\u00a0brighter →")
    );

  svg
    .append("text")
    .attr("x", (marginLeft + width - marginRight) / 2)
    .attr("y", marginTop)
    .attr("dy", 12)
    .attr("text-anchor", "middle")
    .call((text) =>
      text.append("tspan").attr("fill-opacity", 0.8).text("← hotter\u00a0")
    )
    .call((text) =>
      text.append("tspan").attr("font-weight", "bold").text("\u00a0Temperature K\u00a0")
    )
    .call((text) =>
      text.append("tspan").attr("fill-opacity", 0.8).text("\u00a0colder →")
    );

  svg
    .append("text")
    .attr("x", (marginLeft + width - marginRight) / 2)
    .attr("y", height - marginBottom)
    .attr("dy", -6)
    .attr("text-anchor", "middle")
    .call((text) =>
      text.append("tspan").attr("fill-opacity", 0.8).text("← blue\u00a0")
    )
    .call((text) =>
      text.append("tspan").attr("font-weight", "bold").text("\u00a0Color B-V\u00a0")
    )
    .call((text) =>
      text.append("tspan").attr("fill-opacity", 0.8).text("\u00a0red →")
    );
})();
