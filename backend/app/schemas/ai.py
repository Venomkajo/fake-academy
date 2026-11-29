"""AI-shaped API payloads (README cards S1/W9): questions about the
student's own grades and summaries of larger data sets.

No persistence: answers are stateless responses — the frontend keeps them
in page state until the user navigates away."""

import pydantic


class GradesQuestion(pydantic.BaseModel):
    """Body of POST /ai/grades-qa — one free-form question (Polish)."""

    question: str = pydantic.Field(min_length=1, max_length=1000)


class AiAnswer(pydantic.BaseModel):
    """Answer of POST /ai/grades-qa, grounded on the caller's grades only."""

    answer: str


class AiSummary(pydantic.BaseModel):
    """Payload of the W9 summary endpoints (POST /ai/…/summary)."""

    summary: str