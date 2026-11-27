"""Feedback-shaped API payloads (README cards S5/W7): rateable lesson topics, the anonymous comments themselves."""

import datetime

import pydantic


class FeedbackTopic(pydantic.BaseModel):
    """One lesson topic the calling student may rate, with its subject and rated state."""

    id: int
    topic: str
    lesson_date: datetime.date
    subject_name: str
    already_rated: bool


class FeedbackCreate(pydantic.BaseModel):
    """Body of POST /feedback — one comment for one lesson topic."""

    topic_id: int
    content: str = pydantic.Field(min_length=1, max_length=2000)


class FeedbackPublic(pydantic.BaseModel):
    """A stored comment as the API may ever return it: content and date only.

    Deliberately NO author fields (not even the id) — README W7 forbids any
    author data in responses, so the shape itself is the guarantee.
    """

    model_config = pydantic.ConfigDict(from_attributes=True)

    id: int
    content: str
    created_at: datetime.datetime


class FeedbackForTeacher(pydantic.BaseModel):
    """One feedback row of the teacher's view: content, topic and dates only."""

    id: int
    content: str
    topic: str
    lesson_date: datetime.date
    subject_name: str
    created_at: datetime.datetime