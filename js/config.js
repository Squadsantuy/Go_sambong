window.SG = window.SG || {};

SG.CONFIG = {
  STORAGE_KEY: "sambonggo_tuban_pwa_v1",
  THEME_KEY: "sambonggo_theme_v1",
  CLOUD_COLLECTION: "sambonggo_tuban",
  FIREBASE: {
    apiKey: "AIzaSyDNvaIvbhtr4lhs2hK7TtFDrqhrDQZNDBA",
    authDomain: "ngojek-ca510.firebaseapp.com",
    projectId: "ngojek-ca510",
    storageBucket: "ngojek-ca510.firebasestorage.app",
    messagingSenderId: "651646095552",
    appId: "1:651646095552:web:aea961b1c6bee5f4ef1d25",
    measurementId: "G-QLSK04GX9N"
  },
  DEFAULT_ADMIN: {
    id: "ADM-001",
    name: "Admin SambongGo",
    phone: "081311314203",
    role: "Admin",
    pin: "123456",
    saldo: 0,
    poin: 0
  },
  SERVICES: [
    { id: "motor", name: "Ojek Motor", icon: "🛵", type: "route" },
    { id: "mobil", name: "Ojek Mobil", icon: "🚗", type: "route" },
    { id: "kurir", name: "Kurir Barang", icon: "📦", type: "route" },
    { id: "kuliner", name: "Kuliner Tuban", icon: "🍜", type: "catalog" },
    { id: "toko", name: "Toko & Pasar", icon: "🛒", type: "catalog" },
    { id: "belanja", name: "Belanja Harian", icon: "🛍️", type: "catalog" },
    { id: "jasa", name: "Jasa Warga", icon: "🛠️", type: "route" },
    { id: "laundry", name: "Laundry", icon: "🧺", type: "route" }
  ]
};
