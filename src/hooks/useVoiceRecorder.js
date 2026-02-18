import { useRef, useState, useCallback, useEffect } from 'react';
import {
  useAudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';

export default function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const durationIntervalRef = useRef(null);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY, (status) => {
    // Status listener — fires on recording state changes
  });

  useEffect(() => {
    (async () => {
      const { status } = await getRecordingPermissionsAsync();
      setPermissionGranted(status === 'granted');
    })();
    return () => {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
      }
    };
  }, []);

  const startRecording = useCallback(async () => {
    if (!permissionGranted) {
      const { status } = await requestRecordingPermissionsAsync();
      if (status !== 'granted') {
        console.warn('Microphone permission not granted');
        return null;
      }
      setPermissionGranted(true);
    }

    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await recorder.prepareToRecordAsync();
      recorder.record();

      setIsRecording(true);
      setRecordingDuration(0);

      durationIntervalRef.current = setInterval(() => {
        setRecordingDuration((prev) => prev + 100);
      }, 100);

      return recorder;
    } catch (error) {
      console.error('Failed to start recording:', error);
      return null;
    }
  }, [permissionGranted, recorder]);

  const stopRecording = useCallback(async () => {
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }

    try {
      await recorder.stop();

      await setAudioModeAsync({
        allowsRecording: false,
      });

      const uri = recorder.uri;
      const state = recorder.getStatus();
      setIsRecording(false);

      return {
        uri,
        duration: state.durationMillis ?? recordingDuration,
      };
    } catch (error) {
      console.error('Failed to stop recording:', error);
      setIsRecording(false);
      return null;
    }
  }, [recorder, recordingDuration]);

  const cancelRecording = useCallback(async () => {
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }

    try {
      await recorder.stop();
    } catch (e) {
      // ignore
    }
    setIsRecording(false);
    setRecordingDuration(0);
  }, [recorder]);

  return {
    isRecording,
    recordingDuration,
    permissionGranted,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
