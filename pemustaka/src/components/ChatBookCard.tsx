import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';

import Text from './Text';
import { ChatBook } from '../types/chat';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

export default function ChatBookCard({ book }: { book: ChatBook }) {
  // Sampul bisa gagal dimuat (URL mati / tanpa internet); tampilkan ikon pengganti.
  const [coverFailed, setCoverFailed] = useState(false);

  return (
    <View style={styles.container}>
      {book.coverImageUrl && !coverFailed ? (
        <Image
          source={{ uri: book.coverImageUrl }}
          style={styles.cover}
          resizeMode="cover"
          onError={() => setCoverFailed(true)}
        />
      ) : (
        <View style={[styles.cover, styles.coverPlaceholder]}>
          <Ionicons name="book-outline" size={28} color={colors.textSecondary} />
        </View>
      )}

      <View style={styles.info}>
        <Text variant="label" numberOfLines={2}>
          {book.title}
        </Text>
        <Text variant="bodySmall" style={styles.author} numberOfLines={1}>
          {book.author}
        </Text>

        <View style={[styles.chip, book.available ? styles.chipAvailable : styles.chipBorrowed]}>
          <Ionicons
            name={book.available ? 'checkmark-circle' : 'time-outline'}
            size={14}
            color={book.available ? colors.primary : colors.warning}
          />
          <Text
            variant="caption"
            style={{ color: book.available ? colors.primary : colors.warning }}
          >
            {book.available ? 'Tersedia' : 'Sedang dipinjam'}
          </Text>
        </View>

        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={16} color={colors.textSecondary} />
          <Text variant="caption" style={styles.location} numberOfLines={2}>
            {book.shelfLocation ?? 'Lokasi rak belum tercatat'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 320,
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },

  cover: {
    width: 72,
    height: 104,
    borderRadius: 8,
  },

  coverPlaceholder: {
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  info: {
    flex: 1,
    gap: spacing.xs,
  },

  author: {
    color: colors.textSecondary,
  },

  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 999,
  },

  chipAvailable: {
    backgroundColor: colors.primaryLight,
  },

  chipBorrowed: {
    backgroundColor: colors.warningLight,
  },

  locationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },

  location: {
    flex: 1,
    color: colors.text,
  },
});
