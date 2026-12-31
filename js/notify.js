window.SG = window.SG || {};

SG.knownOrderIds = new Set();

SG.showToast = function (msg) {
  var el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(SG.showToast._t);
  SG.showToast._t = setTimeout(function () { el.classList.remove("show"); }, 3200);
};

SG.updateNotifBadge = function () {
  var badge = document.getElementById("notif-badge");
  if (!badge) return;
  var n = Number(SG.state.unreadNotifs || 0);
  if (n > 0) {
    badge.textContent = n > 9 ? "9+" : String(n);
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }
};

SG.playChime = function () {
  try {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    var ctx = new AudioCtx();
    var now = ctx.currentTime;
    [660, 880].forEach(function (freq, idx) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.14, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.26);
    });
  } catch (e) {}
};

SG.requestNotifyPermission = function () {
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission().then(function (perm) {
      if (perm === "granted") SG.showToast("Notifikasi pesanan aktif!");
    }).catch(function () {});
  }
};

SG.pushSystemNotification = function (title, body) {
  SG.state.unreadNotifs = Number(SG.state.unreadNotifs || 0) + 1;
  SG.saveLocal();
  SG.updateNotifBadge();
  SG.playChime();
  SG.showToast(title + " — " + body);

  if ("Notification" in window && Notification.permission === "granted") {
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then(function (reg) {
        if (reg && reg.showNotification) {
          reg.showNotification(title, {
            body: body,
            icon: "./icon-192.png",
            badge: "./icon-192.png",
            vibrate: [180, 80, 180]
          });
        }
      }).catch(function () {});
    } else {
      try { new Notification(title, { body: body, icon: "./icon-192.png" }); } catch (e) {}
    }
  }
};

SG.seedKnownOrders = function (orders) {
  SG.knownOrderIds = new Set((orders || []).map(function (o) { return o.id; }));
};

SG.handleIncomingOrders = function (orders) {
  if (!Array.isArray(orders)) return;
  if (SG.knownOrderIds.size === 0) {
    SG.seedKnownOrders(orders);
    return;
  }
  orders.forEach(function (o) {
    if (!o || !o.id || SG.knownOrderIds.has(o.id)) return;
    SG.knownOrderIds.add(o.id);

    if (o.status === "Menunggu Driver") {
      //notifikasi driver
var activeDriver = SG.findUserById(SG.state.currentDriverId);
var driverReady = activeDriver && activeDriver.isOnline !== false;
if (o.status === "Menunggu Driver") {
  if (driverReady) {
    SG.addLog("🛵 Order baru masuk #" + o.id + " (" + o.serviceName + ") • " + SG.formatRp(o.price));
    SG.pushSystemNotification("Order Baru Masuk!", "#" + o.id + " " + o.serviceName + " • " + SG.formatRp(o.price));
  }
  if (o.merchantId && (SG.state.currentMerchantId === o.merchantId || SG.state.activePortal === "merchant")) {
    SG.addLog("🏪 Pesanan toko baru #" + o.id + " (" + o.serviceName + ") • " + SG.formatRp(o.price));
    SG.pushSystemNotification("Pesanan Toko Baru!", "#" + o.id + " " + o.serviceName + " • " + SG.formatRp(o.price));
  }
}
      // Notifikasi ke Merchant jika pesanan kuliner/toko miliknya
      if (o.merchantId && (SG.state.currentMerchantId === o.merchantId || SG.state.activePortal === "merchant")) {
        SG.addLog("🏪 Pesanan toko baru #" + o.id + " (" + o.serviceName + ") • " + SG.formatRp(o.price));
        SG.pushSystemNotification("Pesanan Toko Baru!", "#" + o.id + " " + o.serviceName + " • " + SG.formatRp(o.price));
      }
    }
  });
};
