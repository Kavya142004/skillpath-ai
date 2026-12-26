"""Turns a sentence into 384 numbers. Sentences with a similar meaning get similar numbers.

The network is all-MiniLM-L6-v2 (Apache 2.0), a small transformer that was trained on a billion pairs of sentences. I use the
ready weights, stored with 8 bits per number (23 MB instead of 90 MB).
"""

import unicodedata
from functools import cache
from pathlib import Path

import numpy as np
import onnxruntime

FOLDER = Path(__file__).parent / "artifacts"
MAX_PIECES = 128


@cache
def load_pieces() -> dict[str, int]:
    lines = (FOLDER / "pieces.txt").read_text(encoding="utf-8").splitlines()
    return {piece: number for number, piece in enumerate(lines)}


@cache
def load_network() -> onnxruntime.InferenceSession:
    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 2
    return onnxruntime.InferenceSession(
        FOLDER / "sentences.onnx", options, providers=["CPUExecutionProvider"]
    )


def split_words(text: str) -> list[str]:
    """Small letters without accents. Every punctuation mark is a word of its own."""
    text = unicodedata.normalize("NFD", text.lower())
    letters = []
    for letter in text:
        kind = unicodedata.category(letter)
        if kind == "Mn":
            continue
        is_mark = kind.startswith("P") or (letter.isascii() and not letter.isalnum())
        letters.append(f" {letter} " if is_mark and not letter.isspace() else letter)
    return "".join(letters).split()


def split_pieces(word: str) -> list[int]:
    """WordPiece: always take the longest piece that is in the list, "potholes" becomes "pot", "##holes"."""
    pieces, numbers, start = load_pieces(), [], 0
    if len(word) > 100:
        return [pieces["[UNK]"]]
    while start < len(word):
        end = len(word)
        while end > start:
            piece = ("##" if start else "") + word[start:end]
            if piece in pieces:
                break
            end -= 1
        if end == start:
            return [pieces["[UNK]"]]
        numbers.append(pieces[piece])
        start = end
    return numbers


def to_numbers(text: str) -> list[int]:
    pieces = load_pieces()
    numbers = [number for word in split_words(text) for number in split_pieces(word)]
    return [pieces["[CLS]"], *numbers[: MAX_PIECES - 2], pieces["[SEP]"]]


def embed(texts: list[str]) -> np.ndarray:
    """One row for each text. The length of a row is 1, so the dot product of two rows is their similarity."""
    result = []
    for start in range(0, len(texts), 32):
        rows = [to_numbers(text) for text in texts[start : start + 32]]
        ids = np.zeros((len(rows), max(map(len, rows))), np.int64)
        for i, row in enumerate(rows):
            ids[i, : len(row)] = row
        mask = (ids > 0).astype(np.int64)
        words = load_network().run(
            None, {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
        )[0]
        mean = (words * mask[..., None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
        result.append(mean / np.linalg.norm(mean, axis=1, keepdims=True))
    return np.concatenate(result).astype(np.float32)
