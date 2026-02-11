# ggplot2 recreation of: Top recipients of U.S. foreign aid since 2010
# (Matches small-multiples bars, shared y scale, light gridlines, custom ticks)

library(ggplot2)
library(dplyr)

df <- tribble(
  ~country,      ~year, ~value,
  "Afghanistan",  2010,  13.8,
  "Afghanistan",  2011,  16.2,
  "Afghanistan",  2012,  14.0,
  "Afghanistan",  2013,  10.8,
  "Afghanistan",  2014,   9.4,
  "Afghanistan",  2015,   8.0,
  "Afghanistan",  2016,   6.0,
  "Afghanistan",  2017,   5.8,
  "Afghanistan",  2018,   5.2,
  "Afghanistan",  2019,   4.8,
  "Afghanistan",  2020,   4.0,

  "Israel",       2010,   3.2,
  "Israel",       2011,   3.1,
  "Israel",       2012,   3.0,
  "Israel",       2013,   3.0,
  "Israel",       2014,   3.0,
  "Israel",       2015,   3.1,
  "Israel",       2016,   3.2,
  "Israel",       2017,   3.3,
  "Israel",       2018,   3.3,
  "Israel",       2019,   3.4,
  "Israel",       2020,   3.4,

  "Iraq",         2010,   2.4,
  "Iraq",         2011,   2.2,
  "Iraq",         2012,   2.0,
  "Iraq",         2013,   1.5,
  "Iraq",         2014,   1.2,
  "Iraq",         2015,   3.2,
  "Iraq",         2016,   2.2,
  "Iraq",         2017,   1.8,
  "Iraq",         2018,   2.6,
  "Iraq",         2019,   1.6,
  "Iraq",         2020,   1.1,

  "Jordan",       2010,   1.1,
  "Jordan",       2011,   1.2,
  "Jordan",       2012,   1.3,
  "Jordan",       2013,   1.4,
  "Jordan",       2014,   1.5,
  "Jordan",       2015,   1.6,
  "Jordan",       2016,   1.6,
  "Jordan",       2017,   1.7,
  "Jordan",       2018,   1.8,
  "Jordan",       2019,   1.9,
  "Jordan",       2020,   2.0,

  "Ukraine",      2010,   0.2,
  "Ukraine",      2011,   0.2,
  "Ukraine",      2012,   0.2,
  "Ukraine",      2013,   0.2,
  "Ukraine",      2014,   0.3,
  "Ukraine",      2015,   0.4,
  "Ukraine",      2016,   0.4,
  "Ukraine",      2017,   0.4,
  "Ukraine",      2018,   0.5,
  "Ukraine",      2019,   0.5,
  "Ukraine",      2020,   0.6,
  "Ukraine",      2021,   0.9,
  "Ukraine",      2022,  31.2
)

countries <- c("Afghanistan", "Israel", "Iraq", "Jordan", "Ukraine")

df <- df %>%
  mutate(
    country = factor(country, levels = countries),
    year_f = factor(year, levels = sort(unique(year))),
    fill = ifelse(country == "Ukraine", "#2f3b4f", "#c9c9c9"),
    lab_weight = ifelse(country == "Ukraine", "bold", "plain")
  )

# Custom x tick labels per facet (Ukraine has '22; others only '10 and '20)
x_ticks <- tibble(
  country = factor(rep(countries, each = 3), levels = countries),
  year = c(2010, 2020, 2022,
           2010, 2020, 2022,
           2010, 2020, 2022,
           2010, 2020, 2022,
           2010, 2020, 2022)
) %>%
  mutate(
    show = (country == "Ukraine" & year %in% c(2010, 2020, 2022)) |
      (country != "Ukraine" & year %in% c(2010, 2020)),
    label = paste0("'", substr(as.character(year), 3, 4)),
    year_f = factor(year, levels = levels(df$year_f))
  ) %>%
  filter(show)

# "$30 billion" label placed near the top gridline on the left
ann <- tibble(x = 1, y = 30, label = "$30 billion")

ggplot(df, aes(x = year_f, y = value)) +
  geom_col(aes(fill = fill), width = 0.82) +
  facet_wrap(~country, nrow = 1, scales = "free_x") +
  # y scale and ticks
  scale_y_continuous(
    limits = c(0, 32),
    breaks = c(5, 10, 15, 20, 25, 30),
    labels = function(x) paste0("$", x),
    expand = expansion(mult = c(0, 0))
  ) +
  scale_fill_identity() +
  # hide default x ticks; add custom ones as text
  scale_x_discrete(expand = expansion(add = c(0.2, 0.2))) +
  labs(
    title = "Top recipients of U.S. foreign aid since 2010",
    x = NULL, y = NULL
  ) +
  geom_text(
    data = x_ticks,
    aes(x = year_f, y = -0.2, label = label),
    inherit.aes = FALSE,
    vjust = 1, size = 3.2, color = "#6b6b6b"
  ) +
  coord_cartesian(clip = "off") +
  annotate(
    "text",
    x = ann$x, y = ann$y,
    label = ann$label,
    hjust = 1, vjust = -0.4,
    color = "#6b6b6b", size = 3.2
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#e6e6e6", linewidth = 0.5),
    axis.text.x = element_blank(),
    axis.ticks.x = element_blank(),
    axis.text.y = element_text(color = "#6b6b6b", size = 9),
    plot.title = element_text(face = "bold", size = 12, hjust = 0),
    strip.text = element_text(size = 10, color = "#111111"),
    strip.text.x = element_text(margin = margin(b = 6)),
    panel.spacing.x = unit(1.2, "lines"),
    plot.margin = margin(10, 10, 20, 10)
  )

