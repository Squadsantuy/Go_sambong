window.SG = window.SG || {};

SG.normalizePhone = function (p) {
  var s = String(p || "").replace(/\D/g, "");
  if (s.indexOf("62") === 0) s = "0" + s.slice(2);
  return s;
};

SG.escapeHtml = function (str) {
  return String(str === undefined || str === null ? "" : str)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
};

SG.formatRp = function (n) {
  return "Rp " + Math.round(Number(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

SG.getTimeNow = function () {
  var d = new Date();
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
};

SG.ensureAdminAccount = function (usersList) {
  var defAdmin = SG.CONFIG.DEFAULT_ADMIN;
  var list = Array.isArray(usersList) ? usersList.slice() : [];
  var idx = list.findIndex(function (u) { return u && u.role === "Admin"; });
  if (idx === -1) {
    list.unshift(Object.assign({}, defAdmin));
  } else {
    list[idx] = Object.assign({}, list[idx], {
      id: defAdmin.id,
      role: "Admin",
      phone: defAdmin.phone,
      pin: defAdmin.pin
    });
  }
  return list;
};

SG.getDefaultState = function () {
  return {
    activePortal: "customer",
    activeTab: "beranda",
    currentUserId: "",
    currentDriverId: "",
    currentMerchantId: "",
    currentAdminId: "",
    unreadNotifs: 0,
    settings: {
      tarifDasar: 3000,
      tarifPerKm: 2000,
      tarifMinimum: 8000,
      jarakMin: 1,
      diskonPct: 20,
      gratisOngkirMin: 25000,
      gratisOngkirMax: 12000,
      promoBanner: "Layanan ojek, kurir, kuliner, toko, jasa & laundry warga Sambong – Ronggomulyo, Tuban.",
      callCenters: [
        { id: "CC-1", label: "CS Utama SambongGo", phone: "081311314203" },
        { id: "CC-2", label: "Darurat & Driver Tuban", phone: "081288990011" }
      ],
      bankAccounts: [
        { id: "BNK-1", provider: "GoPay", number: "081311314203", owner: "Admin SambongGo Tuban" },
        { id: "BNK-2", provider: "BRI", number: "1234567890", owner: "SambongGo Tuban" }
      ],
      promos: [
        { title: "Diskon SambongGo 20%", desc: "Potongan hemat untuk perjalanan warga Sambong – Ronggomulyo." },
        { title: "Gratis Ongkir Kuliner", desc: "Minimal belanja Rp 25.000 di Warung Bu Siti Tuban." }
      ]
    },
    users: [
      Object.assign({}, SG.CONFIG.DEFAULT_ADMIN),
      { id: "USR-001", name: "Budi Santoso", phone: "081234567890", role: "Customer", pin: "112233", saldo: 110000, poin: 120 },
      { id: "DRV-001", name: "Agus Pratama", phone: "081298765432", role: "Driver", pin: "445566", saldo: 45000, isOnline: true, plateNumber: "S 4620 EV" },
      { id: "MRC-001", name: "Warung Bu Siti", phone: "081355556666", role: "Merchant", pin: "556677", saldo: 185000, isOpen: true, storeAddress: "Dusun Sambong RT 03/02, Ronggomulyo, Tuban" },
      { id: "MRC-002", name: "Toko Berkah Sambong", phone: "081377778888", role: "Merchant", pin: "667788", saldo: 90000, isOpen: true, storeAddress: "Jl. Basuki Rahmad, Ronggomulyo, Tuban" }
    ],
    menus: [
      { id: "MN-1", merchantId: "MRC-001", name: "Nasi Uduk Komplit", price: 15000, icon: "🍜" },
      { id: "MN-2", merchantId: "MRC-001", name: "Es Teh Manis", price: 5000, icon: "🥤" },
      { id: "MN-3", merchantId: "MRC-001", name: "Ayam Goreng Kremes", price: 22000, icon: "🍗" },
      { id: "MN-4", merchantId: "MRC-002", name: "Beras Premium 5kg", price: 72000, icon: "🛒" },
      { id: "MN-5", merchantId: "MRC-002", name: "Minyak Goreng 1L", price: 17000, icon: "🛍️" },
      { id: "MN-6", merchantId: "MRC-002", name: "Telur Ayam 1kg", price: 29000, icon: "🥚" }
    ],
    orders: [
      { id: "ORD-1001", serviceName: "Ojek Motor", route: "Gg. Kalibogo → Alun-Alun Tuban", merchantId: "", customer: "Budi Santoso", customerId: "USR-001", driver: "Agus Pratama", driverId: "DRV-001", price: 12000, payMethod: "Tunai/COD", status: "Diproses", time: "08:15" }
    ],
    logs: [{ text: "Aplikasi SambongGo Tuban PWA siap digunakan.", time: "08:00" }]
  };
};

SG.state = (function () {
  var def = SG.getDefaultState();
  try {
    var raw = localStorage.getItem(SG.CONFIG.STORAGE_KEY);
    if (!raw) return def;
    var parsed = JSON.parse(raw);
    var merged = Object.assign({}, def, parsed || {});
    merged.settings = Object.assign({}, def.settings, (parsed && parsed.settings) || {});
    merged.users = (parsed && Array.isArray(parsed.users) && parsed.users.length) ? parsed.users : def.users;
    merged.users = SG.ensureAdminAccount(merged.users);
    merged.menus = (parsed && Array.isArray(parsed.menus) && parsed.menus.length) ? parsed.menus : def.menus;
    merged.orders = (parsed && Array.isArray(parsed.orders)) ? parsed.orders : def.orders;
    merged.logs = (parsed && Array.isArray(parsed.logs)) ? parsed.logs : def.logs;
    return merged;
  } catch (e) {
    return def;
  }
})();

SG.saveLocal = function () {
  try { localStorage.setItem(SG.CONFIG.STORAGE_KEY, JSON.stringify(SG.state)); } catch (e) {}
};

SG.addLog = function (text) {
  SG.state.logs.unshift({ text: text, time: SG.getTimeNow() });
  if (SG.state.logs.length > 50) SG.state.logs = SG.state.logs.slice(0, 50);
  SG.saveLocal();
};

SG.findUserById = function (id) {
  return SG.state.users.find(function (u) { return u.id === id; }) || null;
};

SG.findOrderById = function (id) {
  return SG.state.orders.find(function (o) { return o.id === id; }) || null;
};
