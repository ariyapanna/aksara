import { createNativeStackNavigator } from "@react-navigation/native-stack";

export const RootStack = createNativeStackNavigator({
    screenOptions: {
        headerShown: false
    },

    screens: {
        
    }
});

type RootStackType = typeof RootStack;

declare module '@react-navigation/native' {
  interface RootNavigator extends RootStackType {}
}