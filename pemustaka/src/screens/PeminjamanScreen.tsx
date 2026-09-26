import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme/colors";
import Text from "../components/Text";

export default function PeminjamanScreen() {
    return (
        <SafeAreaView style={styles.safeArea}>
            <Text>Halaman Pencarian</Text>
        </SafeAreaView>
    )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
});