import { MotionState } from '@/domain/entities/models';

export interface LeafletMarkerPayload {
  latitude: number;
  longitude: number;
  label: string;
  motionState: MotionState;
}

export interface LeafletGeofencePayload {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export interface LeafletMapPayload {
  self: LeafletMarkerPayload | null;
  partner: LeafletMarkerPayload | null;
  geofences: LeafletGeofencePayload[];
  distanceLabel: string | null;
}

export function buildLeafletMapHtml(): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #map {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #fce7f3;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    }
    .leaflet-control-attribution {
      font-size: 9px !important;
      background: rgba(255, 255, 255, 0.78) !important;
      color: #6b5362 !important;
      border-top-left-radius: 8px;
      padding: 1px 6px !important;
    }
    .cc-pin-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      transform: translate(-50%, -100%);
      pointer-events: none;
    }
    .cc-pill {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
      margin-bottom: 4px;
      box-shadow: 0 2px 6px rgba(59, 29, 46, 0.18);
    }
    .cc-pill-self {
      background: #ffffff;
      color: #9d174d;
      border: 1.5px solid #f472b6;
    }
    .cc-pill-partner {
      background: #db2777;
      color: #ffffff;
      border: 1.5px solid #ffffff;
    }
    .cc-dot-holder {
      position: relative;
      width: 30px;
      height: 30px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .cc-pulse {
      position: absolute;
      inset: 0;
      border-radius: 999px;
      animation: couplePulse 1.5s ease-out infinite;
    }
    .cc-dot {
      position: relative;
      width: 28px;
      height: 28px;
      border-radius: 999px;
      border: 2.5px solid #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 3px 8px rgba(59, 29, 46, 0.28);
    }
    .cc-dot-self { background: #f472b6; }
    .cc-dot-partner { background: #db2777; }
    .cc-dist-badge {
      background: rgba(59, 29, 46, 0.90);
      color: #ffffff;
      border: 1.5px solid #f472b6;
      border-radius: 999px;
      padding: 2px 9px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22);
      transform: translate(-50%, -50%);
    }
    .cc-fence-tooltip {
      background: rgba(255, 255, 255, 0.92) !important;
      border: 1px solid #f1d4e1 !important;
      color: #db2777 !important;
      font-weight: 700 !important;
      font-size: 10px !important;
      border-radius: 999px !important;
      padding: 1px 7px !important;
      box-shadow: none !important;
    }
    @keyframes couplePulse {
      0% { transform: scale(1); opacity: 0.65; }
      100% { transform: scale(2.3); opacity: 0; }
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function () {
      var map = L.map('map', {
        zoomControl: false,
        attributionControl: true,
        tap: true
      }).setView([10.7769, 106.7009], 15);

      var streetLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 19, attribution: '© Esri · OSM' }
      );

      var satelliteBase = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 19, attribution: '© Esri · OSM' }
      );

      var satelliteTransportLabels = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 19, pane: 'overlayPane' }
      );

      var satellitePlaceLabels = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 19, pane: 'overlayPane' }
      );

      var satelliteGroup = L.layerGroup([satelliteBase, satelliteTransportLabels, satellitePlaceLabels]);
      streetLayer.addTo(map);
      var currentLayer = 'street';

      var selfMarker = null;
      var partnerMarker = null;
      var connectLine = null;
      var distanceMarker = null;
      var geofenceLayer = L.layerGroup().addTo(map);
      var hasFittedInitial = false;
      var lastPayload = null;

      function escapeHtml(text) {
        return String(text || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

      function glyphSvg(motionState, isPartner) {
        if (motionState === 'MOVING') {
          return '<svg width="14" height="14" viewBox="0 0 24 24" fill="#ffffff" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>';
        }
        if (motionState === 'WALKING') {
          return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13" cy="4" r="2"/><path d="M10 22l2-7 3 2v5"/><path d="M9 12l3-3 4 2 2-2"/><path d="M7 17l3-2"/></svg>';
        }
        if (isPartner) {
          return '<svg width="13" height="13" viewBox="0 0 24 24" fill="#ffffff" stroke="#ffffff" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
        }
        return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';
      }

      function makeMarkerIcon(item, isPartner) {
        var moving = item.motionState && item.motionState !== 'STATIONARY';
        var pulseColor = isPartner ? 'rgba(219, 39, 119, 0.55)' : 'rgba(244, 114, 182, 0.6)';
        var pulseHtml = moving ? '<div class="cc-pulse" style="background:' + pulseColor + '"></div>' : '';
        var html =
          '<div class="cc-pin-wrap">' +
            '<div class="cc-pill ' + (isPartner ? 'cc-pill-partner' : 'cc-pill-self') + '">' +
              escapeHtml(item.label) +
            '</div>' +
            '<div class="cc-dot-holder">' +
              pulseHtml +
              '<div class="cc-dot ' + (isPartner ? 'cc-dot-partner' : 'cc-dot-self') + '">' +
                glyphSvg(item.motionState, isPartner) +
              '</div>' +
            '</div>' +
          '</div>';
        return L.divIcon({
          className: '',
          html: html,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
      }

      window.setCoupleMapLayer = function (mode) {
        if (mode === currentLayer) return;
        if (mode === 'satellite') {
          map.removeLayer(streetLayer);
          satelliteGroup.addTo(map);
          currentLayer = 'satellite';
        } else {
          map.removeLayer(satelliteGroup);
          streetLayer.addTo(map);
          currentLayer = 'street';
        }
      };

      window.zoomCoupleMap = function (delta) {
        if (delta > 0) map.zoomIn();
        else map.zoomOut();
      };

      window.focusCoupleTarget = function (target) {
        if (!lastPayload) return;
        var s = lastPayload.self;
        var p = lastPayload.partner;
        if (target === 'BOTH' && s && p) {
          var bounds = L.latLngBounds([[s.latitude, s.longitude], [p.latitude, p.longitude]]);
          map.flyToBounds(bounds, { padding: [52, 52], maxZoom: 16, duration: 0.65 });
          return;
        }
        if (target === 'PARTNER' && p) {
          map.flyTo([p.latitude, p.longitude], Math.max(map.getZoom(), 15), { duration: 0.6 });
          return;
        }
        if (target === 'SELF' && s) {
          map.flyTo([s.latitude, s.longitude], Math.max(map.getZoom(), 15), { duration: 0.6 });
          return;
        }
        var fallback = p || s;
        if (fallback) {
          map.flyTo([fallback.latitude, fallback.longitude], 15, { duration: 0.6 });
        }
      };

      window.updateCoupleMap = function (payload) {
        if (!payload) return;
        lastPayload = payload;

        if (payload.self) {
          var sLatLng = [payload.self.latitude, payload.self.longitude];
          var sIcon = makeMarkerIcon(payload.self, false);
          if (!selfMarker) {
            selfMarker = L.marker(sLatLng, { icon: sIcon, zIndexOffset: 200 }).addTo(map);
          } else {
            selfMarker.setLatLng(sLatLng);
            selfMarker.setIcon(sIcon);
          }
        } else if (selfMarker) {
          map.removeLayer(selfMarker);
          selfMarker = null;
        }

        if (payload.partner) {
          var pLatLng = [payload.partner.latitude, payload.partner.longitude];
          var pIcon = makeMarkerIcon(payload.partner, true);
          if (!partnerMarker) {
            partnerMarker = L.marker(pLatLng, { icon: pIcon, zIndexOffset: 300 }).addTo(map);
          } else {
            partnerMarker.setLatLng(pLatLng);
            partnerMarker.setIcon(pIcon);
          }
        } else if (partnerMarker) {
          map.removeLayer(partnerMarker);
          partnerMarker = null;
        }

        if (payload.self && payload.partner) {
          var pts = [
            [payload.self.latitude, payload.self.longitude],
            [payload.partner.latitude, payload.partner.longitude]
          ];
          if (!connectLine) {
            connectLine = L.polyline(pts, {
              color: '#db2777',
              weight: 3,
              opacity: 0.8,
              dashArray: '6, 8'
            }).addTo(map);
          } else {
            connectLine.setLatLngs(pts);
          }

          var midLat = (payload.self.latitude + payload.partner.latitude) / 2;
          var midLon = (payload.self.longitude + payload.partner.longitude) / 2;
          if (payload.distanceLabel) {
            var distIcon = L.divIcon({
              className: '',
              html: '<div class="cc-dist-badge">' + escapeHtml(payload.distanceLabel) + '</div>',
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            if (!distanceMarker) {
              distanceMarker = L.marker([midLat, midLon], { icon: distIcon, interactive: false, zIndexOffset: 150 }).addTo(map);
            } else {
              distanceMarker.setLatLng([midLat, midLon]);
              distanceMarker.setIcon(distIcon);
            }
          } else if (distanceMarker) {
            map.removeLayer(distanceMarker);
            distanceMarker = null;
          }
        } else {
          if (connectLine) { map.removeLayer(connectLine); connectLine = null; }
          if (distanceMarker) { map.removeLayer(distanceMarker); distanceMarker = null; }
        }

        geofenceLayer.clearLayers();
        (payload.geofences || []).forEach(function (fence) {
          var circle = L.circle([fence.latitude, fence.longitude], {
            radius: fence.radiusMeters,
            color: '#db2777',
            weight: 2,
            fillColor: '#f472b6',
            fillOpacity: 0.2
          });
          circle.bindTooltip(escapeHtml(fence.label), {
            permanent: true,
            direction: 'center',
            className: 'cc-fence-tooltip'
          });
          circle.addTo(geofenceLayer);
        });

        if (!hasFittedInitial) {
          hasFittedInitial = true;
          if (payload.self && payload.partner) {
            var b = L.latLngBounds([
              [payload.self.latitude, payload.self.longitude],
              [payload.partner.latitude, payload.partner.longitude]
            ]);
            map.fitBounds(b, { padding: [52, 52], maxZoom: 16 });
          } else {
            var target = payload.partner || payload.self;
            if (target) {
              map.setView([target.latitude, target.longitude], 15);
            }
          }
        }
      };

      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage('READY');
      }
    })();
  </script>
</body>
</html>`;
}
