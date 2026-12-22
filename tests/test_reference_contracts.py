import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"reference-implementation"))
import p10_release_contract as release
import p11_checkout_contract as checkout

class Contracts(unittest.TestCase):
    def setUp(self):
        self.store=checkout.Store(); self.addCleanup(self.store.db.close)
        self.store.seed("SKU", 5, 120); self.principal=("issuer","user")
    def order(self):
        return self.store.submit(self.principal,"order-key-001",{"SKU":2},active=True)
    def test_idempotency(self):
        first=self.order(); self.assertEqual(self.order(),first)
        self.assertEqual(len(self.store.pending()),1)
        with self.assertRaises(checkout.Conflict):
            self.store.submit(self.principal,"order-key-001",{"SKU":1},active=True)
    def test_rollback(self):
        with self.assertRaises(checkout.SimulatedCrash):
            self.store.submit(self.principal,"order-key-001",{"SKU":2},active=True,crash=True)
        self.assertEqual(self.store.pending(),[])
        self.assertEqual(self.store.db.execute("SELECT count(*) FROM orders").fetchone()[0],0)
    def test_decline_and_duplicate(self):
        order=self.order(); event=self.store.pending()[0]
        self.assertEqual(self.store.consume(event),"INVENTORY_RESERVED")
        self.assertEqual(self.store.consume(event),"DUPLICATE")
        action,ref,amount=self.store.payment_intent(order)
        self.assertEqual(action,"FIRST_ATTEMPT"); self.assertEqual(amount,240)
        self.assertEqual(self.store.payment_intent(order)[0],"RECONCILE_ONLY")
        self.assertEqual(self.store.reconcile(order,ref,amount,"DECLINED",verified=True),"PAYMENT_FAILED")
        self.assertEqual(self.store.reconcile(order,ref,amount,"DECLINED",verified=True),"PAYMENT_FAILED")
        self.assertEqual(self.store.db.execute("SELECT units FROM stock WHERE sku='SKU'").fetchone()[0],5)
    def test_maintenance(self):
        with self.assertRaises(checkout.Denied):
            self.store.submit(self.principal,"order-key-001",{"SKU":2},active=False)
        self.assertEqual(release.ready("MAINTENANCE",True),200)
        self.assertEqual(release.transaction("MAINTENANCE",True,True,True,True),"DENY_503")
    def test_unknown_payment(self):
        order=self.order(); self.store.consume(self.store.pending()[0]); _,ref,amount=self.store.payment_intent(order)
        self.assertEqual(self.store.reconcile(order,ref,amount,"UNKNOWN",verified=True),"REQUIRES_REVIEW")
        self.assertEqual(self.store.payment_intent(order)[0],"RECONCILE_ONLY")
        with self.assertRaises(checkout.Denied):
            self.store.reconcile(order,ref,amount,"SUCCEEDED",verified=False)
    def test_release_holds(self):
        self.assertEqual(release.promote({}, {}, {"environment":"production"}),"HOLD")
        self.assertEqual(release.recovery(True,True,False,True),"FREEZE")
        self.assertEqual(release.recovery(True,True,True,False),"FREEZE_AND_VERIFY_ROLLBACK")
