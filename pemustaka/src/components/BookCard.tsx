import { Image, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';

import Text from './Text';
import { Book } from '../types/book';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

type BookCardProps = {
  book: Book;
};

export default function BookCard({ book }: BookCardProps) {
  return (
    <View style={styles.container}>
      {book.coverUrl ? (
        <Image
          source={{ uri: book.coverUrl }}
          style={styles.cover}
          resizeMode="cover"
        />
      ) : (
        <View style={[styles.cover, styles.coverPlaceholder]}>
          <Ionicons name="book-outline" size={28} color={colors.textSecondary} />
        </View>
      )}

      <View style={styles.info}>
        <Text variant="subheading" numberOfLines={2}>
          {book.title}
        </Text>
        <Text variant="bodySmall" style={styles.author} numberOfLines={1}>
          {book.author}
        </Text>

        <View style={styles.metaGroup}>
          <View style={styles.metaRow}>
            <Text variant="caption" style={styles.metaLabel}>ISBN</Text>
            <Text variant="caption" style={styles.metaValue}>{book.isbn}</Text>
          </View>

          <View style={styles.metaRow}>
            <Text variant="caption" style={styles.metaLabel}>Tag RFID</Text>
            <Text variant="caption" style={styles.metaValue}>{book.rfidTag}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const COVER_WIDTH = 72;
const COVER_HEIGHT = 100;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },

  cover: {
    width: COVER_WIDTH,
    height: COVER_HEIGHT,
    borderRadius: 8,
  },

  coverPlaceholder: {
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  info: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.xs,
  },

  author: {
    color: colors.textSecondary,
  },

  metaGroup: {
    marginTop: spacing.xs,
    gap: 2,
  },

  metaRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },

  metaLabel: {
    color: colors.textSecondary,
    width: 70,
  },

  metaValue: {
    color: colors.text,
    flexShrink: 1,
  },
});
