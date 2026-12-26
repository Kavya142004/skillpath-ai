"""How well does the sentence network find the line of a resume that fits to a requirement of a job?

    python -m ml.test_matching

requirement_pairs.csv has 30 requirements. For each one I wrote a line that covers it with other words, and a line about
something else. The network was not trained with them. The question is hard on purpose: which of the 60 lines is the
right one? The limit comes from the first half of the requirements and is tested with the second half.
"""

import json

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer

from app.ml.sentences import embed

OUTPUT = "app/ml/artifacts/matching.json"


def measure(similarity: np.ndarray, answers: np.ndarray) -> dict:
    """similarity has one row for each requirement and one column for each line of the resumes."""
    count = len(similarity)
    right = similarity[np.arange(count), answers]
    others = similarity.copy()
    others[np.arange(count), answers] = -1
    best_other = others.max(axis=1)
    half = count // 2
    limits = np.arange(0.05, 0.7, 0.01)
    scores = [(right[:half] >= v).mean() + (best_other[:half] < v).mean() for v in limits]
    limit = limits[int(np.argmax(scores))]
    return {
        "best_of_60": round(float((right > best_other).mean()), 3),
        "limit": round(float(limit), 2),
        "covered_found": round(float((right[half:] >= limit).mean()), 3),
        "missing_found": round(float((best_other[half:] < limit).mean()), 3),
    }


def main() -> None:
    pairs = pd.read_csv("ml/requirement_pairs.csv")
    lines = pairs["resume_line"].tolist()
    requirements = pairs["requirement"].iloc[::2].tolist()
    answers = np.arange(0, len(pairs), 2)
    words = TfidfVectorizer(stop_words="english").fit(requirements + lines)
    result = {
        "requirements": len(requirements),
        "sentences": measure(embed(requirements) @ embed(lines).T, answers),
        "same_words": measure(
            (words.transform(requirements) @ words.transform(lines).T).toarray(), answers
        ),
    }
    with open(OUTPUT, "w") as file:
        json.dump(result, file, indent=1)
    print(json.dumps(result, indent=1))


if __name__ == "__main__":
    main()
