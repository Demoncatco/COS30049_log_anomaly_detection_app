# Unit tests for services/vector_store.py. They use small synthetic vectors, so they
# run without the embedding GGUF.

import hashlib
import sqlite3
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from services.vector_store import (
    EmbeddingDimensionError,
    NumpySQLiteVectorStore,
    VectorRecord,
    VectorStoreFullError,
)

DIM = 8


def unit(*values: float) -> np.ndarray:
    vec = np.zeros(DIM, dtype=np.float32)
    vec[: len(values)] = values
    return vec / np.linalg.norm(vec)


def record(file_path: str, index: int, text: str, kind: str = "chunk") -> VectorRecord:
    return VectorRecord(
        file_path=file_path,
        chunk_index=index,
        text=text,
        content_hash=hashlib.sha256(text.encode()).hexdigest(),
        kind=kind,
    )


@pytest.fixture
def store(tmp_path):
    s = NumpySQLiteVectorStore("test-model", DIM, db_path=tmp_path / "vectors.sqlite3")
    yield s
    s.close()


def test_search_returns_nearest_first(store):
    store.add(
        [record("a.log", 0, "x axis"), record("a.log", 1, "y axis"), record("b.log", 0, "mostly x")],
        np.vstack([unit(1, 0), unit(0, 1), unit(0.9, 0.1)]),
    )
    hits = store.search(unit(1, 0), k=2)
    assert [h.text for h in hits] == ["x axis", "mostly x"]
    assert hits[0].score == pytest.approx(1.0, abs=1e-4)


def test_vectors_are_normalised_on_insert(store):
    store.add([record("a.log", 0, "long vector")], (unit(1, 0) * 50).reshape(1, -1))
    assert store.search(unit(1, 0), k=1)[0].score == pytest.approx(1.0, abs=1e-4)


def test_duplicates_in_same_file_are_ignored(store):
    added_first = store.add([record("a.log", 0, "same text")], unit(1, 0).reshape(1, -1))
    added_again = store.add([record("a.log", 5, "same text")], unit(1, 0).reshape(1, -1))
    assert (added_first, added_again) == (1, 0)
    assert store.count() == 1


def test_same_text_in_different_files_is_kept(store):
    store.add([record("a.log", 0, "same text"), record("b.log", 0, "same text")],
              np.vstack([unit(1, 0), unit(1, 0)]))
    assert store.count() == 2


def test_filters_by_file_and_kind(store):
    store.add(
        [record("a.log", 0, "chunk a"), record("b.log", 0, "chunk b"),
         record("b.log", 1, "session b", kind="session")],
        np.vstack([unit(1, 0), unit(1, 0.1), unit(1, 0.2)]),
    )
    assert {h.file_path for h in store.search(unit(1, 0), k=5, file_path="b.log")} == {"b.log"}
    assert [h.text for h in store.search(unit(1, 0), k=5, kind="session")] == ["session b"]
    with pytest.raises(ValueError):
        store.search(unit(1, 0), kind="anything-else")


def test_delete_by_file_removes_vectors_and_hash(store):
    store.add([record("a.log", 0, "keep"), record("b.log", 0, "drop")], np.vstack([unit(1, 0), unit(0, 1)]))
    store.set_file_hash("b.log", "abc")
    assert store.delete_by_file("b.log") == 1
    assert store.count() == 1
    assert store.get_file_hash("b.log") is None
    assert all(h.file_path == "a.log" for h in store.search(unit(0, 1), k=5))


def test_index_survives_restart(tmp_path):
    db = tmp_path / "vectors.sqlite3"
    first = NumpySQLiteVectorStore("test-model", DIM, db_path=db)
    first.add([record("a.log", 0, "persisted")], unit(0, 1).reshape(1, -1))
    first.set_file_hash("a.log", "hash-1")
    first.close()

    second = NumpySQLiteVectorStore("test-model", DIM, db_path=db)
    assert second.count() == 1
    assert second.get_file_hash("a.log") == "hash-1"
    assert second.search(unit(0, 1), k=1)[0].text == "persisted"
    second.close()


