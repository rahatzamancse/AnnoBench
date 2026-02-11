library(ggplot2)
library(grid)

df <- data.frame(
  date = as.Date(c(
    rep("2020-02-01",4), rep("2020-03-01",4), rep("2020-04-01",4), rep("2020-05-01",4),
    rep("2020-06-01",4), rep("2020-07-01",4), rep("2020-08-01",4), rep("2020-09-01",4),
    rep("2020-10-01",4), rep("2020-11-01",4), rep("2020-12-01",4),
    rep("2021-01-01",4), rep("2021-02-01",4), rep("2021-03-01",4)
  )),
  group = rep(c("Fathers","Women, no children","Men, no children","Mothers"), times = 14),
  value = c(
    0.0, 0.0, 0.0, 0.0,
    -0.1, -0.6, -0.3, -1.2,
    -2.3, -3.5, -3.9, -3.8,
    -1.1, -3.3, -3.1, -2.8,
    -0.2, -2.0, -2.7, -2.3,
    -0.6, -2.6, -2.8, -1.6,
    -1.1, -2.0, -1.6, -2.6,
    -1.0, -1.4, -1.7, -3.3,
    -0.7, -1.2, -2.2, -2.5,
    -0.8, -0.9, -2.4, -2.6,
    -0.9, -1.3, -2.2, -2.5,
    -0.6, -2.0, -2.4, -2.55,
    -0.7, -1.7, -2.4, -2.52,
    -0.8, -1.2, -2.0, -2.55
  )
)

df$group <- factor(
  df$group,
  levels = c("Fathers","Women, no children","Men, no children","Mothers")
)

col_map <- c(
  "Fathers" = "#A7D38B",
  "Women, no children" = "#6A3D9A",
  "Men, no children" = "#A7D38B",
  "Mothers" = "#6A3D9A"
)

lt_map <- c(
  "Fathers" = "solid",
  "Women, no children" = "dotted",
  "Men, no children" = "dotted",
  "Mothers" = "solid"
)

breaks_x <- seq(as.Date("2020-02-01"), as.Date("2021-03-01"), by = "1 month")
labels_x <- ifelse(
  breaks_x == as.Date("2020-02-01"), "Feb. 2020",
  ifelse(breaks_x == as.Date("2021-01-01"), "Jan.\u201921", "")
)

p <- ggplot(df, aes(date, value, color = group, linetype = group)) +
  geom_hline(yintercept = 0, linewidth = 1.1, color = "#6B6B6B") +
  geom_line(linewidth = 1.2, lineend = "round") +
  scale_y_continuous(
    limits = c(-4.1, 0.05),
    breaks = c(0, -1, -2, -3, -4),
    expand = c(0, 0)
  ) +
  scale_x_date(
    breaks = breaks_x,
    labels = labels_x,
    expand = c(0, 0)
  ) +
  scale_color_manual(
    values = col_map,
    guide = guide_legend(
      title = NULL,
      override.aes = list(
        linewidth = 1.2,
        shape = 15,
        fill = NA
      )
    )
  ) +
  scale_linetype_manual(values = lt_map, guide = "none") +
  labs(
    title = "U.S. labor-force participation rate, change from February 2020",
    x = NULL,
    y = NULL
  ) +
  theme_minimal() +
  theme(
    plot.title = element_text(size = 16, face = "bold", hjust = 0),
    panel.grid.major.y = element_line(color = "#E6E6E6", linewidth = 0.6),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    axis.text = element_text(size = 12, color = "#4A4A4A"),
    axis.ticks.x = element_line(color = "#6B6B6B"),
    axis.ticks.length = unit(6, "pt"),
    legend.position = c(1.10, 0.72),
    legend.justification = c(0, 1),
    legend.text = element_text(size = 13, face = "bold"),
    plot.margin = margin(t = 15, r = 140, b = 15, l = 15)
  )

print(p)

# Add "0 pct. pts." safely using grid (no fonts specified)
grid.text(
  "0 pct. pts.",
  x = unit(14, "pt"),
  y = unit(0.53, "npc"),
  just = c("left", "center"),
  gp = gpar(col = "#4A4A4A", fontsize = 11)
)

