// Static Word Cloud (Observable -> plain D3, no UI)
// Loads dream.txt and renders once.
//
// Assumptions:
// - Your HTML imports this JS file.
// - dream.txt is available relative to the HTML at "./dream.txt" (same folder by default).
//   If it lives elsewhere, change DREAM_TXT_URL.

(() => {
  const DREAM_TXT_URL = "./dream.txt";

  const STOPWORDS = new Set(
    "i,me,my,myself,we,us,our,ours,ourselves,you,your,yours,yourself,yourselves,he,him,his,himself,she,her,hers,herself,it,its,itself,they,them,their,theirs,themselves,what,which,who,whom,whose,this,that,these,those,am,is,are,was,were,be,been,being,have,has,had,having,do,does,did,doing,will,would,should,can,could,ought,i'm,you're,he's,she's,it's,we're,they're,i've,you've,we've,they've,i'd,you'd,he'd,she'd,we'd,they'd,i'll,you'll,he'll,she'll,we'll,they'll,isn't,aren't,wasn't,weren't,hasn't,haven't,hadn't,doesn't,don't,didn't,won't,wouldn't,shan't,shouldn't,can't,cannot,couldn't,mustn't,let's,that's,who's,what's,here's,there's,when's,where's,why's,how's,a,an,the,and,but,if,or,because,as,until,while,of,at,by,for,with,about,against,between,into,through,during,before,after,above,below,to,from,up,upon,down,in,out,on,off,over,under,again,further,then,once,here,there,when,where,why,how,all,any,both,each,few,more,most,other,some,such,no,nor,not,only,own,same,so,than,too,very,say,says,said,shall".split(
      ",",
    ),
  );

  // ---------- Script loader ----------
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  async function ensureLibs() {
    // D3 v7 UMD exposes window.d3
    if (!window.d3) {
      await loadScript("https://unpkg.com/d3@7/dist/d3.min.js");
    }
    // d3-cloud UMD exposes d3.layout.cloud (depends on d3 being present)
    if (!(window.d3 && window.d3.layout && window.d3.layout.cloud)) {
      await loadScript("https://unpkg.com/d3-cloud/build/d3.layout.cloud.js");
    }
    return window.d3;
  }

  // ---------- Word prep (matches Observable) ----------
  function tokenizeWords(source) {
    return source
      .split(/[\s.]+/g)
      .map((w) => w.replace(/^[“‘"\-—()\[\]{}]+/g, ""))
      .map((w) => w.replace(/[;:.!?()\[\]{},"'’”\-—]+$/g, ""))
      .map((w) => w.replace(/['’]s$/g, ""))
      .map((w) => w.substring(0, 30))
      .map((w) => w.toLowerCase())
      .filter((w) => w && !STOPWORDS.has(w));
  }

  async function main() {
    const d3 = await ensureLibs();

    // Load text
    const resp = await fetch(DREAM_TXT_URL, { cache: "no-store" });
    if (!resp.ok) {
      throw new Error(
        `Failed to fetch ${DREAM_TXT_URL} (HTTP ${resp.status}). ` +
          `Make sure dream.txt is served and the URL is correct.`,
      );
    }
    const source = (await resp.text()).trim();

    // Prepare data
    const words = tokenizeWords(source);
    const maxWords = 250;

    const data = d3
      .rollups(
        words,
        (v) => v.length,
        (w) => w,
      )
      .sort((a, b) => d3.descending(a[1], b[1]))
      .slice(0, maxWords)
      .map(([key, size]) => ({ text: key, size }));

    // Layout parameters (matching Observable defaults)
    const width = 640;
    const height = 500;
    const fontFamily = "sans-serif";
    const fontScale = 15;
    const padding = 0;
    const rotate = 0; // constant in the Observable example
    const fill = "currentColor";

    // SVG
    const svg = d3
      .select("body")
      .append("svg")
      .attr("viewBox", [0, 0, width, height].join(" "))
      .attr("width", width)
      .attr("height", height)
      .attr("font-family", fontFamily)
      .attr("text-anchor", "middle")
      .style("max-width", "100%")
      .style("height", "auto");

    // Center group like typical word clouds (Observable's d3.create + g transform differs,
    // but end result is the same: words are placed around the center.)
    const g = svg.append("g").attr("transform", `translate(${width / 2},${height / 2})`);

    // Run cloud
    const cloud = d3.layout
      .cloud()
      .size([width, height])
      .words(data)
      .padding(padding)
      .rotate(typeof rotate === "function" ? rotate : () => rotate)
      .font(fontFamily)
      .fontSize((d) => Math.sqrt(d.size) * fontScale)
      .on("end", (placed) => {
        g.selectAll("text")
          .data(placed, (d) => d.text)
          .join("text")
          .attr("font-size", (d) => d.size)
          .attr("fill", fill)
          .attr("transform", (d) => `translate(${d.x},${d.y}) rotate(${d.rotate})`)
          .text((d) => d.text);
      });

    cloud.start();
  }

  main().catch((err) => {
    const pre = document.createElement("pre");
    pre.textContent = String(err && err.stack ? err.stack : err);
    pre.style.whiteSpace = "pre-wrap";
    pre.style.fontFamily = "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
    pre.style.padding = "16px";
    document.body.appendChild(pre);
  });
})();
