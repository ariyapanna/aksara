import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Camera,
  Code,
  useCameraDevice,
  useCameraPermission,
  useCodeScanner,
} from 'react-native-vision-camera';

import Text from './Text';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

const SIZE = 260;

// Layar di-lock landscape (lihat MainActivity), sementara sensor kamera
// tetap melaporkan orientasi portrait, jadi preview perlu dikoreksi manual.
// Balik ke '90deg' kalau arahnya malah kebalik setelah ini.
const PREVIEW_ROTATION = '-90deg';

// Setelah scan gagal, scanner dipasang ulang sementara QR masih di depan kamera;
// tanpa jeda ini kode yang sama langsung dikirim lagi tanpa henti.
const RESCAN_COOLDOWN_MS = 3000;
let lastScan = { value: '', at: 0 };

type QrScannerProps = {
  active?: boolean;
  onScanned: (value: string) => void;
};

export default function QrScanner({ active = true, onScanned }: QrScannerProps) {
  const { hasPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice('front');
  const hasScannedRef = useRef(false);

  useEffect(() => {
    if (!hasPermission) requestPermission();
  }, [hasPermission, requestPermission]);

  useEffect(() => {
    if (active) hasScannedRef.current = false;
  }, [active]);

  const handleCodeScanned = useCallback(
    (codes: Code[]) => {
      if (hasScannedRef.current) return;
      const value = codes.find(code => code.value)?.value;
      if (value) {
        const now = Date.now();
        if (value === lastScan.value && now - lastScan.at < RESCAN_COOLDOWN_MS) return;

        lastScan = { value, at: now };
        hasScannedRef.current = true;
        onScanned(value);
      }
    },
    [onScanned]
  );

  const codeScanner = useCodeScanner({
    codeTypes: ['qr'],
    onCodeScanned: handleCodeScanned,
  });

  if (!hasPermission) {
    return (
      <View style={styles.placeholder}>
        <Text variant="bodySmall" style={styles.placeholderText}>
          Aplikasi butuh izin kamera untuk memindai QR Code.
        </Text>
      </View>
    );
  }

  if (device == null) {
    return (
      <View style={styles.placeholder}>
        <Text variant="bodySmall" style={styles.placeholderText}>
          Kamera tidak ditemukan pada perangkat ini.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Camera
        style={[StyleSheet.absoluteFill, styles.preview]}
        device={device}
        isActive={active}
        codeScanner={codeScanner}
        androidPreviewViewType="texture-view"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: SIZE,
    height: SIZE,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#000',
  },

  preview: {
    transform: [{ rotate: PREVIEW_ROTATION }],
  },

  placeholder: {
    width: SIZE,
    height: SIZE,
    borderRadius: 24,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },

  placeholderText: {
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
