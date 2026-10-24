import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';

import Text from './Text';
import BookCard from './BookCard';
import { LoanedBook } from '../types/loan';
import { formatDate } from '../utils/format';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

type ReturnBookItemProps = {
  loan: LoanedBook;
  // 'select': dicentang untuk dikembalikan. 'scan': menunggu terbaca RFID.
  mode: 'select' | 'scan';
  selected?: boolean;
  detected?: boolean;
  onPress?: () => void;
};

export default function ReturnBookItem({
  loan,
  mode,
  selected = false,
  detected = false,
  onPress,
}: ReturnBookItemProps) {
  const highlighted = mode === 'select' ? selected : detected;

  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      style={[styles.container, highlighted && styles.highlighted]}
    >
      <View style={styles.card}>
        <BookCard
          book={{
            rfidTag: loan.uid,
            isbn: loan.isbn,
            title: loan.title,
            author: loan.author,
            coverUrl: loan.coverUrl,
          }}
        />

        <Text
          variant="caption"
          style={[styles.due, loan.overdue && styles.overdue]}
        >
          {loan.overdue ? 'Terlambat — jatuh tempo ' : 'Jatuh tempo '}
          {formatDate(loan.dueAt)}
        </Text>
      </View>

      <View style={styles.indicator}>
        {mode === 'select' ? (
          <Ionicons
            name={selected ? 'checkbox' : 'square-outline'}
            size={28}
            color={selected ? colors.primary : colors.textSecondary}
          />
        ) : (
          <>
            <Ionicons
              name={detected ? 'checkmark-circle' : 'time-outline'}
              size={28}
              color={detected ? colors.primary : colors.textSecondary}
            />
            <Text variant="caption" style={detected ? styles.detected : styles.waiting}>
              {detected ? 'Terbaca' : 'Menunggu'}
            </Text>
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xs,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'transparent',
  },

  highlighted: {
    borderColor: colors.primary,
  },

  card: {
    flex: 1,
    gap: spacing.xs,
  },

  due: {
    color: colors.textSecondary,
    paddingLeft: spacing.xs,
  },

  overdue: {
    color: '#D14343',
  },

  indicator: {
    width: 64,
    alignItems: 'center',
    gap: 2,
  },

  detected: {
    color: colors.primary,
  },

  waiting: {
    color: colors.textSecondary,
  },
});
