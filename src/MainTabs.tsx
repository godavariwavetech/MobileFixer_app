import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../App';
import { HomeScreen } from './screens/HomeScreen';
import { StockScreen } from './screens/StockScreen';
import { SalesScreen } from './screens/SalesScreen';
import { RepairsScreen } from './screens/RepairsScreen';
import { MoreScreen } from './screens/MoreScreen';
import { colors } from './theme';
import HomeOn from './assets/tab/home-on.svg';
import HomeOff from './assets/tab/home-off.svg';
import StockOn from './assets/tab/stock-on.svg';
import StockOff from './assets/tab/stock-off.svg';
import SalesOn from './assets/tab/sales-on.svg';
import SalesOff from './assets/tab/sales-off.svg';
import RepairsOn from './assets/tab/repairs-on.svg';
import RepairsOff from './assets/tab/repairs-off.svg';
import MoreOn from './assets/tab/more-on.svg';
import MoreOff from './assets/tab/more-off.svg';
import { logout as logoutApi } from './api';

export type Tabs = { Home: undefined; Stock: undefined; Sales: undefined; Repairs: undefined; More: undefined };

const ICONS = {
  Home: [HomeOff, HomeOn],
  Stock: [StockOff, StockOn],
  Sales: [SalesOff, SalesOn],
  Repairs: [RepairsOff, RepairsOn],
  More: [MoreOff, MoreOn],
};

// Figma "Bottom Navigation": 3pt indicator above the active icon, bold blue label.
function TabBar({ state, navigation }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(bottom, 6) }]}>
      {state.routes.map((route, i) => {
        const on = state.index === i;
        const Icon = ICONS[route.name as keyof Tabs][on ? 1 : 0];
        return (
          <Pressable
            key={route.key}
            style={s.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!on && !e.defaultPrevented) navigation.navigate(route.name);
            }}>
            <View style={[s.indicator, on && { backgroundColor: colors.primary }]} />
            <Icon width={24} height={24} />
            <Text style={[s.label, on && s.labelOn]}>{route.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const Tab = createBottomTabNavigator<Tabs>();

export function MainTabs({ navigation }: NativeStackScreenProps<RootStack, 'Main'>) {
  const logout = () => logoutApi().finally(() => navigation.reset({ index: 0, routes: [{ name: 'Login' }] }));
  return (
    <Tab.Navigator backBehavior="history" screenOptions={{ headerShown: false }} tabBar={props => <TabBar {...props} />}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Stock" component={StockScreen} />
      <Tab.Screen name="Sales" component={SalesScreen} />
      <Tab.Screen name="Repairs" component={RepairsScreen} />
      <Tab.Screen name="More">{() => <MoreScreen onLogout={logout} />}</Tab.Screen>
    </Tab.Navigator>
  );
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: '#e5e7eb', paddingHorizontal: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 4 },
  indicator: { width: 24, height: 3, borderRadius: 2 },
  label: { fontSize: 11, fontWeight: '500', color: colors.refMuted },
  labelOn: { fontWeight: '700', color: colors.primary },
});
