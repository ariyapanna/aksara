import {
  Image,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';

import logoPradita from '../assets/images/logo_universitas.png';

import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

import Text from './Text';
import { IconButton } from './IconButton';

type AppBarProps = {
  title: string;
}

export default function AppBar({
  title
}: AppBarProps) {
  const navigation = useNavigation();

  return (
    <View style={styles.container}>
      <View style={styles.leftSection}>
        <IconButton
          name="arrow-back"
          color={colors.primary}
          backgroundColor={colors.surface}
          onPress={() => navigation.goBack()}
        />

        <Text variant="heading">
          {title}
        </Text>
      </View>

      <View style={styles.rightSection}>
        <View style={styles.brandLogo}>
          <Image
            source={logoPradita}
            style={styles.brandLogoImage}
            resizeMode="contain"
          />
        </View>

        <View style={styles.brandInfo}>
          <Text
            variant="label"
            style={styles.brandTitle}
          >
            Pemustaka
          </Text>

          <Text
            variant="bodySmall"
            style={styles.brandSubtitle}
          >
            Perpustakaan Pradita
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.background,
  },

  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },

  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },

  brandLogo: {
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: 16,
  },

  brandLogoImage: {
    width: 90,
    height: 70,
  },

  brandInfo: {
    gap: spacing.xs,
  },

  brandTitle: {
    color: colors.primary,
  },

  brandSubtitle: {
    color: colors.primary,
  },
});