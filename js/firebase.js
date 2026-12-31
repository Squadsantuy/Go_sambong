window.SG = window.SG || {};

SG.db = null;
SG.permissionDeniedShown = false;
SG._ordersUnsub = null;

SG.setCloudStatus = function (txt) {
  var el = document.getElementById("cloud-status-text");
  if (el) el.textContent = txt;
};

SG.upsertOrderDoc = function (orderObj) {
  SG.saveLocal();
  if (!SG.db || !orderObj || !orderObj.id) return Promise.resolve(false);
  return SG.db.collection(SG.CONFIG.CLOUD_COLLECTION)
    .doc("orders_live")
    .collection("items")
    .doc(orderObj.id)
    .set(Object.assign({}, orderObj, { updatedAt: Date.now() }), { merge: true })
    .then(function () {
      SG.setCloudStatus("Aktif • Cloud");
      return true;
    })
    .catch(function () {
      return SG.flushShard("orders_live");
    });
};

SG.acceptOrderTransaction = function (orderId, driverUser) {
  if (!SG.db || !driverUser) {
    return Promise.resolve({ ok: false, reason: "offline" });
  }
  var docRef = SG.db.collection(SG.CONFIG.CLOUD_COLLECTION)
    .doc("orders_live")
    .collection("items")
    .doc(orderId);

  return SG.db.runTransaction(function (tx) {
    return tx.get(docRef).then(function (snap) {
      if (!snap.exists) {
        return { ok: false, reason: "not_found" };
      }
      var cur = snap.data() || {};
      if (cur.status !== "Menunggu Driver" || (cur.driverId && cur.driverId !== "")) {
        return { ok: false, reason: "taken", takenBy: cur.driver || "driver lain" };
      }
      var updated = Object.assign({}, cur, {
        status: "Diproses",
        driver: driverUser.name,
        driverId: driverUser.id,
        driverPlate: driverUser.plateNumber || "-",
        acceptedAt: Date.now()
      });
      tx.set(docRef, updated, { merge: true });
      return { ok: true, order: updated };
    });
  });
};

SG.flushShard = function (name) {
  SG.saveLocal();
  if (!SG.db) return Promise.resolve(false);
  var payload = null;
  if (name === "users_registry") payload = { users: SG.state.users, updatedAt: Date.now() };
  if (name === "orders_live") payload = { orders: SG.state.orders, menus: SG.state.menus, updatedAt: Date.now() };
  if (name === "settings_live") payload = { settings: SG.state.settings, updatedAt: Date.now() };
  if (!payload) return Promise.resolve(false);
  return SG.db.collection(SG.CONFIG.CLOUD_COLLECTION).doc(name).set(payload, { merge: true })
    .then(function () { SG.setCloudStatus("Aktif • Cloud"); return true; })
    .catch(function (err) {
      if (err && err.code === "permission-denied" && !SG.permissionDeniedShown) {
        SG.permissionDeniedShown = true;
        SG.setCloudStatus("Rules Terbatas");
        SG.showToast("Cek Firestore Rules / Anonymous Auth di Firebase Console.");
      }
      return false;
    });
};

SG.attachListeners = function () {
  if (!SG.db) return;

  // Listener per-order (anti rebutan antar driver)
  if (SG._ordersUnsub) SG._ordersUnsub();
  SG._ordersUnsub = SG.db.collection(SG.CONFIG.CLOUD_COLLECTION)
    .doc("orders_live")
    .collection("items")
    .orderBy("updatedAt", "desc")
    .limit(50)
    .onSnapshot(function (qs) {
      if (!qs || qs.empty) return;
      var list = [];
      qs.forEach(function (doc) { list.push(doc.data()); });
      SG.handleIncomingOrders(list);
      SG.state.orders = list;
      SG.saveLocal();
      if (SG.state.activeTab === "aktivitas" && SG.switchBottomTab) SG.switchBottomTab("aktivitas");
      else if (SG.renderPortal) SG.renderPortal();
    }, function () {});

  ["users_registry", "orders_live", "settings_live"].forEach(function (docName) {
    SG.db.collection(SG.CONFIG.CLOUD_COLLECTION).doc(docName).onSnapshot(function (snap) {
      if (!snap || !snap.exists) return;
      var d = snap.data() || {};
      if (docName === "users_registry" && Array.isArray(d.users) && d.users.length) {
        SG.state.users = SG.ensureAdminAccount(d.users);
        SG.saveLocal();
        if (SG.renderBalance) SG.renderBalance();
        if (SG.renderPortal) SG.renderPortal();
      }
      if (docName === "orders_live" && Array.isArray(d.orders) && (!SG._ordersUnsub)) {
        SG.handleIncomingOrders(d.orders);
        SG.state.orders = d.orders;
        if (Array.isArray(d.menus) && d.menus.length) SG.state.menus = d.menus;
        SG.saveLocal();
        if (SG.state.activeTab === "aktivitas" && SG.switchBottomTab) SG.switchBottomTab("aktivitas");
        else if (SG.renderPortal) SG.renderPortal();
      }
      if (docName === "settings_live" && d.settings) {
        SG.state.settings = Object.assign({}, SG.state.settings, d.settings);
        SG.saveLocal();
        if (SG.renderPromoBannerAndBadge) SG.renderPromoBannerAndBadge();
        if (SG.renderPromoCarousel) SG.renderPromoCarousel();
      }
      SG.setCloudStatus("Aktif • Cloud");
    });
  });
};

SG.initFirebase = function () {
  try {
    if (typeof firebase === "undefined" || !firebase.initializeApp) {
      SG.setCloudStatus("Lokal");
      return;
    }
    if (!firebase.apps.length) firebase.initializeApp(SG.CONFIG.FIREBASE);
    SG.db = firebase.firestore();
    var start = function () {
      SG.permissionDeniedShown = false;
      SG.attachListeners();
    };
    if (firebase.auth && firebase.auth().signInAnonymously) {
      firebase.auth().signInAnonymously().then(start).catch(start);
    } else {
      start();
    }
  } catch (e) {
    SG.setCloudStatus("Lokal");
  }
};
