import Ionicons, {
  IoniconsIconName,
} from '@react-native-vector-icons/ionicons';
import {
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';

import Text from './Text';
import { spacing } from '../theme/spacing';

interface IconButtonProps {
  name: IoniconsIconName;
  size?: number;
  color?: string;
  backgroundColor?: string;
  label?: string;
  labelPosition?: 'left' | 'right';
  disabled?: boolean;
  onPress?: PressableProps['onPress'];
  style?: StyleProp<ViewStyle>;
}

const DEFAULT_BACKGROUND = '#ffffff';

export const IconButton = ({
  name,
  size = 24,
  color = '#000',
  backgroundColor = DEFAULT_BACKGROUND,
  label,
  labelPosition = 'right',
  disabled = false,
  onPress,
  style,
}: IconButtonProps) => {
  const icon = <Ionicons name={name} size={size} color={color} />;

  return (
    <Pressable
      disabled={disabled}
      style={({ pressed }) => [
        label ? styles.buttonWithLabel : styles.button,
        { backgroundColor },
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
        style,
      ]}
      onPress={onPress}
    >
      {label && labelPosition === 'left' && (
        <Text style={{ color }}>{label}</Text>
      )}
      {icon}
      {label && labelPosition === 'right' && (
        <Text style={{ color }}>{label}</Text>
      )}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },

  buttonWithLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 12,
  },

  disabled: {
    opacity: 0.5,
  },

  pressed: {
    opacity: 0.7,
  },
});