import json
import pytest
import authentication
import database


def test_neon_uses_pooled_runtime_and_direct_migrations(monkeypatch):
    monkeypatch.setenv('DATABASE_URL', 'postgresql://user:password@direct/db?sslmode=require')
    monkeypatch.setenv('DATABASE_URL_POOLED', 'postgres://user:password@pooled/db?sslmode=require')
    assert database.database_url() == 'postgresql+psycopg://user:password@pooled/db?sslmode=require'
    assert database.database_url(migrations=True) == 'postgresql+psycopg://user:password@direct/db?sslmode=require'


def test_local_fallback_and_missing_vercel_database(monkeypatch):
    for name in ('DATABASE_URL', 'DATABASE_URL_POOLED', 'VERCEL'):
        monkeypatch.delenv(name, raising=False)
    assert database.database_url().startswith('sqlite:')
    monkeypatch.setenv('VERCEL', '1')
    with pytest.raises(RuntimeError, match='PostgreSQL'):
        database.database_url()


@pytest.mark.parametrize('use_json', [True, False])
def test_firebase_deployment_credentials(monkeypatch, use_json):
    def missing():
        raise ValueError('No app')
    monkeypatch.setattr(authentication.firebase_admin, 'get_app', missing)
    monkeypatch.setenv('FIREBASE_PROJECT_ID', 'test-project')
    monkeypatch.delenv('FIREBASE_SERVICE_ACCOUNT_JSON', raising=False)
    certificate = object()
    payload = {'project_id': 'test-project', 'private_key': 'test-key'}
    def make_certificate(value):
        assert value == payload
        return certificate
    monkeypatch.setattr(authentication.credentials, 'Certificate', make_certificate)
    if use_json:
        monkeypatch.setenv('FIREBASE_SERVICE_ACCOUNT_JSON', json.dumps(payload))
    def initialize(credential, options):
        assert credential is (certificate if use_json else None)
        assert options == {'projectId': 'test-project'}
        return 'initialized'
    monkeypatch.setattr(authentication.firebase_admin, 'initialize_app', initialize)
    assert authentication.firebase_app() == 'initialized'
