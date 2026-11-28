import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { getCustomers, ShopCustomer as Person } from '../api';
import { contactName } from '../contacts';
import { fmtDate } from '../format';
import { colors } from '../theme';
import { Sheet } from './ui';
import ListIcon from '../assets/ic/list-blue.svg';
import SearchIcon from '../assets/ic/search-gray.svg';

// Searchable list of the shop's people (server search, 300 ms after typing stops).
// Tap = onPick when given (picker), else call them (Customers screen).
export function CustomerList({ onPick }: { onPick?: (p: Person) => void }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Person[]>();
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      getCustomers(q.trim())
        .then(r => live && (setRows(r), setError('')))
        .catch(e => live && setError(e.message));
    }, q ? 300 : 0);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <View style={{ flex: 1, gap: 12 }}>
      <View style={s.search}>
        <SearchIcon width={19.5} height={24} />
        <TextInput style={s.searchInput} value={q} onChangeText={setQ} placeholder="Search name or mobile number" placeholderTextColor="#9ca3af" />
      </View>
      {!rows && !error ? (
        <ActivityIndicator style={{ marginTop: 24 }} color={colors.primary} />
      ) : (
        <FlatList
          data={rows ?? []}
          keyExtractor={p => p.phone}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={s.empty}>{error || (q ? 'No customer matches.' : 'No customers yet.')}</Text>}
          renderItem={({ item: p }) => (
            <Pressable style={s.row} onPress={() => (onPick ? onPick(p) : Linking.openURL(`tel:${p.phone}`))} accessibilityRole="button">
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.name} numberOfLines={1}>{p.name || 'No name'}</Text>
                <Text style={s.sub}>{`+91 ${p.phone.slice(0, 5)} ${p.phone.slice(5)}`}{p.last ? ` · ${fmtDate(p.last)}` : ''}</Text>
                <Text style={s.kinds} numberOfLines={1}>{p.kinds.join(' · ')}</Text>
              </View>
              {!onPick && <Text style={s.call}>Call</Text>}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

// Icon for a phone Field's `right`: opens the list in a sheet and hands back the chosen person.
// Typed a full number: this shop's customer with it (name + address), else the name saved in the phone's contacts, else null.
export async function knownCustomer(phone: string): Promise<{ name: string; phone: string; address: string } | null> {
  if (!/^\d{10}$/.test(phone)) return null;
  const c = (await getCustomers(phone).catch(() => [])).find(x => x.phone === phone);
  if (c) return c;
  const name = await contactName(phone);
  return name ? { name, phone, address: '' } : null;
}

export function CustomerButton({ onPick }: { onPick: (p: Person) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Pick an existing customer">
        <ListIcon width={20} height={20} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} style={{ height: '80%' }}>
        <Text style={s.title}>Existing customers</Text>
        {open && (
          <CustomerList
            onPick={p => {
              setOpen(false);
              onPick(p);
            }}
          />
        )}
      </Sheet>
    </>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 18, fontWeight: '700', color: colors.refInk, marginBottom: 12 },
  search: { height: 46, borderRadius: 8, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.refInk, padding: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.divider },
  name: { fontSize: 15, fontWeight: '600', color: colors.refInk },
  sub: { fontSize: 13, color: colors.refMuted },
  kinds: { fontSize: 12, color: colors.primary },
  call: { fontSize: 13, fontWeight: '600', color: colors.primary },
  empty: { textAlign: 'center', color: colors.gray, paddingVertical: 24 },
});
