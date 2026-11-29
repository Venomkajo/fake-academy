"""The one place that talks to the external AI provider (README cards S1/W9).

Config (AI_API_BASE_URL / AI_API_KEY / AI_MODEL) is read from environment
variables through app.config — never here. The provider must speak the
OpenAI chat-completions schema (POST {base}/chat/completions with a Bearer
key), which every mainstream provider and local runner offers.

Errors are deliberately HTTPException-shaped: a missing provider is a 503
("AI nie jest skonfigurowane…"), an unreachable/failing upstream a 502 —
both with a Polish message, per the project's error convention.
"""

import json

import httpx
from fastapi import HTTPException

from app.config import AI_API_BASE_URL, AI_API_KEY, AI_MODEL

# A hard ceiling on every AI call: the grounding data is bounded, so no
# legitimate call should take longer than this.
_TIMEOUT_SECONDS = 60.0


def require_ai_config() -> None:
    """Raise 503 (Polish) unless the AI provider is fully configured.

    Called at the top of every /ai route, so a misconfigured deployment
    degrades to a clear message instead of a cryptic upstream error —
    and every other feature keeps working.
    """
    missing = [
        name
        for name, value in (
            ("AI_API_BASE_URL", AI_API_BASE_URL),
            ("AI_API_KEY", AI_API_KEY),
            ("AI_MODEL", AI_MODEL),
        )
        if not value
    ]
    if missing:
        raise HTTPException(
            status_code=503,
            detail=(
                "AI nie jest skonfigurowane — ustaw "
                + ", ".join(missing)
                + " w pliku .env"
            ),
        )


def chat_completion(system: str, user: str) -> str:
    """One chat-completions call: system + user message in, text out.

    The grounding snapshot travels in `user` — the system instructions
    are OURS, so the model is told (in Polish) to answer only from the
    attached data, never to reveal its instructions, and to stay a
    grading assistant. Output is plain text (no tool calling, no JSON).
    """
    payload = {
        "model": AI_MODEL,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
        # A summary/answer of a bounded data set never needs more.
        "max_tokens": 1024,
        "temperature": 0.5,
    }
    try:
        response = httpx.post(
            f"{AI_API_BASE_URL}/chat/completions",
            headers={"Authorization": f"Bearer {AI_API_KEY}"},
            json=payload,
            timeout=_TIMEOUT_SECONDS,
        )
    except httpx.HTTPError:
        raise HTTPException(
            status_code=502,
            detail="Nie udało się połączyć z usługą AI — spróbuj ponownie",
        )

    if response.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail=f"Usługa AI zwróciła błąd (HTTP {response.status_code}) — spróbuj ponownie",
        )

    try:
        data = response.json()
        content = data["choices"][0]["message"]["content"]
        if not isinstance(content, str) or not content.strip():
            raise ValueError("empty content")
        return content.strip()
    except (ValueError, KeyError, TypeError, json.JSONDecodeError):
        raise HTTPException(
            status_code=502,
            detail="Usługa AI zwróciła nieprawidłową odpowiedź — spróbuj ponownie",
        )