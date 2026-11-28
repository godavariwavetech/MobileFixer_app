import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { getReports, Report, ReportsSummary, SalesPeriod } from '../api';
import { BackHeader, GridItem, IconGrid, SectionHeading, Segment } from '../components/ui';
import { inr } from '../format';
import { colors } from '../theme';
import { PERIODS } from './SalesScreen';
import Package from '../assets/ic/package.svg';
import Cart from '../assets/ic/cart.svg';
import TrendUp from '../assets/ic/trend-up-lg.svg';
import CaretRight from '../assets/ic/caret-right.svg';

function ReportCard({ Icon, title, report, note }: { Icon: typeof Package; title: string; report: Report; note?: string }) {
  const g = report.growthPct;
  return (
    <Pressable style={s.card}>
      <View style={s.iconBox}>
        <Icon width={22} height={22} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.cardTitle}>{title}</Text>
        <Text style={s.cardAmount} numberOfLines={1} adjustsFontSizeToFit>
          {inr(report.amount)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <View style={[s.pill, { backgroundColor: '#f4f7ff' }]}>
          <Text style={s.count}>{report.count} items</Text>
        </View>
        {g === undefined ? (
          <Text style={s.note}>{note}</Text>
        ) : (
          <View style={[s.pill, { backgroundColor: g < 0 ? '#feecea' : '#e7f7ed' }]}>
            <Text style={[s.delta, g < 0 && { color: colors.danger }]}>
              {g < 0 ? '▼' : '▲'} {Math.abs(g)}%
            </Text>
          </View>
        )}
      </View>
      <CaretRight width={16} height={16} />
    </Pressable>
  );
}

export function SalesDetailsScreen({ navigation }: NativeStackScreenProps<RootStack, 'SalesDetails'>) {
  const [period, setPeriod] = useState<SalesPeriod>('today');
  const [data, setData] = useState<ReportsSummary>();

  useEffect(() => {
    let live = true;
    setData(undefined);
    getReports(period).then(d => live && setData(d));
    return () => {
      live = false;
    };
  }, [period]);

  const actions: GridItem[] = [
    { label: 'Buyer', img: require('../assets/mod/customers.png'), onPress: () => navigation.navigate('AddMobile') },
    { label: 'Seller', img: require('../assets/mod/sales.png'), onPress: () => navigation.navigate('SalesDashboard') },
    { label: 'Sales Report', img: require('../assets/mod/sales-report.png'), onPress: () => navigation.navigate('Reports') },
    { label: 'Stock', img: require('../assets/mod/stocks.png'), onPress: () => navigation.navigate('StockSearch') },
    { label: 'Search', img: require('../assets/mod/phone-catalog.png'), onPress: () => navigation.navigate('SellSearch') },
    { label: 'Pending', img: require('../assets/mod/repair-jobs.png'), onPress: () => navigation.navigate('PendingAmount') },
    { label: 'Enquiry', img: require('../assets/mod/enquiries.png'), onPress: () => navigation.navigate('Enquiries') },
    { label: 'Bill Free', img: require('../assets/home/billfree.png'), onPress: () => navigation.navigate('BillDashboard') },
    { label: 'Multi Buy', img: require('../assets/mod/purchase-report.png'), onPress: () => navigation.navigate('BuyMultiple') },
  ];

  return (
    <View style={s.screen}>
      <BackHeader title="Sales Details" onBack={navigation.goBack} onClose={() => navigation.popTo('Main')} />
      <ScrollView contentContainerStyle={s.body}>
        <IconGrid title="QUICK ACTIONS" items={actions} />
        <View style={{ gap: 12 }}>
          <SectionHeading title="REPORTS" action="View all" />
          <Segment items={PERIODS} value={period} onChange={setPeriod} />
          {!data ? (
            <ActivityIndicator style={{ marginTop: 16 }} color={colors.primary} />
          ) : (
            <>
              <ReportCard Icon={Package} title="STOCK REPORT" report={data.stock} note="Total value" />
              <ReportCard Icon={Cart} title="BUY REPORT" report={data.buy} />
              <ReportCard Icon={TrendUp} title="SELL REPORT" report={data.sell} />
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { padding: 16, gap: 24 },
  card: { backgroundColor: colors.white, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 11, fontWeight: '500', letterSpacing: 0.44, color: colors.gray },
  cardAmount: { fontSize: 22, fontWeight: '700', color: colors.refInk },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  count: { fontSize: 12, fontWeight: '500', color: colors.refInk },
  delta: { fontSize: 11, fontWeight: '700', color: '#168c50' },
  note: { fontSize: 11, color: colors.gray },
});
