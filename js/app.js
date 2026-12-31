window.SG = window.SG || {};

(function () {
  "use strict";

  SG.orderDraft = null;

  /* ================= THEME ================= */
  SG.applyTheme = function (mode) {
    var theme = mode === "light" ? "light" : "dark";
    document.body.setAttribute("data-theme", theme);
    try { localStorage.setItem(SG.CONFIG.THEME_KEY, theme); } catch (e) {}
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", theme === "light" ? "#0097A7" : "#041f22");
    document.getElementById("theme-toggle-btn").textContent = theme === "light" ? "🌙" : "☀️";
    document.getElementById("qa-theme-icon").textContent = theme === "light" ? "🌙" : "☀️";
    document.getElementById("qa-theme-label").textContent = theme === "light" ? "Gelap" : "Terang";
  };

  SG.toggleThemeMode = function () {
    SG.applyTheme(document.body.getAttribute("data-theme") === "light" ? "dark" : "light");
  };

  /* ================= PRICING ================= */
  SG.calcOrderPricing = function (draft) {
    var s = SG.state.settings;
    var distKm = Math.max(Number(s.jarakMin || 1), Number(draft.distanceKm || 0));
    var ongkirRaw = Math.max(Number(s.tarifMinimum || 8000), Number(s.tarifDasar || 3000) + distKm * Number(s.tarifPerKm || 2000));
    var itemSubtotal = 0;
    if (draft.type === "catalog" && draft.cart) {
      SG.state.menus.forEach(function (m) {
        if (draft.cart[m.id]) itemSubtotal += Number(m.price || 0) * Number(draft.cart[m.id]);
      });
    }
    var diskon = Math.round(ongkirRaw * Number(s.diskonPct || 0) / 100);
    var gratisOngkir = 0;
    if (draft.type === "catalog" && itemSubtotal >= Number(s.gratisOngkirMin || 25000)) {
      gratisOngkir = Math.min(Math.max(0, ongkirRaw - diskon), Number(s.gratisOngkirMax || 12000));
    }
    return {
      distKm: Math.round(distKm * 10) / 10,
      itemSubtotal: Math.round(itemSubtotal),
      ongkirRaw: Math.round(ongkirRaw),
      diskon: Math.round(diskon),
      gratisOngkir: Math.round(gratisOngkir),
      total: Math.max(0, Math.round(itemSubtotal + ongkirRaw - diskon - gratisOngkir))
    };
  };

  /* ================= UI RENDER ================= */
  SG.renderPromoBannerAndBadge = function () {
    document.getElementById("header-promo-text").innerHTML = "📣 <strong>Info SambongGo:</strong> " + SG.escapeHtml(SG.state.settings.promoBanner);
    document.getElementById("promo-badge-pct").textContent = "Hemat " + Number(SG.state.settings.diskonPct || 0) + "%";
  };

  SG.renderBalance = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    document.getElementById("saldo-display").textContent = SG.formatRp(cu ? cu.saldo : 0);
    document.getElementById("poin-display").textContent = (cu ? cu.poin : 0) + " Poin";
    var authBtn = document.getElementById("header-auth-btn");
    if (cu) {
      authBtn.textContent = cu.name.split(" ")[0];
      authBtn.onclick = function () { SG.switchBottomTab("akun"); };
    } else {
      authBtn.textContent = "Masuk";
      authBtn.onclick = function () { SG.openAuthModal("Customer", "login"); };
    }
  };

  SG.renderServicesGrid = function () {
    document.getElementById("services-grid").innerHTML = SG.CONFIG.SERVICES.map(function (s) {
      return '<button type="button" class="svc-item" onclick="openServiceOrderModal(\'' + s.id + '\')"><span class="svc-icon">' + s.icon + '</span><span class="svc-name">' + SG.escapeHtml(s.name) + '</span></button>';
    }).join("");
  };

  SG.renderPromoCarousel = function () {
    document.getElementById("promo-carousel").innerHTML = (SG.state.settings.promos || []).map(function (p) {
      return '<div class="promo-card-item"><div class="promo-card-img">🎁</div><div class="promo-card-body"><div class="promo-card-title">' + SG.escapeHtml(p.title) + '</div><div class="promo-card-desc">' + SG.escapeHtml(p.desc) + '</div></div></div>';
    }).join("");
  };

  SG.switchPortal = function (portal) {
    SG.state.activePortal = portal;
    SG.state.activeTab = "beranda";
    SG.saveLocal();
    document.querySelectorAll(".role-pill").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-portal") === portal);
    });
    SG.renderPortal();
  };

    SG.switchBottomTab = function (tab) {
    SG.state.activeTab = tab;
    SG.saveLocal();
    document.querySelectorAll(".bnav-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-tab") === tab);
    });
    var showHome = tab === "beranda";
    ["saldo-card", "role-strip", "services-section", "promo-section"].forEach(function (id) {
      document.getElementById(id).classList.toggle("hidden", !showHome);
    });
    var container = document.getElementById("portal-container");
    if (showHome) { SG.renderPortal(); return; }
    if (tab === "aktivitas") {
      container.innerHTML = '<div class="card"><div class="section-head"><div class="section-title">🧾 Riwayat Pesanan</div><span class="badge-green">' + SG.state.orders.length + ' Order</span></div><div style="display:flex;flex-direction:column;gap:8px;">' +
        SG.state.orders.map(function (o) {
          var badge = o.status === "Selesai"
            ? "badge-green"
            : (o.status === "Diproses" ? "badge-blue" : (o.status === "Dibatalkan" ? "badge-danger" : "badge-amber"));
          var driverInfo = o.driver
            ? '<div class="item-meta">🛵 Driver: <strong>' + SG.escapeHtml(o.driver) + '</strong> (' + SG.escapeHtml(o.driverPlate || "-") + ')</div>'
            : '';
          var cancelBtn = (o.status === "Menunggu Driver" || o.status === "Diproses")
            ? '<button type="button" class="btn-danger" style="margin-top:6px;" onclick="cancelOrder(\'' + SG.escapeHtml(o.id) + '\')">Batalkan Order</button>'
            : '';
          return '<div class="item-card-col"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.serviceName) + '</div><span class="' + badge + '">' + SG.escapeHtml(o.status) + '</span></div><div class="item-meta">' + SG.escapeHtml(o.route) + '</div>' + driverInfo + '<div class="portal-row"><span class="item-meta">' + SG.escapeHtml(o.payMethod) + ' • ' + SG.escapeHtml(o.time) + '</span><strong style="color:var(--neon-cyan);">' + SG.formatRp(o.price) + '</strong></div>' + cancelBtn + '</div>';
        }).join("") + '</div></div>';
    } else if (tab === "chat") {
      container.innerHTML = '<div class="card"><div class="section-title" style="margin-bottom:8px;">💬 Call Center Tuban</div><div style="display:flex;flex-direction:column;gap:8px;">' +
        SG.state.settings.callCenters.map(function (c) {
          return '<div class="item-card-col"><div class="portal-row"><div><div class="item-name">' + SG.escapeHtml(c.label) + '</div><div class="item-meta">📞 ' + SG.escapeHtml(c.phone) + '</div></div><a class="btn-primary" style="text-decoration:none;padding:7px 12px;" href="tel:' + SG.escapeHtml(c.phone.replace(/\D/g, "")) + '">Hubungi</a></div></div>';
        }).join("") + '</div></div>';
    } else if (tab === "keuangan") {
      container.innerHTML = '<div class="card"><div class="section-title" style="margin-bottom:8px;">💰 Rekening Resmi</div><div style="display:flex;flex-direction:column;gap:8px;">' +
        SG.state.settings.bankAccounts.map(function (b) {
          return '<div class="item-card-col"><div class="item-name">' + SG.escapeHtml(b.provider) + ' • ' + SG.escapeHtml(b.number) + '</div><div class="item-meta">a/n ' + SG.escapeHtml(b.owner) + '</div></div>';
        }).join("") + '</div></div>';
    } else if (tab === "akun") {
      var cu = SG.findUserById(SG.state.currentUserId);
      container.innerHTML = '<div class="card"><div class="section-title" style="margin-bottom:8px;">👤 Akun Warga</div>' +
        (cu ? '<div class="item-card-col"><div class="item-name">' + SG.escapeHtml(cu.name) + '</div><div class="item-meta">' + SG.escapeHtml(cu.phone) + ' • Saldo: ' + SG.formatRp(cu.saldo) + '</div></div><button type="button" class="btn-danger btn-full" style="margin-top:8px;" onclick="logoutRole(\'Customer\')">Keluar</button>'
          : '<div class="form-row-2"><button type="button" class="btn-primary" onclick="openAuthModal(\'Customer\',\'login\')">Masuk</button><button type="button" class="btn-outline" onclick="openAuthModal(\'Customer\',\'register\')">Daftar Baru</button></div>') + '</div>';
    }
  };


  SG.renderPortal = function () {
    var container = document.getElementById("portal-container");
    if (!container || SG.state.activeTab !== "beranda") return;
    var p = SG.state.activePortal;

    if (p === "customer") {
      var cu = SG.findUserById(SG.state.currentUserId);
      container.innerHTML = cu
        ? '<div class="card"><div class="portal-row"><div><span class="badge-green">WARGA AKTIF</span><div class="portal-title" style="margin-top:4px;">Halo, ' + SG.escapeHtml(cu.name) + '</div><div class="portal-desc">Saldo: ' + SG.formatRp(cu.saldo) + '</div></div><button type="button" class="btn-danger" onclick="logoutRole(\'Customer\')">Keluar</button></div></div>'
        : '<div class="card"><div class="portal-row"><div><div class="portal-title">Portal Warga SambongGo</div><div class="portal-desc">Masuk atau daftar akun warga baru.</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="openAuthModal(\'Customer\',\'register\')">Daftar</button><button type="button" class="btn-primary" onclick="openAuthModal(\'Customer\',\'login\')">Masuk</button></div></div></div>';
      return;
    }

    if (p === "driver") {
      var cd = SG.findUserById(SG.state.currentDriverId);
      if (!cd) {
        container.innerHTML = '<div class="card"><div class="portal-row"><div><div class="portal-title">Portal Driver</div><div class="portal-desc">Masuk atau daftar menjadi Driver SambongGo.</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="openAuthModal(\'Driver\',\'register\')">Daftar</button><button type="button" class="btn-primary" onclick="openAuthModal(\'Driver\',\'login\')">Masuk</button></div></div></div>';
        return;
      }
      var isOnline = cd.isOnline !== false;
      var waiting = SG.state.orders.filter(function (o) { return o.status === "Menunggu Driver"; });
      var active = SG.state.orders.filter(function (o) { return o.driverId === cd.id && o.status === "Diproses"; });
      container.innerHTML = '<div class="card"><div class="portal-row"><div><span class="' + (isOnline ? "badge-green" : "badge-amber") + '">' + (isOnline ? "DRIVER ONLINE" : "DRIVER OFFLINE") + '</span><div class="portal-title" style="margin-top:4px;">' + SG.escapeHtml(cd.name) + '</div><div class="portal-desc">Saldo: ' + SG.formatRp(cd.saldo) + ' • Plat: ' + SG.escapeHtml(cd.plateNumber || "-") + '</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="toggleDriverOnline()">' + (isOnline ? "Offline" : "Online") + '</button><button type="button" class="btn-danger" onclick="logoutRole(\'Driver\')">Keluar</button></div></div>' +
        '<div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;"><span class="item-meta">🔔 Notifikasi Order Masuk</span><button type="button" class="btn-inline" onclick="requestNotifyPermission()">Aktifkan Notif</button></div>' +
        (waiting.length ? waiting.map(function (o) {
          return '<div class="item-card-col" style="margin-top:8px;"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.serviceName) + '</div><span class="badge-amber">Order Baru</span></div><div class="item-meta">' + SG.escapeHtml(o.route) + ' • ' + SG.formatRp(o.price) + '</div><button type="button" class="btn-primary" onclick="acceptOrder(\'' + SG.escapeHtml(o.id) + '\')">Terima Order</button></div>';
        }).join("") : '<div class="item-meta" style="margin-top:8px;">Belum ada order menunggu driver.</div>') +
        active.map(function (o) {
          return '<div class="item-card-col" style="margin-top:8px;"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.serviceName) + '</div><span class="badge-blue">Diproses</span></div><div class="item-meta">' + SG.escapeHtml(o.route) + ' • ' + SG.formatRp(o.price) + '</div><button type="button" class="btn-primary" onclick="completeOrder(\'' + SG.escapeHtml(o.id) + '\')">Selesaikan Order</button></div>';
        }).join("") + '</div>';
      return;
    }

    if (p === "merchant") {
      var cm = SG.findUserById(SG.state.currentMerchantId);
      if (!cm) {
        container.innerHTML = '<div class="card"><div class="portal-row"><div><div class="portal-title">Portal Merchant</div><div class="portal-desc">Masuk atau daftar toko/warung baru.</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="openAuthModal(\'Merchant\',\'register\')">Daftar</button><button type="button" class="btn-primary" onclick="openAuthModal(\'Merchant\',\'login\')">Masuk</button></div></div></div>';
        return;
      }
      var mOrders = SG.state.orders.filter(function (o) { return o.merchantId === cm.id; });
      container.innerHTML = '<div class="card"><div class="portal-row"><div><span class="badge-blue">MERCHANT AKTIF</span><div class="portal-title" style="margin-top:4px;">' + SG.escapeHtml(cm.name) + '</div><div class="portal-desc">' + SG.escapeHtml(cm.storeAddress || "Tuban") + ' • Saldo: ' + SG.formatRp(cm.saldo) + '</div></div><button type="button" class="btn-danger" onclick="logoutRole(\'Merchant\')">Keluar</button></div>' +
        '<div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;"><span class="item-meta">🧾 Pesanan Masuk (' + mOrders.length + ')</span><button type="button" class="btn-inline" onclick="requestNotifyPermission()">Aktifkan Notif</button></div>' +
        (mOrders.length ? mOrders.map(function (o) {
          var badge = o.status === "Selesai" ? "badge-green" : (o.status === "Diproses" ? "badge-blue" : "badge-amber");
          return '<div class="item-card-col" style="margin-top:8px;"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.serviceName) + '</div><span class="' + badge + '">' + SG.escapeHtml(o.status) + '</span></div><div class="item-meta">' + SG.escapeHtml(o.customer || "Warga") + ' • ' + SG.formatRp(o.price) + '</div><div class="item-meta">' + SG.escapeHtml(o.route) + '</div></div>';
        }).join("") : '<div class="item-meta" style="margin-top:8px;">Belum ada pesanan untuk toko ini.</div>') + '</div>';
      return;
    }

    if (p === "admin") {
      var ca = SG.findUserById(SG.state.currentAdminId);
      if (!ca) {
        container.innerHTML = '<div class="card"><div class="portal-row"><div><div class="portal-title">⚙️ Portal Admin</div><div class="portal-desc">Masuk untuk mengatur tarif &amp; program diskon.</div></div><button type="button" class="btn-primary" onclick="openAuthModal(\'Admin\',\'login\')">Masuk Admin</button></div></div>';
        return;
      }
      var s = SG.state.settings;
      container.innerHTML = '<div class="card">' +
        '<div class="portal-row" style="margin-bottom:10px;"><div><span class="badge-green">ADMIN AKTIF</span><div class="portal-title" style="margin-top:4px;">Setting Tarif &amp; Diskon</div></div><button type="button" class="btn-danger" onclick="logoutRole(\'Admin\')">Keluar</button></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Tarif Dasar (Rp)</label><input id="adm-dasar" type="number" class="form-input" value="' + s.tarifDasar + '" /></div>' +
        '<div class="form-group"><label class="form-label">Tarif / Km (Rp)</label><input id="adm-perkm" type="number" class="form-input" value="' + s.tarifPerKm + '" /></div></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Tarif Minimum (Rp)</label><input id="adm-min" type="number" class="form-input" value="' + s.tarifMinimum + '" /></div>' +
        '<div class="form-group"><label class="form-label">Program Diskon (%)</label><input id="adm-diskon" type="number" min="0" max="100" class="form-input" value="' + s.diskonPct + '" /></div></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Gratis Ongkir Min (Rp)</label><input id="adm-go-min" type="number" class="form-input" value="' + s.gratisOngkirMin + '" /></div>' +
        '<div class="form-group"><label class="form-label">Maks Gratis Ongkir (Rp)</label><input id="adm-go-max" type="number" class="form-input" value="' + s.gratisOngkirMax + '" /></div></div>' +
        '<div class="form-group"><label class="form-label">Teks Banner Promo</label><textarea id="adm-banner" rows="2" class="form-textarea">' + SG.escapeHtml(s.promoBanner) + '</textarea></div>' +
        '<button type="button" class="btn-primary btn-full" onclick="saveAdminSettings()">💾 Simpan Pengaturan</button>' +
        '</div>';
    }
  };

  SG.saveAdminSettings = function () {
    SG.state.settings.tarifDasar = Math.max(0, Number(document.getElementById("adm-dasar").value) || 0);
    SG.state.settings.tarifPerKm = Math.max(0, Number(document.getElementById("adm-perkm").value) || 0);
    SG.state.settings.tarifMinimum = Math.max(0, Number(document.getElementById("adm-min").value) || 0);
    SG.state.settings.diskonPct = Math.min(100, Math.max(0, Number(document.getElementById("adm-diskon").value) || 0));
    SG.state.settings.gratisOngkirMin = Math.max(0, Number(document.getElementById("adm-go-min").value) || 0);
    SG.state.settings.gratisOngkirMax = Math.max(0, Number(document.getElementById("adm-go-max").value) || 0);
    SG.state.settings.promoBanner = document.getElementById("adm-banner").value.trim() || SG.state.settings.promoBanner;
    SG.addLog("Admin memperbarui tarif & program diskon (" + SG.state.settings.diskonPct + "%).");
    SG.flushShard("settings_live");
    SG.renderPromoBannerAndBadge();
    SG.showToast("Pengaturan diskon & tarif tersimpan!");
  };

  /* ================= ORDER MODAL ================= */
  SG.buildOrderSummaryHtml = function (pr) {
    return '<div class="summary-row"><span class="lbl">Jarak Tempuh</span><span class="val">' + pr.distKm + ' km</span></div>' +
      (pr.itemSubtotal > 0 ? '<div class="summary-row"><span class="lbl">Subtotal Makanan/Produk</span><span class="val">' + SG.formatRp(pr.itemSubtotal) + '</span></div>' : '') +
      '<div class="summary-row"><span class="lbl">Ongkos Kirim / Tarif</span><span class="val">' + SG.formatRp(pr.ongkirRaw) + '</span></div>' +
      (pr.diskon > 0 ? '<div class="summary-row"><span class="lbl">Diskon (' + Number(SG.state.settings.diskonPct || 0) + '%)</span><span class="val" style="color:var(--neon-mint);">−' + SG.formatRp(pr.diskon) + '</span></div>' : '') +
      (pr.gratisOngkir > 0 ? '<div class="summary-row"><span class="lbl">Gratis Ongkir</span><span class="val" style="color:var(--neon-mint);">−' + SG.formatRp(pr.gratisOngkir) + '</span></div>' : '') +
      '<div class="summary-row summary-total"><span>Total Bayar</span><span>' + SG.formatRp(pr.total) + '</span></div>';
  };

  SG.syncOrderTotalsDOM = function () {
    if (!SG.orderDraft) return;
    var pr = SG.calcOrderPricing(SG.orderDraft);
    var box = document.getElementById("ord-summary-box");
    if (box) box.innerHTML = SG.buildOrderSummaryHtml(pr);
    var btn = document.getElementById("ord-submit-btn");
    if (btn) btn.textContent = "Pesan Sekarang • " + SG.formatRp(pr.total);
  };

  SG.openServiceOrderModal = function (svcId) {
    var svc = SG.CONFIG.SERVICES.find(function (s) { return s.id === svcId; });
    if (!svc) return;
    var merchants = SG.state.users.filter(function (u) { return u.role === "Merchant"; });
    var firstMrc = merchants[0] || null;
    SG.orderDraft = {
      serviceId: svc.id, serviceName: svc.name, icon: svc.icon, type: svc.type,
      pickupAddress: svc.type === "catalog" && firstMrc ? (firstMrc.storeAddress || firstMrc.name) : "Gg. Kalibogo, Sambong, Ronggomulyo, Tuban",
      dropoffAddress: "",
      pickupCoord: { lat: -6.8976, lng: 112.0468 },
      dropoffCoord: null,
      distanceKm: 2.5, payMethod: "Tunai/COD",
      merchantId: firstMrc ? firstMrc.id : "", cart: {}
    };
    SG.renderOrderModal();
  };

  SG.renderOrderModal = function () {
    var d = SG.orderDraft;
    if (!d) return;
    var pr = SG.calcOrderPricing(d);
    var catalogHtml = "";
    if (d.type === "catalog") {
      var merchants = SG.state.users.filter(function (u) { return u.role === "Merchant"; });
      var menus = SG.state.menus.filter(function (m) { return !d.merchantId || m.merchantId === d.merchantId; });
      catalogHtml =
        '<div class="form-group"><label class="form-label">Pilih Merchant / Toko</label><select class="form-select" onchange="changeOrderMerchant(this.value)">' +
        merchants.map(function (m) { return '<option value="' + SG.escapeHtml(m.id) + '"' + (d.merchantId === m.id ? " selected" : "") + '>' + SG.escapeHtml(m.name) + '</option>'; }).join("") +
        '</select></div>' +
        '<div style="display:flex;flex-direction:column;gap:7px;margin-bottom:8px;">' +
        menus.map(function (m) {
          var qty = Number((d.cart && d.cart[m.id]) || 0);
          return '<div class="menu-card"><div class="menu-icon">' + SG.escapeHtml(m.icon || "🍜") + '</div><div class="item-info"><div class="item-name">' + SG.escapeHtml(m.name) + '</div><div class="item-meta">' + SG.formatRp(m.price) + '</div></div><div class="qty-ctrl"><button type="button" class="qty-btn" onclick="changeCartQty(\'' + SG.escapeHtml(m.id) + '\',-1)">−</button><span class="qty-val">' + qty + '</span><button type="button" class="qty-btn" onclick="changeCartQty(\'' + SG.escapeHtml(m.id) + '\',1)">+</button></div></div>';
        }).join("") + '</div>';
    }
    SG.openModal(d.icon + " " + d.serviceName,
      catalogHtml +
      '<div class="form-group"><label class="form-label">Lokasi Jemput / Toko</label><div class="addr-row"><input id="ord-pickup" class="form-input" value="' + SG.escapeHtml(d.pickupAddress) + '" oninput="SG.orderDraft.pickupAddress=this.value" /><button type="button" class="btn-inline" onclick="openMapPicker(\'pickup\')">🗺️ Peta</button><button type="button" class="btn-inline" onclick="useGps()">GPS</button></div></div>' +
      '<div class="form-group"><label class="form-label">Alamat Tujuan Pengantaran</label><div class="addr-row"><input id="ord-dropoff" class="form-input" placeholder="Ketik atau pilih dari Peta" value="' + SG.escapeHtml(d.dropoffAddress) + '" oninput="SG.orderDraft.dropoffAddress=this.value;SG.orderDraft.dropoffCoord=null;scheduleAutoDistance()" /><button type="button" class="btn-inline" onclick="openMapPicker(\'dropoff\')">🗺️ Peta</button></div><div class="coord-ready" id="ord-route-status">Ketuk 🗺️ Peta untuk pilih titik &amp; isi otomatis.</div></div>' +
      '<div class="form-group"><label class="form-label">Estimasi Jarak (Km)</label><input id="ord-dist" type="number" step="0.5" min="0.5" class="form-input" value="' + d.distanceKm + '" oninput="SG.orderDraft.distanceKm=Math.max(0.5,Number(this.value)||1);syncOrderTotalsDOM()" /></div>' +
      '<div class="form-group"><label class="form-label">Metode Pembayaran</label><select class="form-select" onchange="SG.orderDraft.payMethod=this.value"><option value="Tunai/COD">Tunai / COD</option><option value="Saldo SambongGo">Saldo SambongGo</option></select></div>' +
      '<div class="route-summary" id="ord-summary-box">' + SG.buildOrderSummaryHtml(pr) + '</div>' +
      '<button type="button" id="ord-submit-btn" class="btn-primary btn-full" onclick="submitOrder()">Pesan Sekarang • ' + SG.formatRp(pr.total) + '</button>'
    );
  };

  SG.changeOrderMerchant = function (id) {
    if (!SG.orderDraft) return;
    SG.orderDraft.merchantId = id;
    var m = SG.findUserById(id);
    if (m) SG.orderDraft.pickupAddress = m.storeAddress || m.name;
    SG.orderDraft.cart = {};
    SG.renderOrderModal();
  };

  SG.changeCartQty = function (menuId, delta) {
    if (!SG.orderDraft) return;
    var next = Math.max(0, Number(SG.orderDraft.cart[menuId] || 0) + delta);
    if (next === 0) delete SG.orderDraft.cart[menuId]; else SG.orderDraft.cart[menuId] = next;
    var btn = document.querySelector('.qty-btn[onclick*="\'' + menuId + '\'"]');
    if (btn && btn.parentElement) btn.parentElement.querySelector(".qty-val").textContent = String(next);
    SG.syncOrderTotalsDOM();
  };

  SG.submitOrder = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.closeModal(); SG.openAuthModal("Customer", "login"); SG.showToast("Silakan login Customer dulu."); return; }
    var d = SG.orderDraft;
    if (!d || !d.dropoffAddress.trim()) { SG.showToast("Masukkan atau pilih alamat tujuan."); return; }
    var pr = SG.calcOrderPricing(d);
    if (d.type === "catalog" && pr.itemSubtotal <= 0) { SG.showToast("Pilih minimal 1 menu."); return; }
    if (d.payMethod === "Saldo SambongGo" && Number(cu.saldo || 0) < pr.total) { SG.showToast("Saldo tidak mencukupi."); return; }
    if (d.payMethod === "Saldo SambongGo") cu.saldo = Number(cu.saldo || 0) - pr.total;

    var oid = "ORD-" + Math.floor(1000 + Math.random() * 9000);
    var newOrder = {
      id: oid, serviceName: d.serviceName,
      route: d.pickupAddress + " → " + d.dropoffAddress,
      merchantId: d.type === "catalog" ? d.merchantId : "",
      customer: cu.name, customerId: cu.id, driver: "", driverId: "", driverPlate: "",
      price: pr.total, payMethod: d.payMethod, status: "Menunggu Driver", time: SG.getTimeNow()
    };
    SG.state.orders.unshift(newOrder);
    SG.knownOrderIds.add(oid);
    SG.addLog("Order #" + oid + " (" + d.serviceName + ") dibuat.");
    SG.flushShard("users_registry");
    SG.flushShard("orders_live");
    SG.upsertOrderDoc(newOrder);
    SG.closeModal();
    SG.renderBalance();
    SG.renderPortal();
    SG.playChime();
    SG.showToast("Order #" + oid + " dibuat (" + SG.formatRp(pr.total) + ")!");
  };

  SG.toggleDriverOnline = function () {
    var cd = SG.findUserById(SG.state.currentDriverId);
    if (!cd) return;
    cd.isOnline = cd.isOnline === false ? true : false;
    SG.flushShard("users_registry");
    SG.renderPortal();
    SG.showToast(cd.isOnline ? "Anda ONLINE, siap terima order." : "Anda OFFLINE.");
  };

  SG.acceptOrder = function (orderId) {
    var cd = SG.findUserById(SG.state.currentDriverId);
    var ord = SG.findOrderById(orderId);
    if (!cd || !ord) return;
    if (cd.isOnline === false) {
      SG.showToast("Aktifkan status ONLINE dulu sebelum menerima order.");
      return;
    }

    if (SG.db && SG.acceptOrderTransaction) {
      SG.acceptOrderTransaction(orderId, cd).then(function (res) {
        if (!res.ok) {
          if (res.reason === "taken") {
            SG.showToast("Order sudah diambil oleh " + res.takenBy + ".");
          } else {
            SG.showToast("Gagal menerima order, coba lagi.");
          }
          SG.renderPortal();
          return;
        }
        var idx = SG.state.orders.findIndex(function (x) { return x.id === orderId; });
        if (idx !== -1) SG.state.orders[idx] = res.order;
        SG.saveLocal();
        SG.addLog("Driver " + cd.name + " menerima order #" + orderId);
        SG.renderPortal();
        SG.showToast("Order #" + orderId + " berhasil Anda ambil!");
      });
      return;
    }

    if (ord.status !== "Menunggu Driver" || ord.driverId) {
      SG.showToast("Order sudah diambil driver lain.");
      SG.renderPortal();
      return;
    }
    ord.status = "Diproses";
    ord.driver = cd.name;
    ord.driverId = cd.id;
    ord.driverPlate = cd.plateNumber || "-";
    SG.upsertOrderDoc(ord);
    SG.renderPortal();
    SG.showToast("Order #" + ord.id + " diterima!");
  };

  SG.completeOrder = function (orderId) {
    var cd = SG.findUserById(SG.state.currentDriverId), ord = SG.findOrderById(orderId);
    if (!ord) return;
    ord.status = "Selesai";
    if (cd) cd.saldo = Number(cd.saldo || 0) + Math.round(Number(ord.price || 0) * 0.9);
    SG.flushShard("users_registry");
    SG.flushShard("orders_live");
    SG.upsertOrderDoc(ord);
    SG.renderBalance();
    SG.renderPortal();
    SG.showToast("Order #" + ord.id + " selesai!");
  };
    SG.cancelOrder = function (orderId) {
    var ord = SG.findOrderById(orderId);
    if (!ord) return;
    if (ord.status === "Selesai" || ord.status === "Dibatalkan") {
      SG.showToast("Order sudah tidak bisa dibatalkan.");
      return;
    }

    // Refund otomatis jika sebelumnya bayar pakai Saldo SambongGo
    if (ord.payMethod === "Saldo SambongGo" && ord.customerId) {
      var cu = SG.findUserById(ord.customerId);
      if (cu) {
        cu.saldo = Number(cu.saldo || 0) + Number(ord.price || 0);
        SG.flushShard("users_registry");
      }
    }

    ord.status = "Dibatalkan";
    SG.addLog("Order #" + ord.id + " dibatalkan.");
    SG.flushShard("orders_live");
    SG.upsertOrderDoc(ord);
    SG.renderBalance();
    SG.renderPortal();
    if (SG.state.activeTab === "aktivitas" && SG.switchBottomTab) {
      SG.switchBottomTab("aktivitas");
    }
    SG.showToast("Order #" + ord.id + " dibatalkan.");
  };


  /* ================= AUTH ================= */
  SG.openModal = function (title, html) {
    document.getElementById("modal-title").textContent = title;
    document.getElementById("modal-body").innerHTML = html;
    document.getElementById("modal-overlay").classList.add("active");
  };
  SG.closeModal = function () { document.getElementById("modal-overlay").classList.remove("active"); };

  SG.openAuthModal = function (role, mode) {
    mode = mode || "login";
    var canRegister = role !== "Admin";
    var tabs = canRegister
      ? '<div class="tab-bar"><button type="button" class="tab-btn ' + (mode === "login" ? "active" : "") + '" onclick="openAuthModal(\'' + role + '\',\'login\')">Masuk</button><button type="button" class="tab-btn ' + (mode === "register" ? "active" : "") + '" onclick="openAuthModal(\'' + role + '\',\'register\')">Daftar ' + role + '</button></div>'
      : '';
    if (mode === "register" && canRegister) {
      var extraField = role === "Driver"
        ? '<div class="form-group"><label class="form-label">Nomor Plat Kendaraan</label><input id="reg-extra" class="form-input" placeholder="S 1234 AB" /></div>'
        : (role === "Merchant" ? '<div class="form-group"><label class="form-label">Alamat Toko / Warung</label><input id="reg-extra" class="form-input" placeholder="Jl. Basuki Rahmad, Tuban" /></div>' : '');
      SG.openModal("Daftar " + role + " Baru", tabs +
        '<div class="form-group"><label class="form-label">' + (role === "Merchant" ? "Nama Toko / Warung" : "Nama Lengkap") + '</label><input id="reg-name" class="form-input" placeholder="Nama lengkap / usaha" /></div>' +
        '<div class="form-group"><label class="form-label">No. HP / WhatsApp</label><input id="reg-phone" class="form-input" placeholder="0812xxxxxxxx" /></div>' +
        '<div class="form-group"><label class="form-label">Buat PIN (6 angka)</label><input id="reg-pin" type="password" class="form-input" placeholder="123456" /></div>' +
        extraField +
        '<button type="button" class="btn-primary btn-full" onclick="submitRegister(\'' + role + '\')">Daftar &amp; Masuk</button>'
      );
      return;
    }
    SG.openModal("Masuk " + role, tabs +
      '<div class="form-group"><label class="form-label">No. HP</label><input id="auth-phone" class="form-input" placeholder="081234567890" /></div>' +
      '<div class="form-group"><label class="form-label">PIN</label><input id="auth-pin" type="password" class="form-input" placeholder="PIN Anda" /></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitAuth(\'' + role + '\')">Masuk</button>'
    );
  };

  SG.submitRegister = function (role) {
    var name = (document.getElementById("reg-name").value || "").trim();
    var phone = SG.normalizePhone(document.getElementById("reg-phone").value);
    var pin = String(document.getElementById("reg-pin").value || "").trim();
    var extraEl = document.getElementById("reg-extra");
    var extra = extraEl ? extraEl.value.trim() : "";
    if (!name || !phone || pin.length < 4) { SG.showToast("Lengkapi nama, No. HP, dan PIN min. 4 digit."); return; }
    if (SG.state.users.some(function (u) { return u.role === role && SG.normalizePhone(u.phone) === phone; })) {
      SG.showToast("No. HP sudah terdaftar sebagai " + role + "."); return;
    }
    var prefix = role === "Driver" ? "DRV-" : (role === "Merchant" ? "MRC-" : "USR-");
    var newUser = { id: prefix + Date.now().toString().slice(-4), name: name, phone: phone, role: role, pin: pin, saldo: 0, poin: 0 };
    if (role === "Driver") { newUser.isOnline = true; newUser.plateNumber = extra || "-"; }
    if (role === "Merchant") { newUser.isOpen = true; newUser.storeAddress = extra || "Ronggomulyo, Tuban"; }
    SG.state.users.push(newUser);
    if (role === "Customer") SG.state.currentUserId = newUser.id;
    if (role === "Driver") SG.state.currentDriverId = newUser.id;
    if (role === "Merchant") SG.state.currentMerchantId = newUser.id;
    SG.state.activePortal = role.toLowerCase();
    SG.addLog(role + " baru terdaftar: " + name);
    SG.flushShard("users_registry");
    SG.closeModal(); SG.renderBalance(); SG.renderPortal();
    if (role === "Driver" || role === "Merchant") SG.requestNotifyPermission();
    SG.showToast("Berhasil daftar sebagai " + role + "!");
  };

  SG.submitAuth = function (role) {
    var phone = SG.normalizePhone(document.getElementById("auth-phone").value);
    var pin = String(document.getElementById("auth-pin").value || "").trim();
    var u = SG.state.users.find(function (x) {
      return x.role === role && SG.normalizePhone(x.phone) === phone && String(x.pin).trim() === pin;
    });
    if (!u) { SG.showToast("No. HP atau PIN salah untuk " + role + "."); return; }
    if (role === "Customer") SG.state.currentUserId = u.id;
    if (role === "Driver") SG.state.currentDriverId = u.id;
    if (role === "Merchant") SG.state.currentMerchantId = u.id;
    if (role === "Admin") SG.state.currentAdminId = u.id;
    SG.state.activePortal = role.toLowerCase();
    SG.saveLocal(); SG.closeModal(); SG.renderBalance(); SG.renderPortal();
    if (role === "Driver" || role === "Merchant") SG.requestNotifyPermission();
    SG.showToast("Selamat datang, " + u.name + "!");
  };

  SG.logoutRole = function (role) {
    if (role === "Customer") SG.state.currentUserId = "";
    if (role === "Driver") SG.state.currentDriverId = "";
    if (role === "Merchant") SG.state.currentMerchantId = "";
    if (role === "Admin") SG.state.currentAdminId = "";
    SG.saveLocal(); SG.renderBalance(); SG.renderPortal();
  };

  /* ================= WALLET & NOTIF ================= */
  SG.openTopupModal = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.openAuthModal("Customer", "login"); return; }
    SG.openModal("Top Up Saldo",
      '<div class="form-group"><label class="form-label">Nominal (Rp)</label><input id="topup-amt" type="number" class="form-input" value="50000" /></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitTopup()">Tambah Saldo</button>'
    );
  };
  SG.submitTopup = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    var amt = Math.max(0, Number(document.getElementById("topup-amt").value) || 0);
    if (!cu || amt < 1000) return;
    cu.saldo = Number(cu.saldo || 0) + amt;
    SG.flushShard("users_registry"); SG.closeModal(); SG.renderBalance(); SG.renderPortal();
    SG.showToast("Saldo bertambah " + SG.formatRp(amt));
  };
  SG.openWithdrawModal = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.openAuthModal("Customer", "login"); return; }
    SG.openModal("Tarik Saldo",
      '<div class="form-group"><label class="form-label">Nominal (Rp)</label><input id="wd-amt" type="number" class="form-input" value="20000" /></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitWithdraw()">Ajukan Tarik</button>'
    );
  };
  SG.submitWithdraw = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    var amt = Math.max(0, Number(document.getElementById("wd-amt").value) || 0);
    if (!cu || amt < 1000 || amt > Number(cu.saldo || 0)) { SG.showToast("Saldo tidak cukup."); return; }
    cu.saldo = Number(cu.saldo || 0) - amt;
    SG.flushShard("users_registry"); SG.closeModal(); SG.renderBalance(); SG.renderPortal();
    SG.showToast("Penarikan " + SG.formatRp(amt) + " diproses.");
  };
  SG.openNotifications = function () {
    SG.state.unreadNotifs = 0;
    SG.saveLocal();
    SG.updateNotifBadge();
    SG.openModal("Notifikasi", SG.state.logs.slice(0, 12).map(function (l) {
      return '<div class="item-card-col"><div class="portal-row"><span class="item-name">' + SG.escapeHtml(l.text) + '</span><span class="item-meta">' + SG.escapeHtml(l.time) + '</span></div></div>';
    }).join(""));
  };

  /* ================= EXPOSE GLOBALS ================= */
  window.toggleThemeMode = SG.toggleThemeMode;
  window.switchPortal = SG.switchPortal;
  window.switchBottomTab = SG.switchBottomTab;
  window.openAuthModal = SG.openAuthModal;
  window.submitAuth = SG.submitAuth;
  window.submitRegister = SG.submitRegister;
  window.logoutRole = SG.logoutRole;
  window.saveAdminSettings = SG.saveAdminSettings;
  window.openTopupModal = SG.openTopupModal;
  window.submitTopup = SG.submitTopup;
  window.openWithdrawModal = SG.openWithdrawModal;
  window.submitWithdraw = SG.submitWithdraw;
  window.openNotifications = SG.openNotifications;
  window.closeModal = SG.closeModal;
  window.openServiceOrderModal = SG.openServiceOrderModal;
  window.changeOrderMerchant = SG.changeOrderMerchant;
  window.changeCartQty = SG.changeCartQty;
  window.useGps = SG.useGps;
  window.openMapPicker = SG.openMapPicker;
  window.closeMapPicker = SG.closeMapPicker;
  window.centerMapToGps = SG.centerMapToGps;
  window.confirmMapPick = SG.confirmMapPick;
  window.autoCalcOrderDistance = SG.autoCalcOrderDistance;
  window.scheduleAutoDistance = SG.scheduleAutoDistance;
  window.submitOrder = SG.submitOrder;
  window.toggleDriverOnline = SG.toggleDriverOnline;
  window.acceptOrder = SG.acceptOrder;
  window.completeOrder = SG.completeOrder;
  window.requestNotifyPermission = SG.requestNotifyPermission;
  window.syncOrderTotalsDOM = SG.syncOrderTotalsDOM;
  window.cancelOrder = SG.cancelOrder;


  /* ================= BOOT & PWA SW REGISTER ================= */
  var savedTheme = "dark";
  try { savedTheme = localStorage.getItem(SG.CONFIG.THEME_KEY) || "dark"; } catch (e) {}
  SG.applyTheme(savedTheme);
  SG.seedKnownOrders(SG.state.orders);
  SG.updateNotifBadge();
  SG.renderPromoBannerAndBadge();
  SG.renderServicesGrid();
  SG.renderPromoCarousel();
  SG.renderBalance();
  SG.renderPortal();
  SG.initFirebase();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    });
  }
})();
