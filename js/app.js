window.SG = window.SG || {};

(function () {
  "use strict";

  SG.orderDraft = null;
  SG.mapPickTarget = null; // "pickup" | "dropoff" | "merchant_customer" | "laundry_customer" | "tukang_address"
  SG._adminRoleFilter = "ALL";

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

  /* ================= PROVIDER SEED & HELPERS ================= */
  SG.ensureProviders = function () {
    SG.state.laundries = Array.isArray(SG.state.laundries) && SG.state.laundries.length ? SG.state.laundries : [
      { id: "LND-1", name: "Laundry Bersih Sambong", address: "Jl. Basuki Rahmad, Tuban", phone: "081234560001", wa: "081234560001", pin: "123456", keringPerKg: 7000, basahPerKg: 5000, isActive: true, isVerified: false, isSuspended: false }
    ];
    SG.state.tukangs = Array.isArray(SG.state.tukangs) && SG.state.tukangs.length ? SG.state.tukangs : [
      { id: "TKG-1", name: "Pak Slamet", address: "Sambong, Tuban", phone: "081234560002", wa: "081234560002", pin: "123456", specialty: "Listrik & Panel", price: 85000, priceType: "per hari", isActive: true, isVerified: false, isSuspended: false },
      { id: "TKG-2", name: "Mas Hadi", address: "Ronggomulyo, Tuban", phone: "081234560003", wa: "081234560003", pin: "123456", specialty: "Ledeng & Pompa Air", price: 60000, priceType: "perbaikan", isActive: true, isVerified: false, isSuspended: false }
    ];
  };

  SG.getActiveTukang = function () {
    SG.ensureProviders();
    var list = SG.state.tukangs || [];
    if (SG.state.currentTukangId) {
      var found = list.find(function (t) { return t.id === SG.state.currentTukangId; });
      if (found) return found;
    }
    return list[0] || null;
  };

  SG.getActiveLaundry = function () {
    SG.ensureProviders();
    var list = SG.state.laundries || [];
    if (SG.state.currentLaundryId) {
      var found = list.find(function (l) { return l.id === SG.state.currentLaundryId; });
      if (found) return found;
    }
    return list[0] || null;
  };

  SG.formatWaHref = function (phone) {
    var digits = String(phone || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.indexOf("0") === 0) digits = "62" + digits.slice(1);
    return "https://wa.me/" + digits;
  };

  SG.maskPin = function (pin) {
    return pin ? "••••" : "-";
  };

  /* ================= VERIFICATION & ADMIN ACCOUNT MANAGEMENT ================= */
  SG.renderVerifiedBadge = function (acc) {
    if (!acc) return "";
    if (acc.isSuspended) return '<span class="badge-danger">DITANGGUHKAN</span>';
    if (acc.isVerified) return '<span class="badge-green">✓ Terverifikasi</span>';
    return '<span class="badge-amber">Belum Verifikasi</span>';
  };

  SG.getAllAccountsForAdmin = function () {
    SG.ensureProviders();
    var out = [];
    (SG.state.users || []).forEach(function (u) {
      if (u.role === "Admin") return;
      out.push({ bucket: "users", id: u.id, role: u.role, name: u.name, phone: u.phone || "-", ref: u });
    });
    (SG.state.tukangs || []).forEach(function (t) {
      out.push({ bucket: "tukangs", id: t.id, role: "Tukang", name: t.name, phone: t.wa || t.phone || "-", ref: t });
    });
    (SG.state.laundries || []).forEach(function (l) {
      out.push({ bucket: "laundries", id: l.id, role: "Laundry", name: l.name, phone: l.wa || l.phone || "-", ref: l });
    });
    return out;
  };

  SG.adminAccountAction = function (bucket, id, action) {
    var list = bucket === "tukangs" ? SG.state.tukangs : (bucket === "laundries" ? SG.state.laundries : SG.state.users);
    if (!Array.isArray(list)) return;
    var idx = list.findIndex(function (x) { return x.id === id; });
    if (idx === -1) return;
    var acc = list[idx];

    if (action === "verify") {
      acc.isVerified = !acc.isVerified;
      SG.showToast((acc.isVerified ? "✓ Diverifikasi: " : "Verifikasi dilepas: ") + acc.name);
    } else if (action === "suspend") {
      acc.isSuspended = !acc.isSuspended;
      if (acc.isSuspended) {
        acc.isOnline = false;
        acc.isOpen = false;
        acc.isActive = false;
        if (SG.state.currentUserId === id) SG.state.currentUserId = "";
        if (SG.state.currentDriverId === id) SG.state.currentDriverId = "";
        if (SG.state.currentMerchantId === id) SG.state.currentMerchantId = "";
        if (SG.state.currentTukangId === id) SG.state.currentTukangId = "";
        if (SG.state.currentLaundryId === id) SG.state.currentLaundryId = "";
      } else {
        acc.isActive = true;
        acc.isOpen = true;
        acc.isOnline = true;
      }
      SG.showToast((acc.isSuspended ? "Akun ditangguhkan: " : "Akun dipulihkan: ") + acc.name);
    } else if (action === "delete") {
      if (!confirm("Hapus permanen akun " + acc.name + "?")) return;
      list.splice(idx, 1);
      if (SG.state.currentUserId === id) SG.state.currentUserId = "";
      if (SG.state.currentDriverId === id) SG.state.currentDriverId = "";
      if (SG.state.currentMerchantId === id) SG.state.currentMerchantId = "";
      if (SG.state.currentTukangId === id) SG.state.currentTukangId = "";
      if (SG.state.currentLaundryId === id) SG.state.currentLaundryId = "";
      SG.showToast("Akun dihapus: " + acc.name);
    }

    SG.saveLocal();
    if (typeof SG.flushShard === "function") SG.flushShard("users_registry");
    SG.renderBalance();
    SG.renderPortal();
  };

  /* ================= ROLE STRIP SYNC (WARGA, DRIVER, MERCHANT, TUKANG, LAUNDRY, ADMIN) ================= */
  SG.ensureRoleStripButtons = function () {
    var strip = document.getElementById("role-strip");
    if (!strip) return;

    var roles = [
      { portal: "customer", icon: "👤", label: "Warga" },
      { portal: "driver", icon: "🛵", label: "Driver" },
      { portal: "merchant", icon: "🏪", label: "Merchant" },
      { portal: "tukang", icon: "🛠️", label: "Tukang" },
      { portal: "laundry", icon: "🧺", label: "Laundry" },
      { portal: "admin", icon: "⚙️", label: "Admin" }
    ];

    var existing = {};
    strip.querySelectorAll(".role-pill").forEach(function (btn) {
      var p = btn.getAttribute("data-portal");
      if (p) existing[p] = btn;
    });

    var hasAll = roles.every(function (r) { return !!existing[r.portal]; });
    if (!hasAll) {
      strip.style.display = "flex";
      strip.style.overflowX = "auto";
      strip.style.gap = "8px";
      strip.style.paddingBottom = "4px";
      strip.innerHTML = roles.map(function (r) {
        var active = (SG.state.activePortal || "customer") === r.portal ? " active" : "";
        return '<button type="button" class="role-pill' + active + '" data-portal="' + r.portal + '" style="flex:0 0 auto;white-space:nowrap;" onclick="switchPortal(\'' + r.portal + '\')">' + r.icon + " " + r.label + "</button>";
      }).join("");
    }

    strip.querySelectorAll(".role-pill").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-portal") === (SG.state.activePortal || "customer"));
    });
  };

  /* ================= GPS & MAP HELPER ================= */
  SG.fillAddressFromGps = function (targetFieldId, onDone) {
    if (!navigator.geolocation) {
      SG.showToast("GPS tidak didukung perangkat ini.");
      return;
    }
    SG.showToast("Mengambil lokasi GPS...");
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = pos.coords.latitude.toFixed(6);
      var lng = pos.coords.longitude.toFixed(6);
      var addr = "GPS (" + lat + ", " + lng + "), Tuban";
      var el = document.getElementById(targetFieldId);
      if (el) el.value = addr;
      if (typeof onDone === "function") onDone(addr, { lat: pos.coords.latitude, lng: pos.coords.longitude });
      SG.showToast("Lokasi GPS terpasang.");
    }, function () {
      SG.showToast("Gagal mengambil GPS. Aktifkan izin lokasi.");
    }, { enableHighAccuracy: true, timeout: 10000 });
  };

  SG.pickTargetAddress = function (targetKey, inputId) {
    SG.mapPickTarget = targetKey;
    if (typeof SG.openMapPicker === "function") {
      SG.openMapPicker(targetKey);
      return;
    }
    SG.fillAddressFromGps(inputId, function (addr) {
      if (!SG.orderDraft) return;
      if (targetKey === "pickup") SG.orderDraft.pickupAddress = addr;
      if (targetKey === "dropoff") SG.orderDraft.dropoffAddress = addr;
      if (targetKey === "merchant_customer") SG.orderDraft.dropoffAddress = addr;
      if (targetKey === "laundry_customer") SG.orderDraft.customerAddress = addr;
      if (targetKey === "tukang_address") SG.orderDraft.address = addr;
    });
  };

  /* ================= PRICING (HANYA DRIVER/OJEK PAKAI TARIF) ================= */
  SG.calcDriverPricing = function (draft) {
    var s = SG.state.settings;
    var distKm = Math.max(Number(s.jarakMin || 1), Number(draft.distanceKm || 0));
    var ratePerKm = Number(s.tarifPerKm || 2000);
    var ongkirRaw = Math.max(Number(s.tarifMinimum || 8000), Number(s.tarifDasar || 3000) + distKm * ratePerKm);
    var diskon = Math.round(ongkirRaw * Number(s.diskonPct || 0) / 100);
    var total = Math.max(0, Math.round(ongkirRaw - diskon));
    return { distKm: Math.round(distKm * 10) / 10, ratePerKm: ratePerKm, ongkirRaw: Math.round(ongkirRaw), diskon: diskon, total: total };
  };

  SG.calcMerchantSubtotal = function (draft) {
    var total = 0;
    if (!draft || !draft.cart) return 0;
    SG.state.menus.forEach(function (m) {
      var q = Number(draft.cart[m.id] || 0);
      if (q > 0) total += q * Number(m.price || 0);
    });
    return Math.round(total);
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
        authBtn.textContent = cu.name.split(" ")[0] + (cu.isVerified ? " ✓" : "");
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
    SG.ensureRoleStripButtons();
    SG.renderPortal();
  };

  SG.renderAccountDirectoryCard = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    var cd = SG.findUserById(SG.state.currentDriverId);
    var cm = SG.findUserById(SG.state.currentMerchantId);
    var ca = SG.findUserById(SG.state.currentAdminId);
    var ct = SG.state.currentTukangId ? (SG.state.tukangs || []).find(function (x) { return x.id === SG.state.currentTukangId; }) : null;
    var cl = SG.state.currentLaundryId ? (SG.state.laundries || []).find(function (x) { return x.id === SG.state.currentLaundryId; }) : null;

    var rows = [
      {
        title: "👤 Warga / Customer",
        status: cu ? (cu.name + " • WA: " + (cu.phone || "-") + " • PIN: " + SG.maskPin(cu.pin)) : "Belum masuk",
        ref: cu,
        active: !!cu,
        loginFn: "openAuthModal('Customer','login')",
        regFn: "openAuthModal('Customer','register')",
        portal: "customer",
        logoutFn: cu ? "logoutRole('Customer')" : ""
      },
      {
        title: "🛵 Driver",
        status: cd ? (cd.name + " • WA: " + (cd.phone || "-") + " • PIN: " + SG.maskPin(cd.pin)) : "Belum masuk",
        ref: cd,
        active: !!cd,
        loginFn: "openAuthModal('Driver','login')",
        regFn: "openAuthModal('Driver','register')",
        portal: "driver",
        logoutFn: cd ? "logoutRole('Driver')" : ""
      },
      {
        title: "🏪 Merchant / Toko",
        status: cm ? (cm.name + " • WA: " + (cm.phone || "-") + " • PIN: " + SG.maskPin(cm.pin)) : "Belum masuk",
        ref: cm,
        active: !!cm,
        loginFn: "openAuthModal('Merchant','login')",
        regFn: "openAuthModal('Merchant','register')",
        portal: "merchant",
        logoutFn: cm ? "logoutRole('Merchant')" : ""
      },
      {
        title: "🛠️ Tukang / Jasa Warga",
        status: ct ? (ct.name + " • WA: " + (ct.wa || ct.phone || "-") + " • PIN: " + SG.maskPin(ct.pin)) : "Belum masuk",
        ref: ct,
        active: !!ct,
        loginFn: "openTukangAuthModal('login')",
        regFn: "openTukangAuthModal('register')",
        portal: "tukang",
        logoutFn: ct ? "logoutTukang()" : ""
      },
      {
        title: "🧺 Laundry",
        status: cl ? (cl.name + " • WA: " + (cl.wa || cl.phone || "-") + " • PIN: " + SG.maskPin(cl.pin)) : "Belum masuk",
        ref: cl,
        active: !!cl,
        loginFn: "openLaundryAuthModal('login')",
        regFn: "openLaundryAuthModal('register')",
        portal: "laundry",
        logoutFn: cl ? "logoutLaundry()" : ""
      },
      {
        title: "⚙️ Admin",
        status: ca ? (ca.name + " • WA: " + (ca.phone || "-") + " • PIN: " + SG.maskPin(ca.pin)) : "Belum masuk",
        ref: null,
        active: !!ca,
        loginFn: "openAuthModal('Admin','login')",
        regFn: "",
        portal: "admin",
        logoutFn: ca ? "logoutRole('Admin')" : ""
      }
    ];

    return '<div class="card" style="margin-top:10px;">' +
      '<div class="section-head" style="margin-bottom:8px;"><div class="section-title">📋 Daftar Akun Saya &amp; Mitra (WA &amp; PIN)</div><span class="badge-blue">Semua Peran</span></div>' +
      '<div style="display:flex;flex-direction:column;gap:8px;">' +
      rows.map(function (r) {
        var verBadge = r.ref ? " " + SG.renderVerifiedBadge(r.ref) : "";
        return '<div class="item-card-col">' +
          '<div class="portal-row"><div><div class="item-name">' + r.title + verBadge + '</div><div class="item-meta">' + SG.escapeHtml(r.status) + '</div></div>' +
          '<span class="' + (r.active ? "badge-green" : "badge-amber") + '">' + (r.active ? "AKTIF" : "TAMU") + '</span></div>' +
          '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn-primary" onclick="' + r.loginFn + '">Masuk</button>' +
            (r.regFn ? '<button type="button" class="btn-outline" onclick="' + r.regFn + '">Daftar</button>' : '') +
            '<button type="button" class="btn-inline" onclick="switchPortal(\'' + r.portal + '\')">Buka Portal</button>' +
            (r.logoutFn ? '<button type="button" class="btn-danger" onclick="' + r.logoutFn + '">Keluar</button>' : '') +
          '</div></div>';
      }).join("") +
      '</div></div>';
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
    if (showHome) {
      SG.ensureRoleStripButtons();
      SG.renderPortal();
      return;
    }

    if (tab === "aktivitas") {
      container.innerHTML = '<div class="card"><div class="section-head"><div class="section-title">🧾 Riwayat Pesanan</div><span class="badge-green">' + SG.state.orders.length + ' Order</span></div><div style="display:flex;flex-direction:column;gap:8px;">' +
        SG.state.orders.map(function (o) {
          var badge = (o.status === "Selesai laksanakan" || o.status === "Selesai") ? "badge-green" : (o.status === "Dibatalkan" ? "badge-danger" : "badge-blue");
          var driverInfo = o.driver ? '<div class="item-meta">🛵 Driver: <strong>' + SG.escapeHtml(o.driver) + '</strong> (' + SG.escapeHtml(o.driverPlate || "-") + ')</div>' : '';
          var cancelBtn = (o.status !== "Selesai laksanakan" && o.status !== "Selesai" && o.status !== "Dibatalkan")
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
        (cu ? '<div class="item-card-col"><div class="portal-row"><div class="item-name">' + SG.escapeHtml(cu.name) + '</div>' + SG.renderVerifiedBadge(cu) + '</div><div class="item-meta">WA: ' + SG.escapeHtml(cu.phone || "-") + ' • PIN: ' + SG.maskPin(cu.pin) + ' • Saldo: ' + SG.formatRp(cu.saldo) + '</div></div><button type="button" class="btn-danger btn-full" style="margin-top:8px;" onclick="logoutRole(\'Customer\')">Keluar</button>'
          : '<div class="form-row-2"><button type="button" class="btn-primary" onclick="openAuthModal(\'Customer\',\'login\')">Masuk</button><button type="button" class="btn-outline" onclick="openAuthModal(\'Customer\',\'register\')">Daftar Baru</button></div>') +
        '</div>' + SG.renderAccountDirectoryCard();
    }
  };

  /* ================= PORTAL DASHBOARDS ================= */
  SG.renderPortal = function () {
    SG.ensureProviders();
    SG.ensureRoleStripButtons();
    var container = document.getElementById("portal-container");
    if (!container || SG.state.activeTab !== "beranda") return;
    var p = SG.state.activePortal;

    if (p === "customer") {
      var cu = SG.findUserById(SG.state.currentUserId);
      container.innerHTML = cu
        ? '<div class="card"><div class="portal-row"><div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="badge-green">WARGA AKTIF</span>' + SG.renderVerifiedBadge(cu) + '</div><div class="portal-title" style="margin-top:4px;">Halo, ' + SG.escapeHtml(cu.name) + '</div><div class="portal-desc">WA: ' + SG.escapeHtml(cu.phone || "-") + ' • Saldo: ' + SG.formatRp(cu.saldo) + '</div></div><button type="button" class="btn-danger" onclick="logoutRole(\'Customer\')">Keluar</button></div></div>'
        : '<div class="card"><div class="portal-row"><div><div class="portal-title">Portal Warga SambongGo</div><div class="portal-desc">Masuk atau daftar akun warga baru (WA &amp; PIN).</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="openAuthModal(\'Customer\',\'register\')">Daftar</button><button type="button" class="btn-primary" onclick="openAuthModal(\'Customer\',\'login\')">Masuk</button></div></div></div>';
      return;
    }

    if (p === "driver") {
      var cd = SG.findUserById(SG.state.currentDriverId);
      if (!cd) {
        container.innerHTML = '<div class="card"><div class="portal-row"><div><div class="portal-title">Portal Driver</div><div class="portal-desc">Masuk atau daftar menjadi Driver SambongGo (WA &amp; PIN).</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="openAuthModal(\'Driver\',\'register\')">Daftar</button><button type="button" class="btn-primary" onclick="openAuthModal(\'Driver\',\'login\')">Masuk</button></div></div></div>';
        return;
      }
      var isOnline = cd.isOnline !== false;
      var waiting = SG.state.orders.filter(function (o) { return o.kind === "ojek" && o.status === "Menunggu Driver"; });
      var active = SG.state.orders.filter(function (o) { return o.driverId === cd.id && o.status !== "Selesai laksanakan" && o.status !== "Dibatalkan"; });
      var avatarHtml = cd.photo
        ? '<img src="' + cd.photo + '" alt="" style="width:48px;height:48px;border-radius:50%;object-fit:cover;border:2px solid var(--neon-cyan);" />'
        : '<div class="menu-icon">🛵</div>';

      container.innerHTML = '<div class="card">' +
        '<div class="portal-row"><div style="display:flex;gap:10px;align-items:center;">' + avatarHtml + '<div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="' + (isOnline ? "badge-green" : "badge-amber") + '">' + (isOnline ? "AKTIF" : "NONAKTIF") + '</span>' + SG.renderVerifiedBadge(cd) + '</div><div class="portal-title" style="margin-top:4px;">' + SG.escapeHtml(cd.name) + '</div><div class="portal-desc">Plat: ' + SG.escapeHtml(cd.plateNumber || "-") + ' • WA: ' + SG.escapeHtml(cd.phone || "-") + ' • PIN: ' + SG.maskPin(cd.pin) + '</div></div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="toggleDriverOnline()">' + (isOnline ? "Nonaktif" : "Aktif") + '</button><button type="button" class="btn-danger" onclick="logoutRole(\'Driver\')">Keluar</button></div></div>' +
        '<div class="item-card-col" style="margin-top:10px;"><div class="item-name" style="margin-bottom:6px;">⚙️ Setting Driver</div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Nama</label><input id="drv-name" class="form-input" value="' + SG.escapeHtml(cd.name || "") + '" /></div><div class="form-group"><label class="form-label">No. Pol</label><input id="drv-plate" class="form-input" value="' + SG.escapeHtml(cd.plateNumber || "") + '" /></div></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">No. WA</label><input id="drv-phone" class="form-input" value="' + SG.escapeHtml(cd.phone || "") + '" /></div><div class="form-group"><label class="form-label">PIN</label><input id="drv-pin" type="password" class="form-input" value="' + SG.escapeHtml(cd.pin || "") + '" /></div></div>' +
        '<div class="form-group"><label class="form-label">Foto</label><input type="file" accept="image/*" class="form-input" onchange="onDriverPhotoChange(this)" /></div>' +
        '<button type="button" class="btn-outline btn-full" onclick="saveDriverProfile()">Simpan Profil Driver</button></div>' +
        waiting.map(function (o) {
          return '<div class="item-card-col" style="margin-top:8px;"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.serviceName) + '</div><span class="badge-amber">Menunggu</span></div><div class="item-meta">' + SG.escapeHtml(o.route) + ' • ' + SG.formatRp(o.price) + '</div><button type="button" class="btn-primary" onclick="acceptOrder(\'' + SG.escapeHtml(o.id) + '\')">Terima Order</button></div>';
        }).join("") +
        active.map(function (o) {
          return '<div class="item-card-col" style="margin-top:8px;"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.status) + '</div><span class="badge-blue">Aktif</span></div><div class="item-meta">' + SG.escapeHtml(o.route) + '</div><div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;"><button type="button" class="btn-outline" onclick="setOrderStatus(\'' + SG.escapeHtml(o.id) + '\',\'Siap jemput\',\'Driver\')">Siap jemput</button><button type="button" class="btn-primary" onclick="completeOrder(\'' + SG.escapeHtml(o.id) + '\')">Selesai laksanakan</button></div></div>';
        }).join("") + '</div>';
      return;
    }

    if (p === "merchant") {
      var cm = SG.findUserById(SG.state.currentMerchantId);
      if (!cm) {
        container.innerHTML = '<div class="card"><div class="portal-row"><div><div class="portal-title">Portal Merchant</div><div class="portal-desc">Masuk atau daftar toko/warung baru (WA &amp; PIN).</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="openAuthModal(\'Merchant\',\'register\')">Daftar</button><button type="button" class="btn-primary" onclick="openAuthModal(\'Merchant\',\'login\')">Masuk</button></div></div></div>';
        return;
      }
      var mActive = cm.isOpen !== false;
      var mOrders = SG.state.orders.filter(function (o) { return o.merchantId === cm.id; });
      var myMenus = SG.state.menus.filter(function (m) { return m.merchantId === cm.id; });
      container.innerHTML = '<div class="card">' +
        '<div class="portal-row"><div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="' + (mActive ? "badge-green" : "badge-amber") + '">' + (mActive ? "AKTIF" : "NONAKTIF") + '</span>' + SG.renderVerifiedBadge(cm) + '</div><div class="portal-title" style="margin-top:4px;">' + SG.escapeHtml(cm.name) + '</div><div class="portal-desc">' + SG.escapeHtml(cm.storeAddress || "Tuban") + ' • WA: ' + SG.escapeHtml(cm.phone || "-") + ' • PIN: ' + SG.maskPin(cm.pin) + '</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="toggleMerchantActive()">' + (mActive ? "Nonaktif" : "Aktif") + '</button><button type="button" class="btn-danger" onclick="logoutRole(\'Merchant\')">Keluar</button></div></div>' +
        '<div class="item-card-col" style="margin-top:10px;"><div class="item-name" style="margin-bottom:6px;">🏪 Setting Merchant</div>' +
        '<div class="form-group"><label class="form-label">Nama Toko</label><input id="mrc-name" class="form-input" value="' + SG.escapeHtml(cm.name || "") + '" /></div>' +
        '<div class="form-group"><label class="form-label">Alamat</label><div class="addr-row"><input id="mrc-addr" class="form-input" value="' + SG.escapeHtml(cm.storeAddress || "") + '" /><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'mrc-addr\')">GPS</button></div></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">No. WA</label><input id="mrc-wa" class="form-input" value="' + SG.escapeHtml(cm.phone || "") + '" /></div><div class="form-group"><label class="form-label">PIN</label><input id="mrc-pin" type="password" class="form-input" value="' + SG.escapeHtml(cm.pin || "") + '" /></div></div>' +
        '<button type="button" class="btn-outline btn-full" onclick="saveMerchantStore()">Simpan Info Toko</button></div>' +
        '<div class="item-card-col" style="margin-top:10px;"><div class="item-name" style="margin-bottom:6px;">➕ Produk &amp; Harga</div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Nama Produk</label><input id="prd-name" class="form-input" placeholder="Nasi Goreng" /></div><div class="form-group"><label class="form-label">Harga (Rp)</label><input id="prd-price" type="number" class="form-input" placeholder="15000" /></div></div>' +
        '<div class="form-group"><label class="form-label">Foto Produk</label><input id="prd-photo" type="file" accept="image/*" class="form-input" /></div>' +
        '<button type="button" class="btn-primary btn-full" onclick="addMerchantProduct()">Tambah Produk</button>' +
        '<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;">' +
        myMenus.map(function (m) {
          return '<div class="menu-card"><div class="item-info"><div class="item-name">' + SG.escapeHtml(m.name) + '</div><div class="item-meta">' + SG.formatRp(m.price) + '</div></div><button type="button" class="btn-danger" onclick="deleteMerchantProduct(\'' + SG.escapeHtml(m.id) + '\')">Hapus</button></div>';
        }).join("") + '</div></div>' +
        mOrders.map(function (o) {
          return '<div class="item-card-col" style="margin-top:8px;"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.status) + '</div><strong style="color:var(--neon-cyan);">' + SG.formatRp(o.price) + '</strong></div><div class="item-meta">' + SG.escapeHtml(o.route) + '</div><div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;"><button type="button" class="btn-outline" onclick="setOrderStatus(\'' + SG.escapeHtml(o.id) + '\',\'Dalam proses\',\'Merchant\')">Dalam proses</button><button type="button" class="btn-primary" onclick="setOrderStatus(\'' + SG.escapeHtml(o.id) + '\',\'Siap ambil\',\'Merchant\')">Siap ambil</button></div></div>';
        }).join("") + '</div>';
      return;
    }

    if (p === "laundry") {
      var lnd = SG.state.currentLaundryId
        ? (SG.state.laundries || []).find(function (x) { return x.id === SG.state.currentLaundryId; })
        : null;
      if (!lnd) {
        container.innerHTML = '<div class="card"><div class="portal-row"><div><div class="portal-title">Portal Laundry</div><div class="portal-desc">Masuk atau daftar akun laundry baru (WA &amp; PIN).</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="openLaundryAuthModal(\'register\')">Daftar</button><button type="button" class="btn-primary" onclick="openLaundryAuthModal(\'login\')">Masuk</button></div></div></div>';
        return;
      }
      var lOrders = SG.state.orders.filter(function (o) { return o.kind === "laundry" && (!o.laundryId || o.laundryId === lnd.id); });
      container.innerHTML = '<div class="card"><div class="portal-row"><div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="' + (lnd.isActive !== false ? "badge-green" : "badge-amber") + '">' + (lnd.isActive !== false ? "AKTIF" : "NONAKTIF") + '</span>' + SG.renderVerifiedBadge(lnd) + '</div><div class="portal-title" style="margin-top:4px;">🧺 Dashboard Laundry</div><div class="portal-desc">' + SG.escapeHtml(lnd.name) + ' • WA: ' + SG.escapeHtml(lnd.wa || "-") + ' • PIN: ' + SG.maskPin(lnd.pin) + '</div></div><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn-outline" onclick="toggleProviderActive(\'laundry\')">' + (lnd.isActive !== false ? "Nonaktif" : "Aktif") + '</button><button type="button" class="btn-danger" onclick="logoutLaundry()">Keluar</button></div></div>' +
        '<div class="form-group" style="margin-top:8px;"><label class="form-label">Nama Laundry</label><input id="lnd-set-name" class="form-input" value="' + SG.escapeHtml(lnd.name) + '" /></div>' +
        '<div class="form-group"><label class="form-label">Alamat</label><div class="addr-row"><input id="lnd-set-addr" class="form-input" value="' + SG.escapeHtml(lnd.address) + '" /><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'lnd-set-addr\')">GPS</button></div></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">No. WA</label><input id="lnd-set-wa" class="form-input" value="' + SG.escapeHtml(lnd.wa || "") + '" /></div><div class="form-group"><label class="form-label">PIN</label><input id="lnd-set-pin" type="password" class="form-input" value="' + SG.escapeHtml(lnd.pin || "") + '" /></div></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Kering / Kg</label><input id="lnd-set-kering" type="number" class="form-input" value="' + lnd.keringPerKg + '" /></div><div class="form-group"><label class="form-label">Basah / Kg</label><input id="lnd-set-basah" type="number" class="form-input" value="' + lnd.basahPerKg + '" /></div></div>' +
        '<button type="button" class="btn-primary btn-full" onclick="saveLaundrySetting()">Simpan Laundry</button>' +
        lOrders.map(function (o) {
          return '<div class="item-card-col" style="margin-top:8px;"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.status) + '</div><strong style="color:var(--neon-cyan);">' + SG.formatRp(o.price) + '</strong></div><div class="item-meta">' + SG.escapeHtml(o.route) + '</div><button type="button" class="btn-primary" style="margin-top:6px;" onclick="setOrderStatus(\'' + SG.escapeHtml(o.id) + '\',\'Siap ambil baju/kain\',\'Laundry\')">Siap ambil baju/kain</button></div>';
        }).join("") + '</div>';
      return;
    }

    if (p === "tukang") {
      var tkg = SG.state.currentTukangId
        ? (SG.state.tukangs || []).find(function (x) { return x.id === SG.state.currentTukangId; })
        : null;
      if (!tkg) {
        container.innerHTML = '<div class="card"><div class="portal-row"><div><div class="portal-title">Portal Tukang</div><div class="portal-desc">Masuk atau daftar akun tukang baru (WA &amp; PIN).</div></div><div style="display:flex;gap:6px;"><button type="button" class="btn-outline" onclick="openTukangAuthModal(\'register\')">Daftar</button><button type="button" class="btn-primary" onclick="openTukangAuthModal(\'login\')">Masuk</button></div></div></div>';
        return;
      }
      var tOrders = SG.state.orders.filter(function (o) { return o.kind === "tukang" && (!o.tukangId || o.tukangId === tkg.id); });
      container.innerHTML = '<div class="card"><div class="portal-row"><div><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="' + (tkg.isActive !== false ? "badge-green" : "badge-amber") + '">' + (tkg.isActive !== false ? "AKTIF" : "NONAKTIF") + '</span>' + SG.renderVerifiedBadge(tkg) + '</div><div class="portal-title" style="margin-top:4px;">🛠️ Dashboard Tukang</div><div class="portal-desc">' + SG.escapeHtml(tkg.name) + ' • ' + SG.escapeHtml(tkg.specialty) + ' • WA: ' + SG.escapeHtml(tkg.wa || "-") + ' • PIN: ' + SG.maskPin(tkg.pin) + '</div></div><div style="display:flex;gap:6px;flex-wrap:wrap;"><button type="button" class="btn-outline" onclick="toggleProviderActive(\'tukang\')">' + (tkg.isActive !== false ? "Nonaktif" : "Aktif") + '</button><button type="button" class="btn-danger" onclick="logoutTukang()">Keluar</button></div></div>' +
        '<div class="form-row-2" style="margin-top:8px;"><div class="form-group"><label class="form-label">Nama Tukang</label><input id="tkg-set-name" class="form-input" value="' + SG.escapeHtml(tkg.name) + '" /></div><div class="form-group"><label class="form-label">Spesialis</label><input id="tkg-set-spec" class="form-input" value="' + SG.escapeHtml(tkg.specialty) + '" /></div></div>' +
        '<div class="form-group"><label class="form-label">Alamat</label><div class="addr-row"><input id="tkg-set-addr" class="form-input" value="' + SG.escapeHtml(tkg.address) + '" /><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'tkg-set-addr\')">GPS</button></div></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">No. WA</label><input id="tkg-set-wa" class="form-input" value="' + SG.escapeHtml(tkg.wa || "") + '" /></div><div class="form-group"><label class="form-label">PIN</label><input id="tkg-set-pin" type="password" class="form-input" value="' + SG.escapeHtml(tkg.pin || "") + '" /></div></div>' +
        '<div class="form-group"><label class="form-label">Harga Jasa (Rp)</label><input id="tkg-set-price" type="number" class="form-input" value="' + tkg.price + '" /></div>' +
        '<button type="button" class="btn-primary btn-full" onclick="saveTukangSetting()">Simpan Tukang</button>' +
        tOrders.map(function (o) {
          return '<div class="item-card-col" style="margin-top:8px;"><div class="portal-row"><div class="item-name">#' + SG.escapeHtml(o.id) + ' • ' + SG.escapeHtml(o.status) + '</div><strong style="color:var(--neon-cyan);">' + SG.formatRp(o.price) + '</strong></div><div class="item-meta">' + SG.escapeHtml(o.route) + '</div><button type="button" class="btn-primary" style="margin-top:6px;" onclick="setOrderStatus(\'' + SG.escapeHtml(o.id) + '\',\'Siap ambil jasa\',\'Tukang\')">Siap ambil jasa</button></div>';
        }).join("") + '</div>';
      return;
    }

    if (p === "admin") {
      var ca = SG.findUserById(SG.state.currentAdminId);
      if (!ca) {
        container.innerHTML = '<div class="card"><div class="portal-row"><div><div class="portal-title">⚙️ Portal Admin</div><div class="portal-desc">Masuk dengan No. WA &amp; PIN untuk mengatur tarif &amp; akun.</div></div><button type="button" class="btn-primary" onclick="openAuthModal(\'Admin\',\'login\')">Masuk Admin</button></div></div>';
        return;
      }
      var s = SG.state.settings;
      var filterRole = SG._adminRoleFilter || "ALL";
      var allAcc = SG.getAllAccountsForAdmin().filter(function (a) {
        return filterRole === "ALL" || a.role === filterRole;
      });

      container.innerHTML = '<div class="card"><div class="portal-row" style="margin-bottom:10px;"><div><span class="badge-green">ADMIN AKTIF</span><div class="portal-title" style="margin-top:4px;">Setting Tarif &amp; Diskon</div><div class="portal-desc">WA: ' + SG.escapeHtml(ca.phone || "-") + ' • PIN: ' + SG.maskPin(ca.pin) + '</div></div><button type="button" class="btn-danger" onclick="logoutRole(\'Admin\')">Keluar</button></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Tarif Dasar (Rp)</label><input id="adm-dasar" type="number" class="form-input" value="' + s.tarifDasar + '" /></div><div class="form-group"><label class="form-label">Tarif / Km (Rp)</label><input id="adm-perkm" type="number" class="form-input" value="' + s.tarifPerKm + '" /></div></div>' +
        '<div class="form-row-2"><div class="form-group"><label class="form-label">Tarif Minimum (Rp)</label><input id="adm-min" type="number" class="form-input" value="' + s.tarifMinimum + '" /></div><div class="form-group"><label class="form-label">Program Diskon (%)</label><input id="adm-diskon" type="number" min="0" max="100" class="form-input" value="' + s.diskonPct + '" /></div></div>' +
        '<div class="form-group"><label class="form-label">Teks Banner Promo</label><textarea id="adm-banner" rows="2" class="form-textarea">' + SG.escapeHtml(s.promoBanner) + '</textarea></div>' +
        '<button type="button" class="btn-primary btn-full" onclick="saveAdminSettings()">💾 Simpan Pengaturan</button></div>' +
        '<div class="card" style="margin-top:10px;">' +
        '<div class="section-head"><div class="section-title">👥 Manajemen Akun (' + allAcc.length + ')</div>' +
        '<select class="form-select" style="width:auto;" onchange="SG._adminRoleFilter=this.value;SG.renderPortal()">' +
        ["ALL", "Customer", "Driver", "Merchant", "Tukang", "Laundry"].map(function (r) {
          return '<option value="' + r + '"' + (filterRole === r ? " selected" : "") + '>' + (r === "ALL" ? "Semua" : r) + '</option>';
        }).join("") + '</select></div>' +
        '<div style="display:flex;flex-direction:column;gap:8px;margin-top:8px;">' +
        (allAcc.length ? allAcc.map(function (a) {
          return '<div class="item-card-col">' +
            '<div class="portal-row"><div><div class="item-name">' + SG.escapeHtml(a.name) + ' <span class="badge-blue">' + SG.escapeHtml(a.role) + '</span></div>' +
            '<div class="item-meta">WA: ' + SG.escapeHtml(a.phone) + ' • ID: ' + SG.escapeHtml(a.id) + '</div></div>' +
            SG.renderVerifiedBadge(a.ref) + '</div>' +
            '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;">' +
              '<button type="button" class="btn-primary" onclick="adminAccountAction(\'' + a.bucket + '\',\'' + SG.escapeHtml(a.id) + '\',\'verify\')">' + (a.ref.isVerified ? "Batal Verif" : "Verifikasi") + '</button>' +
              '<button type="button" class="btn-outline" onclick="adminAccountAction(\'' + a.bucket + '\',\'' + SG.escapeHtml(a.id) + '\',\'suspend\')">' + (a.ref.isSuspended ? "Pulihkan" : "Tangguhkan") + '</button>' +
              '<button type="button" class="btn-danger" onclick="adminAccountAction(\'' + a.bucket + '\',\'' + SG.escapeHtml(a.id) + '\',\'delete\')">Hapus</button>' +
            '</div></div>';
        }).join("") : '<div class="item-meta">Belum ada akun pada filter ini.</div>') +
        '</div></div>';
    }
  };

  /* ================= SETTINGS & STATUS ACTIONS ================= */
  SG.saveAdminSettings = function () {
    SG.state.settings.tarifDasar = Math.max(0, Number(document.getElementById("adm-dasar").value) || 0);
    SG.state.settings.tarifPerKm = Math.max(0, Number(document.getElementById("adm-perkm").value) || 0);
    SG.state.settings.tarifMinimum = Math.max(0, Number(document.getElementById("adm-min").value) || 0);
    SG.state.settings.diskonPct = Math.min(100, Math.max(0, Number(document.getElementById("adm-diskon").value) || 0));
    SG.state.settings.promoBanner = document.getElementById("adm-banner").value.trim() || SG.state.settings.promoBanner;
    SG.flushShard("settings_live");
    SG.renderPromoBannerAndBadge();
    SG.showToast("Pengaturan tersimpan!");
  };

  SG.saveDriverProfile = function () {
    var cd = SG.findUserById(SG.state.currentDriverId);
    if (!cd) return;
    var pinVal = String((document.getElementById("drv-pin") && document.getElementById("drv-pin").value) || "").trim();
    cd.name = (document.getElementById("drv-name").value || "").trim() || cd.name;
    cd.plateNumber = (document.getElementById("drv-plate").value || "").trim().toUpperCase() || "-";
    cd.phone = SG.normalizePhone(document.getElementById("drv-phone").value) || cd.phone;
    if (pinVal.length >= 4) cd.pin = pinVal;
    SG.flushShard("users_registry"); SG.renderPortal(); SG.showToast("Profil driver tersimpan!");
  };

  SG.onDriverPhotoChange = function (input) {
    var cd = SG.findUserById(SG.state.currentDriverId);
    if (!cd || !input.files || !input.files[0]) return;
    SG.readImageCompressed(input.files[0], function (dataUrl) {
      cd.photo = dataUrl; SG.flushShard("users_registry"); SG.renderPortal(); SG.showToast("Foto driver diperbarui!");
    });
  };

  SG.toggleMerchantActive = function () {
    var cm = SG.findUserById(SG.state.currentMerchantId);
    if (!cm) return;
    cm.isOpen = cm.isOpen === false ? true : false;
    SG.flushShard("users_registry"); SG.renderPortal();
  };

  SG.saveMerchantStore = function () {
    var cm = SG.findUserById(SG.state.currentMerchantId);
    if (!cm) return;
    var pinVal = String((document.getElementById("mrc-pin") && document.getElementById("mrc-pin").value) || "").trim();
    cm.name = (document.getElementById("mrc-name").value || "").trim() || cm.name;
    cm.storeAddress = (document.getElementById("mrc-addr").value || "").trim() || cm.storeAddress;
    cm.phone = SG.normalizePhone(document.getElementById("mrc-wa").value) || cm.phone;
    if (pinVal.length >= 4) cm.pin = pinVal;
    SG.flushShard("users_registry"); SG.renderPortal(); SG.showToast("Info toko tersimpan!");
  };

  SG.addMerchantProduct = function () {
    var cm = SG.findUserById(SG.state.currentMerchantId);
    if (!cm) return;
    var name = (document.getElementById("prd-name").value || "").trim();
    var price = Math.max(0, Number(document.getElementById("prd-price").value) || 0);
    var fileInput = document.getElementById("prd-photo");
    if (!name || price <= 0) { SG.showToast("Isi nama produk dan harga."); return; }
    var saveProd = function (photo) {
      SG.state.menus.unshift({ id: "MNU-" + Date.now().toString().slice(-5), merchantId: cm.id, name: name, price: price, photo: photo || "", icon: "🍜" });
      SG.flushShard("orders_live"); SG.renderPortal(); SG.showToast("Produk ditambahkan!");
    };
    if (fileInput && fileInput.files && fileInput.files[0]) SG.readImageCompressed(fileInput.files[0], saveProd);
    else saveProd("");
  };

  SG.deleteMerchantProduct = function (menuId) {
    SG.state.menus = SG.state.menus.filter(function (m) { return m.id !== menuId; });
    SG.flushShard("orders_live"); SG.renderPortal();
  };

  SG.saveLaundrySetting = function () {
    var lnd = SG.getActiveLaundry();
    if (!lnd) return;
    var pinVal = String((document.getElementById("lnd-set-pin") && document.getElementById("lnd-set-pin").value) || "").trim();
    lnd.name = (document.getElementById("lnd-set-name").value || "").trim() || lnd.name;
    lnd.address = (document.getElementById("lnd-set-addr").value || "").trim() || lnd.address;
    lnd.wa = SG.normalizePhone(document.getElementById("lnd-set-wa").value) || lnd.wa;
    lnd.phone = lnd.wa;
    if (pinVal.length >= 4) lnd.pin = pinVal;
    lnd.keringPerKg = Math.max(0, Number(document.getElementById("lnd-set-kering").value) || 7000);
    lnd.basahPerKg = Math.max(0, Number(document.getElementById("lnd-set-basah").value) || 5000);
    SG.saveLocal();
    if (typeof SG.flushShard === "function") SG.flushShard("users_registry");
    SG.renderPortal();
    SG.showToast("Setting laundry tersimpan!");
  };

  SG.saveTukangSetting = function () {
    var tkg = SG.getActiveTukang();
    if (!tkg) return;
    var pinVal = String((document.getElementById("tkg-set-pin") && document.getElementById("tkg-set-pin").value) || "").trim();
    tkg.name = (document.getElementById("tkg-set-name").value || "").trim() || tkg.name;
    tkg.specialty = (document.getElementById("tkg-set-spec").value || "").trim() || tkg.specialty;
    tkg.address = (document.getElementById("tkg-set-addr").value || "").trim() || tkg.address;
    tkg.wa = SG.normalizePhone(document.getElementById("tkg-set-wa").value) || tkg.wa;
    tkg.phone = tkg.wa;
    if (pinVal.length >= 4) tkg.pin = pinVal;
    tkg.price = Math.max(0, Number(document.getElementById("tkg-set-price").value) || 50000);
    SG.saveLocal();
    if (typeof SG.flushShard === "function") SG.flushShard("users_registry");
    SG.renderPortal();
    SG.showToast("Setting tukang tersimpan!");
  };

  SG.toggleProviderActive = function (kind) {
    var target = kind === "laundry" ? SG.getActiveLaundry() : SG.getActiveTukang();
    if (!target) return;
    target.isActive = target.isActive === false ? true : false;
    SG.saveLocal();
    if (typeof SG.flushShard === "function") SG.flushShard("users_registry");
    SG.renderPortal();
  };

  SG.setOrderStatus = function (orderId, nextStatus, actor) {
    var ord = SG.findOrderById(orderId);
    if (!ord) return;
    ord.status = nextStatus;
    SG.flushShard("orders_live"); SG.upsertOrderDoc(ord);
    if (SG.notifyOrderUpdate) SG.notifyOrderUpdate(ord, "Notifikasi " + actor, "#" + ord.id + " • " + nextStatus);
    SG.renderPortal();
  };

  /* ================= ORDER MODALS PER LAYANAN ================= */
  SG.syncOrderTotalsDOM = function () {
    if (!SG.orderDraft) return;
    var d = SG.orderDraft;
    if (d.type === "ojek") {
      var pr = SG.calcDriverPricing(d);
      var box = document.getElementById("ord-summary-box");
      if (box) {
        box.innerHTML = '<div class="summary-row"><span class="lbl">Jarak</span><span class="val">' + pr.distKm + ' km</span></div>' +
          '<div class="summary-row"><span class="lbl">Harga / Km</span><span class="val">' + SG.formatRp(pr.ratePerKm) + '</span></div>' +
          '<div class="summary-row summary-total"><span>Total Harga</span><span>' + SG.formatRp(pr.total) + '</span></div>';
      }
      var btn = document.getElementById("ord-submit-btn");
      if (btn) btn.textContent = "Pesan Sekarang • " + SG.formatRp(pr.total);
    } else if (d.type === "merchant") {
      var sub = SG.calcMerchantSubtotal(d);
      var mBox = document.getElementById("mrc-summary-box");
      if (mBox) mBox.innerHTML = '<div class="summary-row summary-total"><span>Total Belanja</span><span>' + SG.formatRp(sub) + '</span></div>';
      var mBtn = document.getElementById("mrc-submit-btn");
      if (mBtn) mBtn.textContent = "Pesan Sekarang • " + SG.formatRp(sub);
    }
  };

  SG.openServiceOrderModal = function (svcId) {
    SG.ensureProviders();
    var svc = (SG.CONFIG && Array.isArray(SG.CONFIG.SERVICES)
      ? SG.CONFIG.SERVICES.find(function (s) { return s.id === svcId; })
      : null) || { id: svcId, name: svcId, icon: "🛵" };

    var idKey = String(svc.id || svcId || "").toLowerCase();
    var nameKey = String(svc.name || "").toLowerCase();

    if (
      idKey === "kuliner" || idKey === "toko" || idKey === "belanja" || idKey === "catalog" ||
      nameKey.indexOf("kuliner") !== -1 || nameKey.indexOf("toko") !== -1 || nameKey.indexOf("pasar") !== -1 || nameKey.indexOf("belanja") !== -1
    ) {
      var merchants = SG.state.users.filter(function (u) { return u.role === "Merchant" && !u.isSuspended && u.isOpen !== false; });
      if (!merchants.length) merchants = SG.state.users.filter(function (u) { return u.role === "Merchant" && !u.isSuspended; });
      var mrc = merchants[0] || { id: "MRC-DEFAULT", name: "Warung Sambong", storeAddress: "Sambong, Tuban", phone: "" };
      SG.orderDraft = { type: "merchant", serviceName: svc.name, merchantId: mrc.id, pickupAddress: mrc.storeAddress || mrc.name, dropoffAddress: "", distanceKm: 2.5, cart: {} };
      SG.renderMerchantModal();
      return;
    }

    if (idKey === "laundry" || nameKey.indexOf("laundry") !== -1) {
      var lnds = SG.state.laundries.filter(function (x) { return !x.isSuspended && x.isActive !== false; });
      var lnd = lnds[0] || SG.state.laundries[0];
      SG.orderDraft = { type: "laundry", serviceName: svc.name, laundryId: lnd.id, mode: "kering", weightKg: 3, distanceKm: 2, customerAddress: "" };
      SG.renderLaundryModal();
      return;
    }

    if (
      idKey === "jasa_warga" || idKey === "jasa-warga" || idKey === "jasa" || idKey === "tukang" ||
      nameKey.indexOf("tukang") !== -1 || nameKey.indexOf("jasa") !== -1
    ) {
      var tkgs = SG.state.tukangs.filter(function (x) { return !x.isSuspended && x.isActive !== false; });
      var tkg = tkgs[0] || SG.state.tukangs[0];
      SG.orderDraft = { type: "tukang", serviceName: svc.name, tukangId: tkg.id, address: "", note: "" };
      SG.renderTukangModal();
      return;
    }

    SG.orderDraft = {
      type: "ojek", serviceId: svc.id, serviceName: svc.name, icon: svc.icon,
      pickupAddress: "Gg. Kalibogo, Sambong, Ronggomulyo, Tuban",
      dropoffAddress: "", pickupCoord: { lat: -6.8976, lng: 112.0468 }, dropoffCoord: null,
      distanceKm: 2.5, payMethod: "Tunai/COD"
    };
    var pr = SG.calcDriverPricing(SG.orderDraft);
    SG.openModal(svc.icon + " " + svc.name,
      '<div class="form-group"><label class="form-label">Lokasi Jemput</label><div class="addr-row"><input id="ord-pickup" class="form-input" value="' + SG.escapeHtml(SG.orderDraft.pickupAddress) + '" oninput="SG.orderDraft.pickupAddress=this.value" /><button type="button" class="btn-inline" onclick="pickTargetAddress(\'pickup\',\'ord-pickup\')">🗺️ Peta</button><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'ord-pickup\',function(a){SG.orderDraft.pickupAddress=a;})">GPS</button></div></div>' +
      '<div class="form-group"><label class="form-label">Alamat Tujuan (Lokasi Customer)</label><div class="addr-row"><input id="ord-dropoff" class="form-input" placeholder="Ketik atau pilih dari Peta" oninput="SG.orderDraft.dropoffAddress=this.value;SG.orderDraft.dropoffCoord=null;scheduleAutoDistance()" /><button type="button" class="btn-inline" onclick="pickTargetAddress(\'dropoff\',\'ord-dropoff\')">🗺️ Peta</button><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'ord-dropoff\',function(a){SG.orderDraft.dropoffAddress=a;})">GPS</button></div></div>' +
      '<div class="form-group"><label class="form-label">Estimasi Jarak (Km)</label><input id="ord-dist" type="number" step="0.5" min="0.5" class="form-input" value="2.5" oninput="SG.orderDraft.distanceKm=Math.max(0.5,Number(this.value)||1);syncOrderTotalsDOM()" /></div>' +
      '<div class="form-group"><label class="form-label">Metode Pembayaran</label><select class="form-select" onchange="SG.orderDraft.payMethod=this.value"><option value="Tunai/COD">Tunai / COD</option><option value="Saldo SambongGo">Saldo SambongGo</option></select></div>' +
      '<div class="route-summary" id="ord-summary-box"><div class="summary-row"><span class="lbl">Jarak</span><span class="val">' + pr.distKm + ' km</span></div><div class="summary-row"><span class="lbl">Harga / Km</span><span class="val">' + SG.formatRp(pr.ratePerKm) + '</span></div><div class="summary-row summary-total"><span>Total Harga</span><span>' + SG.formatRp(pr.total) + '</span></div></div>' +
      '<button type="button" id="ord-submit-btn" class="btn-primary btn-full" onclick="submitOrder()">Pesan Sekarang • ' + SG.formatRp(pr.total) + '</button>'
    );
  };

  SG.renderMerchantModal = function () {
    var d = SG.orderDraft;
    var merchants = SG.state.users.filter(function (u) { return u.role === "Merchant" && !u.isSuspended; });
    var mrc = SG.findUserById(d.merchantId) || merchants[0];
    var menus = SG.state.menus.filter(function (m) { return !mrc || m.merchantId === mrc.id; });
    var sub = SG.calcMerchantSubtotal(d);
    var mActive = mrc ? (mrc.isOpen !== false) : false;
    var waPhone = mrc && mrc.phone ? mrc.phone : "";
    var waHref = SG.formatWaHref(waPhone);

    SG.openModal("🏪 " + d.serviceName,
      '<div class="form-group"><label class="form-label">Pilih Toko / Merchant</label><select class="form-select" onchange="SG.orderDraft.merchantId=this.value;var u=SG.findUserById(this.value);SG.orderDraft.pickupAddress=u?(u.storeAddress||u.name):\'\';SG.renderMerchantModal()">' +
      merchants.map(function (u) {
        var tag = u.isOpen === false ? " (Nonaktif)" : " (Aktif)";
        var vTag = u.isVerified ? " ✓" : "";
        return '<option value="' + u.id + '"' + (mrc && u.id === mrc.id ? " selected" : "") + '>' + SG.escapeHtml(u.name) + vTag + tag + '</option>';
      }).join("") + '</select></div>' +
      '<div class="item-card-col" style="margin-bottom:8px;">' +
      '<div class="portal-row"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="' + (mActive ? "badge-green" : "badge-amber") + '">' + (mActive ? "AKTIF" : "NONAKTIF") + '</span>' + (mrc ? SG.renderVerifiedBadge(mrc) : "") + '</div>' +
      (waHref ? '<a class="btn-inline" style="text-decoration:none;" target="_blank" rel="noopener" href="' + SG.escapeHtml(waHref) + '">WA ' + SG.escapeHtml(waPhone) + '</a>' : '<span class="item-meta">No. WA: -</span>') + '</div>' +
      '<div class="item-meta" style="margin-top:4px;">📍 Lokasi Toko: ' + SG.escapeHtml(mrc ? (mrc.storeAddress || "Tuban") : "Tuban") + '</div>' +
      '</div>' +
      '<div class="form-group"><label class="form-label">Lokasi Customer</label><div class="addr-row"><input id="mrc-cust-addr" class="form-input" value="' + SG.escapeHtml(d.dropoffAddress) + '" oninput="SG.orderDraft.dropoffAddress=this.value" placeholder="Alamat pengantaran" /><button type="button" class="btn-inline" onclick="pickTargetAddress(\'merchant_customer\',\'mrc-cust-addr\')">🗺️ Peta</button><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'mrc-cust-addr\',function(a){SG.orderDraft.dropoffAddress=a;})">GPS</button></div></div>' +
      '<div class="form-group"><label class="form-label">Jarak (Km — info saja)</label><input type="number" step="0.5" class="form-input" value="' + d.distanceKm + '" oninput="SG.orderDraft.distanceKm=Math.max(0.5,Number(this.value)||1)" /></div>' +
      menus.map(function (m) {
        var q = Number((d.cart && d.cart[m.id]) || 0);
        return '<div class="menu-card"><div class="item-info"><div class="item-name">' + SG.escapeHtml(m.name) + '</div><div class="item-meta">' + SG.formatRp(m.price) + '</div></div><div class="qty-ctrl"><button type="button" class="qty-btn" onclick="changeMerchantCart(\'' + m.id + '\',-1)">−</button><span class="qty-val" id="mcart-' + m.id + '">' + q + '</span><button type="button" class="qty-btn" onclick="changeMerchantCart(\'' + m.id + '\',1)">+</button></div></div>';
      }).join("") +
      '<div class="route-summary" id="mrc-summary-box" style="margin-top:8px;"><div class="summary-row summary-total"><span>Total Belanja</span><span>' + SG.formatRp(sub) + '</span></div></div>' +
      '<button type="button" id="mrc-submit-btn" class="btn-primary btn-full" onclick="submitMerchantOrder()">Pesan Sekarang • ' + SG.formatRp(sub) + '</button>'
    );
  };

  SG.changeMerchantCart = function (menuId, delta) {
    var cur = Math.max(0, Number((SG.orderDraft.cart && SG.orderDraft.cart[menuId]) || 0) + delta);
    if (cur === 0) delete SG.orderDraft.cart[menuId]; else SG.orderDraft.cart[menuId] = cur;
    var el = document.getElementById("mcart-" + menuId);
    if (el) el.textContent = String(cur);
    SG.syncOrderTotalsDOM();
  };

  SG.submitMerchantOrder = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.closeModal(); SG.openAuthModal("Customer", "login"); return; }
    var d = SG.orderDraft;
    var sub = SG.calcMerchantSubtotal(d);
    if (sub <= 0) { SG.showToast("Pilih minimal 1 produk."); return; }
    var oid = "MRC-" + Math.floor(1000 + Math.random() * 9000);
    var ord = { id: oid, kind: "merchant", serviceName: d.serviceName, merchantId: d.merchantId, customer: cu.name, customerId: cu.id, route: d.pickupAddress + " → " + (d.dropoffAddress || "Ambil di toko") + " (" + d.distanceKm + " km)", price: sub, payMethod: "Tunai/COD", status: "Dalam proses", time: SG.getTimeNow() };
    SG.state.orders.unshift(ord);
    SG.flushShard("orders_live"); SG.upsertOrderDoc(ord);
    if (SG.notifyOrderUpdate) SG.notifyOrderUpdate(ord, "Pesanan Merchant", "#" + oid + " • Dalam proses");
    SG.closeModal(); SG.switchBottomTab("aktivitas");
  };

  SG.renderLaundryModal = function () {
    var d = SG.orderDraft;
    var list = SG.state.laundries.filter(function (x) { return !x.isSuspended; });
    var lnd = list.find(function (x) { return x.id === d.laundryId; }) || list[0] || SG.state.laundries[0];
    var rate = d.mode === "basah" ? Number(lnd.basahPerKg || 5000) : Number(lnd.keringPerKg || 7000);
    var total = Math.round(rate * Number(d.weightKg || 1));
    var lActive = lnd.isActive !== false;
    var waHref = SG.formatWaHref(lnd.wa);
    SG.openModal("🧺 Laundry",
      '<div class="form-group"><label class="form-label">Pilih Laundry</label><select class="form-select" onchange="SG.orderDraft.laundryId=this.value;SG.renderLaundryModal()">' +
      list.map(function (x) { return '<option value="' + x.id + '"' + (x.id === lnd.id ? " selected" : "") + '>' + SG.escapeHtml(x.name) + (x.isVerified ? " ✓" : "") + (x.isActive === false ? " (Nonaktif)" : " (Aktif)") + '</option>'; }).join("") + '</select></div>' +
      '<div class="item-card-col" style="margin-bottom:8px;"><div class="portal-row"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="' + (lActive ? "badge-green" : "badge-amber") + '">' + (lActive ? "AKTIF" : "NONAKTIF") + '</span>' + SG.renderVerifiedBadge(lnd) + '</div>' +
      (waHref ? '<a class="btn-inline" style="text-decoration:none;" target="_blank" rel="noopener" href="' + SG.escapeHtml(waHref) + '">WA ' + SG.escapeHtml(lnd.wa) + '</a>' : '') + '</div>' +
      '<div class="item-meta" style="margin-top:4px;">📍 Alamat Laundry: ' + SG.escapeHtml(lnd.address) + '</div></div>' +
      '<div class="form-group"><label class="form-label">Lokasi Customer</label><div class="addr-row"><input id="lnd-cust-addr" class="form-input" value="' + SG.escapeHtml(d.customerAddress) + '" oninput="SG.orderDraft.customerAddress=this.value" placeholder="Alamat jemput/antar" /><button type="button" class="btn-inline" onclick="pickTargetAddress(\'laundry_customer\',\'lnd-cust-addr\')">🗺️ Peta</button><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'lnd-cust-addr\',function(a){SG.orderDraft.customerAddress=a;})">GPS</button></div></div>' +
      '<div class="form-row-2"><div class="form-group"><label class="form-label">Jarak (Km — info saja)</label><input type="number" step="0.5" class="form-input" value="' + d.distanceKm + '" oninput="SG.orderDraft.distanceKm=Number(this.value)||1" /></div>' +
      '<div class="form-group"><label class="form-label">Harga Jasa</label><select class="form-select" onchange="SG.orderDraft.mode=this.value;SG.renderLaundryModal()"><option value="kering"' + (d.mode === "kering" ? " selected" : "") + '>Kering (' + SG.formatRp(lnd.keringPerKg) + '/kg)</option><option value="basah"' + (d.mode === "basah" ? " selected" : "") + '>Basah (' + SG.formatRp(lnd.basahPerKg) + '/kg)</option></select></div></div>' +
      '<div class="form-group"><label class="form-label">Estimasi Berat Kain (Kg)</label><input type="number" step="0.5" min="0.5" class="form-input" value="' + d.weightKg + '" oninput="SG.orderDraft.weightKg=Math.max(0.5,Number(this.value)||0.5);SG.renderLaundryModal()" /></div>' +
      '<div class="route-summary">Total Harga: <strong>' + SG.formatRp(total) + '</strong></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitLaundryOrder()">Pesan Laundry • ' + SG.formatRp(total) + '</button>'
    );
  };

  SG.submitLaundryOrder = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.closeModal(); SG.openAuthModal("Customer", "login"); return; }
    var d = SG.orderDraft;
    var lnd = SG.state.laundries.find(function (x) { return x.id === d.laundryId; }) || SG.state.laundries[0];
    var rate = d.mode === "basah" ? Number(lnd.basahPerKg || 5000) : Number(lnd.keringPerKg || 7000);
    var total = Math.round(rate * Number(d.weightKg || 1));
    var oid = "LND-" + Math.floor(1000 + Math.random() * 9000);
    var ord = { id: oid, kind: "laundry", laundryId: lnd.id, serviceName: lnd.name + " (" + d.mode + " " + d.weightKg + " kg)", customer: cu.name, customerId: cu.id, route: (d.customerAddress || "Sambong, Tuban") + " • " + d.distanceKm + " km", price: total, payMethod: "Tunai/COD", status: "Menunggu Konfirmasi", time: SG.getTimeNow() };
    SG.state.orders.unshift(ord);
    SG.flushShard("orders_live"); SG.upsertOrderDoc(ord);
    if (SG.notifyOrderUpdate) SG.notifyOrderUpdate(ord, "Order Laundry", "#" + oid + " masuk");
    SG.closeModal(); SG.switchBottomTab("aktivitas");
  };

  SG.renderTukangModal = function () {
    var d = SG.orderDraft;
    var list = SG.state.tukangs.filter(function (x) { return !x.isSuspended; });
    var tkg = list.find(function (x) { return x.id === d.tukangId; }) || list[0] || SG.state.tukangs[0];
    var price = Number(tkg.price || 50000);
    var tActive = tkg.isActive !== false;
    var waHref = SG.formatWaHref(tkg.wa);
    SG.openModal("🛠️ Tukang Spesialis",
      '<div class="form-group"><label class="form-label">Pilih Tukang</label><select class="form-select" onchange="SG.orderDraft.tukangId=this.value;SG.renderTukangModal()">' +
      list.map(function (x) { return '<option value="' + x.id + '"' + (x.id === tkg.id ? " selected" : "") + '>' + SG.escapeHtml(x.name) + (x.isVerified ? " ✓" : "") + ' — ' + SG.escapeHtml(x.specialty) + (x.isActive === false ? " (Nonaktif)" : " (Aktif)") + '</option>'; }).join("") + '</select></div>' +
      '<div class="item-card-col" style="margin-bottom:8px;">' +
      '<div class="portal-row"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="' + (tActive ? "badge-green" : "badge-amber") + '">' + (tActive ? "AKTIF" : "NONAKTIF") + '</span>' + SG.renderVerifiedBadge(tkg) + '</div>' +
      (waHref ? '<a class="btn-inline" style="text-decoration:none;" target="_blank" rel="noopener" href="' + SG.escapeHtml(waHref) + '">WA ' + SG.escapeHtml(tkg.wa) + '</a>' : '') + '</div>' +
      '<div class="item-name" style="margin-top:4px;">' + SG.escapeHtml(tkg.name) + ' • ' + SG.escapeHtml(tkg.specialty) + '</div>' +
      '<div class="item-meta">📍 ' + SG.escapeHtml(tkg.address) + '</div>' +
      '<div class="item-meta">💰 Tarif Jasa: <strong>' + SG.formatRp(price) + '</strong> (' + SG.escapeHtml(tkg.priceType || "perbaikan") + ')</div>' +
      '</div>' +
      '<div class="form-group"><label class="form-label">Alamat Lokasi Customer</label><div class="addr-row"><input id="tkg-cust-addr" class="form-input" value="' + SG.escapeHtml(d.address) + '" oninput="SG.orderDraft.address=this.value" placeholder="Alamat perbaikan" /><button type="button" class="btn-inline" onclick="pickTargetAddress(\'tukang_address\',\'tkg-cust-addr\')">🗺️ Peta</button><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'tkg-cust-addr\',function(a){SG.orderDraft.address=a;})">GPS</button></div></div>' +
      '<div class="form-group"><label class="form-label">Keluhan / Kebutuhan</label><textarea class="form-textarea" rows="2" oninput="SG.orderDraft.note=this.value" placeholder="Contoh: MCB sering jeglek / kran bocor"></textarea></div>' +
      '<div class="route-summary"><div class="summary-row summary-total"><span>Total Jasa</span><span>' + SG.formatRp(price) + '</span></div></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitTukangOrder()">Pesan Jasa Tukang • ' + SG.formatRp(price) + '</button>'
    );
  };

  SG.submitTukangOrder = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.closeModal(); SG.openAuthModal("Customer", "login"); return; }
    var d = SG.orderDraft;
    var tkg = SG.state.tukangs.find(function (x) { return x.id === d.tukangId; }) || SG.state.tukangs[0];
    var price = Number(tkg.price || 50000);
    var oid = "TKG-" + Math.floor(1000 + Math.random() * 9000);
    var ord = { id: oid, kind: "tukang", tukangId: tkg.id, serviceName: "Tukang: " + tkg.name + " (" + tkg.specialty + ")", customer: cu.name, customerId: cu.id, route: (d.address || tkg.address) + (d.note ? " — " + d.note : ""), price: price, payMethod: "Tunai/COD", status: "Menunggu Konfirmasi", time: SG.getTimeNow() };
    SG.state.orders.unshift(ord);
    SG.flushShard("orders_live"); SG.upsertOrderDoc(ord);
    if (SG.notifyOrderUpdate) SG.notifyOrderUpdate(ord, "Panggilan Tukang", "#" + oid + " masuk");
    SG.closeModal(); SG.switchBottomTab("aktivitas");
  };

  /* ================= DRIVER & ORDER LIFECYCLE ================= */
  SG.submitOrder = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.closeModal(); SG.openAuthModal("Customer", "login"); SG.showToast("Silakan login Customer dulu."); return; }
    var d = SG.orderDraft;
    if (!d || !d.dropoffAddress.trim()) { SG.showToast("Masukkan atau pilih alamat tujuan."); return; }
    var pr = SG.calcDriverPricing(d);
    if (d.payMethod === "Saldo SambongGo" && Number(cu.saldo || 0) < pr.total) { SG.showToast("Saldo tidak mencukupi."); return; }
    if (d.payMethod === "Saldo SambongGo") cu.saldo = Number(cu.saldo || 0) - pr.total;
    var oid = "ORD-" + Math.floor(1000 + Math.random() * 9000);
    var newOrder = { id: oid, kind: "ojek", serviceName: d.serviceName, route: d.pickupAddress + " → " + d.dropoffAddress, merchantId: "", customer: cu.name, customerId: cu.id, driver: "", driverId: "", driverPlate: "", price: pr.total, payMethod: d.payMethod, status: "Menunggu Driver", time: SG.getTimeNow() };
    SG.state.orders.unshift(newOrder);
    SG.knownOrderIds.add(oid);
    SG.flushShard("users_registry"); SG.flushShard("orders_live"); SG.upsertOrderDoc(newOrder);
    SG.closeModal(); SG.renderBalance(); SG.renderPortal(); SG.playChime();
    SG.showToast("Order #" + oid + " dibuat (" + SG.formatRp(pr.total) + ")!");
  };

  SG.toggleDriverOnline = function () {
    var cd = SG.findUserById(SG.state.currentDriverId);
    if (!cd) return;
    cd.isOnline = cd.isOnline === false ? true : false;
    SG.flushShard("users_registry"); SG.renderPortal();
  };

  SG.acceptOrder = function (orderId) {
    var cd = SG.findUserById(SG.state.currentDriverId);
    var ord = SG.findOrderById(orderId);
    if (!cd || !ord) return;
    if (cd.isOnline === false) { SG.showToast("Aktifkan status dulu."); return; }
    if (SG.db && SG.acceptOrderTransaction) {
      SG.acceptOrderTransaction(orderId, cd).then(function (res) {
        if (!res.ok) { SG.showToast(res.reason === "taken" ? ("Sudah diambil " + res.takenBy) : "Gagal."); SG.renderPortal(); return; }
        var idx = SG.state.orders.findIndex(function (x) { return x.id === orderId; });
        if (idx !== -1) SG.state.orders[idx] = res.order;
        SG.saveLocal(); SG.renderPortal(); SG.showToast("Order #" + orderId + " diterima!");
      });
      return;
    }
    ord.status = "Diproses"; ord.driver = cd.name; ord.driverId = cd.id; ord.driverPlate = cd.plateNumber || "-";
    SG.upsertOrderDoc(ord); SG.renderPortal();
  };

  SG.completeOrder = function (orderId) {
    var cd = SG.findUserById(SG.state.currentDriverId), ord = SG.findOrderById(orderId);
    if (!ord) return;
    ord.status = "Selesai laksanakan";
    if (cd) cd.saldo = Number(cd.saldo || 0) + Math.round(Number(ord.price || 0) * 0.9);
    SG.flushShard("users_registry"); SG.flushShard("orders_live"); SG.upsertOrderDoc(ord);
    if (SG.notifyOrderUpdate) SG.notifyOrderUpdate(ord, "Driver & Customer", "#" + orderId + " • Selesai laksanakan");
    SG.renderBalance(); SG.renderPortal();
  };

  SG.cancelOrder = function (orderId) {
    var ord = SG.findOrderById(orderId);
    if (!ord || ord.status === "Selesai laksanakan" || ord.status === "Selesai" || ord.status === "Dibatalkan") return;
    if (ord.payMethod === "Saldo SambongGo" && ord.customerId) {
      var cu = SG.findUserById(ord.customerId);
      if (cu) { cu.saldo = Number(cu.saldo || 0) + Number(ord.price || 0); SG.flushShard("users_registry"); }
    }
    ord.status = "Dibatalkan";
    SG.flushShard("orders_live"); SG.upsertOrderDoc(ord);
    SG.renderBalance(); SG.renderPortal();
    if (SG.state.activeTab === "aktivitas") SG.switchBottomTab("aktivitas");
  };

  /* ================= AUTH TUKANG & LAUNDRY ================= */
  SG.openTukangAuthModal = function (mode) {
    mode = mode || "login";
    var tabs =
      '<div class="tab-bar">' +
      '<button type="button" class="tab-btn ' + (mode === "login" ? "active" : "") + '" onclick="openTukangAuthModal(\'login\')">Masuk Tukang</button>' +
      '<button type="button" class="tab-btn ' + (mode === "register" ? "active" : "") + '" onclick="openTukangAuthModal(\'register\')">Daftar Tukang</button>' +
      '</div>';

    if (mode === "register") {
      SG.openModal("Daftar Tukang Baru", tabs +
        '<div class="form-group"><label class="form-label">Nama Tukang</label><input id="tkg-reg-name" class="form-input" placeholder="Pak Budi" /></div>' +
        '<div class="form-group"><label class="form-label">No. HP / WhatsApp</label><input id="tkg-reg-phone" class="form-input" placeholder="0812..." /></div>' +
        '<div class="form-group"><label class="form-label">Buat PIN</label><input id="tkg-reg-pin" type="password" class="form-input" /></div>' +
        '<div class="form-row-2">' +
          '<div class="form-group"><label class="form-label">Spesialis</label><input id="tkg-reg-spec" class="form-input" placeholder="Listrik / AC / Pompa" /></div>' +
          '<div class="form-group"><label class="form-label">Tarif Jasa (Rp)</label><input id="tkg-reg-price" type="number" class="form-input" value="75000" /></div>' +
        '</div>' +
        '<div class="form-group"><label class="form-label">Alamat</label><div class="addr-row"><input id="tkg-reg-addr" class="form-input" placeholder="Sambong, Tuban" /><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'tkg-reg-addr\')">GPS</button></div></div>' +
        '<button type="button" class="btn-primary btn-full" onclick="submitTukangRegister()">Daftar &amp; Masuk</button>'
      );
      return;
    }

    SG.openModal("Masuk Tukang", tabs +
      '<div class="form-group"><label class="form-label">No. HP / WhatsApp</label><input id="tkg-auth-phone" class="form-input" /></div>' +
      '<div class="form-group"><label class="form-label">PIN</label><input id="tkg-auth-pin" type="password" class="form-input" /></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitTukangAuth()">Masuk</button>'
    );
  };

  SG.submitTukangRegister = function () {
    SG.ensureProviders();
    var name = (document.getElementById("tkg-reg-name").value || "").trim();
    var phone = SG.normalizePhone(document.getElementById("tkg-reg-phone").value);
    var pin = String(document.getElementById("tkg-reg-pin").value || "").trim();
    var specialty = (document.getElementById("tkg-reg-spec").value || "").trim() || "Servis Umum";
    var price = Math.max(0, Number(document.getElementById("tkg-reg-price").value) || 50000);
    var address = (document.getElementById("tkg-reg-addr").value || "").trim() || "Tuban";
    if (!name || !phone || pin.length < 4) { SG.showToast("Lengkapi nama, WA, dan PIN min. 4 digit."); return; }

    var newTkg = {
      id: "TKG-" + Date.now().toString().slice(-4),
      name: name, phone: phone, wa: phone, pin: pin,
      specialty: specialty, price: price, priceType: "perbaikan", address: address,
      isActive: true, isVerified: false, isSuspended: false
    };
    SG.state.tukangs.push(newTkg);
    SG.state.currentTukangId = newTkg.id;
    SG.state.activePortal = "tukang";
    SG.saveLocal();
    if (typeof SG.flushShard === "function") SG.flushShard("users_registry");
    SG.closeModal(); SG.renderPortal(); SG.showToast("Akun tukang terdaftar!");
  };

  SG.submitTukangAuth = function () {
    SG.ensureProviders();
    var phone = SG.normalizePhone(document.getElementById("tkg-auth-phone").value);
    var pin = String(document.getElementById("tkg-auth-pin").value || "").trim();
    var tkg = (SG.state.tukangs || []).find(function (x) {
      return SG.normalizePhone(x.wa || x.phone) === phone && String(x.pin || "").trim() === pin;
    });
    if (!tkg) { SG.showToast("No. WA atau PIN tukang salah."); return; }
    if (tkg.isSuspended) { SG.showToast("Akun tukang sedang ditangguhkan oleh Admin."); return; }
    SG.state.currentTukangId = tkg.id;
    SG.state.activePortal = "tukang";
    SG.saveLocal(); SG.closeModal(); SG.renderPortal(); SG.showToast("Masuk sebagai " + tkg.name);
  };

  SG.logoutTukang = function () {
    SG.state.currentTukangId = "";
    SG.saveLocal(); SG.renderPortal();
  };

  SG.openLaundryAuthModal = function (mode) {
    mode = mode || "login";
    var tabs =
      '<div class="tab-bar">' +
      '<button type="button" class="tab-btn ' + (mode === "login" ? "active" : "") + '" onclick="openLaundryAuthModal(\'login\')">Masuk Laundry</button>' +
      '<button type="button" class="tab-btn ' + (mode === "register" ? "active" : "") + '" onclick="openLaundryAuthModal(\'register\')">Daftar Laundry</button>' +
      '</div>';

    if (mode === "register") {
      SG.openModal("Daftar Laundry Baru", tabs +
        '<div class="form-group"><label class="form-label">Nama Laundry</label><input id="lnd-reg-name" class="form-input" placeholder="Laundry Kilat Sambong" /></div>' +
        '<div class="form-group"><label class="form-label">No. HP / WhatsApp</label><input id="lnd-reg-phone" class="form-input" placeholder="0812..." /></div>' +
        '<div class="form-group"><label class="form-label">Buat PIN</label><input id="lnd-reg-pin" type="password" class="form-input" /></div>' +
        '<div class="form-row-2">' +
          '<div class="form-group"><label class="form-label">Kering / Kg (Rp)</label><input id="lnd-reg-kering" type="number" class="form-input" value="7000" /></div>' +
          '<div class="form-group"><label class="form-label">Basah / Kg (Rp)</label><input id="lnd-reg-basah" type="number" class="form-input" value="5000" /></div>' +
        '</div>' +
        '<div class="form-group"><label class="form-label">Alamat</label><div class="addr-row"><input id="lnd-reg-addr" class="form-input" placeholder="Ronggomulyo, Tuban" /><button type="button" class="btn-inline" onclick="fillAddressFromGps(\'lnd-reg-addr\')">GPS</button></div></div>' +
        '<button type="button" class="btn-primary btn-full" onclick="submitLaundryRegister()">Daftar &amp; Masuk</button>'
      );
      return;
    }

    SG.openModal("Masuk Laundry", tabs +
      '<div class="form-group"><label class="form-label">No. HP / WhatsApp</label><input id="lnd-auth-phone" class="form-input" /></div>' +
      '<div class="form-group"><label class="form-label">PIN</label><input id="lnd-auth-pin" type="password" class="form-input" /></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitLaundryAuth()">Masuk</button>'
    );
  };

  SG.submitLaundryRegister = function () {
    SG.ensureProviders();
    var name = (document.getElementById("lnd-reg-name").value || "").trim();
    var phone = SG.normalizePhone(document.getElementById("lnd-reg-phone").value);
    var pin = String(document.getElementById("lnd-reg-pin").value || "").trim();
    var kering = Math.max(0, Number(document.getElementById("lnd-reg-kering").value) || 7000);
    var basah = Math.max(0, Number(document.getElementById("lnd-reg-basah").value) || 5000);
    var address = (document.getElementById("lnd-reg-addr").value || "").trim() || "Tuban";
    if (!name || !phone || pin.length < 4) { SG.showToast("Lengkapi nama, WA, dan PIN min. 4 digit."); return; }

    var newLnd = {
      id: "LND-" + Date.now().toString().slice(-4),
      name: name, phone: phone, wa: phone, pin: pin,
      address: address, keringPerKg: kering, basahPerKg: basah,
      isActive: true, isVerified: false, isSuspended: false
    };
    SG.state.laundries.push(newLnd);
    SG.state.currentLaundryId = newLnd.id;
    SG.state.activePortal = "laundry";
    SG.saveLocal();
    if (typeof SG.flushShard === "function") SG.flushShard("users_registry");
    SG.closeModal(); SG.renderPortal(); SG.showToast("Akun laundry terdaftar!");
  };

  SG.submitLaundryAuth = function () {
    SG.ensureProviders();
    var phone = SG.normalizePhone(document.getElementById("lnd-auth-phone").value);
    var pin = String(document.getElementById("lnd-auth-pin").value || "").trim();
    var lnd = (SG.state.laundries || []).find(function (x) {
      return SG.normalizePhone(x.wa || x.phone) === phone && String(x.pin || "").trim() === pin;
    });
    if (!lnd) { SG.showToast("No. WA atau PIN laundry salah."); return; }
    if (lnd.isSuspended) { SG.showToast("Akun laundry sedang ditangguhkan oleh Admin."); return; }
    SG.state.currentLaundryId = lnd.id;
    SG.state.activePortal = "laundry";
    SG.saveLocal(); SG.closeModal(); SG.renderPortal(); SG.showToast("Masuk sebagai " + lnd.name);
  };

  SG.logoutLaundry = function () {
    SG.state.currentLaundryId = "";
    SG.saveLocal(); SG.renderPortal();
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
        '<div class="form-group"><label class="form-label">' + (role === "Merchant" ? "Nama Toko / Warung" : "Nama Lengkap") + '</label><input id="reg-name" class="form-input" /></div>' +
        '<div class="form-group"><label class="form-label">No. HP / WhatsApp</label><input id="reg-phone" class="form-input" /></div>' +
        '<div class="form-group"><label class="form-label">Buat PIN</label><input id="reg-pin" type="password" class="form-input" /></div>' +
        extraField + '<button type="button" class="btn-primary btn-full" onclick="submitRegister(\'' + role + '\')">Daftar &amp; Masuk</button>');
      return;
    }
    SG.openModal("Masuk " + role, tabs +
      '<div class="form-group"><label class="form-label">No. HP / WhatsApp</label><input id="auth-phone" class="form-input" /></div>' +
      '<div class="form-group"><label class="form-label">PIN</label><input id="auth-pin" type="password" class="form-input" /></div>' +
      '<button type="button" class="btn-primary btn-full" onclick="submitAuth(\'' + role + '\')">Masuk</button>');
  };

  SG.submitRegister = function (role) {
    var name = (document.getElementById("reg-name").value || "").trim();
    var phone = SG.normalizePhone(document.getElementById("reg-phone").value);
    var pin = String(document.getElementById("reg-pin").value || "").trim();
    var extraEl = document.getElementById("reg-extra");
    var extra = extraEl ? extraEl.value.trim() : "";
    if (!name || !phone || pin.length < 4) { SG.showToast("Lengkapi data."); return; }
    var prefix = role === "Driver" ? "DRV-" : (role === "Merchant" ? "MRC-" : "USR-");
    var newUser = {
      id: prefix + Date.now().toString().slice(-4),
      name: name, phone: phone, role: role, pin: pin, saldo: 0, poin: 0,
      isVerified: false, isSuspended: false
    };
    if (role === "Driver") { newUser.isOnline = true; newUser.plateNumber = extra || "-"; }
    if (role === "Merchant") { newUser.isOpen = true; newUser.storeAddress = extra || "Ronggomulyo, Tuban"; }
    SG.state.users.push(newUser);
    if (role === "Customer") SG.state.currentUserId = newUser.id;
    if (role === "Driver") SG.state.currentDriverId = newUser.id;
    if (role === "Merchant") SG.state.currentMerchantId = newUser.id;
    SG.state.activePortal = role.toLowerCase();
    SG.flushShard("users_registry"); SG.closeModal(); SG.renderBalance(); SG.renderPortal();
  };

  SG.submitAuth = function (role) {
    var phone = SG.normalizePhone(document.getElementById("auth-phone").value);
    var pin = String(document.getElementById("auth-pin").value || "").trim();
    var u = SG.state.users.find(function (x) { return x.role === role && SG.normalizePhone(x.phone) === phone && String(x.pin).trim() === pin; });
    if (!u) { SG.showToast("No. WA atau PIN salah."); return; }
    if (u.isSuspended) { SG.showToast("Akun Anda sedang ditangguhkan oleh Admin."); return; }
    if (role === "Customer") SG.state.currentUserId = u.id;
    if (role === "Driver") SG.state.currentDriverId = u.id;
    if (role === "Merchant") SG.state.currentMerchantId = u.id;
    if (role === "Admin") SG.state.currentAdminId = u.id;
    SG.state.activePortal = role.toLowerCase();
    SG.saveLocal(); SG.closeModal(); SG.renderBalance(); SG.renderPortal();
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
    SG.openModal("Top Up Saldo", '<div class="form-group"><label class="form-label">Nominal (Rp)</label><input id="topup-amt" type="number" class="form-input" value="50000" /></div><button type="button" class="btn-primary btn-full" onclick="submitTopup()">Tambah Saldo</button>');
  };
  SG.submitTopup = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    var amt = Math.max(0, Number(document.getElementById("topup-amt").value) || 0);
    if (!cu || amt < 1000) return;
    cu.saldo = Number(cu.saldo || 0) + amt;
    SG.flushShard("users_registry"); SG.closeModal(); SG.renderBalance(); SG.renderPortal();
  };
  SG.openWithdrawModal = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    if (!cu) { SG.openAuthModal("Customer", "login"); return; }
    SG.openModal("Tarik Saldo", '<div class="form-group"><label class="form-label">Nominal (Rp)</label><input id="wd-amt" type="number" class="form-input" value="20000" /></div><button type="button" class="btn-primary btn-full" onclick="submitWithdraw()">Ajukan Tarik</button>');
  };
  SG.submitWithdraw = function () {
    var cu = SG.findUserById(SG.state.currentUserId);
    var amt = Math.max(0, Number(document.getElementById("wd-amt").value) || 0);
    if (!cu || amt < 1000 || amt > Number(cu.saldo || 0)) return;
    cu.saldo = Number(cu.saldo || 0) - amt;
    SG.flushShard("users_registry"); SG.closeModal(); SG.renderBalance(); SG.renderPortal();
  };
  SG.openNotifications = function () {
    SG.state.unreadNotifs = 0; SG.saveLocal(); SG.updateNotifBadge();
    SG.openModal("Notifikasi", SG.state.logs.slice(0, 12).map(function (l) {
      return '<div class="item-card-col"><div class="portal-row"><span class="item-name">' + SG.escapeHtml(l.text) + '</span><span class="item-meta">' + SG.escapeHtml(l.time) + '</span></div></div>';
    }).join(""));
  };

  /* ================= GLOBALS & BOOT ================= */
  SG.exposeGlobals = function () {
    window.toggleThemeMode = SG.toggleThemeMode;
    window.switchPortal = SG.switchPortal;
    window.switchBottomTab = SG.switchBottomTab;
    window.openAuthModal = SG.openAuthModal;
    window.submitAuth = SG.submitAuth;
    window.submitRegister = SG.submitRegister;
    window.logoutRole = SG.logoutRole;
    window.openTukangAuthModal = SG.openTukangAuthModal;
    window.submitTukangRegister = SG.submitTukangRegister;
    window.submitTukangAuth = SG.submitTukangAuth;
    window.logoutTukang = SG.logoutTukang;
    window.openLaundryAuthModal = SG.openLaundryAuthModal;
    window.submitLaundryRegister = SG.submitLaundryRegister;
    window.submitLaundryAuth = SG.submitLaundryAuth;
    window.logoutLaundry = SG.logoutLaundry;
    window.adminAccountAction = SG.adminAccountAction;
    window.saveAdminSettings = SG.saveAdminSettings;
    window.saveDriverProfile = SG.saveDriverProfile;
    window.onDriverPhotoChange = SG.onDriverPhotoChange;
    window.toggleMerchantActive = SG.toggleMerchantActive;
    window.saveMerchantStore = SG.saveMerchantStore;
    window.addMerchantProduct = SG.addMerchantProduct;
    window.deleteMerchantProduct = SG.deleteMerchantProduct;
    window.saveLaundrySetting = SG.saveLaundrySetting;
    window.saveTukangSetting = SG.saveTukangSetting;
    window.toggleProviderActive = SG.toggleProviderActive;
    window.setOrderStatus = SG.setOrderStatus;
    window.fillAddressFromGps = SG.fillAddressFromGps;
    window.pickTargetAddress = SG.pickTargetAddress;
    window.openServiceOrderModal = SG.openServiceOrderModal;
    window.renderMerchantModal = SG.renderMerchantModal;
    window.changeMerchantCart = SG.changeMerchantCart;
    window.submitMerchantOrder = SG.submitMerchantOrder;
    window.renderLaundryModal = SG.renderLaundryModal;
    window.submitLaundryOrder = SG.submitLaundryOrder;
    window.renderTukangModal = SG.renderTukangModal;
    window.submitTukangOrder = SG.submitTukangOrder;
    window.submitOrder = SG.submitOrder;
    window.toggleDriverOnline = SG.toggleDriverOnline;
    window.acceptOrder = SG.acceptOrder;
    window.completeOrder = SG.completeOrder;
    window.cancelOrder = SG.cancelOrder;
    window.openTopupModal = SG.openTopupModal;
    window.submitTopup = SG.submitTopup;
    window.openWithdrawModal = SG.openWithdrawModal;
    window.submitWithdraw = SG.submitWithdraw;
    window.openNotifications = SG.openNotifications;
    window.closeModal = SG.closeModal;
    window.useGps = SG.useGps;
    window.openMapPicker = SG.openMapPicker;
    window.closeMapPicker = SG.closeMapPicker;
    window.centerMapToGps = SG.centerMapToGps;
    window.confirmMapPick = SG.confirmMapPick;
    window.autoCalcOrderDistance = SG.autoCalcOrderDistance;
    window.scheduleAutoDistance = SG.scheduleAutoDistance;
    window.requestNotifyPermission = SG.requestNotifyPermission;
    window.syncOrderTotalsDOM = SG.syncOrderTotalsDOM;
  };

  /* ================= FIREBASE GUARD & BOOT ================= */
  SG.setCloudStatusBadge = function (text, mode) {
    var el =
      document.getElementById("cloud-status") ||
      document.querySelector(".status-pill") ||
      document.getElementById("header-cloud-status");
    if (el) {
      el.textContent = text;
      el.setAttribute("data-mode", mode || "local");
    }
  };

  SG.bootApp = function () {
    var savedTheme = "dark";
    try {
      savedTheme = localStorage.getItem(SG.CONFIG.THEME_KEY) || "dark";
    } catch (e) {}

    SG.ensureProviders();
    SG.exposeGlobals();
    SG.ensureRoleStripButtons();
    SG.applyTheme(savedTheme);
    if (typeof SG.seedKnownOrders === "function") SG.seedKnownOrders(SG.state.orders || []);
    if (typeof SG.updateNotifBadge === "function") SG.updateNotifBadge();
    SG.renderPromoBannerAndBadge();
    SG.renderServicesGrid();
    SG.renderPromoCarousel();
    SG.renderBalance();
    SG.renderPortal();

    SG.setCloudStatusBadge("Menghubungkan...", "connecting");

    if (typeof SG.initFirebase === "function") {
      try {
        var initRes = SG.initFirebase();
        if (initRes && typeof initRes.catch === "function") {
          initRes.catch(function () {
            SG.setCloudStatusBadge("Lokal (Offline)", "local");
          });
        }
      } catch (e) {
        SG.setCloudStatusBadge("Lokal (Offline)", "local");
      }
    } else {
      SG.setCloudStatusBadge("Lokal", "local");
    }

    setTimeout(function () {
      var el =
        document.getElementById("cloud-status") ||
        document.querySelector(".status-pill") ||
        document.getElementById("header-cloud-status");
      var currentTxt = el ? (el.textContent || "") : "";
      if (!SG.db && currentTxt.indexOf("Menghubungkan") !== -1) {
        SG.setCloudStatusBadge("Lokal • Cek Koneksi", "local");
      }
      SG.ensureRoleStripButtons();
      SG.renderPromoBannerAndBadge();
      SG.renderServicesGrid();
      SG.renderPromoCarousel();
      SG.renderPortal();
    }, 4000);
  };

  SG.bootApp();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("./sw.js").catch(function () {});
    });
  }
})();
