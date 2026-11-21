import { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';

import AppBar from '../components/AppBar';
import ChatMessageView from '../components/ChatMessageView';
import Text from '../components/Text';
import { IconButton } from '../components/IconButton';
import { useChat } from '../hooks/useChat';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

// Contoh pertanyaan agar pengguna tahu apa yang bisa ditanyakan.
const SUGGESTIONS = [
  'Cari buku tentang pemrograman',
  'Ada buku sejarah Indonesia?',
  'Rekomendasi buku untuk belajar basis data',
];

const MAX_MESSAGE_LENGTH = 500; // sama dengan batas di backend

export default function PencarianScreen() {
  const { messages, isLoading, send, retry, reset } = useChat();
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  // Layar tablet landscape: keyboard virtual memakan sekitar setengah tinggi layar, jadi
  // AppBar disembunyikan selama mengetik agar daftar percakapan dan input masih terlihat.
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));

    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const canSend = draft.trim().length > 0 && !isLoading;

  const submit = () => {
    if (!canSend) return;
    send(draft);
    setDraft('');
    // Tutup keyboard supaya jawaban dan kartu buku langsung terlihat penuh.
    Keyboard.dismiss();
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Edge-to-edge (Android 15+): sistem tidak mengecilkan jendela saat keyboard muncul,
          jadi 'padding' dibutuhkan di Android juga. */}
      <KeyboardAvoidingView style={styles.content} behavior="padding">
        {!keyboardVisible && <AppBar title="Pencarian" />}

        <View style={styles.box}>
          {messages.length > 0 && (
            <View style={styles.toolbar}>
              <IconButton
                name="add"
                size={20}
                label="Percakapan baru"
                color={colors.primary}
                backgroundColor={colors.primaryLight}
                onPress={reset}
              />
            </View>
          )}

          {messages.length === 0 && !isLoading ? (
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.empty}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.emptyIcon}>
                <Ionicons name="search" size={40} color={colors.primary} />
              </View>

              <Text variant="heading">Cari buku dengan bertanya</Text>
              <Text style={styles.emptyHint}>
                Sebutkan judul, penulis, atau topik. Saya akan tunjukkan buku yang cocok beserta
                lokasi rak dan ketersediaannya.
              </Text>

              <View style={styles.suggestions}>
                {SUGGESTIONS.map(text => (
                  <Pressable
                    key={text}
                    style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
                    onPress={() => send(text)}
                  >
                    <Text variant="bodySmall" style={styles.suggestionText}>
                      {text}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          ) : (
            <ScrollView
              ref={scrollRef}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
              keyboardShouldPersistTaps="handled"
            >
              {messages.map((message, index) => (
                <ChatMessageView
                  key={message.id}
                  message={message}
                  onRetry={
                    message.role === 'error' && index === messages.length - 1 ? retry : undefined
                  }
                />
              ))}

              {isLoading && (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color={colors.primary} />
                  <Text variant="bodySmall" style={styles.loadingText}>
                    Sedang mencari di katalog…
                  </Text>
                </View>
              )}
            </ScrollView>
          )}

          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              placeholder="Tanyakan buku, penulis, atau topik…"
              placeholderTextColor={colors.textSecondary}
              maxLength={MAX_MESSAGE_LENGTH}
              returnKeyType="send"
              onSubmitEditing={submit}
            />

            <IconButton
              name="send"
              size={22}
              color={colors.surface}
              backgroundColor={colors.primary}
              disabled={!canSend}
              onPress={submit}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },

  content: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },

  box: {
    flex: 1,
    padding: spacing.lg,
    borderRadius: 24,
    backgroundColor: colors.surface,
    gap: spacing.md,
  },

  toolbar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },

  // Kondisi kosong
  empty: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },

  emptyIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },

  emptyHint: {
    maxWidth: 520,
    textAlign: 'center',
    color: colors.textSecondary,
  },

  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },

  suggestion: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },

  suggestionText: {
    color: colors.primary,
  },

  pressed: {
    opacity: 0.7,
  },

  // Percakapan
  list: {
    flex: 1,
  },

  listContent: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },

  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.xs,
  },

  loadingText: {
    color: colors.textSecondary,
  },

  // Input
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },

  input: {
    ...typography.body,
    flex: 1,
    height: 48,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    backgroundColor: colors.background,
    color: colors.text,
  },
});
