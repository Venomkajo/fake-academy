"""Feedback domain module (/feedback): students' anonymous lesson ratings (S5), the teacher's anonymized view (W7)."""

import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_roles
from app.models.feedback import Feedback
from app.models.group_membership import GroupMembership
from app.models.lesson_topic import LessonTopic
from app.models.subject import Subject
from app.models.teaching_assignment import TeachingAssignment
from app.models.user import User, UserRole

from app.schemas.feedback import (
    FeedbackCreate,
    FeedbackForTeacher,
    FeedbackPublic,
    FeedbackTopic,
)

router = APIRouter(prefix="/feedback", tags=["feedback"])


@router.get("/topics", response_model=list[FeedbackTopic])
def my_topics(
    student: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
) -> list[FeedbackTopic]:
    """Return the calling student's lesson topics with their rated state."""
    # Every topic of every assignment whose group the student belongs to —
    # the same join chain as /grades/me, cut at LessonTopic instead of Grade.
    rows = db.execute(
        sa.select(LessonTopic, Subject.name)
        .join(TeachingAssignment, TeachingAssignment.id == LessonTopic.assignment_id)
        .join(Subject, Subject.id == TeachingAssignment.subject_id)
        .join(GroupMembership, GroupMembership.group_id == TeachingAssignment.group_id)
        .where(GroupMembership.student_id == student.id)
        .order_by(Subject.name, LessonTopic.lesson_date.desc())
    ).all()

    # Topics the caller already rated — one flat query, no per-topic lookups.
    rated_ids = set(
        db.scalars(sa.select(Feedback.topic_id).where(Feedback.author_id == student.id))
    )

    return [
        FeedbackTopic(
            id=topic.id,
            topic=topic.topic,
            lesson_date=topic.lesson_date,
            subject_name=subject_name,
            already_rated=topic.id in rated_ids,
        )
        for topic, subject_name in rows
    ]


@router.post("", response_model=FeedbackPublic, status_code=201)
def add_feedback(
    body: FeedbackCreate,
    student: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
) -> FeedbackPublic:
    """Store the calling student's anonymous comment for one lesson topic."""
    # The topic must belong to an assignment of one of the student's groups —
    # otherwise a topic id from another group would let anyone rate anything.
    is_member = (
        db.scalar(
            sa.select(LessonTopic.id)
            .join(TeachingAssignment, TeachingAssignment.id == LessonTopic.assignment_id)
            .join(GroupMembership, GroupMembership.group_id == TeachingAssignment.group_id)
            .where(
                LessonTopic.id == body.topic_id,
                GroupMembership.student_id == student.id,
            )
        )
        is not None
    )
    if not is_member:
        raise HTTPException(
            status_code=404, detail=f"Nie znaleziono (temat id={body.topic_id})"
        )

    feedback = Feedback(
        topic_id=body.topic_id,
        author_id=student.id,
        content=body.content,
    )
    db.add(feedback)
    try:
        db.commit()
    except sa.exc.IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Opinia dla tego tematu została już wystawiona"
        )
    db.refresh(feedback)
    # FeedbackPublic has no author fields — the response cannot leak one.
    return FeedbackPublic.model_validate(feedback)


@router.get("/teaching", response_model=list[FeedbackForTeacher])
def teacher_feedback(
    teacher: User = Depends(require_roles(UserRole.TEACHER)),
    db: Session = Depends(get_db),
) -> list[FeedbackForTeacher]:
    """Return the anonymous feedback on the calling teacher's lessons."""
    # Feedback → its topic → the assignment → the subject name, cut to the
    # caller's assignments. author_id is deliberately NOT selected — the
    # whole point of W7 is that the teacher cannot see who wrote what.
    rows = db.execute(
        sa.select(Feedback, LessonTopic, Subject.name)
        .join(LessonTopic, LessonTopic.id == Feedback.topic_id)
        .join(TeachingAssignment, TeachingAssignment.id == LessonTopic.assignment_id)
        .join(Subject, Subject.id == TeachingAssignment.subject_id)
        .where(TeachingAssignment.teacher_id == teacher.id)
        .order_by(Subject.name, LessonTopic.lesson_date.desc(), Feedback.created_at.desc())
    ).all()
    return [
        FeedbackForTeacher(
            id=feedback.id,
            content=feedback.content,
            topic=topic.topic,
            lesson_date=topic.lesson_date,
            subject_name=subject_name,
            created_at=feedback.created_at,
        )
        for feedback, topic, subject_name in rows
    ]