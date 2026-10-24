import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';

import Text from './Text';
import QrScanner from './QrScanner';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

type IdentityScanModalProps = {
  visible: boolean;
  isProcessing: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onQrScanned: (value: string) => void;
};

export default function IdentityScanModal({
  visible,
  isProcessing,
  errorMessage,
  onClose,
  onQrScanned,
}: IdentityScanModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text variant="subheading">Scan QR Code</Text>
          <Text variant="bodySmall" style={styles.description}>
            Arahkan QR Code mahasiswa pada area kamera
          </Text>

          <View style={styles.scannerArea}>
            {isProcessing ? (
              <ActivityIndicator size="large" color={colors.primary} />
            ) : (
              <QrScanner active={visible} onScanned={onQrScanned} />
            )}
          </View>

          {errorMessage && (
            <Text variant="bodySmall" style={styles.errorText}>{errorMessage}</Text>
          )}

          <Pressable onPress={onClose} style={styles.linkButton}>
            <Text variant="label" style={styles.linkText}>Batal</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },

  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center',
  },

  description: {
    color: colors.textSecondary,
    textAlign: 'center',
  },

  scannerArea: {
    marginVertical: spacing.sm,
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
  },

  errorText: {
    color: '#D14343',
    textAlign: 'center',
  },

  linkButton: {
    marginTop: spacing.xs,
  },

  linkText: {
    color: colors.primary,
    textDecorationLine: 'underline',
  },
});
