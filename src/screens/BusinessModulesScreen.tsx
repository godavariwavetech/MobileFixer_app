import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { BackHeader, GridItem, IconGrid } from '../components/ui';
import { colors } from '../theme';

// Home "See all": every module as an icon grid. Items without onPress are modules not built yet.
export function BusinessModulesScreen({ navigation }: NativeStackScreenProps<RootStack, 'BusinessModules'>) {
  const business: GridItem[] = [
    { label: 'Sales', img: require('../assets/mod/sales.png'), onPress: () => navigation.navigate('SalesDashboard') },
    { label: 'Phone Catalog', img: require('../assets/mod/phone-catalog.png'), onPress: () => navigation.navigate('Catalog') },
    { label: 'Repair Jobs', img: require('../assets/mod/repair-jobs.png'), onPress: () => navigation.navigate('Repairs') },
    { label: 'Customer Chat', img: require('../assets/mod/customer-chat.png'), onPress: () => navigation.navigate('ChatList') },
    { label: 'Technicians', img: require('../assets/mod/technicians.png'), onPress: () => navigation.navigate('Technicians') },
    { label: 'Recharges', img: require('../assets/mod/recharges.png'), onPress: () => navigation.navigate('RechargeHome') },
    { label: 'RC WALLET', img: require('../assets/mod/rc-wallet.png'), onPress: () => navigation.navigate('MWallet', { wallet: 'rc' }) },
    { label: 'Documents', img: require('../assets/mod/documents.png') },
    { label: 'm BILL', img: require('../assets/home/billfree.png'), onPress: () => navigation.navigate('BillDashboard') },
    { label: 'Insurance', img: require('../assets/home/insurance.png'), onPress: () => navigation.navigate('DcHome') },
    { label: 'Service Enquiries', img: require('../assets/mod/enquiries.png'), onPress: () => navigation.navigate('Enquiries') },
  ];
  const sales: GridItem[] = [
    { label: 'IMEI Check', img: require('../assets/home/recharge.png'), bg: '#ffc2c2', onPress: () => navigation.navigate('ImeiCheck') },
    { label: 'Customers', img: require('../assets/mod/customers.png') },
    { label: 'Stocks', img: require('../assets/mod/stocks.png'), onPress: () => navigation.navigate('StockSearch') },
    { label: 'Sales Report', img: require('../assets/mod/sales-report.png'), onPress: () => navigation.navigate('Reports') },
    { label: 'Purchase Report', img: require('../assets/mod/purchase-report.png'), onPress: () => navigation.navigate('Purchases') },
    { label: 'Products', img: require('../assets/mod/products.png') },
    { label: 'Shop Notes', img: require('../assets/mod/shop-notes.png') },
    { label: 'Settings', img: require('../assets/mod/settings.png') },
  ];

  return (
    <View style={s.screen}>
      <BackHeader title="Mobile Fixer" onBack={navigation.goBack} onClose={() => navigation.popTo('Main')} />
      <ScrollView contentContainerStyle={s.body}>
        <IconGrid title="YOUR BUSINESS" items={business} />
        <IconGrid title="SALES DETAILS" items={sales} />
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 16 },
});
