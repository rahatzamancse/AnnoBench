# ggplot2 recreation of the forest plot (no callout annotations)
# Uses only ggplot2 + grid (both commonly available). No patchwork required.

library(ggplot2)
library(grid)

# -----------------------------
# Data (from the provided spec)
# -----------------------------
rows <- data.frame(
  id = c(
    0,1, 2,3, 4, 5, 6,7, 8,9, 10, 11,12, 13,14, 15, 16,17
  ),
  study = c(
    "Cowling 2008","Cowling 2008",
    "MacIntyre 2009","MacIntyre 2009",
    "Canini 2010",
    "Aiello 2010",
    "Suess 2012","Suess 2012",
    "Aiello 2012","Aiello 2012",
    "Barasheed 2014",
    "MacIntyre 2016","MacIntyre 2016",
    "Alfelali 2020","Alfelali 2020",
    "Bundgaard 2021",
    "Abaluck 2022","Abaluck 2022"
  ),
  studyRow = c(
    TRUE,FALSE, TRUE,FALSE, TRUE, TRUE, TRUE,FALSE, TRUE,FALSE, TRUE, TRUE,FALSE, TRUE,FALSE, TRUE, TRUE,FALSE
  ),
  sampleType = c(
    "dot","dot","dot","dot","dot","dot","dot","dot","dot","dot","dot","dot","dot","open","open","open","bubble","bubble"
  ),
  sampleText = c(
    "266","","","","","","","","","","","","","7,600","","","336k",""
  ),
  illness = c(
    "L","S","L","S","S","S*","L","S","L","S","S","L*","S","L","S","L","L*","S"
  ),
  rr = c(
    1.15,0.90, 2.40,1.15, 1.00,0.86, 0.42,0.58, 0.92,1.12, 0.62, 1.02,0.35, 1.35,1.12, 0.85, 0.95,0.93
  ),
  lo = c(
    0.70,0.60, 0.95,0.78, 0.70,0.72, 0.18,0.25, 0.68,0.88, 0.38, 0.09,0.07, 0.92,0.90, 0.70, 0.90,0.89
  ),
  hi = c(
    2.10,1.60, 6.60,1.75, 1.45,1.03, 1.10,1.55, 1.28,1.42, 1.02, 14.0,5.50, 2.05,1.40, 1.03, 1.00,0.99
  ),
  kind = c(
    "gray","gray","gray","orange","gray","orange","gray","gray","orange","orange","gray","gray","gray","orange","orange","orange","red","red"
  ),
  stringsAsFactors = FALSE
)

minor_ticks <- data.frame(v = c(0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9, 2,3,4,5,6,7,8,9))
major_ticks <- data.frame(v = c(0.1, 1, 10), lab = c("0.1x","1x","10x"))

# -----------------------------
# Layout mapping (pixel-ish)
# -----------------------------
W <- 1200
H <- 640

colStudyX <- 20
colSampleX <- 170
plotX <- 500
plotW <- 590
rightX <- 1145

# Convert log-x to pixel x, then to ggplot "x" data space
x_log_dom <- c(0.08, 15)
x_log_rng <- c(plotX, plotX + plotW)

log_map <- function(v) {
  # pixel position in [plotX, plotX+plotW]
  (log(v) - log(x_log_dom[1])) / (log(x_log_dom[2]) - log(x_log_dom[1])) * (x_log_rng[2] - x_log_rng[1]) + x_log_rng[1]
}

# We'll use a single "x_pos" coordinate in [0, W]
rows$x_rr <- log_map(rows$rr)
rows$x_lo <- log_map(rows$lo)
rows$x_hi <- log_map(rows$hi)

minor_ticks$x <- log_map(minor_ticks$v)
major_ticks$x <- log_map(major_ticks$v)

# Y positions from a band-like layout within [90,600]
y_range <- c(90, 600)
n <- nrow(rows)

# Mimic vega band paddingInner=0.25, paddingOuter=0.1
paddingInner <- 0.25
paddingOuter <- 0.1

step <- (y_range[2] - y_range[1]) / (n - paddingInner * (n - 1) + 2 * paddingOuter)
band <- step * (1 - paddingInner)
gap  <- step * paddingInner

rows$y <- y_range[1] + paddingOuter * step + rows$id * (band + gap) + band / 2

# -----------------------------
# Styling (colors)
# -----------------------------
ciFill <- c(gray = "#d9d8cf", orange = "#f7c8ba", red = "#f7c8ba")
ptFill <- c(gray = "#8b8a82", orange = "#f26f4b", red = "#e41a1c")

