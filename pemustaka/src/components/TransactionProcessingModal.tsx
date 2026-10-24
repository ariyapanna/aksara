import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';

import Text from './Text';
import { IconButton } from './IconButton';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

export type ProcessingStage = 'capturing' | 'saving';

const STAGE_LABEL: Record<ProcessingStage, string> = {
  capturing: 'Mengambil foto buku...',
  saving: 'Menyimpan transaksi...',
};

type TransactionProcessingModalProps = {
  // null = modal tertutup.
  stage: ProcessingStage | null;
  // Diisi bila transaksi gagal; proses berhenti dan hanya bisa ditutup.
  errorMessage: string | null;
  onClose: () => void;
};

// Foto diambil otomatis oleh kamera Raspberry Pi saat transaksi diproses,
// jadi layar ini hanya menampilkan progres, atau pesan kesalahan bila gagal.
export default function TransactionProcessingModal({
  stage,
  errorMessage,
  onClose,
}: TransactionProcessingModalProps) {
  return (
    <Modal visible={stage !== null} transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {errorMessage ? (
            <>
              <Ionicons name="alert-circle" size={48} color="#D14343" />
              <Text variant="subheading">Terjadi Kesalahan</Text>
              <Text variant="bodySmall" style={styles.errorText}>{errorMessage}</Text>

              <View style={styles.actions}>
                <IconButton
                  name="close"
                  label="Tutup"
                  labelPosition="left"
                  color={colors.surface}
                  backgroundColor={colors.primary}
                  onPress={onClose}
                />
              </View>
            </>
          ) : (
            <>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text variant="subheading">Memproses Transaksi</Text>
              <Text variant="bodySmall" style={styles.description}>
                {stage ? STAGE_LABEL[stage] : ''}
              </Text>
              <Text variant="caption" style={styles.description}>
                Biarkan buku tetap di depan kamera
              </Text>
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
    maxWidth: 380,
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

  errorText: {
    color: '#D14343',
    textAlign: 'center',
  },

  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
