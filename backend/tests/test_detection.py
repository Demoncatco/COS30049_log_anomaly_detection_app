# Tests for the shared HDFS parsing, model integrity check, detection service, explanations,
# agent tools and /api/analysis endpoints. The HDFS log is rendered from 200 real Loghub
# sessions (hdfs_sessions_sample.csv), so the models see realistic event sequences.

import csv
import json
import shutil

import anyio
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from core.errors import register_error_handlers
from core.model_integrity import ModelIntegrityError, write_manifest
from hdfs_synth import TEMPLATES, load_sample, render_log
from services.actions import MAX_RESULT_CHARS, UnifiedActionManager, compact_json
from services.detection import (
    MODELS_DIR, REQUIRED_FILES, AnalysisBusyError, DetectionService, analyse_lines, load_models,
)
from services.explain import MAX_EXPLANATION_CHARS, explain_session, summarise_file
from services.hdfs_parsing import TemplateMatcher, build_sessions, extract, load_templates


@pytest.fixture(scope="module")
def bundle():
    return load_models()


@pytest.fixture(scope="module")
def sample_rows():
    return load_sample()


@pytest.fixture(scope="module")
def log_text(sample_rows):
    return render_log(sample_rows)


@pytest.fixture
def vault(tmp_path, log_text):
    path = tmp_path / "vault"
    path.mkdir()
    (path / "hdfs.log").write_text(log_text, encoding="utf-8")
    (path / "web.log").write_text('127.0.0.1 - - [10/Oct/2026:13:55:36 +1100] "GET / HTTP/1.1" 200 2326\n' * 30, encoding="utf-8")
    return path


@pytest.fixture(scope="module")
def analysis(bundle, log_text):
    return analyse_lines(iter(log_text.splitlines(True)), "hdfs.log", "hash", "hdfs", bundle)


# --- the server parses exactly like the validated CLI ------------------------------------

