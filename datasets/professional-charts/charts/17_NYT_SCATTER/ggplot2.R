# ggplot2 recreation (no text annotations beyond axes)
# If you previously saw "invalid font type", avoid custom fonts; use base "sans".
# install.packages(c("ggplot2", "dplyr"))
library(ggplot2)

# --- Data (points only; no text labels) ---
cloud <- data.frame(
  x = c(
    5.0, 6.2, 7.1, 8.0, 8.7, 9.2, 9.8, 10.5, 11.2, 11.9, 12.6, 13.1, 13.7,
    14.2, 14.9, 15.3, 15.9, 16.4, 16.9, 17.3, 17.9, 18.4, 18.9, 19.4, 19.9,
    20.3, 20.8, 21.2, 21.8, 22.3, 22.9, 23.4, 23.9, 24.3, 24.9, 25.3, 25.9,
    26.4, 27.1, 27.6, 28.2, 29.1, 30.2, 31.0, 32.0, 33.1, 34.0, 35.2
  ),
  y = c(
    1390, 1230, 1440, 1415, 1465, 1350, 1490, 1325, 1450, 1405, 1335, 1470,
    1375, 1420, 1280, 1395, 1440, 1510, 1400, 1355, 1460, 1385, 1495, 1425,
    1335, 1475, 1405, 1525, 1450, 1365, 1485, 1410, 1345, 1520, 1460, 1370,
    1445, 1395, 1450, 1375, 1420, 1440, 1410, 1365, 1455, 1470, 1350, 1500
  )
)

sites <- data.frame(
  x = c(
    2.0, 3.2, 6.0, 7.0, 10.2, 11.2, 13.6, 11.0, 12.0, 13.8, 15.0, 15.8,
    16.6, 16.2, 16.4, 18.6, 19.8, 21.0, 23.0, 23.0, 26.8, 28.2, 29.0,
    32.0, 34.0, 33.0, 35.0
  ),
  y = c(
    1110, 1230, 1295, 1360, 1540, 1625, 1560, 1190, 1150, 970, 1265, 1340,
    1200, 1130, 1475, 1335, 1610, 1585, 1470, 1400, 1290, 1515, 1400,
    1360, 1260, 1470, 1510
  )
)

# --- Plot ---
# Match the D3 sizing closely: W=1280, H=560 px
# ggsave uses inches: px = inches * dpi -> inches = px/dpi
dpi <- 96
plot_w_in <- 1280 / dpi
plot_h_in <- 560 / dpi

# Point sizes:
# In Vega/D3 we used areas 55, 260, 40. In ggplot, "size" is roughly radius in mm.
# These values are tuned to visually match the relative sizes.
size_cloud <- 1.6
size_outer <- 4.2
size_inner <- 1.4

p <- ggplot() +
  # dashed horizontal guides
  geom_hline(yintercept = c(1050, 1300, 1450),
             color = "#d9d9d9", linewidth = 0.3, linetype = "45") +

  # cloud points (small black)
  geom_point(data = cloud, aes(x = x, y = y),
             color = "#111111", fill = "#111111",
             size = size_cloud, stroke = 0) +

  # sites: outer white circle with gray stroke
  geom_point(data = sites, aes(x = x, y = y),
             shape = 21, fill = "white", color = "#666666",
             size = size_outer, stroke = 0.9) +

  # sites: inner black dot
  geom_point(data = sites, aes(x = x, y = y),
             color = "#111111", fill = "#111111",
             size = size_inner, stroke = 0) +

  # scales / axes
  scale_x_continuous(
    breaks = c(0, 10, 20, 30, 40),
    labels = c("0 minutes to read", "10", "20", "30", "40"),
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    breaks = c(900, 1000, 1100, 1200, 1300, 1400, 1500, 1600),
    expand = c(0, 0)
  ) +

  labs(x = NULL, y = NULL) +

  # Use coord_cartesian for limits so annotations outside the range are not dropped
  coord_cartesian(xlim = c(0, 40), ylim = c(850, 1625), clip = "off") +
  annotate("text", x = -2.5, y = 1660,
           label = "Readability score",
           hjust = 0, size = 16 / .pt,
           family = "sans", color = "#111111") +

  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    # No gridlines
    panel.grid.major = element_blank(),
    panel.grid.minor = element_blank(),

    # Axis lines (domain) in light gray
    axis.line.x = element_line(color = "#cfcfcf", linewidth = 0.6),
    axis.line.y = element_line(color = "#cfcfcf", linewidth = 0.6),

    # Remove ticks (like Vega tickSize=0)
    axis.ticks = element_blank(),

    # Text styling
    axis.text = element_text(color = "#111111", size = 14),

    # No axis titles (y title placed as annotation above axis)
    axis.title = element_blank(),

    # Margins: D3 margins include axis-label space, ggplot2 auto-allocates
    # labels separately, so plot.margin is only the remaining padding.
    # Convert D3 px → pt (×72/96) then subtract label space.
    plot.margin = margin(t = 30, r = 128, b = 35, l = 30, unit = "pt")
  )

# Print to viewer
print(p)

# Optional: export exactly-sized PNG
# ggsave("chart.png", p, width = plot_w_in, height = plot_h_in, dpi = dpi, bg = "white")

