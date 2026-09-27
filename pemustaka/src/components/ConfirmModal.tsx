import { Modal, Pressable, StyleSheet, View } from 'react-native';

import Text from './Text';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

type ConfirmModalProps = {
  visible: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
};

export default function ConfirmModal({
  visible,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  onConfirm,
  onCancel,
  children,
}: ConfirmModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text variant="subheading">{title}</Text>

          {description && (
            <Text variant="bodySmall" style={styles.description}>
              {description}
            </Text>
          )}

          {children}

          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [styles.button, styles.cancelButton, pressed && styles.pressed]}
              onPress={onCancel}
            >
              <Text variant="label" style={styles.cancelLabel}>{cancelLabel}</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.button, styles.confirmButton, pressed && styles.pressed]}
              onPress={onConfirm}
            >
              <Text variant="label" style={styles.confirmLabel}>{confirmLabel}</Text>
            </Pressable>
          </View>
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
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: spacing.lg,
    gap: spacing.sm,
  },

  description: {
    color: colors.textSecondary,
  },

  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },

  button: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 12,
  },

  cancelButton: {
    backgroundColor: colors.primaryLight,
  },

  confirmButton: {
    backgroundColor: colors.primary,
  },

  cancelLabel: {
    color: colors.primary,
  },

  confirmLabel: {
    color: colors.surface,
  },

  pressed: {
    opacity: 0.8,
  },
});
