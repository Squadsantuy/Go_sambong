window.SG = window.SG || {};

SG.mapInstance = null;
SG.mapMarker = null;
SG.mapTarget = "pickup";
SG.mapPicked = { lat: -6.8976, lng: 112.0468, address: "" };
SG.routeCalcTimer = null;
SG.routeRequestSeq = 0;

SG.haversineKm = function (c1, c2) {
  var R = 6371;
  var dLat = (c2.lat - c1.lat) * Math.PI / 180;
  var dLng = (c2.lng - c1.lng) * Math.PI / 180;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(c1.lat * Math.PI / 180) * Math.cos(c2.lat * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

SG.geocodeTuban = function (query, cb) {
  var q = String(query || "").trim();
  if (!q) return cb(null);
  var fullQ = /tuban/i.test(q) ? q : (q + ", Tuban, Jawa Timur, Indonesia");
  fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=id&q=" + encodeURIComponent(fullQ))
    .then(function (r) { return r.json(); })
    .then(function (rows) { cb(rows && rows[0] ? { lat: parseFloat(rows[0].lat), lng: parseFloat(rows[0].lon) } : null); })
    .catch(function () { cb(null); });
};

SG.reverseGeocode = function (lat, lng, cb) {
  fetch("https://nominatim.openstreetmap.org/reverse?format=json&lat=" + lat + "&lon=" + lng)
    .then(function (r) { return r.json(); })
    .then(function (d) { cb(d && d.display_name ? d.display_name : ("Titik GPS " + lat.toFixed(5) + ", " + lng.toFixed(5))); })
    .catch(function () { cb("Titik GPS " + lat.toFixed(5) + ", " + lng.toFixed(5)); });
};

SG.calcRoadDistanceKm = function (p, d, cb) {
  var url = "https://router.project-osrm.org/route/v1/driving/" + p.lng + "," + p.lat + ";" + d.lng + "," + d.lat + "?overview=false";
  fetch(url)
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (data && data.routes && data.routes[0] && typeof data.routes[0].distance === "number") {
        cb(Math.max(0.5, Math.round((data.routes[0].distance / 1000) * 10) / 10));
      } else {
        cb(Math.max(0.5, Math.round(SG.haversineKm(p, d) * 1.25 * 10) / 10));
      }
    })
    .catch(function () {
      cb(Math.max(0.5, Math.round(SG.haversineKm(p, d) * 1.25 * 10) / 10));
    });
};

SG.autoCalcOrderDistance = function (showMsg) {
  var d = SG.orderDraft;
  if (!d) return;
  var dropInp = document.getElementById("ord-dropoff");
  var pickInp = document.getElementById("ord-pickup");
  if (dropInp) d.dropoffAddress = dropInp.value.trim();
  if (pickInp) d.pickupAddress = pickInp.value.trim();

  var statusEl = document.getElementById("ord-route-status");
  var reqId = ++SG.routeRequestSeq;

  var finishWithCoords = function (pCoord, dCoord) {
    if (reqId !== SG.routeRequestSeq || !SG.orderDraft) return;
    if (!dCoord) {
      if (statusEl) statusEl.textContent = "Titik tujuan belum ketemu, pakai tombol 🗺️ Peta.";
      return;
    }
    d.pickupCoord = pCoord;
    d.dropoffCoord = dCoord;
    SG.calcRoadDistanceKm(pCoord, dCoord, function (km) {
      if (reqId !== SG.routeRequestSeq || !SG.orderDraft) return;
      d.distanceKm = km;
      var distInp = document.getElementById("ord-dist");
      if (distInp) distInp.value = String(km);
      if (statusEl) statusEl.textContent = "✓ Jarak otomatis: " + km + " km";
      if (SG.syncOrderTotalsDOM) SG.syncOrderTotalsDOM();
      if (showMsg) SG.showToast("Jarak otomatis: " + km + " km");
    });
  };

  if (d.pickupCoord && d.dropoffCoord) {
    finishWithCoords(d.pickupCoord, d.dropoffCoord);
    return;
  }
  if (!d.dropoffAddress || d.dropoffAddress.length < 4) return;
  if (statusEl) statusEl.textContent = "⏳ Menghitung jarak otomatis...";
  SG.geocodeTuban(d.dropoffAddress, function (dCoord) {
    finishWithCoords(d.pickupCoord || { lat: -6.8976, lng: 112.0468 }, dCoord);
  });
};

SG.scheduleAutoDistance = function () {
  clearTimeout(SG.routeCalcTimer);
  SG.routeCalcTimer = setTimeout(function () { SG.autoCalcOrderDistance(false); }, 650);
};

