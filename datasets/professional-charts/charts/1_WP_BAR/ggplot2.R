# R / ggplot2 — fixed y-order (top-to-bottom: highest to lowest)

library(ggplot2)
library(dplyr)

df <- tibble::tibble(
  site = c(
    "CNN.com",
    "Vox Media",
    "The New York Times Brand",
    "Washingtonpost.com",
    "BuzzFeed",
    "USAToday.com",
    "The Wall Street Journal Online",
    "The Guardian US",
    "HuffPost US"
  ),
  value = c(131.4, 87.2, 78.8, 75.0, 72.3, 69.7, 47.2, 43.5, 29.6)
) %>%
  arrange(desc(value)) %>%
  mutate(site = factor(site, levels = rev(site)))  # <-- reverse factor levels for correct y order

title_txt <- "Total Digital Population, Unique Visitors (millions), May 2021"
caption_txt <- "Source: Comscore Media Metrix* Multi-Platform, Custom-Defined List (including Entities Above), Total Digital Audience, May 2021, U.S."

ggplot(df, aes(x = value, y = site)) +
  geom_col(width = 0.62, fill = "#D7D7D2") +
  geom_text(
    aes(label = sprintf("%.1f", value)),
    hjust = 0, nudge_x = 2.0,
    family = "sans", size = 4.0, colour = "#444444"
  ) +
  scale_x_continuous(
    limits = c(0, 140),
    breaks = c(0, 20, 40, 60, 80, 100, 120),
    expand = expansion(mult = c(0, 0.08)),
    position = "top"
  ) +
  labs(title = title_txt, x = NULL, y = NULL, caption = caption_txt) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.title.position = "plot",
    plot.caption.position = "plot",
    plot.title = element_text(size = 16, face = "bold", hjust = 0),
    plot.caption = element_text(size = 9, colour = "#777777", hjust = 0),

    panel.grid.major.y = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.x = element_line(colour = "#D9D9D9", linewidth = 0.5),

    axis.text.y = element_text(size = 11, colour = "#444444"),
    axis.text.x = element_text(size = 10, colour = "#666666"),
    axis.ticks.x = element_line(colour = "#777777", linewidth = 0.4),
    axis.ticks.length.x = unit(3, "pt"),

    axis.line.x.top = element_line(colour = "#777777", linewidth = 0.5),
    axis.line.y.left = element_line(colour = "#777777", linewidth = 0.5),
    axis.line.x.bottom = element_blank(),
    axis.line.y.right = element_blank(),

    plot.margin = margin(t = 10, r = 20, b = 10, l = 20),
    plot.background = element_rect(fill = "white", colour = NA),
    panel.background = element_rect(fill = "white", colour = NA)
  ) +
  coord_cartesian(clip = "off")

