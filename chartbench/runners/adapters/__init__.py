"""
ChartBench Runner Adapters
"""

# Import adapters to register them with the factory
from . import ollama
from . import openai

__all__ = ['ollama', 'openai']

