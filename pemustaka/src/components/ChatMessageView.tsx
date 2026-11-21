import { StyleSheet, View } from 'react-native';
import Ionicons from '@react-native-vector-icons/ionicons';

import Text from './Text';
import ChatBookCard from './ChatBookCard';
import { IconButton } from './IconButton';
import { ChatMessage } from '../types/chat';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

type Props = {
  message: ChatMessage;
  // Hanya diberikan untuk pesan error terakhir.
  onRetry?: () => void;
};

export default function ChatMessageView({ message, onRetry }: Props) {
  if (message.role === 'user') {
    return (
      <View style={[styles.row, styles.rowUser]}>
        <View style={[styles.bubble, styles.bubbleUser]}>
          <Text style={styles.userText}>{message.text}</Text>
        </View>
      </View>
    );
  }

  const isError = message.role === 'error';

  return (
    <View style={styles.row}>
      <View style={[styles.avatar, isError && styles.avatarError]}>
        <Ionicons
          name={isError ? 'alert-circle-outline' : 'sparkles'}
          size={20}
          color={isError ? colors.warning : colors.primary}
        />
      </View>

      <View style={styles.assistantColumn}>
        <View style={[styles.bubble, isError ? styles.bubbleError : styles.bubbleAssistant]}>
          <Text>{message.text}</Text>

          {isError && onRetry && (
            <IconButton
              name="refresh"
              size={18}
              label="Coba lagi"
              color={colors.warning}
              backgroundColor={colors.surface}
              onPress={onRetry}
              style={styles.retry}
            />
          )}
        </View>

        {message.role === 'assistant' && message.books.length > 0 && (
          <View style={styles.cards}>
            {message.books.map(book => (
              <ChatBookCard key={book.id} book={book} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },

  rowUser: {
    justifyContent: 'flex-end',
  },

  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarError: {
    backgroundColor: colors.warningLight,
  },

  assistantColumn: {
    flex: 1,
    gap: spacing.sm,
  },

  bubble: {
    maxWidth: '78%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: 16,
  },

  bubbleUser: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },

  userText: {
    color: colors.surface,
  },

  bubbleAssistant: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryLight,
    borderTopLeftRadius: 4,
  },

  bubbleError: {
    alignSelf: 'flex-start',
    backgroundColor: colors.warningLight,
    borderTopLeftRadius: 4,
    gap: spacing.sm,
  },

  retry: {
    alignSelf: 'flex-start',
  },

  cards: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
});
