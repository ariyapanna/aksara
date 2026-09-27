import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';

import Text from './Text';
import Ripple from './Ripple';
import QrScanner from './QrScanner';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

export type IdentityMethod = 'ktm' | 'qr';
export type IdentitySubStep = 'select' | IdentityMethod;

type IdentityScanModalProps = {
  visible: boolean;
  subStep: IdentitySubStep;
  isProcessing: boolean;
  errorMessage: string | null;
  onSelectMethod: (method: IdentityMethod) => void;
  onBackToSelect: () => void;
  onClose: () => void;
  onSimulateKtmScan: () => void;
  onQrScanned: (value: string) => void;
};

export default function IdentityScanModal({
  visible,
  subStep,
  isProcessing,
  errorMessage,
  onSelectMethod,
  onBackToSelect,
  onClose,
  onSimulateKtmScan,
  onQrScanned,
}: IdentityScanModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {subStep === 'select' ? (
            <>
              <Text variant="subheading">Verifikasi Identitas</Text>
              <Text variant="bodySmall" style={styles.description}>
                Pilih metode verifikasi identitas anggota
              </Text>

              <View style={styles.optionRow}>
                <Pressable
                  style={({ pressed }) => [styles.optionCard, pressed && styles.optionCardPressed]}
                  onPress={() => onSelectMethod('ktm')}
                >
                  <Ionicons name="card" size={36} color={colors.primary} />
                  <Text variant="label" style={styles.optionLabel}>Scan KTM</Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [styles.optionCard, pressed && styles.optionCardPressed]}
                  onPress={() => onSelectMethod('qr')}
                >
                  <Ionicons name="qr-code" size={36} color={colors.primary} />
                  <Text variant="label" style={styles.optionLabel}>Scan QR Code</Text>
                </Pressable>
              </View>

              <Pressable onPress={onClose} style={styles.linkButton}>
                <Text variant="label" style={styles.linkText}>Batal</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text variant="subheading">
                {subStep === 'ktm' ? 'Tempelkan KTM Anda' : 'Arahkan QR Code Anda'}
              </Text>
              <Text variant="bodySmall" style={styles.description}>
                {subStep === 'ktm'
                  ? 'Tempelkan KTM pada area pembaca RFID'
                  : 'Arahkan QR Code pada area kamera'}
              </Text>

              <View style={styles.scannerArea}>
                {isProcessing ? (
                  <ActivityIndicator size="large" color={colors.primary} />
                ) : subStep === 'qr' ? (
                  <QrScanner active={visible && subStep === 'qr'} onScanned={onQrScanned} />
                ) : (
                  <Pressable onPress={onSimulateKtmScan}>
                    <Ripple icon="card" />
                  </Pressable>
                )}
              </View>

              {errorMessage && (
                <Text variant="bodySmall" style={styles.errorText}>{errorMessage}</Text>
              )}

              <Pressable onPress={onBackToSelect} style={styles.linkButton}>
                <Text variant="label" style={styles.linkText}>Pilih metode lain</Text>
              </Pressable>
            </>
          )}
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

  optionRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },

  optionCard: {
    width: 140,
    paddingVertical: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    gap: spacing.sm,
  },

  optionCardPressed: {
    backgroundColor: colors.primaryLight,
  },

  optionLabel: {
    color: colors.text,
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
