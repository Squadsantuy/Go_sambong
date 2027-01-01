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
    var tBtn = document.getElementById("theme-toggle-btn");
    if (tBtn) tBtn.textContent = theme === "light" ? "🌙" : "☀️";
    var qaIcon = document.getElementById("qa-theme-icon");
    if (qaIcon) qaIcon.textContent = theme === "light" ? "🌙" : "☀️";
    var qaLbl = document.getElementById("qa-theme-label");
    if (qaLbl) qaLbl.textContent = theme === "light" ? "Gelap" : "Terang";
  };

  SG.toggleThemeMode = function () {
    SG.applyTheme(document.body.getAttribute("data-theme") === "light" ? "dark" : "light");
  };

  /* ================= PHOTO COMPRESS ================= */
  SG.readImageCompressed = function (file, callback) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        var maxW = 360;
        var scale = Math.min(1, maxW / (img.width || maxW));
        var canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        callback(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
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
    var el = document.getElementById("header-promo-text");
    if (el) el.innerHTML = "📣 <strong>Info SambongGo:</strong> " + SG.escapeHtml(SG.state.settings.promoBanner);
    var badge = document.getElementById("promo-badge-pct");
    if (badge) badge.textContent = "Hemat " + Number(SG.state.settings.diskonPct || 0) + "%";
  };

  SG.renderBalance = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    var saldoEl = document.getElementById("saldo-display");
    var poinEl = document.getElementById("poin-display");
    if (saldoEl) saldoEl.textContent = SG.formatRp(cu ? cu.saldo : 0);
    if (poinEl) poinEl.textContent = (cu ? cu.poin : 0) + " Poin";
    var authBtn = document.getElementById("header-auth-btn");
    if (authBtn) {
      if (cu) {
        authBtn.textContent = cu.name.split(" ")[0];
        authBtn.onclick = function () { SG.switchBottomTab("akun"); };
      } else {
        authBtn.textContent = "Masuk";
        authBtn.onclick = function () { SG.openAuthModal("Customer", "login"); };
      }
    }
  };

  SG.renderServicesGrid = function () {
    var grid = document.getElementById("services-grid");
    if (!grid) return;
    grid.innerHTML = SG.CONFIG.SERVICES.map(function (s) {
      return '<button type="button" class="svc-item" onclick="openServiceOrderModal(\'' + s.id + '\')"><span class="svc-icon">' + s.icon + '</span><span class="svc-name">' + SG.escapeHtml(s.name) + '</span></button>';
    }).join("");
  };

  SG.renderPromoCarousel = function () {
    var el = document.getElementById("promo-carousel");
    if (!el) return;
    el.innerHTML = (SG.state.settings.promos || []).map(function (p) {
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
      var el = document.getElementById(id);
      if (el) el.classList.toggle("hidden", !showHome);
    });
    var container = document.getElementById("portal-container");
    if (!container) return;
    if (showHome) { SG.renderPortal(); return; }

    if (tab === "aktivitas") {
      container.innerHTML = '<div class="card"><div class="section-head"><div class="section-title">🧾 Riwayat Pesanan</div><span class="badge-green">' + SG.state.orders.length + ' Order</span></div><div style="display:flex;flex-direction:column;gap:8px;">' +
        SG.state.orders.map(function (o) {
          var badge = o.status === "Selesai"
            ? "badge-green"
            : (o.status === "Diproses" || o.status === "Sedang Dibuat" || o.status === "Siap Ambil / Kirim"
              ? "badge-blue"
              : (o.status === "Dibatalkan" ? "badge-danger" : "badge-amber"));
          var driverInfo = o.driver
            ? '<div class="item-meta">🛵 Driver: <strong>' + SG.escapeHtml(o.driver) + '</strong> (' + SG.escapeHtml(o.driverPlate || "-") + ')</div>'
            : '';
          var cancelBtn = (o.status === "Menunggu Driver" || o.status === "Menunggu Konfirmasi" || o.status === "Diproses" || o.status === "Sedang Dibuat")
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
      var avatarHtml = cd.photo
        ? '<img src="' + cd.photo + '" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover;border:2px solid var(--neon-cyan);" />'
        : '<div class="menu-icon">🛵</div>';

      container.innerHTML = '<div class="card">' +
        '<div class="portal-row"><div style="display:flex;gap:10px;align-items:center;">' + avatarHtml + '<div><span class="' + (isOnline ? "badge-green" : "badge-amber") + '">' + (isOnline ? "DRIVER ONLINE" : "DRIVER OFFLINE") + '</span><div class="portal-title" style="margin-top:4px;">' + SG.escapeHtml(cd.name) + '</div><div class="portal-desc">Saldo: ' + SG.formatRp(cd.saldo) + ' • Plat: ' + SG.escapeHtml(cd.plateNumber || "-") + '</div></div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="toggleDriverOnline()">' + (isOnline ? "Offline" : "Online") + '</button><button type="button" class="btn-danger" onclick="logoutRole(\'Driver\')">Keluar</button></div></div>' +
        '<div class="item-card-col" style="margin-top:10px;">' +
        '<div class="item-name" style="margin-bottom:6px;">⚙️ Dashboard Profil &amp; Kendaraan Driver</div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">No. HP / WA</label><input id="drv-phone" class="form-input" value="' + SG.escapeHtml(cd.phone || "") + '" /></div>' +
        '<div class="form-group"><label class="form-label">No. Polisi (Plat)</label><input id="drv-plate" class="form-input" value="' + SG.escapeHtml(cd.plateNumber || "") + '" /></div></div>' +
        '<div class="form-group"><label class="form-label">Foto Driver</label><input id="drv-photo" type="file" accept="image/*" class="form-input" onchange="onDriverPhotoChange(this)" /></div>' +
        '<button type="button" class="btn-outline btn-full" onclick="saveDriverProfile()">Simpan Profil Driver</button>' +
        '</div>' +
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
      var myMenus = SG.state.menus.filter(function (m) { return m.merchantId === cm.id; });

      container.innerHTML = '<div class="card">' +
        '<div class="portal-row"><div><span class="badge-blue">MERCHANT AKTIF</span><div class="portal-title" style="margin-top:4px;">' + SG.escapeHtml(cm.name) + '</div><div class="portal-desc">' + SG.escapeHtml(cm.storeAddress || "Tuban") + ' • Saldo: ' + SG.formatRp(cm.saldo) + '</div></div><button type="button" class="btn-danger" onclick="logoutRole(\'Merchant\')">Keluar</button></div>' +
        '<div class="item-card-col" style="margin-top:10px;">' +
        '<div class="item-name" style="margin-bottom:6px;">🏪 Pengaturan Toko</div>' +
        '<div class="form-group"><label class="form-label">Nama Toko</label><input id="mrc-name" class="form-input" value="' + SG.escapeHtml(cm.name || "") + '" /></div>' +
        '<div class="form-group"><label class="form-label">Alamat Toko</label><input id="mrc-addr" class="form-input" value="' + SG.escapeHtml(cm.storeAddress || "") + '" /></div>' +
        '<button type="button" class="btn-outline btn-full" onclick="saveMerchantStore()">Simpan Info Toko</button>' +
        '</div>' +
        '<div class="item-card-col" style="margin-top:10px;">' +
        '<div class="item-name" style="margin-bottom:6px;">➕ Tambah Produk</div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Nama Produk</label><input id="prd-name" class="form-input" placeholder="Nasi Goreng" /></div>' +
        '<div class="form-group"><label class="form-label">Harga (Rp)</label><input id="prd-price" type="number" class="form-input" placeholder="15000" /></div></div>' +
        '<div class="form-group"><label class="form-label">Foto Produk</label><input id="prd-photo" type="file" accept="image/*" class="form-input" /></div>' +
        '<button type="button" class="btn-primary btn-full" onclick="addMerchantProduct()">Tambah Produk</button>' +
        '<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">' +
        (myMenus.length ? myMenus.map(function (m) {
          return '<div class="menu-card">' +
            (m.photo ? '<img src="' + m.photo + '" alt="" style="width:40px;height:40px;border-radius:8px;object-fit:cover;" />' : '<div class="menu-icon">🍜</div>') +
            '<div class="item-info"><div class="item-name">' + SG.escapeHtml(m.name) + '</div><div class="item-meta">' + SG.formatRp(m.price) + '</div></div>' +
            '<button type="button" class="btn-danger" onclick="deleteMerchantProduct(\'' + SG.escapeHtml(m.id) + '\')">Hapus</button></div>';
        }).join("") : '<div class="item-meta">Belum ada produk di toko ini.</div>') +
        '</div></div>' +
        '<div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;"><span class="item-meta">🧾 Pesanan Masuk (' + mOrders.length + ') — Diproses langsung toko</span><button type="button" class="btn-inline" onclick="requestNotifyPermission()">Aktifkan Notif</button></div>' +
        (mOrders.length ? mOrders.map(function (o) {
          var badge = o.status === "Selesai" ? "badge-green" : (o.status === "Dibatalkan" ? "badge-danger" : "badge-blue");
          return '<div class="item-card-col" style="margin-top:8px;"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.serviceName) + '</div><span class="' + badge + '">' + SG.escapeHtml(o.status) + '</span></div><div class="item-meta">' + SG.escapeHtml(o.customer || "Warga") + ' • ' + SG.formatRp(o.price) + '</div><div class="item-meta">' + SG.escapeHtml(o.route) + '</div>' +
            '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn-outline" onclick="setMerchantOrderStatus(\'' + SG.escapeHtml(o.id) + '\',\'Sedang Dibuat\')">Sedang Dibuat</button>' +
            '<button type="button" class="btn-primary" onclick="setMerchantOrderStatus(\'' + SG.escapeHtml(o.id) + '\',\'Siap Ambil / Kirim\')">Siap Ambil / Kirim</button>' +
            '<button type="button" class="btn-inline" onclick="setMerchantOrderStatus(\'' + SG.escapeHtml(o.id) + '\',\'Selesai\')">Selesai</button>' +
            '</div></div>';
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
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Laundry Kering / Kg</label><input id="adm-lnd-kering" type="number" class="form-input" value="' + (s.laundryKeringPerKg || 7000) + '" /></div>' +
        '<div class="form-group"><label class="form-label">Laundry Basah / Kg</label><input id="adm-lnd-basah" type="number" class="form-input" value="' + (s.laundryBasahPerKg || 5000) + '" /></div></div>' +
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
    SG.state.settings.laundryKeringPerKg = Math.max(0, Number(document.getElementById("adm-lnd-kering").value) || 7000);
    SG.state.settings.laundryBasahPerKg = Math.max(0, Number(document.getElementById("adm-lnd-basah").value) || 5000);
    SG.state.settings.promoBanner = document.getElementById("adm-banner").value.trim() || SG.state.settings.promoBanner;
    SG.addLog("Admin memperbarui tarif & program diskon (" + SG.state.settings.diskonPct + "%).");
    SG.flushShard("settings_live");
    SG.renderPromoBannerAndBadge();
    SG.showToast("Pengaturan diskon & tarif tersimpan!");
  };

  /* ================= DRIVER & MERCHANT ACTIONS ================= */
  SG.saveDriverProfile = function () {
    var cd = SG.findUserById(SG.state.currentDriverId);
    if (!cd) return;
    cd.phone = SG.normalizePhone(document.getElementById("drv-phone").value) || cd.phone;
    cd.plateNumber = (document.getElementById("drv-plate").value || "").trim().toUpperCase() || "-";
    SG.flushShard("users_registry");
    SG.renderPortal();
    SG.showToast("Profil driver tersimpan!");
  };

  SG.onDriverPhotoChange = function (input) {
    var cd = SG.findUserById(SG.state.currentDriverId);
    if (!cd || !input.files || !input.files[0]) return;
    SG.readImageCompressed(input.files[0], function (dataUrl) {
      cd.photo = dataUrl;
      SG.flushShard("users_registry");
      SG.renderPortal();
      SG.showToast("Foto driver diperbarui!");
    });
  };

  SG.saveMerchantStore = function () {
    var cm = SG.findUserById(SG.state.currentMerchantId);
    if (!cm) return;
    cm.name = (document.getElementById("mrc-name").value || "").trim() || cm.name;
    cm.storeAddress = (document.getElementById("mrc-addr").value || "").trim() || cm.storeAddress;
    SG.flushShard("users_registry");
    SG.renderPortal();
    SG.showToast("Info toko tersimpan!");
  };

  SG.addMerchantProduct = function () {
    var cm = SG.findUserById(SG.state.currentMerchantId);
    if (!cm) return;
    var name = (document.getElementById("prd-name").value || "").trim();
    var price = Math.max(0, Number(document.getElementById("prd-price").value) || 0);
    var fileInput = document.getElementById("prd-photo");
    if (!name || price <= 0) { SG.showToast("Isi nama produk dan harga."); return; }
    var pushItem = function (photoUrl) {
      SG.state.menus.unshift({
        id: "MNU-" + Date.now().toString().slice(-5),
        merchantId: cm.id,
        name: name,
        price: price,
        photo: photoUrl || "",
        icon: "🍜"
      });
      SG.flushShard("orders_live");
      SG.renderPortal();
      SG.showToast("Produk ditambahkan!");
    };
    if (fileInput && fileInput.files && fileInput.files[0]) {
      SG.readImageCompressed(fileInput.files[0], pushItem);
    } else {
      pushItem("");
    }
  };

  SG.deleteMerchantProduct = function (menuId) {
    SG.state.menus = SG.state.menus.filter(function (m) { return m.id !== menuId; });
    SG.flushShard("orders_live");
    SG.renderPortal();
    SG.showToast("Produk dihapus.");
  };

  SG.setMerchantOrderStatus = function (orderId, nextStatus) {
    var ord = SG.findOrderById(orderId);
    if (!ord) return;
    ord.status = nextStatus;
    SG.flushShard("orders_live");
    SG.upsertOrderDoc(ord);
    if (SG.notifyOrderUpdate) SG.notifyOrderUpdate(ord, "Info Toko", "#" + ord.id + " status: " + nextStatus);
    SG.renderPortal();
  };

  /* ================= ORDER MODALS (OJEK, MERCHANT, LAUNDRY, TUKANG) ================= */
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
    if (svcId === "catalog" || svcId === "food" || svcId === "merchant") {
      SG.openMerchantCatalogModal();
      return;
    }
    if (svcId === "laundry") {
      SG.openLaundryModal();
      return;
    }
    if (svcId === "tukang") {
      SG.openTukangModal();
      return;
    }

    var svc = SG.CONFIG.SERVICES.find(function (s) { return s.id === svcId; });
    if (!svc) return;
    SG.orderDraft = {
      serviceId: svc.id, serviceName: svc.name, icon: svc.icon, type: svc.type || "ride",
      pickupAddress: "Gg. Kalibogo, Sambong, Ronggomulyo, Tuban",
      dropoffAddress: "",
      pickupCoord: { lat: -6.8976, lng: 112.0468 },
      dropoffCoord: null,
      distanceKm: 2.5, payMethod: "Tunai/COD",
      merchantId: "", cart: {}
    };
    SG.renderOrderModal();
  };

  SG.renderOrderModal = function () {
    var d = SG.orderDraft;
    if (!d) return;
    var pr = SG.calcOrderPricing(d);
    SG.openModal(d.icon + " " + d.serviceName,
      '<div class="form-group"><label class="form-label">Lokasi Jemput</label><div class="addr-row"><input id="ord-pickup" class="form-input" value="' + SG.escapeHtml(d.pickupAddress) + '" oninput="SG.orderDraft.pickupAddress=this.value" /><button type="button" class="btn-inline" onclick="openMapPicker(\'pickup\')">🗺️ Peta</button><button type="button" class="btn-inline" onclick="useGps()">GPS</button></div></div>' +
      '<div class="form-group"><label class="form-label">Alamat Tujuan</label><div class="addr-row"><input id="ord-dropoff" class="form-input" placeholder="Ketik atau pilih dari Peta" value="' + SG.escapeHtml(d.dropoffAddress) + '" oninput="SG.orderDraft.dropoffAddress=this.value;SG.orderDraft.dropoffCoord=null;scheduleAutoDistance()" /><button type="button" class="btn-inline" onclick="openMapPicker(\'dropoff\')">🗺️ Peta</button></div><div class="coord-ready" id="ord-route-status">Ketuk 🗺️ Peta untuk pilih titik &amp; isi otomatis.</div></div>' +
      '<div class="form-group"><label class="form-label">Estimasi Jarak (Km)</label><input id="ord-dist" type="number" step="0.5" min="0.5" class="form-input" value="' + d.distanceKm + '" oninput="SG.orderDraft.distanceKm=Math.max(0.5,Number(this.value)||1);syncOrderTotalsDOM()" /></div>' +
      '<div class="form-group"><label class="form-label">Metode Pembayaran</label><select class="form-select" onchange="SG.orderDraft.payMethod=this.value"><option value="Tunai/COD">Tunai / COD</option><option value="Saldo SambongGo">Saldo SambongGo</option></select></div>' +
      '<div class="route-summary" id="ord-summary-box">' + SG.buildOrderSummaryHtml(pr) + '</div>' +
      '<button type="button" id="ord-submit-btn" class="btn-primary btn-full" onclick="submitOrder()">Pesan Sekarang • ' + SG.formatRp(pr.total) + '</button>'
    );
  };

  SG.submitOrder = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.closeModal(); SG.openAuthModal("Customer", "login"); SG.showToast("Silakan login Customer dulu."); return; }
    var d = SG.orderDraft;
    if (!d || !d.dropoffAddress.trim()) { SG.showToast("Masukkan atau pilih alamat tujuan."); return; }
    var pr = SG.calcOrderPricing(d);
    if (d.payMethod === "Saldo SambongGo" && Number(cu.saldo || 0) < pr.total) { SG.showToast("Saldo tidak mencukupi."); return; }
    if (d.payMethod === "Saldo SambongGo") cu.saldo = Number(cu.saldo || 0) - pr.total;

    var oid = "ORD-" + Math.floor(1000 + Math.random() * 9000);
    var newOrder = {
      id: oid, kind: "ojek", serviceName: d.serviceName,
      route: d.pickupAddress + " → " + d.dropoffAddress,
      merchantId: "", customer: cu.name, customerId: cu.id, driver: "", driverId: "", driverPlate: "",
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

  SG.openMerchantCatalogModal = function (merchantId) {
    var merchants = SG.state.users.filter(function (u) { return u.role === "Merchant"; });
    var activeMrc = SG.findUserById(merchantId) || merchants[0];
    if (!activeMrc) { SG.showToast("Belum ada merchant terdaftar."); return; }
    var menus = SG.state.menus.filter(function (m) { return m.merchantId === activeMrc.id; });
    SG.orderDraft = { merchantId: activeMrc.id, cart: {} };
    var html =
      '<div class="form-group"><label class="form-label">Pilih Toko</label><select class="form-select" onchange="openMerchantCatalogModal(this.value)">' +
      merchants.map(function (m) { return '<option value="' + SG.escapeHtml(m.id) + '"' + (m.id === activeMrc.id ? " selected" : "") + '>' + SG.escapeHtml(m.name) + '</option>'; }).join("") +
      '</select></div>' +
      '<div class="item-meta" style="margin-bottom:8px;">📍 ' + SG.escapeHtml(activeMrc.storeAddress || "Tuban") + ' • Diproses langsung oleh toko (tanpa driver).</div>' +
      (menus.length ? menus.map(function (m) {
        return '<div class="menu-card">' +
          (m.photo ? '<img src="' + m.photo + '" alt="" style="width:44px;height:44px;border-radius:8px;object-fit:cover;" />' : '<div class="menu-icon">🍜</div>') +
          '<div class="item-info"><div class="item-name">' + SG.escapeHtml(m.name) + '</div><div class="item-meta">' + SG.formatRp(m.price) + '</div></div>' +
          '<div class="qty-ctrl"><button type="button" class="qty-btn" onclick="changeMerchantDraftQty(\'' + m.id + '\',-1)">−</button><span class="qty-val" id="mqty-' + m.id + '">0</span><button type="button" class="qty-btn" onclick="changeMerchantDraftQty(\'' + m.id + '\',1)">+</button></div></div>';
      }).join("") : '<div class="item-meta">Toko belum punya produk.</div>') +
      '<div class="form-group" style="margin-top:8px;"><label class="form-label">Catatan / Ambil atau Kirim Toko</label><input id="mrc-note" class="form-input" placeholder="Contoh: Ambil jam 18.00 / Kirim ke Sambong" /></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitMerchantDirectOrder()">Kirim Pesanan ke Toko</button>';
    SG.openModal("🛒 Pesan Langsung ke Toko", html);
  };

  SG.changeMerchantDraftQty = function (menuId, delta) {
    var cur = Math.max(0, Number((SG.orderDraft.cart && SG.orderDraft.cart[menuId]) || 0) + delta);
    SG.orderDraft.cart[menuId] = cur;
    var el = document.getElementById("mqty-" + menuId);
    if (el) el.textContent = String(cur);
  };

  SG.submitMerchantDirectOrder = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.closeModal(); SG.openAuthModal("Customer", "login"); return; }
    var mrc = SG.findUserById(SG.orderDraft.merchantId);
    if (!mrc) return;
    var subtotal = 0, items = [];
    SG.state.menus.forEach(function (m) {
      var q = Number(SG.orderDraft.cart[m.id] || 0);
      if (q > 0) { subtotal += q * Number(m.price || 0); items.push(m.name + " x" + q); }
    });
    if (subtotal <= 0) { SG.showToast("Pilih minimal 1 produk."); return; }
    var note = (document.getElementById("mrc-note").value || "").trim() || (mrc.storeAddress || mrc.name);
    var oid = "MRC-" + Math.floor(1000 + Math.random() * 9000);
    var ord = {
      id: oid, kind: "merchant", serviceName: "Toko: " + mrc.name,
      route: items.join(", ") + " (" + note + ")",
      merchantId: mrc.id, customer: cu.name, customerId: cu.id,
      driver: "", driverId: "", price: subtotal, payMethod: "Tunai/COD",
      status: "Menunggu Konfirmasi", time: SG.getTimeNow()
    };
    SG.state.orders.unshift(ord);
    SG.knownOrderIds.add(oid);
    SG.flushShard("orders_live");
    SG.upsertOrderDoc(ord);
    if (SG.notifyOrderUpdate) SG.notifyOrderUpdate(ord, "Pesanan Terkirim", "#" + oid + " dikirim ke " + mrc.name);
    SG.closeModal();
    if (SG.state.activeTab === "aktivitas") SG.switchBottomTab("aktivitas");
  };

  SG.openLaundryModal = function () {
    var s = SG.state.settings;
    var kering = Number(s.laundryKeringPerKg || 7000);
    var basah = Number(s.laundryBasahPerKg || 5000);
    SG.openModal("🧺 Jasa Laundry Kiloan",
      '<div class="form-group"><label class="form-label">Alamat Jemput / Antar</label><input id="lnd-addr" class="form-input" placeholder="Jl. / Gang, Sambong, Tuban" /></div>' +
      '<div class="form-row-2"><div class="form-group"><label class="form-label">Jenis Layanan</label><select id="lnd-mode" class="form-select" onchange="calcLaundryPreview()"><option value="kering">Kering (' + SG.formatRp(kering) + '/kg)</option><option value="basah">Basah (' + SG.formatRp(basah) + '/kg)</option></select></div>' +
      '<div class="form-group"><label class="form-label">Berat (Kg)</label><input id="lnd-kg" type="number" min="0.5" step="0.5" class="form-input" value="3" oninput="calcLaundryPreview()" /></div></div>' +
      '<div class="route-summary" id="lnd-total">Estimasi: ' + SG.formatRp(kering * 3) + '</div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitLaundryOrder()">Pesan Laundry</button>'
    );
  };

  SG.calcLaundryPreview = function () {
    var s = SG.state.settings;
    var mode = document.getElementById("lnd-mode").value;
    var kg = Math.max(0.5, Number(document.getElementById("lnd-kg").value) || 0.5);
    var rate = mode === "basah" ? Number(s.laundryBasahPerKg || 5000) : Number(s.laundryKeringPerKg || 7000);
    document.getElementById("lnd-total").textContent = "Estimasi (" + mode + " " + kg + " kg): " + SG.formatRp(Math.round(rate * kg));
  };

  SG.submitLaundryOrder = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.closeModal(); SG.openAuthModal("Customer", "login"); return; }
    var addr = (document.getElementById("lnd-addr").value || "").trim();
    var mode = document.getElementById("lnd-mode").value;
    var kg = Math.max(0.5, Number(document.getElementById("lnd-kg").value) || 0.5);
    if (!addr) { SG.showToast("Isi alamat laundry."); return; }
    var s = SG.state.settings;
    var rate = mode === "basah" ? Number(s.laundryBasahPerKg || 5000) : Number(s.laundryKeringPerKg || 7000);
    var oid = "LND-" + Math.floor(1000 + Math.random() * 9000);
    var ord = {
      id: oid, kind: "laundry", laundryMode: mode, weightKg: kg,
      serviceName: "Laundry " + (mode === "basah" ? "Basah" : "Kering") + " (" + kg + " kg)",
      route: addr, customer: cu.name, customerId: cu.id,
      price: Math.round(rate * kg), payMethod: "Tunai/COD",
      status: "Menunggu Konfirmasi", time: SG.getTimeNow()
    };
    SG.state.orders.unshift(ord);
    SG.knownOrderIds.add(oid);
    SG.flushShard("orders_live");
    SG.upsertOrderDoc(ord);
    if (SG.notifyOrderUpdate) SG.notifyOrderUpdate(ord, "Order Laundry Masuk", "#" + oid + " • " + kg + " kg (" + mode + ")");
    SG.closeModal();
    if (SG.state.activeTab === "aktivitas") SG.switchBottomTab("aktivitas");
  };

  SG.getTukangList = function () {
    if (Array.isArray(SG.state.tukangs) && SG.state.tukangs.length) return SG.state.tukangs;
    return [
      { id: "TKG-1", name: "Pak Slamet", specialty: "Listrik & Panel Rumah" },
      { id: "TKG-2", name: "Mas Hadi", specialty: "Ledeng, Pipa & Pompa Air" },
      { id: "TKG-3", name: "Pak Yanto", specialty: "Atap, Genteng & Keramik" }
    ];
  };

  SG.openTukangModal = function () {
    var list = SG.getTukangList();
    SG.openModal("🛠️ Daftar Tukang Spesialis",
      '<div class="form-group"><label class="form-label">Pilih Tukang</label><select id="tkg-select" class="form-select">' +
      list.map(function (t) { return '<option value="' + t.id + '">' + SG.escapeHtml(t.name) + ' — ' + SG.escapeHtml(t.specialty) + '</option>'; }).join("") +
      '</select></div>' +
      '<div class="form-group"><label class="form-label">Alamat Lokasi</label><input id="tkg-addr" class="form-input" placeholder="Sambong / Ronggomulyo, Tuban" /></div>' +
      '<div class="form-group"><label class="form-label">Keluhan / Kebutuhan</label><textarea id="tkg-note" rows="2" class="form-textarea" placeholder="Contoh: MCB sering jeglek / kran bocor"></textarea></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitTukangOrder()">Panggil Tukang</button>'
    );
  };

  SG.submitTukangOrder = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.closeModal(); SG.openAuthModal("Customer", "login"); return; }
    var tid = document.getElementById("tkg-select").value;
    var tkg = SG.getTukangList().find(function (t) { return t.id === tid; }) || { id: tid, name: "Tukang", specialty: "Umum" };
    var addr = (document.getElementById("tkg-addr").value || "").trim();
    var note = (document.getElementById("tkg-note").value || "").trim();
    if (!addr) { SG.showToast("Isi alamat lokasi."); return; }
    var oid = "TKG-" + Math.floor(1000 + Math.random() * 9000);
    var ord = {
      id: oid, kind: "tukang", providerId: tkg.id,
      serviceName: "Tukang: " + tkg.name + " (" + tkg.specialty + ")",
      route: addr + (note ? " — " + note : ""),
      customer: cu.name, customerId: cu.id,
      price: 50000, payMethod: "Tunai/COD",
      status: "Menunggu Konfirmasi", time: SG.getTimeNow()
    };
    SG.state.orders.unshift(ord);
    SG.knownOrderIds.add(oid);
    SG.flushShard("orders_live");
    SG.upsertOrderDoc(ord);
    if (SG.notifyOrderUpdate) SG.notifyOrderUpdate(ord, "Panggilan Tukang", "#" + oid + " untuk " + tkg.name);
    SG.closeModal();
    if (SG.state.activeTab === "aktivitas") SG.switchBottomTab("aktivitas");
  };

  /* ================= DRIVER & CANCEL ORDER ================= */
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
          SG.showToast(res.reason === "taken" ? ("Order sudah diambil oleh " + res.takenBy + ".") : "Gagal menerima order.");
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
    if (SG.state.activeTab === "aktivitas" && SG.switchBottomTab) SG.switchBottomTab("aktivitas");
    SG.showToast("Order #" + ord.id + " dibatalkan.");
  };

  /* ================= AUTH & WALLET ================= */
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
  window.saveDriverProfile = SG.saveDriverProfile;
  window.onDriverPhotoChange = SG.onDriverPhotoChange;
  window.saveMerchantStore = SG.saveMerchantStore;
  window.addMerchantProduct = SG.addMerchantProduct;
  window.deleteMerchantProduct = SG.deleteMerchantProduct;
  window.setMerchantOrderStatus = SG.setMerchantOrderStatus;
  window.openMerchantCatalogModal = SG.openMerchantCatalogModal;
  window.changeMerchantDraftQty = SG.changeMerchantDraftQty;
  window.submitMerchantDirectOrder = SG.submitMerchantDirectOrder;
  window.openLaundryModal = SG.openLaundryModal;
  window.calcLaundryPreview = SG.calcLaundryPreview;
  window.submitLaundryOrder = SG.submitLaundryOrder;
  window.openTukangModal = SG.openTukangModal;
  window.submitTukangOrder = SG.submitTukangOrder;
  window.openTopupModal = SG.openTopupModal;
  window.submitTopup = SG.submitTopup;
  window.openWithdrawModal = SG.openWithdrawModal;
  window.submitWithdraw = SG.submitWithdraw;
  window.openNotifications = SG.openNotifications;
  window.closeModal = SG.closeModal;
  window.openServiceOrderModal = SG.openServiceOrderModal;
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
  window.cancelOrder = SG.cancelOrder;
  window.requestNotifyPermission = SG.requestNotifyPermission;
  window.syncOrderTotalsDOM = SG.syncOrderTotalsDOM;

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
