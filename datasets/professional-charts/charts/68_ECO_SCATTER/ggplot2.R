# Pure base-R version (NO ggplot2 needed)
# Recreates: white background, right y-axis w/ gridlines, red points w/ white stroke,
# short top rule at y=35 from x=0..62, titles above that rule, bottom labels + footnote.
#
# Run: Rscript chart.R
# Optional: set SAVE_PNG <- TRUE to write chart.png

SAVE_PNG <- FALSE
OUTFILE  <- "chart.png"

# -----------------------------
# Data (points only)
# -----------------------------
df <- data.frame(
  x = c(
    48.1132, 6.9507, 54.0415, 11.4188, 31.1776,
    43.0133, 52.9273, 20.8512, 28.1474, 42.8249, 66.6011, 78.9039,
    52.2290, 36.0002, 60.5866, 39.8462, 46.1335, 91.7094,
    43.4868, 45.5161, 46.9477, 47.0208, 49.5795, 70.8729, 73.7340, 50.3303
  ),
  y = c(
    33.8476, 33.2554, 32.4015, 29.3380, 29.1517,
    26.2580, 25.7063, 24.8645, 23.1309, 23.4144, 24.2244, 23.3578,
    22.6967, 22.7867, 20.6430, 20.5248, 20.4704, 19.5307,
    24.4311, 23.2319, 23.0575, 22.7950, 21.6510, 24.1522, 22.7433, 22.9868
  )
)

# -----------------------------
# Drawing function
# -----------------------------
draw_chart <- function() {
  # Canvas/layout approximations of Vega padding:
  # left=12pt, right=46pt, top=18pt, bottom=80pt -> map to "lines" as best-effort
  # Increase bottom to fit labels + footnote.
  op <- par(
    bg = "white",
    family = "sans",
    mar = c(5.8, 1.2, 2.2, 4.8),  # bottom, left, top, right
    xaxs = "i",
    yaxs = "i"
  )
  on.exit(par(op), add = TRUE)

  xlim <- c(0, 100)
  ylim <- c(15, 35)

  # Create empty plot area (no axes/box)
  plot(
    NA, NA,
    xlim = xlim, ylim = ylim,
    axes = FALSE,
    xlab = "", ylab = "",
    type = "n"
  )

  # Horizontal gridlines (light gray)
  grid_y <- c(15, 20, 25, 30, 35)
  abline(h = grid_y, col = "#d7d7d7", lwd = 2)

  # Top short rule at y=35 from x=0 to x=62
  segments(x0 = 0, y0 = 35, x1 = 62, y1 = 35, col = "black", lwd = 3)

  # Points: filled red with white outline
  # Size: base R uses character expansion; pick a visually close value.
  points(
    df$x, df$y,
    pch = 21,
    bg = "#f24a45",
    col = "white",
    lwd = 3,
    cex = 2.4
  )

  # Right y-axis labels (no ticks)
  axis(
    side = 4,
    at = grid_y,
    labels = grid_y,
    las = 1,
    tck = 0,
    cex.axis = 2.0,
    col.axis = "black",
    col.ticks = NA
  )

  # Titles anchored above y=35 (nudged upward in data units)
  # "more above" -> bump offset slightly (tweak y_title_offset if needed)
  y_title_offset <- 0.9
  text(
    x = 0, y = 35 + y_title_offset,
    labels = "United States, 1986–88",
    adj = c(0, 0),  # left, bottom
    cex = 2.2,
    font = 2,
    col = "black",
    xpd = NA
  )
  text(
    x = 100, y = 35 + y_title_offset,
    labels = "Deaths of despair* per 100,000 people",
    adj = c(1, 0),  # right, bottom
    cex = 1.7,
    font = 1,
    col = "black",
    xpd = NA
  )

  # Bottom directional labels + axis descriptor (placed below plot; allow drawing outside)
  par(xpd = NA)

  y_bottom <- 15 - 1.25
  text(x = 0,   y = y_bottom, labels = "\u2190 Lower", adj = c(0, 1), cex = 1.8, col = "black")
  text(x = 50,  y = y_bottom, labels = "Religious-service attendance", adj = c(0.5, 1), cex = 1.9, col = "black")
  text(x = 100, y = y_bottom, labels = "Higher \u2192", adj = c(1, 1), cex = 1.8, col = "black")

  # Footnote (lower-right)
  text(
    x = 100,
    y = 15 - 2.35,
    labels = "*Suicide, drug overdoses or alcohol-related",
    adj = c(1, 1),
    cex = 1.5,
    col = "#7a7a7a"
  )
}

# -----------------------------
# Run (display or save)
# -----------------------------
if (SAVE_PNG) {
  png(OUTFILE, width = 1456, height = 1026, res = 120)
  draw_chart()
  dev.off()
  message("Saved: ", OUTFILE)
} else {
  draw_chart()
}

