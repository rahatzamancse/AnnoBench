# ggplot2 recreation of the CPI YoY change chart (no annotation callouts; no gray shaded band)

library(ggplot2)
library(dplyr)
library(lubridate)

df <- tibble::tribble(
  ~date,        ~prev, ~value,
  "2020-01-01",   2.3,   2.4,
  "2020-02-01",   2.4,   2.3,
  "2020-03-01",   2.3,   1.5,
  "2020-04-01",   1.5,   0.3,
  "2020-05-01",   0.3,   0.1,
  "2020-06-01",   0.1,   0.6,
  "2020-07-01",   0.6,   0.9,
  "2020-08-01",   0.9,   1.2,
  "2020-09-01",   1.2,   1.3,
  "2020-10-01",   1.3,   1.2,
  "2020-11-01",   1.2,   1.1,
  "2020-12-01",   1.1,   1.2,
  "2021-01-01",   1.2,   1.3,
  "2021-02-01",   1.3,   1.7,
  "2021-03-01",   1.7,   2.6,
  "2021-04-01",   2.6,   4.2,
  "2021-05-01",   4.2,   5.0
) %>%
  mutate(
    t = ymd(date),
    dir = if_else(value >= prev, "rose", "fell"),
    y0 = pmin(prev, value),
    y1 = pmax(prev, value)
  )

pink_fill   <- "#e7bccb"
pink_stroke <- "#c2185b"
grid_col    <- "#e6e6e6"

# build axis ticks: show only "2020" and "'21"
x_breaks  <- as.Date(c("2020-01-01", "2021-01-01"))
x_labels  <- c("2020", "'21")

p <- ggplot(df, aes(x = t)) +
  # target line (2%)
  geom_hline(yintercept = 2, color = "#333333", linewidth = 0.35, linetype = "dashed") +
  annotate("text", x = as.Date("2020-10-01"), y = 2, label = "Target rate: 2%",
           vjust = -1.0, color = "#555555", size = 3.2, family = "sans") +

  # bars: rose (solid)
  geom_rect(
    data = df %>% filter(dir == "rose"),
    aes(xmin = t - days(12), xmax = t + days(12), ymin = y0, ymax = y1),
    inherit.aes = FALSE,
    fill = pink_fill,
    alpha = 0.85,
    color = NA
  ) +
  # bars: fell (white + hatched overlay)
  geom_rect(
    data = df %>% filter(dir == "fell"),
    aes(xmin = t - days(12), xmax = t + days(12), ymin = y0, ymax = y1),
    inherit.aes = FALSE,
    fill = "white",
    color = NA
  ) +
  geom_rect(
    data = df %>% filter(dir == "fell"),
    aes(xmin = t - days(12), xmax = t + days(12), ymin = y0, ymax = y1),
    inherit.aes = FALSE,
    fill = NA,
    color = pink_stroke,
    linewidth = 0.6,
    linetype = "22",
    alpha = 0.55
  ) +

  # step line (annual inflation)
  geom_step(aes(y = value), direction = "hv", color = pink_stroke, linewidth = 0.8) +

  # title
  ggtitle("Change in consumer-price index from a year earlier") +

  # scales
  scale_x_date(
    breaks = x_breaks,
    labels = x_labels,
    expand = expansion(mult = c(0.01, 0.01))
  ) +
  scale_y_continuous(
    limits = c(0, 5),
    breaks = 0:5,
    labels = function(v) ifelse(v == 5, "", as.character(v)),
    expand = expansion(mult = c(0, 0))
  ) +

  # theme to match style
  theme_minimal(base_family = "sans") +
  theme(
    plot.title = element_text(face = "bold", size = 15, color = "#222222", hjust = 0),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = grid_col, linewidth = 0.4),
    axis.title = element_blank(),
    axis.text = element_text(color = "#555555", size = 10),
    axis.ticks.x = element_line(color = "#444444", linewidth = 0.3),
    axis.ticks.length.x = unit(4, "pt"),
    axis.line.x = element_line(color = "#444444", linewidth = 0.4),
    axis.line.y = element_blank(),
    plot.margin = margin(t = 14, r = 18, b = 14, l = 14)
  ) +
  coord_cartesian(clip = "off")

# Add a simple legend-like key at the top-left (to mimic the original)
# (ggplot legends can't easily mix hatch + fill in a custom way without extra packages;
#  this manual key keeps the look consistent.)
p <- p +
  annotate("rect", xmin = as.Date("2020-01-01"), xmax = as.Date("2020-01-15"),
           ymin = 5.35, ymax = 5.55, fill = pink_fill, alpha = 0.95, color = NA) +
  annotate("text", x = as.Date("2020-01-20"), y = 5.45, label = "Inflation rose",
           hjust = 0, vjust = 0.5, color = "#555555", size = 3.6, family = "sans") +
  annotate("rect", xmin = as.Date("2020-05-01"), xmax = as.Date("2020-05-15"),
           ymin = 5.35, ymax = 5.55, fill = "white", color = NA) +
  annotate("rect", xmin = as.Date("2020-05-01"), xmax = as.Date("2020-05-15"),
           ymin = 5.35, ymax = 5.55, fill = NA, color = pink_stroke,
           linewidth = 0.6, linetype = "22", alpha = 0.55) +
  annotate("text", x = as.Date("2020-05-20"), y = 5.45, label = "Inflation fell",
           hjust = 0, vjust = 0.5, color = "#555555", size = 3.6, family = "sans") +
  # small "5%" label near the top-left
  annotate("text", x = as.Date("2019-12-10"), y = 5, label = "5%",
           hjust = 0, vjust = 0, color = "#555555", size = 3.2, family = "sans")

print(p)

