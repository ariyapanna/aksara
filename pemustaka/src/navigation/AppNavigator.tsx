import { createNativeStackNavigator } from "@react-navigation/native-stack";
import HomeScreen from "../screens/HomeScreen";
import PengembalianScreen from "../screens/PengembalianScreen";
import PeminjamanScreen from "../screens/PeminjamanScreen";
import PencarianScreen from "../screens/PencarianScreen";

export const RootStack = createNativeStackNavigator({
    screenOptions: {
        headerShown: false
    },

    screens: {
        Home: HomeScreen,
        Peminjaman: PeminjamanScreen,
        Pengembalian: PengembalianScreen,
        Pencarian: PencarianScreen
    }
});

type RootStackType = typeof RootStack;

declare module '@react-navigation/native' {
  interface RootNavigator extends RootStackType {}
}