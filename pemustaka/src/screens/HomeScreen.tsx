import {
  Image,
  ImageSourcePropType,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import logoPradita from '../assets/images/logo_universitas.png';
import bookCopy from '../assets/icons/book-copy.png';
import bookOpenCheck from '../assets/icons/book-open-check.png';
import bookSearch from '../assets/icons/book-search.png';

import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

import Text from '../components/Text';
import { useNavigation } from '@react-navigation/native';

function ServiceCard({
  title,
  subtitle,
  icon,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: ImageSourcePropType;
  onPress: () => void;
}) {
  return (
    <Pressable 
      style={({ pressed }) => [
        styles.serviceCard,
        pressed && styles.serviceCardPressed
      ]}
      onPress={onPress}
    >
      <View style={styles.serviceVisual}>
        <View style={styles.iconContainer}>
          <Image
            source={icon}
            style={styles.icon}
            resizeMode="contain"
          />
        </View>

        <View style={styles.visualCircleLarge} />
        <View style={styles.visualCircleSmall} />
      </View>

      <View style={styles.serviceContent}>
        <Text variant="label">
          {title}
        </Text>

        <Text variant="caption">
          {subtitle}
        </Text>
      </View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const navigation = useNavigation();

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>

        {/* Banner */}
        <View style={styles.banner}>
          <View style={styles.bannerContent}>
            <View style={styles.brandLogo}>
              <Image
                source={logoPradita}
                style={styles.brandLogoImage}
                resizeMode="contain"
              />
            </View>

            <View>
              <Text
                variant="heading"
                style={styles.bannerTitle}
              >
                Aksara Pemustaka
              </Text>

              <Text
                variant="body"
                style={styles.bannerSubtitle}
              >
                Layanan Perpustakaan Pradita
              </Text>
            </View>
          </View>

          <View style={styles.bannerCircleLarge} />
          <View style={styles.bannerCircleMedium} />
        </View>

        {/* Services */}
        <View style={styles.servicesSection}>
          <View style={styles.servicesHeader}>
            <View style={styles.headerContent}>
              <Text
                variant="label"
                style={styles.sectionLabel}
              >
                LAYANAN UTAMA
              </Text>

              <Text variant="subheading">
                Apa yang ingin kamu lakukan?
              </Text>
            </View>

            <Text style={styles.sectionDescription}>
              Pilih salah satu layanan untuk memulai.
            </Text>
          </View>

          <View style={styles.servicesGrid}>
            <ServiceCard
              title="Peminjaman"
              subtitle="Pinjam koleksi perpustakaan dengan proses yang cepat dan mudah."
              icon={bookCopy}
              onPress={() => navigation.navigate('Peminjaman')}
            />

            <ServiceCard
              title="Pengembalian"
              subtitle="Kembalikan buku dan pantau status pengembalian koleksimu."
              icon={bookOpenCheck}
              onPress={() => navigation.navigate('Pengembalian')}
            />

            <ServiceCard
              title="Pencarian"
              subtitle="Temukan judul, penulis, atau topik dari katalog perpustakaan."
              icon={bookSearch}
              onPress={() => navigation.navigate('Pencarian')}
            />
          </View>
        </View>

      </View>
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

  // Banner
  banner: {
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.primary,
    borderRadius: 16,
    overflow: 'hidden',
  },

  bannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },

  brandLogo: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingHorizontal: spacing.sm,
  },

  brandLogoImage: {
    width: 90,
    height: 90,
  },

  bannerTitle: {
    color: colors.surface,
  },

  bannerSubtitle: {
    color: colors.surface,
  },

  bannerCircleLarge: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    right: -50,
    top: -50,

    borderWidth: 16,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },

  bannerCircleMedium: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    right: 110,
    bottom: -60,
    backgroundColor: 'rgba(255, 255, 255, 0.0314)',
  }, 

  servicesSection: {
    flex: 1,
  },

  servicesHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },

  headerContent: {
    flex: 1,
  },

  sectionLabel: {
    color: colors.primary,
  },

  sectionDescription: {
    maxWidth: 300,
    color: colors.textSecondary,
    textAlign: 'right',
  },

  servicesGrid: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.lg,
  },

  serviceCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: spacing.md,
    overflow: 'hidden',
    gap: spacing.sm,
  },

  serviceCardPressed: { 
    opacity: 0.8, 
    transform: [{ scale: 0.98 }], 
  },

  serviceVisual: {
    height: 160,
    borderRadius: 16,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',

    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 1,
  },

  icon: {
    width: 48,
    height: 48,
  },

  serviceContent: {
    gap: spacing.xs,
  },

  visualCircleLarge: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    right: -60,
    top: -50,
    backgroundColor: 'rgba(14, 99, 51, 0.08)',
  },

  visualCircleSmall: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    left: -30,
    bottom: -30,
    backgroundColor: 'rgba(14, 99, 51, 0.06)',
  },
});