SG.openMapPicker = function (target) {
  SG.mapTarget = target;
  var d = SG.orderDraft;
  var baseCoord = (d && target === "dropoff" && d.dropoffCoord)
    ? d.dropoffCoord
    : (d && d.pickupCoord ? d.pickupCoord : { lat: -6.8976, lng: 112.0468 });
  SG.mapPicked = { lat: baseCoord.lat, lng: baseCoord.lng, address: "" };
  document.getElementById("map-modal-title").textContent = target === "dropoff" ? "🗺️ Pilih Alamat Tujuan" : "🗺️ Pilih Lokasi Jemput";
  document.getElementById("map-overlay").classList.add("active");

  setTimeout(function () {
    if (!SG.mapInstance) {
      SG.mapInstance = L.map("leaflet-map").setView([SG.mapPicked.lat, SG.mapPicked.lng], 15);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(SG.mapInstance);
      SG.mapMarker = L.marker([SG.mapPicked.lat, SG.mapPicked.lng]).addTo(SG.mapInstance);
      SG.mapInstance.on("click", function (e) { SG.updateMapPoint(e.latlng.lat, e.latlng.lng); });
    } else {
      SG.mapInstance.invalidateSize();
      SG.mapInstance.setView([SG.mapPicked.lat, SG.mapPicked.lng], 15);
      SG.mapMarker.setLatLng([SG.mapPicked.lat, SG.mapPicked.lng]);
    }
    SG.updateMapPoint(SG.mapPicked.lat, SG.mapPicked.lng);
  }, 120);
};

SG.updateMapPoint = function (lat, lng) {
  SG.mapPicked.lat = lat;
  SG.mapPicked.lng = lng;
  if (SG.mapMarker) SG.mapMarker.setLatLng([lat, lng]);
  document.getElementById("map-picked-coord").textContent = "Koordinat: " + lat.toFixed(5) + ", " + lng.toFixed(5);
  document.getElementById("map-picked-addr").textContent = "⏳ Mencari nama alamat...";
  SG.reverseGeocode(lat, lng, function (addr) {
    SG.mapPicked.address = addr;
    document.getElementById("map-picked-addr").textContent = addr;
  });
};

SG.centerMapToGps = function () {
  if (!navigator.geolocation) { SG.showToast("GPS tidak didukung."); return; }
  navigator.geolocation.getCurrentPosition(function (pos) {
    var lat = pos.coords.latitude, lng = pos.coords.longitude;
    if (SG.mapInstance) SG.mapInstance.setView([lat, lng], 16);
    SG.updateMapPoint(lat, lng);
  }, function () { SG.showToast("Gagal mengambil GPS."); });
};

SG.confirmMapPick = function () {
  if (!SG.orderDraft) { SG.closeMapPicker(); return; }
  var addr = SG.mapPicked.address || ("Titik GPS " + SG.mapPicked.lat.toFixed(5) + ", " + SG.mapPicked.lng.toFixed(5));
  if (SG.mapTarget === "dropoff") {
    SG.orderDraft.dropoffCoord = { lat: SG.mapPicked.lat, lng: SG.mapPicked.lng };
    SG.orderDraft.dropoffAddress = addr;
    var dropEl = document.getElementById("ord-dropoff");
    if (dropEl) dropEl.value = addr;
  } else {
    SG.orderDraft.pickupCoord = { lat: SG.mapPicked.lat, lng: SG.mapPicked.lng };
    SG.orderDraft.pickupAddress = addr;
    var pickEl = document.getElementById("ord-pickup");
    if (pickEl) pickEl.value = addr;
  }
  SG.closeMapPicker();
  SG.autoCalcOrderDistance(true);
};

SG.closeMapPicker = function () {
  document.getElementById("map-overlay").classList.remove("active");
};

SG.useGps = function () {
  if (!navigator.geolocation) { SG.showToast("GPS tidak didukung."); return; }
  navigator.geolocation.getCurrentPosition(function (pos) {
    if (!SG.orderDraft) return;
    var lat = pos.coords.latitude, lng = pos.coords.longitude;
    SG.orderDraft.pickupCoord = { lat: lat, lng: lng };
    SG.reverseGeocode(lat, lng, function (addr) {
      SG.orderDraft.pickupAddress = addr;
      var pickEl = document.getElementById("ord-pickup");
      if (pickEl) pickEl.value = addr;
      SG.autoCalcOrderDistance(true);
    });
  }, function () { SG.showToast("Gagal mengambil GPS."); });
};
