import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Ionicons, { IoniconsIconName } from '@react-native-vector-icons/ionicons';
import { colors } from '../theme/colors';

const SIZE = 220;
const RING_COUNT = 3;
const DURATION = 2400;
const STAGGER = DURATION / RING_COUNT;

type RingProps = {
  delay: number;
  color: string;
};

function Ring({ delay, color }: RingProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, {
            duration: DURATION,
            easing: Easing.out(Easing.ease),
          }),
          withTiming(0, { duration: 0 })
        ),
        -1,
        false
      )
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.3 + progress.value * 0.7 }],
    opacity: (1 - progress.value) * 0.6,
  }));

  return (
    <Animated.View
      style={[styles.ring, animatedStyle, { borderColor: color }]}
    />
  );
}

type RippleProps = {
  size?: number;
  color?: string;
  icon?: IoniconsIconName;
  iconSize?: number;
};

export default function Ripple({
  size = SIZE,
  color = colors.primary,
  icon = 'book',
  iconSize,
}: RippleProps) {
  return (
    <View style={[styles.container, { width: size, height: size }]}>
      {Array.from({ length: RING_COUNT }).map((_, index) => (
        <Ring key={index} delay={index * STAGGER} color={color} />
      ))}
      <View style={[styles.core, { backgroundColor: color, padding: size * 0.05 }]}>
        <Ionicons name={icon} size={iconSize ?? size * 0.14} color={colors.surface} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },

  ring: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    borderRadius: 9999,
    borderWidth: 2,
  },

  core: {
    width: '28%',
    height: '28%',
    borderRadius: 9999,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
