# ggplot2 recreation (no callout annotations)

library(ggplot2)
library(dplyr)

df <- tibble::tribble(
  ~year, ~cat, ~value,
  1980, "Other", 35,
  1981, "Other", 8,
  1982, "Other", 15,
  1983, "Other", 20,
  1984, "Other", 5,
  1985, "Other", 18,
  1986, "Other", 12,
  1987, "Other", 6,
  1988, "Other", 45,
  1989, "Other", 32,
  1990, "Other", 14,
  1991, "Other", 22,
  1992, "Other", 65,
  1993, "Other", 52,
  1994, "Other", 16,
  1995, "Other", 28,
  1996, "Other", 22,
  1997, "Other", 14,
  1998, "Other", 30,
  1999, "Other", 26,
  2000, "Other", 12,
  2001, "Other", 18,
  2002, "Other", 20,
  2003, "Other", 32,
  2004, "Other", 75,
  2005, "Hurricane Katrina", 161,
  2005, "Other", 55,
  2006, "Other", 20,
  2007, "Other", 14,
  2008, "Other", 72,
  2009, "Other", 18,
  2010, "Other", 16,
  2011, "Other", 58,
  2012, "Other", 78,
  2013, "Other", 125,
  2014, "Other", 32,
  2015, "Other", 24,
  2016, "Other", 28,
  2017, "Hurricane Harvey", 125,
  2017, "Hurricane Maria", 90,
  2017, "Hurricane Irma", 50,
  2017, "California wildfires", 18,
  2017, "Other", 22
) %>%
  mutate(
    year = as.integer(year),
    year_f = factor(year, levels = sort(unique(year))),
    # keep "Other" first, then disaster categories (so red stacks on top like the chart)
    cat = factor(
      cat,
      levels = c("Other", "Hurricane Katrina", "Hurricane Harvey",
                 "Hurricane Maria", "Hurricane Irma", "California wildfires")
    )
  )

# x tick labels every 5 years only
year_levels <- levels(df$year_f)
year_nums <- as.integer(year_levels)
x_breaks <- year_levels[year_nums %% 5 == 0]
x_labels <- year_levels[year_nums %% 5 == 0]

# y labels with $300 billion at top
y_breaks <- c(50, 100, 150, 200, 250, 300)
y_labels <- c("50", "100", "150", "200", "250", "$300 billion")

p <- ggplot(df, aes(x = year_f, y = value, fill = cat)) +
  geom_col(width = 0.75, color = NA) +
  scale_fill_manual(
    values = c(
      "Other" = "#f6bfb9",
      "Hurricane Katrina" = "#cc0000",
      "Hurricane Harvey" = "#cc0000",
      "Hurricane Maria" = "#cc0000",
      "Hurricane Irma" = "#cc0000",
      "California wildfires" = "#cc0000"
    ),
    guide = "none"
  ) +
  scale_x_discrete(
    breaks = x_breaks,
    labels = x_labels,
    expand = expansion(add = c(0.6, 0.6))
  ) +
  scale_y_continuous(
    limits = c(0, 310),
    breaks = y_breaks,
    labels = y_labels,
    expand = expansion(mult = c(0, 0))
  ) +
  # main title
  labs(title = "GRAPH B") +
  theme_minimal(base_family = "sans") +
  theme(
    plot.background = element_rect(fill = "white", color = NA),
    panel.background = element_rect(fill = "white", color = NA),

    # dashed light gridlines only on y
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#d6d6d6", linetype = "dashed", linewidth = 0.4),

    # remove axis lines and ticks
    axis.title = element_blank(),
    axis.ticks = element_blank(),

    axis.text.x = element_text(color = "#666666", size = 11, margin = margin(t = 8)),
    axis.text.y = element_text(color = "#666666", size = 11, margin = margin(r = 6)),

    plot.title = element_text(hjust = 0.5, size = 13, face = "bold", color = "#222222",
                              margin = margin(b = 12, t = 4)),

    # mimic big left padding area
    plot.margin = margin(t = 35, r = 70, b = 55, l = 240)
  ) +
  coord_cartesian(clip = "off")

# add left-side description text + bottom footnote (as plot annotations; not callout labels)
p <- p +
  annotate(
    "text",
    x = -Inf, y = 135,
    label = "Total cost of major\nnatural disasters",
    hjust = -0.08, vjust = 1,
    fontface = "bold", size = 4.1, color = "#222222", family = "sans"
  ) +
  annotate(
    "text",
    x = -Inf, y = 115,
    label = "For disasters causing more\nthan $1 billion in losses.",
    hjust = -0.08, vjust = 1,
    size = 3.4, color = "#666666", family = "sans"
  ) +
  annotate(
    "text",
    x = -Inf, y = -20,
    label = "The Places in the U.S. Where Disaster Strikes Again and Again   The New York Times | Source: National Oceanic and Atmospheric Administration",
    hjust = -0.02, vjust = 0,
    size = 3.0, color = "#3b6ea8", family = "sans"
  )

print(p)

