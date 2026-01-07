# Replicate the chart with ggplot2 (NO shaded region, NO annotation text)
# install.packages(c("ggplot2", "tibble"))
library(ggplot2)
library(tibble)

df <- tribble(
  ~date, ~value,
  "2019-01-04", 9610000,
  "2019-01-11", 9550000,
  "2019-01-18", 9620000,
  "2019-01-25", 9730000,
  "2019-02-01", 9400000,
  "2019-02-08", 9450000,
  "2019-02-15", 9440000,
  "2019-02-22", 9360000,
  "2019-03-01", 9470000,
  "2019-03-08", 9410000,
  "2019-03-15", 9440000,
  "2019-03-22", 9440000,
  "2019-03-29", 9400000,
  "2019-04-05", 9560000,
  "2019-04-12", 9580000,
  "2019-04-19", 9530000,
  "2019-04-26", 9700000,
  "2019-05-03", 9570000,
  "2019-05-10", 9630000,
  "2019-05-17", 9540000,
  "2019-05-24", 9640000,
  "2019-05-31", 9550000,
  "2019-06-07", 9560000,
  "2019-06-14", 9620000,
  "2019-06-21", 9710000,
  "2019-06-28", 9640000,
  "2019-07-05", 9700000,
  "2019-07-12", 9560000,
  "2019-07-19", 9660000,
  "2019-07-26", 9560000,
  "2019-08-02", 9640000,
  "2019-08-09", 9610000,
  "2019-08-16", 9520000,
  "2019-08-23", 9600000,
  "2019-08-30", 9600000,
  "2019-09-06", 9550000,
  "2019-09-13", 9580000,
  "2019-09-20", 9640000,
  "2019-09-27", 9610000,
  "2019-10-04", 9580000,
  "2019-10-11", 9600000,
  "2019-10-18", 9710000,
  "2019-10-25", 9620000,
  "2019-11-01", 9640000,
  "2019-11-08", 9590000,
  "2019-11-15", 9550000,
  "2019-11-22", 9580000,
  "2019-11-29", 9520000,
  "2019-12-06", 9590000,
  "2019-12-13", 9460000,
  "2019-12-20", 9510000,
  "2019-12-27", 9460000,
  "2020-01-03", 9500000,
  "2020-01-10", 9360000,
  "2020-01-17", 9420000,
  "2020-01-24", 9360000,
  "2020-01-31", 9330000,
  "2020-02-07", 9370000,
  "2020-02-14", 9290000,
  "2020-02-21", 9260000,
  "2020-02-28", 9190000,
  "2020-03-06", 9720000,
  "2020-03-13", 8440000,
  "2020-03-20", 7210000,
  "2020-03-27", 6140000,
  "2020-04-03", 5460000,
  "2020-04-10", 4930000,
  "2020-04-17", 5360000,
  "2020-04-24", 5660000,
  "2020-05-01", 5970000,
  "2020-05-08", 6350000,
  "2020-05-15", 6640000,
  "2020-05-22", 6950000,
  "2020-05-29", 7130000,
  "2020-06-05", 7410000,
  "2020-06-12", 7560000,
  "2020-06-19", 7760000,
  "2020-06-26", 7900000,
  "2020-07-03", 8100000,
  "2020-07-10", 7840000,
  "2020-07-17", 7920000,
  "2020-07-24", 8300000,
  "2020-07-31", 8800000
)

df$date <- as.Date(df$date)

# Ticks/labels to match
x_breaks <- as.Date(c("2019-01-01", "2020-03-01", "2020-07-01"))
x_labels <- c("Jan. 2019", "Mar. '20", "July 2020")

y_breaks <- c(0, 5e6, 1e7)
y_labels <- c("0", "5 million", "10 million")

p <- ggplot(df, aes(x = date, y = value)) +
  geom_line(color = "#1f5f78", linewidth = 1.2) +
  scale_y_continuous(
    limits = c(0, 1e7),
    breaks = y_breaks,
    labels = y_labels,
    expand = c(0, 0)
  ) +
  scale_x_date(
    limits = range(df$date),
    breaks = x_breaks,
    labels = x_labels,
    expand = c(0, 0)
  ) +
  labs(
    title = "Gas usage for cars and trucks is over 80 percent recovered",
    subtitle = "Finished motor gasoline product supplied in the U.S. (barrels per day).",
    caption = "Source: Energy Information Administration                                    HEATHER LONG/THE WASHINGTON POST",
    x = NULL,
    y = NULL
  ) +
  theme_minimal() +
  theme(
    plot.title.position = "plot",
    plot.caption.position = "plot",
    plot.title = element_text(size = 16, face = "bold", hjust = 0),
    plot.subtitle = element_text(size = 11, hjust = 0, margin = margin(b = 8)),
    plot.caption = element_text(size = 9.5, color = "#555555", hjust = 0),

    axis.text = element_text(size = 10, color = "#333333"),
    axis.ticks = element_blank(),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#d9d9d9", linewidth = 0.6),

    axis.line.x = element_line(color = "#777777", linewidth = 0.6),
    axis.line.y = element_blank(),

    panel.border = element_blank(),
    plot.margin = margin(t = 14, r = 14, b = 14, l = 14)
  ) +
  coord_cartesian(clip = "off")

print(p)

# Optional save (use cairo if you still get font/device issues):
# ggsave("gas_usage_replica_no_shade.png", p, width = 6.6, height = 4.6, dpi = 150, bg = "white", device = ragg::agg_png)

