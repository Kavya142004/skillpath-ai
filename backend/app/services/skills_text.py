"""Finds skills in a resume or a job description."""

import io
import re
from functools import lru_cache

from pypdf import PdfReader

from app.ml.catalog import SKILLS

MAX_PAGES = 15
# Short or common words are only accepted when they are written like the skill.
CASE_SENSITIVE = {"c": r"C", "r": r"R", "go": r"Go|Golang|golang", "swift": r"Swift", "express": r"Express(?:\.js|JS)?",
                  "rust": r"Rust", "assembly": r"Assembly(?= language|,|;|$)", "spring": r"Spring(?: ?Boot)?",
                  "dart": r"Dart|Flutter|flutter"}  # fmt: skip


class ResumeError(Exception):
    """The file cannot be read. The message is shown to the user."""


@lru_cache
def patterns() -> dict[str, re.Pattern]:
    result = {}
    for skill in SKILLS.values():
        # Letters, digits, + and # around a match mean that it is part of another word: the C
        # in C++ is not the language C.
        around = r"(?<![\w+#.-])(?:{})(?![\w+#]|\.\w|-\w)"
        if skill.id in CASE_SENSITIVE:
            result[skill.id] = re.compile(around.format(CASE_SENSITIVE[skill.id]))
        else:
            names = sorted({skill.name.lower(), *skill.aliases}, key=len, reverse=True)
            words = "|".join(re.escape(name) for name in names)
            result[skill.id] = re.compile(around.format(words), re.IGNORECASE)
    return result


def find_skills(text: str) -> list[str]:
    return [skill for skill, pattern in patterns().items() if pattern.search(text)]


def read_pdf(data: bytes) -> str:
    try:
        reader = PdfReader(io.BytesIO(data))
        text = "\n".join(page.extract_text() for page in reader.pages[:MAX_PAGES])
    except Exception as error:
        raise ResumeError("The PDF is damaged or protected with a password.") from error
    if len(text.strip()) < 30:
        raise ResumeError("The PDF has no text. It may be a scanned picture.")
    return text
