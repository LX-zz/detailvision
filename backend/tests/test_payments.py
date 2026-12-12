"""Local-only payment flow: nobody is charged."""
import importlib
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient


def test_demo_deposit_is_owned_and_idempotent(tmp_path, monkeypatch):
    monkeypatch.setenv('DATABASE_URL', f'sqlite:///{tmp_path}/payments.db')
    monkeypatch.setenv('DEMO_SEED', 'false')
    monkeypatch.setenv('APP_ENV', 'development')
    monkeypatch.setenv('PAYMENT_PROVIDER', 'demo')
    import app.main as module
    importlib.reload(module)
    with TestClient(module.app) as c:
        admin = c.post('/api/auth/register',json={'name':'Admin','email':'admin@dv.test','password':'Strongpass2026!'}).json()
        client = c.post('/api/auth/register',json={'name':'Client','email':'client@dv.test','password':'Strongpass2026!'}).json()
        outsider = c.post('/api/auth/register',json={'name':'Other','email':'other@dv.test','password':'Strongpass2026!'}).json()
        ch={'Authorization': f"Bearer {client['access_token']}"}
        oh={'Authorization': f"Bearer {outsider['access_token']}"}
        ah={'Authorization': f"Bearer {admin['access_token']}"}
        # Elevate one user for this isolated test only.
        with module.SessionLocal() as db:
            u=db.get(module.User,admin['user']['id']);u.is_admin=True;db.commit()
        future=(datetime.now(timezone.utc)+timedelta(days=5)).isoformat()
        res=c.post('/api/orders',headers=ch,json={'car_id':'audi-a4-b8','finish':'gloss','color':'#ffffff','service_id':'partial-wrap','scheduled_at':future})
        assert res.status_code==201
        oid=res.json()['id']
        assert c.post(f'/api/orders/{oid}/payment',headers=ch).status_code==409
        assert c.post(f'/api/orders/{oid}/payment',headers=oh).status_code==404
        assert c.patch(f'/api/admin/orders/{oid}',headers=ah,json={'status':'confirmed'}).status_code==200
        first=c.post(f'/api/orders/{oid}/payment',headers=ch)
        assert first.status_code==201,first.text
        p=first.json()
        assert p['amount_rub']==9000  # 20% of ₽45,000
        assert p['is_test'] is True and p['status']=='pending'
        again=c.post(f'/api/orders/{oid}/payment',headers=ch)
        assert again.json()['id']==p['id']
        assert c.post(f"/api/payments/{p['id']}/demo-confirm",headers=oh).status_code==404
        assert c.post(f"/api/payments/{p['id']}/demo-confirm",headers=ch).json()['status']=='succeeded'
        assert c.post(f'/api/orders/{oid}/payment',headers=ch).status_code==409
        assert c.get('/api/payments/my',headers=ch).json()['payments'][0]['status']=='succeeded'
        assert c.get('/api/payments/my',headers=oh).json()['payments']==[]
