import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { CustomerList } from '../components/customers';
import { BackHeader } from '../components/ui';
import { colors } from '../theme';

// More -> Customers: everyone the shop repaired for, bought from or sold to. Tap to call.
export function CustomersScreen({ navigation }: NativeStackScreenProps<RootStack, 'Customers'>) {
  return (
    <View style={s.screen}>
      <BackHeader title="Customers" onBack={navigation.goBack} />
      <View style={s.body}>
        <CustomerList />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, padding: 16 },
});
