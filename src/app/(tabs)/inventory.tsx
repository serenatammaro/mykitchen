import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';

import { LOCATION_ICON } from '@/domain/categories';
import { byExpiry } from '@/domain/expiry';
import { normaliseText } from '@/domain/ingredients';
import { useApp, useData } from '@/state/AppContext';
import { Body, Button, Chip, ChipRow, Field, ItemRow, Row } from '@/ui/components';
import { useTheme } from '@/ui/theme';

type Sort = 'expiry' | 'name' | 'category' | 'added';
const SORTS: Sort[] = ['expiry', 'name', 'category', 'added'];

export default function Inventory() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ location?: string }>();
  const { repos, session, t, locations, locationName, bump } = useApp();
  const [location, setLocation] = useState<string | 'all'>(params.location ?? 'all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('expiry');

  // Follow a new location passed from the Home cards (React's "adjust state on prop change").
  const [prevParam, setPrevParam] = useState(params.location);
  if (params.location !== prevParam) {
    setPrevParam(params.location);
    if (params.location) setLocation(params.location);
  }

  const { data } = useData(async () => {
    const [items, newIds] = await Promise.all([
      repos.inventory.listActive(session.householdId),
      repos.inventory.newItemIds(session.userId, session.householdId),
    ]);
    return { items, newIds };
  });

  // Viewing a location clears *this user's* "new" indicator for it (after a short delay, so the
  // "New" labels are visible first).
  useFocusEffect(
    useCallback(() => {
      const targets = location === 'all' ? locations.map((l) => l.id) : [location];
      const timer = setTimeout(async () => {
        for (const id of targets) await repos.inventory.markSeen(session.userId, session.householdId, id);
        bump();
      }, 4000);
      return () => clearTimeout(timer);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location, locations]),
  );

  const list = useMemo(() => {
    const q = normaliseText(query);
    const filtered = (data?.items ?? []).filter(
      (i) => (location === 'all' || i.locationId === location) && (!q || normaliseText(`${i.name} ${i.brand ?? ''}`).includes(q)),
    );
    const cmp: Record<Sort, (a: (typeof filtered)[number], b: (typeof filtered)[number]) => number> = {
      expiry: byExpiry,
      name: (a, b) => a.name.localeCompare(b.name),
      category: (a, b) => t.categories[a.category].localeCompare(t.categories[b.category]) || byExpiry(a, b),
      added: (a, b) => b.addedAt.localeCompare(a.addedAt),
    };
    return filtered.sort(cmp[sort]);
  }, [data, location, query, sort, t]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ padding: 16, gap: 10 }}>
        <Row style={{ gap: 8, flexWrap: 'wrap' }}>
          <Chip label={t.locations.all} active={location === 'all'} onPress={() => setLocation('all')} />
          {locations.map((l) => (
            <Chip key={l.id} icon={LOCATION_ICON[l.kind]} label={locationName(l.id)} active={location === l.id} onPress={() => setLocation(l.id)} />
          ))}
        </Row>
        <Field label={t.common.search} placeholder={t.inventory.searchPlaceholder} value={query} onChangeText={setQuery} returnKeyType="search" />
        <ChipRow scroll options={SORTS} value={sort} onChange={setSort} labels={(s) => t.inventory.sort[s]} icons={() => 'sort'} />
      </View>
      <FlatList
        data={list}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100, gap: 8 }}
        renderItem={({ item }) => <ItemRow item={item} isNew={data?.newIds.has(item.id)} onPress={() => router.push(`/item/${item.id}`)} />}
        ListEmptyComponent={data ? <Body muted>{t.inventory.empty}</Body> : undefined}
      />
      <View style={{ position: 'absolute', right: 16, bottom: 16, left: 16, flexDirection: 'row', gap: 10 }}>
        <Button style={{ flex: 1 }} icon="plus" title={t.inventory.addButton} onPress={() => router.push({ pathname: '/item/new', params: location !== 'all' ? { locationId: location } : {} })} />
        <Button variant="secondary" icon="text-box-plus-outline" title={t.scan.typeManually} onPress={() => router.push('/item/quick')} />
      </View>
    </View>
  );
}
