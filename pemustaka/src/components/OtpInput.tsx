import { useRef } from 'react';
import {
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  TextInput,
  TextInputKeyPressEventData,
  View,
} from 'react-native';

import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

type OtpInputProps = {
  length?: number;
  value: string;
  onChange: (value: string) => void;
  hasError?: boolean;
};

export default function OtpInput({ length = 6, value, onChange, hasError }: OtpInputProps) {
  const inputs = useRef<Array<TextInput | null>>([]);
  const digits = Array.from({ length }, (_, index) => value[index] ?? '');

  const handleChangeDigit = (text: string, index: number) => {
    const digit = text.slice(-1).replace(/[^0-9]/g, '');
    const nextDigits = value.padEnd(length, ' ').split('');
    nextDigits[index] = digit || ' ';
    const nextValue = nextDigits.join('').replace(/\s+$/, '');
    onChange(nextValue);

    if (digit && index < length - 1) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (
    event: NativeSyntheticEvent<TextInputKeyPressEventData>,
    index: number
  ) => {
    if (event.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  // Kalau keyboard sempat ditutup manual (back button/tap luar), RN masih
  // menganggap TextInput ini "focused" walau keyboard-nya sudah hilang, jadi
  // tap ulang ke box yang sama tidak memicu focus baru. Paksa blur lalu
  // focus lagi supaya keyboard konsisten muncul di setiap tap.
  const handlePressBox = (index: number) => {
    const input = inputs.current[index];
    if (!input) return;

    if (input.isFocused()) {
      input.blur();
      requestAnimationFrame(() => input.focus());
    } else {
      input.focus();
    }
  };

  return (
    <View style={styles.container}>
      {digits.map((digit, index) => (
        <Pressable key={index} onPress={() => handlePressBox(index)}>
          <TextInput
            ref={ref => {
              inputs.current[index] = ref;
            }}
            value={digit}
            onChangeText={text => handleChangeDigit(text, index)}
            onKeyPress={event => handleKeyPress(event, index)}
            keyboardType="number-pad"
            maxLength={1}
            style={[styles.box, hasError && styles.boxError]}
            pointerEvents="none"
          />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'center',
  },

  box: {
    width: 48,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    textAlign: 'center',
    fontSize: 22,
    color: colors.text,
    backgroundColor: colors.surface,
  },

  boxError: {
    borderColor: '#D14343',
  },
});
