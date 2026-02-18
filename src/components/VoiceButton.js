import React, { useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Pressable,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

const HOLD_THRESHOLD = 200;

export default function VoiceButton({
  label,
  icon,
  color,
  isRecording,
  onRecordStart,
  onRecordStop,
  recordingDuration,
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const holdTimerRef = useRef(null);
  const isHoldingRef = useRef(false);
  const pulseLoopRef = useRef(null);
  const pressTimeRef = useRef(0);

  const startPulse = useCallback(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoopRef.current = pulse;
    pulse.start();
  }, [pulseAnim]);

  const stopPulse = useCallback(() => {
    if (pulseLoopRef.current) {
      pulseLoopRef.current.stop();
      pulseLoopRef.current = null;
    }
    pulseAnim.setValue(0);
  }, [pulseAnim]);

  const handlePressIn = useCallback(() => {
    pressTimeRef.current = Date.now();

    Animated.spring(scaleAnim, {
      toValue: 0.93,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();

    // If already recording (tap-toggled on), don't start hold timer
    if (isRecording) return;

    holdTimerRef.current = setTimeout(() => {
      isHoldingRef.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      startPulse();
      onRecordStart();
    }, HOLD_THRESHOLD);
  }, [scaleAnim, onRecordStart, startPulse, isRecording]);

  const handlePressOut = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 8,
    }).start();

    const pressDuration = Date.now() - pressTimeRef.current;

    if (isHoldingRef.current) {
      // Was holding — stop recording on release
      isHoldingRef.current = false;
      stopPulse();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onRecordStop();
    } else if (pressDuration < HOLD_THRESHOLD) {
      // Short tap
      if (isRecording) {
        // Already recording via tap — stop it
        stopPulse();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onRecordStop();
      } else {
        // Start recording via tap
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        startPulse();
        onRecordStart();
      }
    }
  }, [scaleAnim, onRecordStop, onRecordStart, stopPulse, startPulse, isRecording]);

  const formatDuration = (ms) => {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const pulseOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <View style={styles.wrapper}>
      {/* Soft glow behind card when recording */}
      {isRecording && (
        <Animated.View
          style={[
            styles.glowRing,
            {
              borderColor: color,
              opacity: pulseOpacity,
            },
          ]}
        />
      )}

      <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut}>
        <Animated.View style={[styles.cardOuter, { transform: [{ scale: scaleAnim }] }]}>
          <LinearGradient
            colors={
              isRecording
                ? ['rgba(12,12,18,0.92)', 'rgba(8,8,14,0.88)']
                : ['rgba(14,14,20,0.88)', 'rgba(10,10,16,0.82)']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.card,
              {
                borderColor: isRecording ? color + '80' : 'rgba(255,255,255,0.12)',
              },
            ]}
          >
            {/* Colored top accent */}
            {isRecording && (
              <View style={[styles.topAccent, { backgroundColor: color }]} />
            )}

            {/* Icon */}
            <View
              style={[
                styles.iconCircle,
                {
                  backgroundColor: isRecording ? color + '25' : color + '15',
                  borderColor: isRecording ? color + '40' : 'transparent',
                  borderWidth: isRecording ? 1 : 0,
                },
              ]}
            >
              <MaterialCommunityIcons
                name={icon}
                size={20}
                color={isRecording ? '#FFFFFF' : color}
              />
            </View>

            {/* Label or duration */}
            {isRecording ? (
              <View style={styles.durationRow}>
                <View style={[styles.recordingDot, { backgroundColor: '#FF3B30' }]} />
                <Text style={[styles.durationText, { color: '#FFFFFF' }]}>
                  {formatDuration(recordingDuration)}
                </Text>
              </View>
            ) : (
              <Text style={styles.label}>{label}</Text>
            )}
          </LinearGradient>
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 120,
    height: 110,
  },
  glowRing: {
    position: 'absolute',
    width: 100,
    height: 90,
    borderRadius: 24,
    borderWidth: 1.5,
  },
  cardOuter: {
    borderRadius: 22,
    overflow: 'hidden',
  },
  card: {
    width: 96,
    height: 88,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
  },
  topAccent: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.75)',
    letterSpacing: 0.1,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  recordingDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  durationText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
