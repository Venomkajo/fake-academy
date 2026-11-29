"""AI domain module (/ai): README cards S1 (student grades Q&A) and W9
(summaries of grades, feedback and message threads).

Every route grounds the model ONLY on rows the caller may already see —
the same join chains and guards as the corresponding read endpoints:

- POST /ai/grades-qa           student, grounded on GET /grades/me's rows,
- POST /ai/grades-sheet/{id}/summary   teacher, guarded like /grades/assignment/{id}/sheet,
- POST /ai/feedback/summary    teacher, grounded on /feedback/teaching's rows,
- POST /ai/messages/{id}/summary  caller + partner, messages exchanged with
  that partner only (the thread participation guard of /messages).

No persistence: answers live in the frontend's page state until the user
navigates away — every request is a fresh model call (the minimal W9 scope
the project asked for; a cache can be layered on later without touching
the callers).

All prompt texts live in app.ai_prompts — this module only builds the
grounding snapshots and fills the templates.
"""

import datetime

import sqlalchemy as sa
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.ai_client import chat_completion, require_ai_config
from app.database import get_db
from app.deps import require_roles
from app.models.feedback import Feedback
from app.models.grade import Grade
from app.models.grade_category import GradeCategory
from app.models.lesson_topic import LessonTopic
from app.models.message import Message
from app.models.student_group import StudentGroup
from app.models.subject import Subject
from app.models.teaching_assignment import TeachingAssignment
from app.models.user import User, UserRole

from app.ai_prompts import (
    FEEDBACK_INSTRUCTION,
    GRADES_QA_SYSTEM,
    GRADES_QA_USER,
    GRADE_SHEET_INSTRUCTION,
    MESSAGE_THREAD_INSTRUCTION,
    SUMMARY_GROUNDING,
    SUMMARY_SYSTEM,
)
from app.schemas.ai import AiAnswer, AiSummary, GradesQuestion

router = APIRouter(prefix="/ai", tags=["ai"])

# Hard input limits (README W9 "the harder part"): the grounding snapshot
# never grows past these, so the model call (and its cost) stays bounded
# no matter how much data accumulates.
MAX_FEEDBACK_ROWS = 200
MAX_THREAD_MESSAGES = 200


# --- shared helpers ---------------------------------------------------------


def _date_str(value: datetime.datetime | datetime.date) -> str:
    """One date format everywhere in grounding text (ISO, date part only)."""
    return value.strftime("%Y-%m-%d")


def _summary_chat(system: str, instruction: str, grounding: list[str]) -> AiSummary:
    """One W9 model call: instruction + grounding snapshot → summary."""
    user_prompt = SUMMARY_GROUNDING.format(
        instruction=instruction,
        data="\n".join(grounding),
    )
    return AiSummary(summary=chat_completion(system, user_prompt))


def _participates(db: Session, caller: User, partner_id: int) -> bool:
    """True when the caller has exchanged private messages with `partner_id`."""
    return (
        db.scalar(
            sa.select(Message.id).where(
                sa.or_(
                    sa.and_(Message.sender_id == caller.id,
                            Message.recipient_id == partner_id),
                    sa.and_(Message.sender_id == partner_id,
                            Message.recipient_id == caller.id),
                )
            ).limit(1)
        )
        is not None
    )


# --- S1: student grades Q&A ------------------------------------------------


@router.post("/grades-qa", response_model=AiAnswer)
def grades_qa(
    body: GradesQuestion,
    student: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
) -> AiAnswer:
    """Answer one question about the calling student's own grades (S1)."""
    require_ai_config()

    # The same join chain as GET /grades/me — nothing the caller could not
    # already read themselves; other students' grades never enter the prompt.
    rows = db.execute(
        sa.select(Grade, GradeCategory, TeachingAssignment, Subject, StudentGroup, User)
        .join(GradeCategory, GradeCategory.id == Grade.category_id)
        .join(TeachingAssignment, TeachingAssignment.id == GradeCategory.assignment_id)
        .join(Subject, Subject.id == TeachingAssignment.subject_id)
        .join(StudentGroup, StudentGroup.id == TeachingAssignment.group_id)
        .join(User, User.id == TeachingAssignment.teacher_id)
        .where(Grade.student_id == student.id)
        .order_by(Subject.name, StudentGroup.name, GradeCategory.name)
    ).all()

    if not rows:
        raise HTTPException(
            status_code=400,
            detail="Nie masz jeszcze żadnych ocen — nie ma o co pytać",
        )

    grades_lines = [
        f"- {subject.name} (grupa {group.name}, prowadzący {teacher.first_name} "
        f"{teacher.last_name}): kategoria „{category.name}”, waga "
        f"{category.weight}%, ocena: "
        f"{grade.value if grade.value is not None else grade.symbol}, "
        f"wystawiona {_date_str(grade.created_at)}"
        for grade, category, _assignment, subject, group, teacher in rows
    ]

    user_prompt = GRADES_QA_USER.format(
        question=body.question.strip(),
        grades="\n".join(grades_lines),
    )
    return AiAnswer(answer=chat_completion(GRADES_QA_SYSTEM, user_prompt))


# --- W9: teacher grade-sheet summary -----------------------------------------


