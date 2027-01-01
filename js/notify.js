window.SG = window.SG || {};

(function () {
  "use strict";

  var audioCtx = null;

  SG.playChime = function () {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var now = audioCtx.currentTime;
      [660, 880].forEach(function (freq, idx) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.001, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.28);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.3);
      });
    } catch (e) {}
  };

  SG.updateNotifBadge = function () {
    var count = Number((SG.state && SG.state.unreadNotifs) || 0);
    var badge = document.getElementById("notif-badge");
    if (badge) {
      badge.textContent = count > 99 ? "99+" : String(count);
      badge.classList.toggle("hidden", count <= 0);
    }
    if (navigator.setAppBadge) {
      if (count > 0) navigator.setAppBadge(count).catch(function () {});
      else navigator.clearAppBadge().catch(function () {});
    }
  };

  SG.requestNotifyPermission = function () {
    if (!("Notification" in window)) {
      if (SG.showToast) SG.showToast("Browser tidak mendukung notifikasi sistem.");
      return Promise.resolve("unsupported");
    }
    if (Notification.permission === "granted") {
      if (SG.showToast) SG.showToast("Notifikasi sistem sudah aktif.");
      return Promise.resolve("granted");
    }
    return Notification.requestPermission().then(function (perm) {
      if (SG.showToast) {
        SG.showToast(perm === "granted" ? "Notifikasi diaktifkan!" : "Izin notifikasi belum diberikan.");
      }
      return perm;
    }).catch(function () {
      return "denied";
    });
  };

  SG.showSystemNotification = function (title, body, tag, url) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    var payload = {
      body: body || "",
      icon: "./icons/icon-192.png",
      badge: "./icons/icon-192.png",
      tag: tag || ("sg-" + Date.now()),
      renotify: true,
      vibrate: [180, 80, 180],
      data: { url: url || "./?tab=aktivitas" }
    };

    if ("serviceWorker" in navigator && navigator.serviceWorker.ready) {
      navigator.serviceWorker.ready.then(function (reg) {
        if (reg && typeof reg.showNotification === "function") {
          return reg.showNotification(title, payload);
        }
        new Notification(title, payload);
      }).catch(function () {
        try { new Notification(title, payload); } catch (e) {}
      });
    } else {
      try { new Notification(title, payload); } catch (e) {}
    }
  };

  SG.isActorActiveForOrder = function (order) {
    if (!order || !SG.state) return true;
    var kind = order.kind || "ojek";
    if (kind === "merchant") {
      var m = order.merchantId ? SG.findUserById(order.merchantId) : SG.findUserById(SG.state.currentMerchantId);
      if (m && m.isOpen === false) return false;
    } else if (kind === "laundry") {
      var lnd = (SG.state.laundries && SG.state.laundries.find(function (x) { return x.id === order.laundryId; })) || (SG.state.laundries && SG.state.laundries[0]);
      if (lnd && lnd.isActive === false) return false;
    } else if (kind === "tukang") {
      var tkg = (SG.state.tukangs && SG.state.tukangs.find(function (x) { return x.id === order.tukangId; })) || (SG.state.tukangs && SG.state.tukangs[0]);
      if (tkg && tkg.isActive === false) return false;
    } else if (kind === "ojek") {
      var cd = order.driverId ? SG.findUserById(order.driverId) : SG.findUserById(SG.state.currentDriverId);
      if (cd && cd.isOnline === false) return false;
    }
    return true;
  };


  SG.notifyOrderUpdate = function (order, title, body) {
    if (!order) return;
    if (!SG.isActorActiveForOrder(order)) return;

    var finalTitle = title || "SambongGo";
    var finalBody = body || ("#" + order.id + " • " + (order.status || ""));

    if (SG.addLog) SG.addLog(finalTitle + ": " + finalBody);
    SG.state.unreadNotifs = Number(SG.state.unreadNotifs || 0) + 1;
    SG.saveLocal();
    SG.updateNotifBadge();
    SG.playChime();

    if (document.hidden && SG.showSystemNotification) {
      SG.showSystemNotification(finalTitle, finalBody, "order-" + order.id, "./?tab=aktivitas");
    } else if (SG.showToast) {
      SG.showToast(finalTitle + " — " + finalBody);
    }
  };

  // Saat aplikasi dibuka kembali dari latar belakang, sinkronkan badge & notifikasi tertunda
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) {
      SG.updateNotifBadge();
      if (typeof SG.flushShard === "function" && SG.db) {
        SG.flushShard("orders_live");
      }
    }
  });
})();
