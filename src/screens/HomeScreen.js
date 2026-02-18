import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
  ImageBackground,
  ScrollView,
  Pressable,
  Linking,
} from 'react-native';
import { SafeAreaView, SafeAreaProvider } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAudioPlayer, createAudioPlayer } from 'expo-audio';
import { File as ExpoFile, Paths } from 'expo-file-system';
import VoiceButton from '../components/VoiceButton';
import Toast from '../components/Toast';
import useVoiceRecorder from '../hooks/useVoiceRecorder';
import { sendVoiceChat } from '../services/api';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const BUTTONS = [
  {
    id: 'chat',
    label: 'Chat',
    icon: 'chat-processing-outline',
    color: '#007AFF',
  },
  {
    id: 'search',
    label: 'Search Web',
    icon: 'search-web',
    color: '#34C759',
  },
  {
    id: 'music',
    label: 'Music',
    icon: 'music-note',
    color: '#FF9500',
  },
  {
    id: 'custom',
    label: 'Custom',
    icon: 'star-four-points-outline',
    color: '#AF52DE',
  },
];

export default function HomeScreen({ navigation }) {
  const {
    isRecording,
    recordingDuration,
    startRecording,
    stopRecording,
  } = useVoiceRecorder();

  const [activeButton, setActiveButton] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [toast, setToast] = useState({ visible: false, title: '', message: '', color: '#007AFF', icon: 'check-circle-outline' });
  const playerRef = useRef(null);

  const handleRecordStart = useCallback(
    (buttonId) => {
      setActiveButton(buttonId);
      setLastResult(null);
      setIsProcessing(false);
      startRecording();
    },
    [startRecording]
  );

  /** Play base64 audio response */
  const playResponseAudio = useCallback(async (base64Audio) => {
    try {
      // Stop previous player if any
      if (playerRef.current) {
        try { playerRef.current.remove(); } catch {}
      }

      // Write base64 to a temp file using SDK 54 File API
      const file = new ExpoFile(Paths.cache, 'response_audio.wav');
      file.write(base64Audio, { encoding: 'base64' });

      console.log('[Audio] Wrote response audio to:', file.uri, '— size:', file.size);

      const player = createAudioPlayer({ uri: file.uri });
      playerRef.current = player;
      setIsPlaying(true);

      player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) {
          setIsPlaying(false);
        }
      });

      player.play();
    } catch (err) {
      console.error('[Audio] Playback error:', err);
      setIsPlaying(false);
    }
  }, []);

  const handleRecordStop = useCallback(
    async (buttonId) => {
      const result = await stopRecording();
      setActiveButton(null);

      if (result) {
        const button = BUTTONS.find((b) => b.id === buttonId);
        setIsProcessing(true);

        // Show "sending" toast
        setToast({
          visible: true,
          title: `${button?.label} — Sending…`,
          message: `Duration: ${(result.duration / 1000).toFixed(1)}s  •  Uploading audio…`,
          color: button?.color || '#007AFF',
          icon: 'cloud-upload-outline',
        });

        // POST to /voice-chat (using mode, not model)
        try {
          const response = await sendVoiceChat(result.uri, buttonId);
          setIsProcessing(false);

          // Store the full API response
          setLastResult({
            buttonId,
            buttonLabel: button?.label,
            duration: result.duration,
            mode: response.mode,
            transcribedText: response.transcribed_text,
            responseText: response.response_text,
            hasAudio: !!response.response_audio_base64,
            detectedLanguage: response.detected_language_name,
          });

          // Build success message
          const successMsg = response.transcribed_text
            ? `"${response.transcribed_text.slice(0, 60)}${response.transcribed_text.length > 60 ? '…' : ''}"`
            : 'Voice processed successfully';

          setToast({
            visible: true,
            title: `${button?.label} — Done`,
            message: successMsg,
            color: '#34C759',
            icon: 'check-circle-outline',
          });

          // Auto-play response audio if available
          if (response.response_audio_base64) {
            playResponseAudio(response.response_audio_base64);
          }
        } catch (error) {
          console.error('API error:', error);
          setIsProcessing(false);
          setLastResult(null);
          setToast({
            visible: true,
            title: `${button?.label} — Failed`,
            message: error.message || 'Could not reach server',
            color: '#FF3B30',
            icon: 'alert-circle-outline',
          });
        }
      }
    },
    [stopRecording, playResponseAudio]
  );

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style="light" />

        {/* Toast */}
        <Toast
          visible={toast.visible}
          title={toast.title}
          message={toast.message}
          color={toast.color}
          icon={toast.icon}
          onHide={() => setToast((prev) => ({ ...prev, visible: false }))}
        />

        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={true}
        >

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerTop}>
              <View style={styles.logoRow}>
                <View style={styles.logoDot} />
                <Text style={styles.title}>Pocket AI</Text>
              </View>
              <View style={styles.headerActions}>
                <View style={styles.statusBadge}>
                  <View style={[styles.statusDot, { backgroundColor: isRecording ? '#FF3B30' : isProcessing ? '#FF9500' : '#34C759' }]} />
                  <Text style={styles.statusText}>{isRecording ? 'Listening' : isProcessing ? 'Processing' : 'Ready'}</Text>
                </View>
                <Pressable
                  onPress={() => navigation.navigate('Settings')}
                  style={styles.settingsButton}
                >
                  <MaterialCommunityIcons name="cog-outline" size={20} color="rgba(255,255,255,0.5)" />
                </Pressable>
              </View>
            </View>
            <Text style={styles.subtitle}>
              Your voice-powered assistant
            </Text>
          </View>

          {/* Status Card — always visible */}
            <View style={styles.statusCard}>
              <LinearGradient
                colors={['rgba(255,255,255,0.05)', 'rgba(255,255,255,0.02)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.statusCardInner}
              >
                {isRecording ? (
                  <View style={styles.recordingRow}>
                    <View style={styles.waveContainer}>
                      {[...Array(16)].map((_, i) => (
                        <WaveBar
                          key={i}
                          index={i}
                          color={
                            BUTTONS.find((b) => b.id === activeButton)?.color ||
                            '#007AFF'
                          }
                        />
                      ))}
                    </View>
                    <View style={styles.recordingInfo}>
                      <Text style={styles.recordingLabel}>
                        Listening for{' '}
                        <Text style={{ fontWeight: '700', color: BUTTONS.find((b) => b.id === activeButton)?.color }}>
                          {BUTTONS.find((b) => b.id === activeButton)?.label}
                        </Text>
                      </Text>
                      <Text style={styles.recordingHint}>Release or tap again to send</Text>
                    </View>
                  </View>
                ) : isProcessing ? (
                  <View style={styles.processingRow}>
                    <View style={styles.processingIconCircle}>
                      <MaterialCommunityIcons name="cloud-upload-outline" size={18} color="#FF9500" />
                    </View>
                    <View style={styles.processingInfo}>
                      <Text style={styles.processingTitle}>Processing…</Text>
                      <Text style={styles.processingSubtitle}>Transcribing & generating response</Text>
                    </View>
                  </View>
                ) : lastResult ? (
                  <View style={styles.resultContainer}>
                    <View style={styles.resultRow}>
                      <View style={styles.resultIconCircle}>
                        <MaterialCommunityIcons
                          name={isPlaying ? 'volume-high' : 'check'}
                          size={18}
                          color={isPlaying ? '#007AFF' : '#34C759'}
                        />
                      </View>
                      <View style={styles.resultInfo}>
                        <Text style={styles.resultText}>
                          {lastResult.buttonLabel}{isPlaying ? ' — Playing…' : ' — Done'}
                        </Text>
                        <Text style={styles.resultSubtext}>
                          {lastResult.detectedLanguage} • {(lastResult.duration / 1000).toFixed(1)}s
                        </Text>
                      </View>
                    </View>
                    {lastResult.transcribedText ? (
                      <View style={styles.transcriptBox}>
                        <Text style={styles.transcriptLabel}>You said</Text>
                        <Text style={styles.transcriptText} numberOfLines={2}>
                          "{lastResult.transcribedText}"
                        </Text>
                      </View>
                    ) : null}
                    {lastResult.responseText ? (
                      <View style={styles.responseBox}>
                        <Text style={styles.responseLabel}>Response</Text>
                        <Text style={styles.responseText} numberOfLines={3}>
                          {lastResult.responseText}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.introRow}>
                    <View style={styles.introIconCircle}>
                      <MaterialCommunityIcons name="microphone-outline" size={18} color="#007AFF" />
                    </View>
                    <View style={styles.introInfo}>
                      <Text style={styles.introTitle}>Ready to listen</Text>
                      <Text style={styles.introSubtitle}>Tap a button below to get started</Text>
                    </View>
                  </View>
                )}
              </LinearGradient>
            </View>

          {/* Device Section */}
          <View style={styles.deviceSection}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeader}>Your Device</Text>
              <View style={styles.connectedPill}>
                <View style={styles.connectedDot} />
                <Text style={styles.connectedText}>Connected</Text>
              </View>
            </View>
            <View style={styles.deviceCard}>
              <ImageBackground
                source={require('../../assets/device.png')}
                style={styles.deviceBackground}
                imageStyle={styles.deviceBackgroundImage}
                resizeMode="cover"
              >
                {/* Gradient overlay for readability */}
                <LinearGradient
                  colors={['rgba(7,7,12,0.15)', 'rgba(7,7,12,0.55)', 'rgba(7,7,12,0.85)']}
                  locations={[0, 0.45, 1]}
                  style={styles.deviceGradientOverlay}
                />

                {/* Button Grid */}
                <View style={styles.buttonGrid}>
                  <View style={styles.buttonRow}>
                    {BUTTONS.slice(0, 2).map((btn) => (
                      <VoiceButton
                        key={btn.id}
                        label={btn.label}
                        icon={btn.icon}
                        color={btn.color}
                        isRecording={isRecording && activeButton === btn.id}
                        recordingDuration={
                          activeButton === btn.id ? recordingDuration : 0
                        }
                        onRecordStart={() => handleRecordStart(btn.id)}
                        onRecordStop={() => handleRecordStop(btn.id)}
                      />
                    ))}
                  </View>
                  <View style={styles.buttonRow}>
                    {BUTTONS.slice(2, 4).map((btn) => (
                      <VoiceButton
                        key={btn.id}
                        label={btn.label}
                        icon={btn.icon}
                        color={btn.color}
                        isRecording={isRecording && activeButton === btn.id}
                        recordingDuration={
                          activeButton === btn.id ? recordingDuration : 0
                        }
                        onRecordStart={() => handleRecordStart(btn.id)}
                        onRecordStop={() => handleRecordStop(btn.id)}
                      />
                    ))}
                  </View>
                </View>
              </ImageBackground>
            </View>
          </View>

          {/* Hint */}
          <View style={styles.hintSection}>
            <MaterialCommunityIcons name="gesture-tap-hold" size={16} color="rgba(255,255,255,0.25)" />
            <Text style={styles.hintText}>Tap or hold to speak</Text>
          </View>

          {/* CTA — Order Device */}
          <Pressable
            onPress={() => Linking.openURL('https://raqmen.tech/order')}
            style={({ pressed }) => [styles.ctaButton, pressed && styles.ctaPressed]}
          >
            <View style={styles.ctaInner}>
              <LinearGradient
                colors={['rgba(0,122,255,0.12)', 'rgba(0,122,255,0.04)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.ctaIconWrap}>
                <MaterialCommunityIcons name="cube-send" size={17} color="#007AFF" />
              </View>
              <View style={styles.ctaContent}>
                <Text style={styles.ctaTitle}>Order Your Device</Text>
                <Text style={styles.ctaSubtitle}>raqmen.tech</Text>
              </View>
              <View style={styles.ctaArrow}>
                <MaterialCommunityIcons name="arrow-right" size={16} color="rgba(255,255,255,0.35)" />
              </View>
            </View>
          </Pressable>

        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

// ─── Animated wave bar ────────────────────────────────────────────────────────
function WaveBar({ index, color }) {
  const scaleY = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const delay = index * 40;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(scaleY, {
          toValue: 0.4 + Math.random() * 0.6,
          duration: 250 + Math.random() * 250,
          delay: delay,
          useNativeDriver: true,
        }),
        Animated.timing(scaleY, {
          toValue: 0.15 + Math.random() * 0.25,
          duration: 250 + Math.random() * 250,
          useNativeDriver: true,
        }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [scaleY, index]);

  return (
    <Animated.View
      style={{
        width: 3,
        height: 36,
        borderRadius: 1.5,
        backgroundColor: color,
        opacity: 0.4 + (index % 4) * 0.15,
        transform: [{ scaleY }],
      }}
    />
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0A0A0F',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 32,
  },

  // ── Header ──
  header: {
    paddingTop: 12,
    paddingBottom: 24,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  logoDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#007AFF',
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingsButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.30)',
    fontWeight: '400',
  },

  // ── Status Card (recording/result) ──
  statusCard: {
    marginBottom: 20,
  },
  statusCardInner: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  recordingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  waveContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    gap: 2.5,
  },
  recordingInfo: {
    flex: 1,
    gap: 3,
  },
  recordingLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: '500',
  },
  recordingHint: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.25)',
    fontWeight: '500',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  resultContainer: {
    gap: 12,
  },
  resultIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(52,199,89,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultInfo: {
    flex: 1,
    gap: 2,
  },
  resultText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  resultSubtext: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.35)',
  },
  transcriptBox: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 4,
  },
  transcriptLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.30)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  transcriptText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.70)',
    fontStyle: 'italic',
    lineHeight: 18,
  },
  responseBox: {
    backgroundColor: 'rgba(0,122,255,0.06)',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(0,122,255,0.3)',
    gap: 4,
  },
  responseLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(0,122,255,0.6)',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  responseText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.80)',
    lineHeight: 18,
  },

  // ── Processing state ──
  processingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  processingIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,149,0,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  processingInfo: {
    flex: 1,
    gap: 2,
  },
  processingTitle: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  processingSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.35)',
  },

  // ── Intro (idle state) ──
  introRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  introIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,122,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  introInfo: {
    flex: 1,
    gap: 2,
  },
  introTitle: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  introSubtitle: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.35)',
  },

  // ── Device section ──
  deviceSection: {
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sectionHeader: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  connectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(52,199,89,0.10)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  connectedDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#34C759',
  },
  connectedText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#34C759',
    letterSpacing: 0.2,
  },
  deviceCard: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  deviceBackground: {
    width: '100%',
    justifyContent: 'flex-end',
  },
  deviceBackgroundImage: {
    borderRadius: 23,
  },
  deviceGradientOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 23,
  },

  // ── Button grid ──
  buttonGrid: {
    paddingTop: 60,
    paddingBottom: 24,
    paddingHorizontal: 8,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    marginBottom: 10,
  },

  // ── Hint ──
  hintSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 8,
    paddingBottom: 4,
  },
  hintText: {
    color: 'rgba(255,255,255,0.20)',
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.4,
  },

  // ── CTA ──
  ctaButton: {
    marginTop: 20,
    marginBottom: 8,
  },
  ctaPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.985 }],
  },
  ctaInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,122,255,0.18)',
    overflow: 'hidden',
  },
  ctaIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(0,122,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaContent: {
    flex: 1,
    marginLeft: 12,
  },
  ctaTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: 0.1,
  },
  ctaSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.30)',
    marginTop: 1,
    letterSpacing: 0.2,
  },
  ctaArrow: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
