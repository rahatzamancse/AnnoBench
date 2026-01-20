# Patent applications – grouped bar chart (ggplot2)

library(ggplot2)
library(dplyr)

df <- tibble::tribble(
  ~year, ~country, ~value,
  2000, "China", 0.01,  2000, "U.S.", 0.26,
  2001, "China", 0.02,  2001, "U.S.", 0.29,
  2002, "China", 0.04,  2002, "U.S.", 0.30,
  2003, "China", 0.06,  2003, "U.S.", 0.31,
  2004, "China", 0.09,  2004, "U.S.", 0.33,
  2005, "China", 0.13,  2005, "U.S.", 0.35,
  2006, "China", 0.16,  2006, "U.S.", 0.39,
  2007, "China", 0.20,  2007, "U.S.", 0.42,
  2008, "China", 0.25,  2008, "U.S.", 0.42,
  2009, "China", 0.28,  2009, "U.S.", 0.42,
  2010, "China", 0.34,  2010, "U.S.", 0.45,
  2011, "China", 0.48,  2011, "U.S.", 0.47,
  2012, "China", 0.62,  2012, "U.S.", 0.50,
  2013, "China", 0.80,  2013, "U.S.", 0.53,
  2014, "China", 0.90,  2014, "U.S.", 0.54,
  2015, "China", 1.06,  2015, "U.S.", 0.55,
  2016, "China", 1.30,  2016, "U.S.", 0.56,
  2017, "China", 1.35,  2017, "U.S.", 0.56,
  2018, "China", 1.52,  2018, "U.S.", 0.56,
  2019, "China", 1.38,  2019, "U.S.", 0.58,
  2020, "China", 1.47,  2020, "U.S.", 0.56
)

df <- df %>%
  mutate(
    country = factor(country, levels = c("China", "U.S.")),
    year_f = factor(year, levels = sort(unique(year)))
  )

p <- ggplot(df, aes(x = year_f, y = value, fill = country)) +
  geom_col(
    position = position_dodge2(width = 0.8, padding = 0.12, preserve = "single"),
    width = 0.72
  ) +
  scale_fill_manual(values = c("China" = "#ef3b3a", "U.S." = "#0b74b8")) +
  scale_y_continuous(
    limits = c(0, 1.5),
    breaks = c(0, 0.5, 1.0, 1.5),
    labels = function(x) sprintf("%.1f", x),
    expand = c(0, 0)
  ) +
  scale_x_discrete(
    breaks = c("2000", "2010", "2020"),
    labels = c("2000", "2010", "2020"),
    expand = c(0.01, 0.01)
  ) +
  labs(title = "Patent applications") +
  annotate(
    "text",
    x = 0.5, y = 1.5,
    label = "1.5 million",
    hjust = 0, vjust = -0.4,
    size = 3.5, colour = "#7a7a7a"
  ) +
  annotate(
    "text",
    x = 0.5, y = 0,
    label = "Source: WIPO IP Facts and Figures",
    hjust = 0, vjust = -2.2,
    size = 3.5, colour = "#9a9a9a"
  ) +
  guides(
    fill = guide_legend(
      title = NULL,
      direction = "vertical",
      override.aes = list(size = 6)
    )
  ) +
  theme_minimal(base_family = "sans") +
  theme(
    plot.title = element_text(face = "bold", size = 18, hjust = 0),
    plot.margin = margin(t = 18, r = 16, b = 18, l = 16),

    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "#e6e6e6", linewidth = 0.6),

    axis.title = element_blank(),
    axis.text.x = element_text(color = "#6e6e6e", size = 10),
    axis.text.y = element_text(color = "#6e6e6e", size = 10),
    axis.ticks = element_blank(),

    legend.position = c(0.13, 0.86),
    legend.justification = c(0, 1),
    legend.text = element_text(size = 11, color = "#3a3a3a"),
    legend.key.height = unit(0.55, "cm"),
    legend.key.width = unit(0.55, "cm"),
    legend.background = element_blank()
  ) +
  coord_cartesian(clip = "off")

print(p)