def test_server_sessions_and_features_match_the_cli(tmp_path, log_text):
    from tools.cli_cleaner import DefaultPreset, clean
    from tools.cli_features import build as build_features
    from tools.cli_sessions import build as build_cli_sessions

    raw = tmp_path / "raw.log"
    raw.write_text(log_text, encoding="utf-8")
    clean(input_file=raw, output_file=tmp_path / "lines.csv", preset=DefaultPreset.HDFS, keywords=["blk_"])
    build_cli_sessions(input_file=tmp_path / "lines.csv", templates=TEMPLATES, output_file=tmp_path / "s.csv",
                       labels_file=None, intervals=True, unmatched_file=None, validate_against=None)
    build_features(sessions_file=tmp_path / "s.csv", templates=TEMPLATES, output_file=tmp_path / "f.csv",
                   split_quantile=None, reference=None, check_matrix=None)

    traces, _ = build_sessions(iter(log_text.splitlines(True)), TemplateMatcher(TEMPLATES))
    with open(tmp_path / "s.csv", encoding="utf-8") as f:
        cli_sessions = {r["BlockId"]: r for r in csv.DictReader(f)}
    assert set(cli_sessions) == set(traces)
    for block_id, row in cli_sessions.items():
        assert row["EventSequence"] == " ".join(traces[block_id].events)
        assert row["TimeIntervals"] == " ".join(map(str, traces[block_id].gaps))

    event_ids, error_ids = load_templates(TEMPLATES)
    with open(tmp_path / "f.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            ours = extract(traces[row["BlockId"]].as_row(), event_ids, error_ids, True)
            theirs = [float(row[k]) for k in row if k.startswith("f_")]
            assert [float(v) for v in ours] == theirs


def test_server_sequences_match_loghub(sample_rows, log_text):
    traces, stats = build_sessions(iter(log_text.splitlines(True)), TemplateMatcher(TEMPLATES))
    assert stats.unmatched == 0
    for row in sample_rows:
        assert " ".join(traces[row["BlockId"]].events) == row["EventSequence"]


def test_line_and_session_caps(log_text):
    lines = log_text.splitlines(True)
    _, stats = build_sessions(iter(lines), TemplateMatcher(TEMPLATES), max_lines=100)
    assert stats.truncated and stats.lines_read == 100
    traces, stats = build_sessions(iter(lines), TemplateMatcher(TEMPLATES), max_sessions=5)
    assert len(traces) == 5 and stats.truncated


def test_garbage_lines_are_skipped_not_fatal():
    lines = ["\x00\x01 binary", "99999999 x 1 INFO a: blk_1 Receiving block", "only three words", "#Fields: x"]
    traces, stats = build_sessions(iter(lines), TemplateMatcher(TEMPLATES))
    assert traces == {} and stats.malformed == 4


# --- model integrity -----------------------------------------------------------------------

@pytest.fixture
def models_copy(tmp_path):
    dest = tmp_path / "models"
    dest.mkdir()
    for name in REQUIRED_FILES + ("MANIFEST.sha256",):
        shutil.copyfile(MODELS_DIR / name, dest / name)
    return dest


def test_committed_manifest_matches(bundle):
    assert len(bundle.version) == 16 and bundle.random_forest.n_features_in_ == 41


def test_tampered_model_is_refused(models_copy):
    with open(models_copy / "random_forest.joblib", "r+b") as f:
        f.seek(-1, 2)
        last = f.read(1)
        f.seek(-1, 2)
        f.write(bytes([last[0] ^ 1]))
    with pytest.raises(ModelIntegrityError, match="random_forest.joblib"):
        load_models(models_copy)


def test_tampered_class_code_is_refused(models_copy):
    path = models_copy / "normal_detectors.py"
    path.write_text(path.read_text() + "\nimport os  # injected\n", encoding="utf-8")
    with pytest.raises(ModelIntegrityError, match="normal_detectors.py"):
        load_models(models_copy)


def test_missing_or_unlisted_files_are_refused(models_copy):
    (models_copy / "ngram_next_event.joblib").unlink()
    with pytest.raises(ModelIntegrityError, match="missing"):
        load_models(models_copy)
    write_manifest(models_copy, [n for n in REQUIRED_FILES if n != "ngram_next_event.joblib"])
    with pytest.raises(ModelIntegrityError, match="Not listed"):
        load_models(models_copy)


@pytest.mark.parametrize("line", ["deadbeef  random_forest.joblib", f"{'a' * 64}  ../outside.joblib"])
def test_malformed_manifest_is_refused(models_copy, line):
    (models_copy / "MANIFEST.sha256").write_text(line + "\n", encoding="utf-8")
    with pytest.raises(ModelIntegrityError):
        load_models(models_copy)


# --- detection -------------------------------------------------------------------------------

def test_labelled_anomalies_are_flagged(analysis, sample_rows):
    labels = {r["BlockId"]: r["Label"] for r in sample_rows}
    flagged = {s.block_id for s in analysis.sessions if s.flagged}
    anomalies = {b for b, label in labels.items() if label == "Anomaly"}
    assert anomalies <= flagged
    assert len(flagged - anomalies) <= 1
    assert analysis.sessions_total == len(sample_rows)
    scores = [s.score for s in analysis.sessions]
    assert scores == sorted(scores, reverse=True)


def test_only_flagged_sessions_get_a_cluster(analysis):
    for s in analysis.sessions:
        assert (s.cluster is not None) == s.flagged
        assert (s.cluster_name is not None) == s.flagged


def test_end_of_log_caveat(bundle):
    lines = [
        "081109 100000 1 INFO dfs.FSNamesystem: BLOCK* NameSystem.allocateBlock: /a/b. blk_1",
        "081109 100001 1 INFO dfs.FSDataset: Deleting block blk_1 file /data/blk_1",
        "081109 110000 1 INFO dfs.FSNamesystem: BLOCK* NameSystem.allocateBlock: /a/c. blk_2",
    ]
    result = analyse_lines(iter(lines), "x.log", "h", "hdfs", bundle)
    by_id = {s.block_id: s for s in result.sessions}
    assert "end_of_log" in by_id["blk_2"].caveats
    assert "end_of_log" not in by_id["blk_1"].caveats


def test_non_hdfs_file_is_reported_unsupported(bundle):
    result = analyse_lines(iter(["GET /index.html 200\n"] * 10), "web.log", "h", "clf", bundle)
    assert not result.supported and "HDFS" in result.message
    assert summarise_file(result) == result.message


def test_explanations_are_short_and_plain(analysis, bundle):
    flagged = next(s for s in analysis.sessions if s.flagged)
    text = explain_session(flagged, bundle.labels)
    assert flagged.cluster_name in text and len(text) <= MAX_EXPLANATION_CHARS
    assert "E" in text and "looks unusual" in text
    normal = analysis.sessions[-1]
    assert "looks normal" in explain_session(normal, bundle.labels)


def test_service_caches_by_content_and_drops_stale_results(bundle, vault, tmp_path):
    async def body():
        service = DetectionService(bundle, vault=vault, cache_dir=tmp_path / "cache")
        first = await service.analyse("hdfs.log")
        assert await service.analyse("hdfs.log") is first
        assert len(list((tmp_path / "cache").glob("*.json"))) == 1

        fresh = DetectionService(bundle, vault=vault, cache_dir=tmp_path / "cache")
        from_disk = await fresh.analyse("hdfs.log")  # Read from the cache file, not recomputed
        assert from_disk.file_hash == first.file_hash and from_disk.sessions_total == first.sessions_total

        (vault / "hdfs.log").write_text("\n".join((vault / "hdfs.log").read_text().splitlines()[:50]) + "\n", encoding="utf-8")
        changed = await service.analyse("hdfs.log")
        assert changed.file_hash != first.file_hash and changed.sessions_total < first.sessions_total

    anyio.run(body)


def test_service_refuses_when_queue_is_full(bundle, vault, tmp_path):
    async def body():
        service = DetectionService(bundle, vault=vault, cache_dir=tmp_path / "cache")
        service._waiting = 99
        with pytest.raises(AnalysisBusyError):
            await service.analyse("hdfs.log")

    anyio.run(body)


# --- agent tools -------------------------------------------------------------------------

def test_compact_json_stays_valid_and_short():
    payload = {"success": True, "items": [{"text": "x" * 200} for _ in range(40)], "summary": "y" * 3000}
    text = compact_json(payload)
    assert len(text) <= MAX_RESULT_CHARS and json.loads(text)["success"] is True


def test_agent_tools(bundle, vault, tmp_path, monkeypatch):
    import services.indexer as indexer_module
    original = indexer_module.resolve_vault_file
    monkeypatch.setattr(indexer_module, "resolve_vault_file", lambda raw, v=vault: original(raw, v))
    monkeypatch.setattr("services.actions.VAULT_PATH", vault)

    async def body():
        actions = UnifiedActionManager(detector=DetectionService(bundle, vault=vault, cache_dir=tmp_path / "c"))
        overview = json.loads(await actions.execute({"tool": "analyse_file", "relative_file_path": "hdfs"}))
        assert overview["success"] and overview["flagged"] >= 1
        block = overview["top_flagged"][0]["block_id"]

        explained = json.loads(await actions.execute({"tool": "explain_session", "block_id": block}))
        assert explained["success"] and block in explained["explanation"]

        listed = json.loads(await actions.execute({"tool": "list_sessions", "relative_file_path": "hdfs.log", "limit": "x"}))
        assert listed["success"] and listed["sessions"]

        for call in (
            {"tool": "write_vault_file", "relative_file_path": "a.log", "body_content": "x"},
            {"tool": "patch_vault_metadata", "relative_file_path": "hdfs.log", "target_flag_key": "is_anomaly_suspect"},
            {"tool": "explain_session", "block_id": "blk_1; rm -rf /"},
            {"tool": "analyse_file", "relative_file_path": "../../etc/passwd"},
            {"tool": "search_logs", "query": "anything"},
        ):
            result = await actions.execute(call)
            assert len(result) <= MAX_RESULT_CHARS and json.loads(result)["success"] is False

        unsupported = json.loads(await actions.execute({"tool": "analyse_file", "relative_file_path": "web.log"}))
        assert unsupported["sessions"] == 0 and "HDFS" in unsupported["summary"]

    anyio.run(body)


# --- API ---------------------------------------------------------------------------------------

@pytest.fixture
def client(bundle, vault, tmp_path, monkeypatch):
    import services.indexer as indexer_module
    original = indexer_module.resolve_vault_file
    monkeypatch.setattr(indexer_module, "resolve_vault_file", lambda raw, v=vault: original(raw, v))
    from api.analysis import router
    app = FastAPI()
    register_error_handlers(app)
    app.include_router(router)
    app.state.detector = DetectionService(bundle, vault=vault, cache_dir=tmp_path / "cache")
    return TestClient(app, raise_server_exceptions=False)


def test_analysis_endpoints(client):
    overview = client.post("/api/analysis/run", json={"relative_file_path": "hdfs.log"})
    assert overview.status_code == 200
    body = overview.json()
    assert body["anomalies"] >= 1 and body["top_flagged"][0]["flagged"]

    page = client.get("/api/analysis/sessions", params={"relative_file_path": "hdfs.log", "flagged_only": True, "limit": 5})
    assert page.status_code == 200 and all(s["flagged"] for s in page.json()["sessions"])

    block = body["top_flagged"][0]["block_id"]
    detail = client.get("/api/analysis/session", params={"relative_file_path": "hdfs.log", "block_id": block})
    assert detail.status_code == 200 and detail.json()["session"]["events"]


@pytest.mark.parametrize("method,url,kwargs,status", [
    ("post", "/api/analysis/run", {"json": {"relative_file_path": "missing.log"}}, 404),
    ("post", "/api/analysis/run", {"json": {"relative_file_path": "notes.txt"}}, 400),
    ("post", "/api/analysis/run", {"json": {"relative_file_path": "../../etc/passwd.log"}}, 403),
    ("post", "/api/analysis/run", {"json": {"relative_file_path": "hdfs.log", "extra": 1}}, 422),
    ("get", "/api/analysis/session", {"params": {"relative_file_path": "hdfs.log", "block_id": "<script>"}}, 422),
    ("get", "/api/analysis/session", {"params": {"relative_file_path": "hdfs.log", "block_id": "blk_42"}}, 404),
    ("get", "/api/analysis/sessions", {"params": {"relative_file_path": "hdfs.log", "limit": 1000}}, 422),
])
def test_analysis_endpoint_errors(client, method, url, kwargs, status):
    assert getattr(client, method)(url, **kwargs).status_code == status


def test_analysis_unavailable_is_503(client):
    client.app.state.detector = None
    assert client.post("/api/analysis/run", json={"relative_file_path": "hdfs.log"}).status_code == 503