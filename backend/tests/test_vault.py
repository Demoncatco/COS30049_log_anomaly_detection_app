# Tests for the vault fixes: exact path resolution for writes and deletes, owner-only
# permissions that don't lock out the owner, and error responses without server paths.

import os
import sys

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import api.vault as vault_module
from api.vault import VaultLogManager
from core.errors import register_error_handlers

POSIX = pytest.mark.skipif(sys.platform == "win32", reason="POSIX permission bits")


@pytest.fixture
def vault(tmp_path, monkeypatch):
    path = (tmp_path / "vault").resolve()
    path.mkdir()
    monkeypatch.setattr(vault_module, "VAULT_PATH", path)
    monkeypatch.setattr("api.logs.VAULT_PATH", path)
    (path / "big.log").write_text("original evidence\n", encoding="utf-8")
    return path


@pytest.fixture
def client(vault):
    from api.logs import router
    app = FastAPI()
    register_error_handlers(app)
    app.include_router(router)
    app.state.indexer = app.state.vector_store = app.state.detector = None
    return TestClient(app, raise_server_exceptions=False)


def test_saving_a_new_similar_name_does_not_overwrite(client, vault):
    res = client.post("/api/logs/save-log", json={"relative_file_path": "big2", "body_content": "new\n"})
    assert res.status_code == 200 and res.json()["filePath"] == "big2.log"
    assert (vault / "big.log").read_text(encoding="utf-8") == "original evidence\n"


def test_deleting_a_misspelt_name_deletes_nothing(client, vault):
    assert client.delete("/api/logs/delete-log", params={"relative_file_path": "bgi"}).status_code == 404
    assert (vault / "big.log").exists()


def test_fuzzy_matching_is_only_for_agent_reads(vault):
    assert VaultLogManager.sanitize_and_resolve_path("bigg").name == "bigg.log"
    assert VaultLogManager.sanitize_and_resolve_path("bigg", fuzzy=True).name == "big.log"
    assert VaultLogManager.sanitize_and_resolve_path("zzzzqq", fuzzy=True).name == "zzzzqq.log"


@POSIX
def test_fuzzy_match_through_a_symlink_cannot_leave_the_vault(vault, tmp_path):
    (tmp_path / "secret.log").write_text("secret\n", encoding="utf-8")
    (vault / "secrets.log").symlink_to(tmp_path / "secret.log")
    with pytest.raises(PermissionError):
        VaultLogManager.sanitize_and_resolve_path("secretz", fuzzy=True)


@POSIX
def test_saved_files_are_owner_only_and_readable(client, vault):
    client.post("/api/logs/save-log", json={"relative_file_path": "fresh.log", "body_content": "081109 203518 143 INFO a: x\n"})
    assert (vault / "fresh.log").stat().st_mode & 0o777 == 0o600
    assert (vault / "fresh.yaml").stat().st_mode & 0o777 == 0o600
    listed = client.get("/api/logs/files").json()["files"]
    assert "fresh.log" in [f["relative_file_path"] for f in listed]


@POSIX
def test_own_file_with_loose_permissions_is_tightened_not_refused(vault):
    os.chmod(vault / "big.log", 0o644)
    assert VaultLogManager.read_file("big.log")["success"]
    assert (vault / "big.log").stat().st_mode & 0o777 == 0o600


def test_permission_check_does_not_lock_out_windows_users(vault, monkeypatch):
    os.chmod(vault / "big.log", 0o666)
    monkeypatch.setattr(vault_module.os, "name", "nt")
    allowed = VaultLogManager.check_permissions(vault / "big.log")
    monkeypatch.undo()
    assert allowed


def test_errors_do_not_reveal_server_paths(client, vault, monkeypatch):
    res = client.get("/api/logs/file-details", params={"relative_file_path": "../../etc/passwd"})
    assert res.status_code in (403, 404) and str(vault.parent) not in res.text

    missing = client.get("/api/logs/file-details", params={"relative_file_path": "nope.log"})
    assert missing.status_code == 404 and str(vault) not in missing.text
    assert missing.json()["detail"]["error_code"] == "LOG_FILE_NOT_FOUND"

    monkeypatch.setattr(vault_module, "SAFETY_SANDBOX_BOUNDS", False)
    failed = VaultLogManager.write_file("../outside", "log", {}, "x")
    assert failed == {"success": False, "error": "WRITE_FAILED"}