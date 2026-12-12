"""Run with: cd backend && pytest -q (requires pytest + httpx)."""
import datetime
import importlib
import os
import tempfile

from fastapi.testclient import TestClient


def test_demo_orders_and_ml():
    with tempfile.TemporaryDirectory() as d:
        os.environ['DATABASE_URL'] = f'sqlite:///{d}/test.db'
        os.environ['DEMO_SEED'] = 'true'
        import app.main as module
        importlib.reload(module)
        with TestClient(module.app) as c:
            assert c.get('/api/health').status_code == 200
            assert len(c.get('/api/catalog').json()['cars']) == 4
            admin=c.post('/api/auth/login',json={'email':'admin@detailvision.local','password':'Admin2026!'})
            assert admin.status_code==200
            h={'Authorization':'Bearer '+admin.json()['access_token']}
            assert c.get('/api/analytics/summary',headers=h).json()['demo_data'] == 360
            res=c.get('/api/analytics/ml',headers=h)
            assert res.status_code==200
            assert 0<=res.json()['validation']['roc_auc']<=1
            signup=c.post('/api/auth/register',json={'name':'Тест','email':'t2@example.test','password':'Testpass2026!'})
            assert signup.status_code==201
            ch={'Authorization':'Bearer '+signup.json()['access_token']}
            assert c.get('/api/analytics/summary',headers=ch).status_code==403
            when=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=6)).isoformat()
            new=c.post('/api/orders',headers=ch,json={'car_id':'rally','finish':'matte','color':'#ffffff','service_id':'ppf','scheduled_at':when})
            assert new.status_code==201
            assert new.json()['price']>0
            assert len(c.get('/api/orders',headers=ch).json()['orders'])==1
            assert c.patch(f"/api/admin/orders/{new.json()['id']}",headers=h,json={'status':'confirmed'}).status_code==200
            assert c.get('/api/orders',headers=ch).json()['orders'][0]['status']=='confirmed'
