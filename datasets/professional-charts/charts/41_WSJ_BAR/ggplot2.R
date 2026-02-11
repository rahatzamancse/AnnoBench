# Replicate the chart with ggplot2 (using absolute positioning via geom_rect/geom_text)

library(ggplot2)

# Canvas and key y positions (match the Vega spec)
W <- 654
H <- 245
baselineY <- 132
topY <- 72

# Data (same as the Vega-Lite/D3 data)
df <- data.frame(
  x  = c(238, 294, 350, 468, 524, 580),
  x2 = c(288, 344, 400, 518, 574, 630),
  v  = c(3.4, 3.3, 5.3, 1.8, 1.0, 4.2),
  c  = c("#f3c37a", "#f0a22a", "#cf8e2a", "#cfe8c2", "#63b344", "#5a983d"),
  lab = c("3.4%", "3.3", "5.3", "1.8", "1.0", "4.2")
)
df$xmid <- (df$x + df$x2) / 2

# Map value scale [0,5.5] -> y pixels [baselineY, topY]
ys <- function(v) baselineY + (topY - baselineY) * (v / 5.5)

df$y_top <- ys(df$v)

# Fixed annotation pieces (rules and texts) in pixel coordinates
rule_df <- data.frame(
  x = c(210, 410),
  xend = c(612, 410),
  y = c(baselineY, topY),
  yend = c(baselineY, baselineY),
  col = c("#4a4a4a", "#cfcfcf"),
  size = c(2, 2)
)

text_df <- data.frame(
  x = c(W/2, 410, 410, 319, 319, 549, 549),
  y = c(24,    topY, baselineY, 62, 62+14, 62, 62+14),
  label = c(
    "Consumer goods prices, change from a year earlier",
    "5%",
    "0",
    "NONEDIBLE",
    "PRODUCTS",
    "EDIBLE",
    "PRODUCTS"
  ),
  family = c("sans", "sans", "sans", "sans", "sans", "sans", "sans"),
  size = c(15, 12, 12, 12, 12, 12, 12),
  face = c("bold", "plain", "plain", "bold", "bold", "bold", "bold"),
  col = c("#2f2f2f", "#555555", "#555555", "#f0a22a", "#f0a22a", "#63b344", "#63b344"),
  vjust = c(0.5, 1, 1, 0.5, 0.5, 0.5, 0.5),
  hjust = c(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5),
  dy = c(0, -6, -4, 0, 0, 0, 0)
)

# Value label positions
val_df <- df
val_df$y_lab <- val_df$y_top - 8

ggplot() +
  # Baseline and vertical reference line
  geom_segment(
    data = rule_df,
    aes(x = x, xend = xend, y = y, yend = yend),
    linewidth = rule_df$size,
    colour = rule_df$col,
    lineend = "butt"
  ) +
  # Bars
  geom_rect(
    data = df,
    aes(xmin = x, xmax = x2, ymin = y_top, ymax = baselineY),
    fill = df$c,
    colour = NA
  ) +
  # Value labels above bars
  geom_text(
    data = val_df,
    aes(x = xmid, y = y_lab, label = lab),
    family = "sans",
    fontface = "bold",
    size = 14/3.3,              # ggplot size is in mm-ish; this maps close to px
    colour = "#2f2f2f",
    vjust = 1
  ) +
  # Fixed text elements
  geom_text(
    data = text_df,
    aes(x = x, y = y + dy, label = label),
    family = "sans",
    fontface = text_df$face,
    size = text_df$size/3.3,
    colour = text_df$col,
    hjust = text_df$hjust,
    vjust = text_df$vjust,
    lineheight = 0.9
  ) +
  # Pixel-coordinate canvas: y increases downward (like SVG)
  scale_x_continuous(limits = c(0, W), expand = c(0, 0)) +
  scale_y_reverse(limits = c(H, 0), expand = c(0, 0)) +
  coord_cartesian(clip = "off") +
  theme_void() +
  theme(
    plot.background = element_rect(fill = "white", colour = NA),
    panel.background = element_rect(fill = "white", colour = NA),
    plot.margin = margin(0, 0, 0, 0, unit = "pt")
  )