@router.post("/grades-sheet/{assignment_id}/summary", response_model=AiSummary)
def grade_sheet_summary(
    assignment_id: int,
    teacher: User = Depends(require_roles(UserRole.TEACHER)),
    db: Session = Depends(get_db),
) -> AiSummary:
    """Summarize one of the caller's gradebooks (grade sheet per assignment)."""
    # Same guard as GET /grades/assignment/{id}/sheet: 404 missing assignment,
    # 403 when it exists but is not the caller's.
    assignment = db.get(TeachingAssignment, assignment_id)
    if assignment is None:
        raise HTTPException(
            status_code=404, detail=f"Nie znaleziono (przypisanie id={assignment_id})"
        )
    if assignment.teacher_id != teacher.id:
        raise HTTPException(status_code=403, detail="To przypisanie nie jest Twoje")

    subject = db.get(Subject, assignment.subject_id)
    group = db.get(StudentGroup, assignment.group_id)

    categories = db.scalars(
        sa.select(GradeCategory)
        .where(GradeCategory.assignment_id == assignment.id)
        .order_by(GradeCategory.id)
    ).all()

    grades = db.execute(
        sa.select(Grade, User)
        .join(User, User.id == Grade.student_id)
        .join(GradeCategory, GradeCategory.id == Grade.category_id)
        .where(GradeCategory.assignment_id == assignment.id)
        .order_by(User.last_name, User.first_name)
    ).all()

    if not categories or not grades:
        raise HTTPException(
            status_code=400,
            detail="Ten dziennik nie ma jeszcze kategorii ani ocen — nie ma co podsumowywać",
        )

    grounding = [
        f"Przedmiot: {subject.name if subject else '?'}, grupa: {group.name if group else '?'}",
        "Kategorie ocen: "
        + ", ".join(f"„{c.name}” waga {c.weight}%" for c in categories),
        "Oceny (student — kategoria — wartość):",
    ]
    # Category names by id — one small lookup table instead of a per-line query.
    category_names = {c.id: c.name for c in categories}
    grounding += [
        f"- {student.last_name} {student.first_name} — "
        f"{category_names.get(grade.category_id, '?')}: "
        f"{grade.value if grade.value is not None else grade.symbol}"
        for grade, student in grades
    ]

    return _summary_chat(
        SUMMARY_SYSTEM,
        GRADE_SHEET_INSTRUCTION,
        grounding,
    )


# --- W9: teacher feedback summary ---------------------------------------------


@router.post("/feedback/summary", response_model=AiSummary)
def feedback_summary(
    teacher: User = Depends(require_roles(UserRole.TEACHER)),
    db: Session = Depends(get_db),
) -> AiSummary:
    """Summarize the anonymous feedback on the calling teacher's lessons."""
    # The same rows GET /feedback/teaching returns — no author data ever
    # enters the prompt (author_id is deliberately not selected).
    rows = db.execute(
        sa.select(Feedback, LessonTopic, Subject.name)
        .join(LessonTopic, LessonTopic.id == Feedback.topic_id)
        .join(TeachingAssignment, TeachingAssignment.id == LessonTopic.assignment_id)
        .join(Subject, Subject.id == TeachingAssignment.subject_id)
        .where(TeachingAssignment.teacher_id == teacher.id)
        .order_by(Subject.name, LessonTopic.lesson_date.desc(), Feedback.created_at.desc())
    ).all()

    if not rows:
        raise HTTPException(
            status_code=400,
            detail="Nie masz jeszcze żadnych opinii — nie ma co podsumowywać",
        )
    if len(rows) > MAX_FEEDBACK_ROWS:
        rows = rows[:MAX_FEEDBACK_ROWS]

    grounding = ["Opinie studentów (anonimowe):"]
    grounding += [
        f"- [{subject_name} | {_date_str(topic.lesson_date)} | temat: {topic.topic}] "
        f"{feedback.content}"
        for feedback, topic, subject_name in rows
    ]
    if len(rows) == MAX_FEEDBACK_ROWS:
        grounding.append(
            f"(pokazano najwyżej {MAX_FEEDBACK_ROWS} najnowszych opinii)"
        )

    return _summary_chat(
        SUMMARY_SYSTEM,
        FEEDBACK_INSTRUCTION,
        grounding,
    )


# --- W9: message-thread summary ------------------------------------------------


@router.post("/messages/{partner_id}/summary", response_model=AiSummary)
def message_thread_summary(
    partner_id: int,
    caller: User = Depends(require_roles(UserRole.STUDENT, UserRole.TEACHER)),
    db: Session = Depends(get_db),
) -> AiSummary:
    """Summarize the caller's private message thread with one other user."""
    partner = db.get(User, partner_id)
    if partner is None:
        raise HTTPException(
            status_code=404, detail=f"Nie znaleziono (użytkownik id={partner_id})"
        )
    # Only the conversation the caller participates in — same guard as
    # GET /messages, so nobody can summarize someone else's thread.
    if not _participates(db, caller, partner_id):
        raise HTTPException(
            status_code=403,
            detail="Nie masz wątku wiadomości z tym użytkownikiem",
        )

    messages = db.scalars(
        sa.select(Message)
        .where(
            sa.or_(
                sa.and_(Message.sender_id == caller.id,
                        Message.recipient_id == partner_id),
                sa.and_(Message.sender_id == partner_id,
                        Message.recipient_id == caller.id),
            )
        )
        .order_by(Message.created_at.desc(), Message.id.desc())
        .limit(MAX_THREAD_MESSAGES)
    ).all()

    if not messages:
        raise HTTPException(
            status_code=400, detail="Ten wątek jest pusty — nie ma co podsumowywać"
        )

    grounding = [
        f"Wątek wiadomości prywatnych: "
        f"{caller.first_name} {caller.last_name} (Ty) oraz "
        f"{partner.first_name} {partner.last_name}, od najnowszej:"
    ]
    for message in reversed(messages):  # oldest first for readability
        sender = "ja" if message.sender_id == caller.id else partner.first_name
        title = f" „{message.title}”" if message.title else ""
        grounding.append(
            f"- [{_date_str(message.created_at)}] {sender}{title}: {message.content}"
        )

    return _summary_chat(
        SUMMARY_SYSTEM,
        MESSAGE_THREAD_INSTRUCTION,
        grounding,
    )