def test_changing_embedding_model_clears_index(tmp_path):
    db = tmp_path / "vectors.sqlite3"
    old = NumpySQLiteVectorStore("model-v1", DIM, db_path=db)
    old.add([record("a.log", 0, "old vectors")], unit(1, 0).reshape(1, -1))
    old.set_file_hash("a.log", "hash-1")
    old.close()

    new = NumpySQLiteVectorStore("model-v2", DIM, db_path=db)
    assert new.count() == 0
    assert new.get_file_hash("a.log") is None
    new.close()


def test_rejects_wrong_dimension_and_nan(store):
    with pytest.raises(EmbeddingDimensionError):
        store.add([record("a.log", 0, "short")], np.ones((1, DIM - 1), dtype=np.float32))
    bad = unit(1, 0).copy()
    bad[0] = np.nan
    with pytest.raises(EmbeddingDimensionError):
        store.add([record("a.log", 0, "nan")], bad.reshape(1, -1))
    assert store.count() == 0


def test_capacity_limit(tmp_path):
    small = NumpySQLiteVectorStore("test-model", DIM, db_path=tmp_path / "v.sqlite3", max_vectors=2)
    small.add([record("a.log", 0, "one"), record("a.log", 1, "two")], np.vstack([unit(1, 0), unit(0, 1)]))
    with pytest.raises(VectorStoreFullError):
        small.add([record("a.log", 2, "three")], unit(1, 1).reshape(1, -1))
    assert small.count() == 2
    small.close()


def test_sql_metacharacters_are_stored_as_plain_data(store):
    """Hostile paths and text are stored as plain data."""
    nasty_path = "x'); DROP TABLE documents; --.log"
    nasty_text = "' OR '1'='1 -- 081109 INFO dfs.DataNode"
    store.add([record(nasty_path, 0, nasty_text), record("a.log", 0, "normal")],
              np.vstack([unit(1, 0), unit(0, 1)]))

    hits = store.search(unit(1, 0), k=1, file_path=nasty_path)
    assert hits[0].file_path == nasty_path and hits[0].text == nasty_text
    assert store.count() == 2
    assert store.delete_by_file("' OR '1'='1") == 0
    assert store.count() == 2


def test_k_is_capped(store):
    store.add([record("a.log", i, f"line {i}") for i in range(60)],
              np.random.default_rng(0).normal(size=(60, DIM)).astype(np.float32))
    assert len(store.search(unit(1, 0), k=1000)) == 50


def test_index_file_is_owner_only(tmp_path):
    if sys.platform.startswith("win"):
        pytest.skip("POSIX permission bits do not apply on Windows")
    s = NumpySQLiteVectorStore("test-model", DIM, db_path=tmp_path / "idx" / "v.sqlite3")
    s.add([record("a.log", 0, "x")], unit(1, 0).reshape(1, -1))
    assert (tmp_path / "idx").stat().st_mode & 0o077 == 0
    assert (tmp_path / "idx" / "v.sqlite3").stat().st_mode & 0o077 == 0
    s.close()


def test_every_statement_is_parameterised():
    """The only formatted SQL is the placeholder list in search()."""
    source = (Path(__file__).resolve().parents[1] / "services" / "vector_store.py").read_text(encoding="utf-8")
    assert source.count('f"""') == 1
    assert "WHERE id IN ({placeholders})" in source
    assert "% (" not in source and ".format(" not in source


def test_store_rejects_unknown_kind_on_add(store):
    with pytest.raises(ValueError):
        store.add([record("a.log", 0, "x", kind="executable")], unit(1, 0).reshape(1, -1))


def test_sqlite_schema_has_unique_constraint(tmp_path):
    s = NumpySQLiteVectorStore("test-model", DIM, db_path=tmp_path / "v.sqlite3")
    s.close()
    conn = sqlite3.connect(tmp_path / "v.sqlite3")
    sql = conn.execute("SELECT sql FROM sqlite_master WHERE name='documents'").fetchone()[0]
    conn.close()
    assert "UNIQUE (file_path, kind, content_hash)" in sql