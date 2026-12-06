import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import {
  ExternalLink,
  Footprints,
  Layers,
  Minus,
  Navigation,
  Plus,
} from 'lucide-react-native';
import { Geofence, LocationPoint, MotionState } from '@/domain/entities/models';
import { BLUSH_COLORS } from '@/presentation/theme/colors';
import {
  calculateDistanceMeters,
  classifyMotionState,
  formatDistanceLabel,
} from '@/shared/utils/geo';
import { buildLeafletMapHtml, LeafletMapPayload } from '@/presentation/components/map/leafletHtml';

interface BlushTileMapProps {
  selfLocation?: LocationPoint | null;
  partnerLocation?: LocationPoint | null;
  partnerName?: string | null;
  selfSpeedMps?: number | null;
  partnerSpeedMps?: number | null;
  geofences?: Geofence[];
  height?: number;
}

const INFERRED_MOVEMENT_WINDOW_MS = 180_000;

function BlushTileMapComponent({
  selfLocation,
  partnerLocation,
  partnerName,
  selfSpeedMps,
  partnerSpeedMps,
  geofences = [],
  height = 340,
}: BlushTileMapProps) {
  const webViewRef = useRef<WebView | null>(null);
  const lastPushedJsonRef = useRef<string | null>(null);
  const [webReady, setWebReady] = useState(false);
  const [layerMode, setLayerMode] = useState<'street' | 'satellite'>('street');
  const [focusTarget, setFocusTarget] = useState<'BOTH' | 'PARTNER' | 'SELF'>(
    selfLocation && partnerLocation ? 'BOTH' : partnerLocation ? 'PARTNER' : 'SELF',
  );

  // Infer partner movement when backend omits speedMps
  const prevPartnerRef = useRef<{ lat: number; lon: number; movedAtMs: number } | null>(null);
  const [inferredPartnerMoving, setInferredPartnerMoving] = useState(false);

  useEffect(() => {
    if (!partnerLocation) {
      prevPartnerRef.current = null;
      setInferredPartnerMoving(false);
      return;
    }
    const nowMs = Date.now();
    const prev = prevPartnerRef.current;
    if (!prev) {
      prevPartnerRef.current = {
        lat: partnerLocation.latitude,
        lon: partnerLocation.longitude,
        movedAtMs: 0,
      };
      return;
    }
    const movedMeters = calculateDistanceMeters(
      prev.lat,
      prev.lon,
      partnerLocation.latitude,
      partnerLocation.longitude,
    );
    const nextMovedAt = movedMeters >= 10 ? nowMs : prev.movedAtMs;
    prevPartnerRef.current = {
      lat: partnerLocation.latitude,
      lon: partnerLocation.longitude,
      movedAtMs: nextMovedAt,
    };
    setInferredPartnerMoving(nextMovedAt > 0 && nowMs - nextMovedAt <= INFERRED_MOVEMENT_WINDOW_MS);
  }, [partnerLocation]);

  const effectiveSelfSpeed = selfSpeedMps ?? selfLocation?.speedMps ?? null;
  const selfMotion = useMemo(() => classifyMotionState(effectiveSelfSpeed), [effectiveSelfSpeed]);

  const effectivePartnerSpeed = partnerSpeedMps ?? partnerLocation?.speedMps ?? null;
  const partnerMotion = useMemo(() => {
    const classified = classifyMotionState(effectivePartnerSpeed);
    if (classified.state !== 'STATIONARY') {
      return classified;
    }
    if (inferredPartnerMoving) {
      return { state: 'MOVING' as MotionState, speedKmh: null, label: 'Đang di chuyển' };
    }
    return classified;
  }, [effectivePartnerSpeed, inferredPartnerMoving]);

  const distanceLabel = useMemo(() => {
    if (!selfLocation || !partnerLocation) return null;
    const meters = calculateDistanceMeters(
      selfLocation.latitude,
      selfLocation.longitude,
      partnerLocation.latitude,
      partnerLocation.longitude,
    );
    return formatDistanceLabel(meters);
  }, [selfLocation, partnerLocation]);

  const mapPayload = useMemo<LeafletMapPayload>(
    () => ({
      self: selfLocation
        ? {
            latitude: selfLocation.latitude,
            longitude: selfLocation.longitude,
            label: 'Bạn',
            motionState: selfMotion.state,
          }
        : null,
      partner: partnerLocation
        ? {
            latitude: partnerLocation.latitude,
            longitude: partnerLocation.longitude,
            label: partnerName ?? 'Người yêu',
            motionState: partnerMotion.state,
          }
        : null,
      geofences: geofences.map((f) => ({
        id: f.id,
        label: f.label,
        latitude: f.latitude,
        longitude: f.longitude,
        radiusMeters: f.radiusMeters,
      })),
      distanceLabel,
    }),
    [selfLocation, partnerLocation, partnerName, selfMotion.state, partnerMotion.state, geofences, distanceLabel],
  );

  const htmlSource = useMemo(() => ({ html: buildLeafletMapHtml() }), []);

  const pushPayloadToWebView = useCallback(
    (force = false) => {
      if (!webViewRef.current) return;
      const serialized = JSON.stringify(mapPayload);
      if (!force && serialized === lastPushedJsonRef.current) {
        return;
      }
      lastPushedJsonRef.current = serialized;
      webViewRef.current.injectJavaScript(
        `window.updateCoupleMap && window.updateCoupleMap(${serialized}); true;`,
      );
    },
    [mapPayload],
  );

  useEffect(() => {
    if (webReady) {
      pushPayloadToWebView();
    }
  }, [webReady, pushPayloadToWebView]);

  const handleToggleLayer = () => {
    const next = layerMode === 'street' ? 'satellite' : 'street';
    setLayerMode(next);
    webViewRef.current?.injectJavaScript(
      `window.setCoupleMapLayer && window.setCoupleMapLayer('${next}'); true;`,
    );
  };

  const handleFocus = (target: 'BOTH' | 'PARTNER' | 'SELF') => {
    setFocusTarget(target);
    webViewRef.current?.injectJavaScript(
      `window.focusCoupleTarget && window.focusCoupleTarget('${target}'); true;`,
    );
  };

  const handleZoom = (delta: number) => {
    webViewRef.current?.injectJavaScript(
      `window.zoomCoupleMap && window.zoomCoupleMap(${delta}); true;`,
    );
  };

  const activeCenter =
    focusTarget === 'SELF'
      ? (selfLocation ?? partnerLocation)
      : (partnerLocation ?? selfLocation);

  const activeMotion =
    partnerMotion.state !== 'STATIONARY' ? partnerMotion : selfMotion;

  const openExternalMaps = async () => {
    if (!activeCenter) return;
    const { latitude, longitude } = activeCenter;
    const label = encodeURIComponent(
      focusTarget === 'SELF' ? 'Vị trí của bạn' : (partnerName ?? 'Người yêu'),
    );
    const geoUri = `geo:${latitude},${longitude}?q=${latitude},${longitude}(${label})`;
    const webUrl = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
    try {
      const canOpen = await Linking.canOpenURL(geoUri);
      await Linking.openURL(canOpen ? geoUri : webUrl);
    } catch {
      await Linking.openURL(webUrl);
    }
  };

  if (!activeCenter) {
    return null;
  }

  return (
    <View
      style={{
        height,
        width: '100%',
        overflow: 'hidden',
        backgroundColor: BLUSH_COLORS.primaryTint,
        position: 'relative',
      }}
    >
      <WebView
        ref={webViewRef}
        source={htmlSource}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        scrollEnabled={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        style={{ flex: 1, backgroundColor: BLUSH_COLORS.primaryTint }}
        onLoadEnd={() => {
          lastPushedJsonRef.current = null;
          setWebReady(true);
          pushPayloadToWebView(true);
        }}
        onMessage={(event) => {
          if (event.nativeEvent.data === 'READY') {
            setWebReady(true);
            pushPayloadToWebView();
          }
        }}
      />

      {/* Top-left Live Motion Pill */}
      {activeMotion.label ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: BLUSH_COLORS.primary,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderWidth: 1.5,
            borderColor: '#ffffff',
          }}
        >
          {activeMotion.state === 'WALKING' ? (
            <Footprints size={12} color="#ffffff" />
          ) : (
            <Navigation size={12} color="#ffffff" fill="#ffffff" />
          )}
          <Text style={{ fontSize: 11, fontWeight: '700', color: '#ffffff' }}>
            {activeMotion.label}
          </Text>
        </View>
      ) : null}

      {/* Top-right Layer Toggle & Zoom Controls */}
      <View style={{ position: 'absolute', top: 10, right: 10, alignItems: 'flex-end', gap: 8 }}>
        <Pressable
          accessibilityLabel="Đổi chế độ bản đồ"
          onPress={handleToggleLayer}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: 'rgba(255, 255, 255, 0.95)',
            borderColor: BLUSH_COLORS.borderStrong,
            borderWidth: 1,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 6,
          }}
        >
          <Layers size={13} color={BLUSH_COLORS.primary} />
          <Text style={{ fontSize: 11, fontWeight: '700', color: BLUSH_COLORS.foreground }}>
            {layerMode === 'street' ? 'Vệ tinh' : 'Đường phố'}
          </Text>
        </Pressable>

        <View
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.95)',
            borderRadius: 14,
            borderWidth: 1,
            borderColor: BLUSH_COLORS.borderStrong,
            overflow: 'hidden',
          }}
        >
          <Pressable
            accessibilityLabel="Phóng to bản đồ"
            onPress={() => handleZoom(1)}
            style={{ padding: 8, alignItems: 'center', justifyContent: 'center' }}
          >
            <Plus size={16} color={BLUSH_COLORS.foreground} />
          </Pressable>
          <View style={{ height: 1, backgroundColor: BLUSH_COLORS.border }} />
          <Pressable
            accessibilityLabel="Thu nhỏ bản đồ"
            onPress={() => handleZoom(-1)}
            style={{ padding: 8, alignItems: 'center', justifyContent: 'center' }}
          >
            <Minus size={16} color={BLUSH_COLORS.foreground} />
          </Pressable>
        </View>
      </View>

      {/* Bottom-left Quick Focus Controls */}
      <View style={{ position: 'absolute', bottom: 12, left: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: '68%' }}>
        {selfLocation && partnerLocation ? (
          <Pressable
            onPress={() => handleFocus('BOTH')}
            style={{
              backgroundColor:
                focusTarget === 'BOTH' ? BLUSH_COLORS.hero : 'rgba(255, 255, 255, 0.94)',
              borderColor: BLUSH_COLORS.hero,
              borderWidth: 1,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 5,
            }}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: focusTarget === 'BOTH' ? '#ffffff' : BLUSH_COLORS.hero,
              }}
            >
              Cả hai
            </Text>
          </Pressable>
        ) : null}
        {partnerLocation ? (
          <Pressable
            onPress={() => handleFocus('PARTNER')}
            style={{
              backgroundColor:
                focusTarget === 'PARTNER' ? BLUSH_COLORS.primary : 'rgba(255, 255, 255, 0.94)',
              borderColor: BLUSH_COLORS.primary,
              borderWidth: 1,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 5,
            }}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: focusTarget === 'PARTNER' ? '#ffffff' : BLUSH_COLORS.primary,
              }}
            >
              {partnerName ?? 'Người yêu'}
            </Text>
          </Pressable>
        ) : null}
        {selfLocation ? (
          <Pressable
            onPress={() => handleFocus('SELF')}
            style={{
              backgroundColor:
                focusTarget === 'SELF' ? BLUSH_COLORS.primarySoft : 'rgba(255, 255, 255, 0.94)',
              borderColor: BLUSH_COLORS.primarySoft,
              borderWidth: 1,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 5,
            }}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: '700',
                color: focusTarget === 'SELF' ? '#ffffff' : BLUSH_COLORS.primarySoftText,
              }}
            >
              Bạn
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* Bottom-right Open External Google Maps Button */}
      <Pressable
        onPress={openExternalMaps}
        style={{
          position: 'absolute',
          bottom: 12,
          right: 10,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          backgroundColor: 'rgba(255, 255, 255, 0.95)',
          borderColor: BLUSH_COLORS.borderStrong,
          borderWidth: 1,
          borderRadius: 999,
          paddingHorizontal: 10,
          paddingVertical: 6,
        }}
      >
        <ExternalLink size={12} color={BLUSH_COLORS.primary} />
        <Text style={{ fontSize: 11, fontWeight: '700', color: BLUSH_COLORS.primary }}>
          Mở Maps
        </Text>
      </Pressable>
    </View>
  );
}

export const BlushTileMap = React.memo(BlushTileMapComponent);
