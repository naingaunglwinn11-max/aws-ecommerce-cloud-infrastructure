"""Offline SQLite reference; never a production API, JWT verifier or payment client."""
import hashlib, json, re, sqlite3, uuid
from contextlib import contextmanager

class Denied(Exception): pass
class Conflict(Exception): pass
class SimulatedCrash(Exception): pass

def authorize(claims, *, now, issuer, client, signature_verified, keys_fresh, scope):
    # signature_verified is a synthetic fixture outcome, not cryptographic validation.
    if not (signature_verified is True and keys_fresh is True): raise Denied('untrusted token')
    if (claims.get('iss') != issuer or claims.get('client_id') != client or
        claims.get('token_use') != 'access' or not isinstance(claims.get('sub'),str) or
        not claims['sub'] or type(claims.get('exp')) is not int or type(claims.get('iat')) is not int or
        not claims['iat'] <= now < claims['exp'] or
        not isinstance(claims.get('scope'),str) or scope not in claims['scope'].split()):
        raise Denied('invalid claims')
    return issuer, claims['sub']

def canonical(x): return json.dumps(x,sort_keys=True,separators=(',',':'))
def opaque(): return uuid.uuid4().hex

class Store:
    def __init__(self, path=':memory:'):
        self.db=sqlite3.connect(path,isolation_level=None)
        self.db.execute('PRAGMA foreign_keys=ON')
        self.db.executescript('''
        CREATE TABLE IF NOT EXISTS stock(sku TEXT PRIMARY KEY, units INTEGER NOT NULL CHECK(units>=0), price INTEGER NOT NULL CHECK(price>0));
        CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, issuer TEXT NOT NULL, subject TEXT NOT NULL, idem TEXT NOT NULL, request TEXT NOT NULL, amount INTEGER NOT NULL, state TEXT NOT NULL, payment_ref TEXT UNIQUE, UNIQUE(issuer,subject,idem));
        CREATE TABLE IF NOT EXISTS lines(order_id TEXT REFERENCES orders(id), sku TEXT REFERENCES stock(sku), units INTEGER NOT NULL CHECK(units>0), PRIMARY KEY(order_id,sku));
        CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY, order_id TEXT REFERENCES orders(id), kind TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0, UNIQUE(order_id,kind));
        CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY);
        ''')
    @contextmanager
    def tx(self):
        self.db.execute('BEGIN IMMEDIATE')
        try:
            yield
            self.db.execute('COMMIT')
        except BaseException:
            self.db.execute('ROLLBACK'); raise
    def seed(self,sku,units,price): self.db.execute('INSERT INTO stock VALUES(?,?,?)',(sku,units,price))
    def state(self,order):
        row=self.db.execute('SELECT state FROM orders WHERE id=?',(order,)).fetchone()
        if not row: raise Denied('not found')
        return row[0]
    def owned(self,principal,order):
        row=self.db.execute('SELECT state,amount FROM orders WHERE id=? AND issuer=? AND subject=?',(order,*principal)).fetchone()
        if not row: raise Denied('not found')
        return row
    def event(self,order,kind): self.db.execute('INSERT INTO outbox(id,order_id,kind) VALUES(?,?,?)',(opaque(),order,kind))
    def submit(self,principal,key,cart,*,active,crash=False):
        if active is not True: raise Denied('maintenance')
        if not isinstance(key,str) or not re.fullmatch(r'[A-Za-z0-9_-]{8,80}',key): raise Denied('bad key')
        if not isinstance(cart,dict) or not 1<=len(cart)<=30 or any(not isinstance(k,str) or not re.fullmatch(r'[A-Za-z0-9_-]{1,40}',k) or type(v) is not int or not 1<=v<=100 for k,v in cart.items()): raise Denied('bad cart')
        request=hashlib.sha256(canonical(cart).encode()).hexdigest()
        with self.tx():
            row=self.db.execute('SELECT id,request FROM orders WHERE issuer=? AND subject=? AND idem=?',(*principal,key)).fetchone()
            if row:
                if row[1]!=request: raise Conflict('key reused with changed request')
                return row[0]
            amount=0
            for sku,units in cart.items():
                row=self.db.execute('SELECT price FROM stock WHERE sku=?',(sku,)).fetchone()
                if not row: raise Denied('unknown SKU')
                amount+=row[0]*units
            order=opaque()
            self.db.execute('INSERT INTO orders VALUES(?,?,?,?,?,?,?,NULL)',(order,*principal,key,request,amount,'PENDING'))
            for sku,units in cart.items(): self.db.execute('INSERT INTO lines VALUES(?,?,?)',(order,sku,units))
            if crash: raise SimulatedCrash('before outbox commit')
            self.event(order,'OrderCreated')
            return order
    def pending(self):
        return [dict(event_id=i,order_id=o,event_type=k,version=1) for i,o,k in self.db.execute('SELECT id,order_id,kind FROM outbox WHERE sent=0 ORDER BY id')]
    def ack_publish(self,event_id,accepted):
        if accepted is True: self.db.execute('UPDATE outbox SET sent=1 WHERE id=?',(event_id,))
    def consume(self,event):
        if not isinstance(event,dict) or set(event)!={'event_id','order_id','event_type','version'} or type(event['version']) is not int or event['version']!=1 or event['event_type']!='OrderCreated': raise Denied('invalid envelope')
        with self.tx():
            row=self.db.execute('SELECT order_id,kind FROM outbox WHERE id=?',(event['event_id'],)).fetchone()
            if row!=(event['order_id'],'OrderCreated'): raise Denied('unknown event')
            if self.db.execute('SELECT 1 FROM inbox WHERE id=?',(event['event_id'],)).fetchone(): return 'DUPLICATE'
            order=event['order_id']
            if self.state(order)!='PENDING': raise Conflict('unexpected state')
            self.db.execute('UPDATE orders SET state=? WHERE id=?',('VALIDATING',order))
            lines=list(self.db.execute('SELECT sku,units FROM lines WHERE order_id=?',(order,)))
            if any(self.db.execute('SELECT units FROM stock WHERE sku=?',(s,)).fetchone()[0]<n for s,n in lines):
                state='REJECTED'
            else:
                for s,n in lines: self.db.execute('UPDATE stock SET units=units-? WHERE sku=?',(n,s))
                state='INVENTORY_RESERVED'
            self.db.execute('UPDATE orders SET state=? WHERE id=?',(state,order))
            self.db.execute('INSERT INTO inbox VALUES(?)',(event['event_id'],))
            return state
    def payment_intent(self,order):
        # Commit intent before external calls. Retry returns same reference, not permission to charge again.
        with self.tx():
            state,ref,amount=self.db.execute('SELECT state,payment_ref,amount FROM orders WHERE id=?',(order,)).fetchone()
            if state=='INVENTORY_RESERVED':
                ref='order-'+order; self.db.execute('UPDATE orders SET state=?,payment_ref=? WHERE id=?',('PAYMENT_PENDING',ref,order)); return ('FIRST_ATTEMPT',ref,amount)
            if state in ('PAYMENT_PENDING','REQUIRES_REVIEW'): return ('RECONCILE_ONLY',ref,amount)
            raise Conflict('not payable')
    def reconcile(self,order,ref,amount,outcome,*,verified):
        # Fixture evidence only; production must authenticate provider response and bind currency.
        if verified is not True or outcome not in ('SUCCEEDED','DECLINED','UNKNOWN'): raise Denied('untrusted outcome')
        with self.tx():
            state,expected_ref,expected_amount=self.db.execute('SELECT state,payment_ref,amount FROM orders WHERE id=?',(order,)).fetchone()
            if not expected_ref or ref!=expected_ref or type(amount) is not int or amount!=expected_amount: raise Denied('payment mismatch')
            if state in ('CONFIRMED','PAYMENT_FAILED'):
                if (state,outcome) in (('CONFIRMED','SUCCEEDED'),('PAYMENT_FAILED','DECLINED')): return state
                raise Conflict('terminal outcome mismatch; manual investigation')
            if state not in ('PAYMENT_PENDING','REQUIRES_REVIEW'): raise Conflict('not reconcilable')
            if outcome=='UNKNOWN': state='REQUIRES_REVIEW'
            elif outcome=='SUCCEEDED':
                state='CONFIRMED'; self.event(order,'OrderConfirmed')
            else:
                state='PAYMENT_FAILED'
                for sku,n in self.db.execute('SELECT sku,units FROM lines WHERE order_id=?',(order,)): self.db.execute('UPDATE stock SET units=units+? WHERE sku=?',(n,sku))
            self.db.execute('UPDATE orders SET state=? WHERE id=?',(state,order))
            return state
