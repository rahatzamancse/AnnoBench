#!/usr/bin/env Rscript

library(ggplot2)

data <- data.frame(
  category = c("Product A", "Product B", "Product C", "Product D", "Product E"),
  value = c(45, 78, 32, 91, 56)
)

p <- ggplot(data, aes(x = category, y = value)) +
  geom_bar(stat = "identity", fill = "steelblue") +
  labs(
    title = "Product Sales Comparison",
    x = "Product",
    y = "Sales Value"
  ) +
  theme_minimal() +
  theme(
    plot.title = element_text(hjust = 0, size = 14),
    panel.grid.major.x = element_blank(),
    panel.grid.minor = element_blank(),
    panel.grid.major.y = element_line(color = "gray90")
  )

print(p)