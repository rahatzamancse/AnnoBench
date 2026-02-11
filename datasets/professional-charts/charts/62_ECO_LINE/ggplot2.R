# Replicate the chart using ggplot2 (no annotations, no legend)
# Install if needed:
# install.packages(c("ggplot2", "dplyr", "scales", "grid"))

library(ggplot2)
library(dplyr)
library(scales)
library(grid)

df <- tibble::tribble(
  ~date,        ~group,             ~value,
  "2010-01-01", "Anglo films",        52,
  "2010-07-01", "Anglo films",        54,
  "2011-01-01", "Anglo films",        55,
  "2011-07-01", "Anglo films",        47,
  "2012-01-01", "Anglo films",        42,
  "2012-07-01", "Anglo films",        52,
  "2013-01-01", "Anglo films",        49,
  "2013-07-01", "Anglo films",        46,
  "2014-01-01", "Anglo films",        50,
  "2014-07-01", "Anglo films",        48,
  "2015-01-01", "Anglo films",        50,
  "2015-07-01", "Anglo films",        34,
  "2016-01-01", "Anglo films",        39,
  "2016-07-01", "Anglo films",        43,
  "2017-01-01", "Anglo films",        42,
  "2017-07-01", "Anglo films",        45,
  "2018-01-01", "Anglo films",        40,
  "2018-07-01", "Anglo films",        34,
  "2019-01-01", "Anglo films",        38,
  "2019-07-01", "Anglo films",        33,
  "2020-01-01", "Anglo films",        38,
  "2020-07-01", "Anglo films",        33,
  "2021-01-01", "Anglo films",        20,
  "2021-07-01", "Anglo films",        22,
  "2022-01-01", "Anglo films",        27,
  "2022-07-01", "Anglo films",        40,
  "2023-01-01", "Anglo films",        39,

  "2010-01-01", "Mainland Chinese",   20,
  "2010-07-01", "Mainland Chinese",   21,
  "2011-01-01", "Mainland Chinese",   18,
  "2011-07-01", "Mainland Chinese",   19,
  "2012-01-01", "Mainland Chinese",   25,
  "2012-07-01", "Mainland Chinese",   24,
  "2013-01-01", "Mainland Chinese",   29,
  "2013-07-01", "Mainland Chinese",   30,
  "2014-01-01", "Mainland Chinese",   26,
  "2014-07-01", "Mainland Chinese",   31,
  "2015-01-01", "Mainland Chinese",   33,
  "2015-07-01", "Mainland Chinese",   42,
  "2016-01-01", "Mainland Chinese",   37,
  "2016-07-01", "Mainland Chinese",   29,
  "2017-01-01", "Mainland Chinese",   30,
  "2017-07-01", "Mainland Chinese",   33,
  "2018-01-01", "Mainland Chinese",   41,
  "2018-07-01", "Mainland Chinese",   46,
  "2019-01-01", "Mainland Chinese",   49,
  "2019-07-01", "Mainland Chinese",   42,
  "2020-01-01", "Mainland Chinese",   47,
  "2020-07-01", "Mainland Chinese",   45,
  "2021-01-01", "Mainland Chinese",   60,
  "2021-07-01", "Mainland Chinese",   55,
  "2022-01-01", "Mainland Chinese",   48,
  "2022-07-01", "Mainland Chinese",   40,
  "2023-01-01", "Mainland Chinese",   42,

  "2010-01-01", "Other origin",       24,
  "2010-07-01", "Other origin",       22,
  "2011-01-01", "Other origin",       31,
  "2011-07-01", "Other origin",       34,
  "2012-01-01", "Other origin",       22,
  "2012-07-01", "Other origin",       20,
  "2013-01-01", "Other origin",       21,
  "2013-07-01", "Other origin",       20,
  "2014-01-01", "Other origin",       20,
  "2014-07-01", "Other origin",       16,
  "2015-01-01", "Other origin",       15,
  "2015-07-01", "Other origin",       18,
  "2016-01-01", "Other origin",       20,
  "2016-07-01", "Other origin",       24,
  "2017-01-01", "Other origin",       25,
  "2017-07-01", "Other origin",       20,
  "2018-01-01", "Other origin",       17,
  "2018-07-01", "Other origin",       16,
  "2019-01-01", "Other origin",       15,
  "2019-07-01", "Other origin",       16,
  "2020-01-01", "Other origin",       16,
  "2020-07-01", "Other origin",       18,
  "2021-01-01", "Other origin",       20,
  "2021-07-01", "Other origin",       17,
  "2022-01-01", "Other origin",       16,
  "2022-07-01", "Other origin",       15,
  "2023-01-01", "Other origin",       14
) %>%
  mutate(date = as.Date(date))

cols <- c(
  "Anglo films" = "#33B5CF",
  "Mainland Chinese" = "#F44336",
  "Other origin" = "#A9A79A"
)

# X ticks to match: show 2011 then 12..22
x_breaks <- as.Date(paste0(2011:2022, "-01-01"))
x_labels <- c("2011", sprintf("%02d", 12:22))

p <- ggplot(df, aes(x = date, y = value, color = group, group = group)) +
  geom_line(linewidth = 1.8, lineend = "round", linejoin = "round") +

  # gridlines at y = 10..60 (light gray)
  scale_y_continuous(
    limits = c(10, 60),
    breaks = c(10, 20, 30, 40, 50, 60),
    position = "right",
    expand = c(0, 0)
  ) +
  scale_x_date(
    breaks = x_breaks,
    labels = x_labels,
    expand = c(0, 0)
  ) +
  scale_color_manual(values = cols, guide = "none") +

  labs(
    title = "Share of total views on Douban*, %",
    subtitle = "Seasonally adjusted",
    x = NULL, y = NULL
  ) +

  theme_minimal(base_family = "sans", base_size = 14) +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    # Title styling similar to screenshot
    plot.title = element_text(size = 20, face = "bold", color = "#111", hjust = 0),
    plot.subtitle = element_text(size = 14, color = "#111", hjust = 0, margin = margin(t = 6)),

    # Gridlines: only horizontal, thicker, light gray
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#D9D9D9", linewidth = 0.8),

    # Axes styling
    axis.title = element_blank(),
    axis.text.x = element_text(size = 12, color = "#111", margin = margin(t = 10)),
    axis.ticks.x = element_line(color = "#111", linewidth = 0.6),
    axis.ticks.length.x = unit(6, "pt"),

    axis.text.y = element_text(size = 14, color = "#111", margin = margin(l = 10)),
    axis.ticks.y = element_blank(),

    axis.line = element_blank(),

    # Remove panel border
    panel.border = element_blank(),

    # Match spacious margins
    plot.margin = margin(t = 18, r = 30, b = 20, l = 10)
  )

# Add small black underline near top-left (like the original)
# (placed in figure coordinates; tweak if needed)
p <- p + annotation_custom(
  grob = rectGrob(gp = gpar(col = NA, fill = "#111")),
  xmin = as.Date("2010-03-01"), xmax = as.Date("2010-11-01"),
  ymin = 60.6, ymax = 60.9
)

print(p)