# -----------------------------
# Build plot
# -----------------------------
p <- ggplot() +
  # Background
  annotate("rect", xmin = 0, xmax = W, ymin = 0, ymax = H, fill = "white", color = NA) +

  # Header text
  annotate("text", x = colStudyX,  y = 55, label = "Study",
           family = "sans", fontface = "bold", size = 5.2, hjust = 0, color = "#333") +
  annotate("text", x = colSampleX, y = 55, label = "Sample size",
           family = "sans", fontface = "bold", size = 5.2, hjust = 0, color = "#333") +

  # Confidence legend swatches
  annotate("rect", xmin = 20, xmax = 36, ymin = 8, ymax = 24, fill = "#d9d8cf", color = NA) +
  annotate("rect", xmin = 40, xmax = 56, ymin = 8, ymax = 24, fill = "#f7c8ba", color = NA) +
  annotate("rect", xmin = 60, xmax = 76, ymin = 8, ymax = 24, fill = "#f7a890", color = NA) +
  annotate("rect", xmin = 80, xmax = 96, ymin = 8, ymax = 24, fill = "#f26f4b", color = NA) +
  annotate("rect", xmin = 100, xmax = 116, ymin = 8, ymax = 24, fill = "#e41a1c", color = NA) +
  annotate("text", x = 125, y = 21, label = "Higher confidence in estimate",
           family = "sans", size = 4.4, hjust = 0, color = "#333") +

  annotate("text", x = plotX + plotW/2 - 140, y = 55, label = "Mask guidance reduces risk \u2190",
           family = "sans", fontface = "bold", size = 4.4, hjust = 0, color = "#333") +
  annotate("text", x = plotX + plotW/2 + 55, y = 55, label = "\u2192 Mask guidance increases risk",
           family = "sans", fontface = "bold", size = 4.4, hjust = 0, color = "#333") +

  annotate("text", x = rightX - 5, y = 18, label = "Illness:",
           family = "sans", fontface = "bold", size = 4.4, hjust = 0, color = "#333") +
  annotate("text", x = rightX - 5, y = 38, label = "L  Confirmed in lab",
           family = "sans", size = 4.4, hjust = 0, color = "#333") +
  annotate("text", x = rightX - 5, y = 58, label = "S  Self-reported",
           family = "sans", size = 4.4, hjust = 0, color = "#333") +

  # Header underline
  annotate("segment", x = 10, xend = W - 10, y = 82, yend = 82, color = "#cfcfcf", linewidth = 0.6) +

  # Row rules
  geom_segment(
    data = rows,
    aes(x = 10, xend = W - 10, y = y, yend = y),
    color = "#d8d8d8", linewidth = 0.5
  ) +

  # Vertical reference line at 1x
  annotate("segment", x = log_map(1), xend = log_map(1), y = 90, yend = 600, color = "#111", linewidth = 1.1) +

  # CI rectangles
  geom_rect(
    data = rows,
    aes(xmin = x_lo, xmax = x_hi, ymin = y - 10, ymax = y + 10, fill = kind),
    color = NA
  ) +
  scale_fill_manual(values = ciFill, guide = "none") +

  # Point estimates (circles for gray, squares for orange/red)
  geom_point(
    data = rows[rows$kind == "gray", ],
    aes(x = x_rr, y = y),
    shape = 16, size = 3.1, color = ptFill["gray"]
  ) +
  geom_point(
    data = rows[rows$kind != "gray", ],
    aes(x = x_rr, y = y),
    shape = 15, size = 3.1, color = ptFill[rows[rows$kind != "gray", "kind"]]
  ) +

  # Study text (only studyRow)
  geom_text(
    data = rows[rows$studyRow, ],
    aes(x = colStudyX, y = y, label = study),
    hjust = 0, family = "sans", size = 5.0, color = "#333"
  ) +

  # Sample-size bullet for each row
  geom_text(
    data = rows,
    aes(x = colSampleX, y = y, label = "\u2022"),
    family = "sans", size = 6.0, color = "#333"
  ) +

  # Sample-size open circles (open + bubble) for studyRow
  # NOTE: This matches the provided Vega spec; remove the bubble filter to avoid the 336k circle.
  geom_point(
    data = rows[rows$studyRow & rows$sampleType %in% c("open","bubble"), ],
    aes(x = colSampleX - 12, y = y),
    shape = 1, stroke = 0.9, size = ifelse(rows[rows$studyRow & rows$sampleType %in% c("open","bubble"), "sampleType"] == "bubble", 10.5, 3.6),
    color = "#333"
  ) +

  # Sample-size text (only studyRow with sampleText)
  geom_text(
    data = rows[rows$studyRow & nzchar(rows$sampleText), ],
    aes(x = colSampleX + 10, y = y, label = sampleText),
    hjust = 0, family = "sans", size = 4.2, color = "#333"
  ) +

  # Illness labels (right side)
  geom_text(
    data = rows,
    aes(x = rightX, y = y, label = illness),
    hjust = 0, family = "sans", size = 4.2, color = "#555"
  ) +

  # CI label
  annotate("text", x = plotX + plotW * 0.72, y = 116, label = "95% confidence interval",
           family = "sans", size = 4.2, hjust = 0, color = "#666") +

  # Bottom axis baseline
  annotate("segment", x = plotX, xend = plotX + plotW, y = 610, yend = 610, color = "#cfcfcf", linewidth = 0.6) +

  # Minor ticks
  geom_segment(
    data = minor_ticks,
    aes(x = x, xend = x, y = 610, yend = 604),
    color = "#555", linewidth = 0.5
  ) +

  # Major ticks
  geom_segment(
    data = major_ticks,
    aes(x = x, xend = x, y = 610, yend = 598),
    color = "#555", linewidth = 0.5
  ) +

  # Major tick labels
  geom_text(
    data = major_ticks,
    aes(x = x, y = 632, label = lab),
    family = "sans", size = 4.2, color = "#555"
  ) +

  # Axis title (two lines)
  annotate("text", x = plotX + plotW/2, y = 668,
           label = "Risk ratio of mask-wearing group\ncompared with control, log scale",
           family = "sans", fontface = "bold", size = 4.3, color = "#333") +

  # Footnote + covid label
  annotate("text", x = 20, y = 700, label = "*Not included in meta-analysis by Cochrane",
           family = "sans", size = 3.6, hjust = 0, color = "#777") +
  annotate("text", x = 215, y = 525, label = "\u2193 Covid-19 studies",
           family = "sans", fontface = "bold", size = 5.0, hjust = 0, color = "#333") +

  # Coordinate system (pixel-like) and clean theme
  coord_cartesian(xlim = c(0, W), ylim = c(H, 0), expand = FALSE) +
  theme_void()

print(p)

