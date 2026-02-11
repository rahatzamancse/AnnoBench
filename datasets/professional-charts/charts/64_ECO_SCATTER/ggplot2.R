# ggplot2 recreation of the chart (no annotations)
# Matches layout, colors, axes, gridlines, and typography as closely as possible

library(ggplot2)
library(grid)

# Data
points <- data.frame(
  x = c(
    -3.9, -3.0, -2.1, -2.0, -1.9, -1.8, -1.7, -1.6,
    -1.2, -1.1, -1.0, -0.8, -0.6, -0.5, -0.4, -0.3,
    -0.1,  0.0,  0.2,  0.3,  0.4,  0.5,  0.7,  0.8,
     0.9,  1.1,  1.2,  1.3,  1.4,  1.5,  1.6,  1.7,
     1.9,  2.1,  2.8,  2.9,
     0.05, 0.55, 0.35
  ),
  y = c(
    43.6, 43.8, 44.0, 41.8, 42.1, 40.6, 43.0, 42.7,
    39.4, 40.0, 38.1, 37.4, 38.7, 39.2, 36.9, 37.1,
    35.6, 35.8, 39.6, 37.2, 36.4, 35.6, 38.5, 36.8,
    35.2, 36.0, 35.5, 35.0, 32.3, 38.4, 35.3, 36.0,
    35.1, 35.0, 31.5, 35.8,
    32.2, 33.0, 31.2
  ),
  group = c(rep("hist", 36), rep("recent", 3))
)

trend <- data.frame(
  x = c(-3.8, 3.0),
  y = c(44.0, 33.0)
)

# Base plot
p <- ggplot(points, aes(x = x, y = y)) +
  # Gridlines (horizontal only)
  geom_hline(
    yintercept = c(30, 35, 40, 45),
    color = "#d9d9d9",
    linewidth = 1
  ) +
  # Points
  geom_point(
    aes(color = group),
    size = 4.5
  ) +
  # Trend line
  geom_line(
    data = trend,
    aes(x = x, y = y),
    inherit.aes = FALSE,
    color = "#007a9a",
    linewidth = 1.6,
    linetype = "dashed"
  ) +
  scale_color_manual(
    values = c(hist = "#98d9ea", recent = "#d99a98"),
    guide = "none"
  ) +
  scale_x_continuous(
    limits = c(-4, 3),
    breaks = -4:3,
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(29, 45),
    breaks = c(30, 35, 40, 45),
    expand = c(0, 0),
    position = "right"
  ) +
  labs(
    x = "Difference from average winter temperature, °C",
    y = NULL
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    panel.grid = element_blank(),
    axis.text.x = element_text(size = 16, color = "#111"),
    axis.text.y = element_text(size = 16, color = "#111"),
    axis.title.x = element_text(size = 18, color = "#111", margin = margin(t = 15)),
    axis.ticks.x = element_line(color = "#111", linewidth = 0.8),
    axis.ticks.length = unit(8, "pt"),
    axis.line.x = element_line(color = "#111", linewidth = 0.8),
    axis.line.y = element_blank(),
    plot.margin = margin(t = 120, r = 70, b = 90, l = 70),
    plot.background = element_rect(fill = "white", color = NA)
  )

# Draw plot
g <- ggplotGrob(p)

# Title block and footnotes
title_grob <- grobTree(
  rectGrob(
    x = unit(0.07, "npc"), y = unit(0.96, "npc"),
    width = unit(0.06, "npc"), height = unit(0.01, "npc"),
    just = "left",
    gp = gpar(fill = "#e31a1c", col = NA)
  ),
  textGrob(
    "The heat is off",
    x = unit(0.07, "npc"), y = unit(0.92, "npc"),
    just = "left",
    gp = gpar(fontsize = 28, fontface = "bold", col = "#111")
  ),
  textGrob(
    "Daily gas usage per person, kWh",
    x = unit(0.07, "npc"), y = unit(0.87, "npc"),
    just = "left",
    gp = gpar(fontsize = 18, col = "#111")
  ),
  textGrob(
    "European countries*, Dec-Feb",
    x = unit(0.07, "npc"), y = unit(0.83, "npc"),
    just = "left",
    gp = gpar(fontsize = 18, col = "#111")
  ),
  textGrob(
    "Sources: Bruegel; Eurostat; Copernicus; The Economist",
    x = unit(0.07, "npc"), y = unit(0.05, "npc"),
    just = "left",
    gp = gpar(fontsize = 14, col = "#7a7a7a")
  ),
  textGrob(
    "*EU-27 excluding Malta and Cyprus and including Britain",
    x = unit(0.93, "npc"), y = unit(0.05, "npc"),
    just = "right",
    gp = gpar(fontsize = 14, col = "#7a7a7a")
  )
)

# Render
grid.newpage()
grid.draw(g)
grid.draw(title_grob)

