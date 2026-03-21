"""
Centralized scoring rubrics for all evaluation methods.

This module is the single source of truth for scoring questions, keywords,
and total scores per task type. All evaluation methods (VLM judge, manual
evaluation, revisit export, etc.) read from here.
"""

# For annotations:
# 1. Precise: Is the annotation targetting the right visual element?
# 2. Visible: Is the expected clearly visible without overlap or blurriness?
# 3. Relevant: Is the annotation relevant to the annotation task?
# 4. Preservant: Is the original chart preserved while adding these annotations?
# 5. Consistent: Are the annotations stylistically consistent with the original chart design?

SCORING_RUBRICS: dict[str, list[dict]] = {
    "qa": [
        {
            "question": "How good is the answer?",
            "total_score": 10,
            "keyword": "Score",
        },
    ],
    "annotation": [
        {
            "question": "Is the annotation targeting the right visual element?",
            "total_score": 10,
            "keyword": "Precise",
        },
        {
            "question": "Is the expected clearly visible without overlap or blurriness?",
            "total_score": 10,
            "keyword": "Visible",
        },
        {
            "question": "Is the annotation relevant to the annotation task?",
            "total_score": 10,
            "keyword": "Relevant",
        },
        {
            "question": "Is the original chart preserved while adding these annotations?",
            "total_score": 10,
            "keyword": "Preservant",
        },
        {
            "question": "Are the annotations stylistically consistent with the original chart design?",
            "total_score": 10,
            "keyword": "Consistent",
        },
    ],
}


def get_rubric(task_type: str) -> list[dict]:
    """Return the rubric for a task type, defaulting to 'qa'."""
    return SCORING_RUBRICS.get(task_type, SCORING_RUBRICS["qa"])


def get_keywords(task_type: str) -> list[str]:
    """Return the scoring keywords for a task type."""
    return [q["keyword"] for q in get_rubric(task_type)]


def get_max_score_per_question(task_type: str) -> int:
    """Return the max score per question for a task type."""
    return get_rubric(task_type)[0]["total_score"]
