library(ggplot2)

df <- data.frame(
  x = c(
    55, 12, 35, 5, 28, -38, -18,
    10, 78, -18, -10, 12, -22, -2,
    6, 16, -42,
    -10, -6, 2, 8, 12, 18, 22, 6, -2, -14, -22, -4, 4, 10, -8, -16, -2, 8, 20, 26,
    -2, 4, 10, 14, 6, 0, 12,
    -6, 0, 8, 2, -12
  ),
  y = c(
    90, 70, 50, 45, 30, 58, 22,
    112, 58, 60, 52, 62, 48, 40,
    50, -8, -32,
    10, 18, 16, 12, 8, 14, 6, 26, 28, 24, 14, 2, 0, -4, -8, -14, -18, -14, -10, 2,
    22, 18, 24, 16, 6, -2, -6,
    26, 32, 34, 10, 18
  ),
  group = c(
    rep("Lower middle income", 7),
    rep("Upper middle income", 7),
    rep("High income", 3),
    rep("High income", 20),
    rep("Upper middle income", 7),
    rep("Lower middle income", 5)
  ),
  stringsAsFactors = FALSE
)

df$group <- factor(df$group, levels = c("Lower middle income", "Upper middle income", "High income"))

cols <- c(
  "Lower middle income" = "#c74b4b",
  "Upper middle income" = "#f2b34d",
  "High income" = "#9ab4cb"
)

# custom tick label formatter: show + for positives, nothing extra for negatives/zero
fmt_pm <- function(v) ifelse(v > 0, paste0("+", v), as.character(v))

# tuned to look close to Vega "size": 160 area
pt_size <- 4.2

p <- ggplot(df, aes(x = x, y = y, color = group)) +
  geom_hline(yintercept = 0, linewidth = 0.4, color = "#6f6f6f") +
  geom_vline(xintercept = 0, linewidth = 0.4, color = "#6f6f6f") +
  geom_point(size = pt_size, alpha = 0.95) +
  scale_color_manual(values = cols, name = NULL) +
  scale_x_continuous(
    limits = c(-80, 80),
    breaks = c(-80, -40, 40, 80),
    labels = fmt_pm,
    expand = c(0, 0)
  ) +
  scale_y_continuous(
    limits = c(-40, 120),
    breaks = c(-40, 40, 80, 120),
    labels = fmt_pm,
    expand = c(0, 0)
  ) +
  theme_minimal(base_size = 13) +
  theme(
    plot.background  = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    panel.grid.major = element_line(color = "#ededed", linewidth = 0.4),
    panel.grid.minor = element_blank(),

    axis.title = element_blank(),
    axis.text  = element_text(color = "#bfbfbf", size = 13, family = "sans"),
    axis.ticks = element_blank(),

    legend.position  = "top",
    legend.direction = "horizontal",
    legend.text      = element_text(color = "#3a3a3a", size = 14, family = "sans"),
    legend.key       = element_rect(fill = "white", color = NA),

    plot.margin = margin(t = 44, r = 24, b = 64, l = 78, unit = "pt")
  ) +
  guides(color = guide_legend(override.aes = list(size = 4.2, alpha = 0.95)))

print(p)

