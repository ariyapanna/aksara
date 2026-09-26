import {
  StyleSheet,
  Text as RNText,
  TextProps as RNTextProps,
} from 'react-native';

import { typography } from '../theme/typography';

type TextVariant = keyof typeof typography;

type AppTextProps = RNTextProps & {
  variant?: TextVariant;
};

export default function Text({
  variant = 'body',
  style,
  ...props
}: AppTextProps) {
  return (
    <RNText
      {...props}
      style={[styles.base, typography[variant], style]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    color: '#1A1A1A',
  },
});