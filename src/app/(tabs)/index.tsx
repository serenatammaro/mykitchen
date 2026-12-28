import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BRAND } from '@/config/branding';
import { LOCATION_ICON } from '@/domain/categories';
import { byExpiry, expiryGroup, type ExpiryGroup } from '@/domain/expiry';
import { recommend } from '@/domain/recommend';
import { fmt } from '@/i18n';
import { useApp, useData } from '@/state/AppContext';
import { Badge, Body, Button, Card, H1, H2, Icon, ItemRow, Notice, Row, Screen } from '@/ui/components';
import { useTheme } from '@/ui/theme';

const SOON: ExpiryGroup[] = ['expired', 'today', 'tomorrow', 'within3', 'within7'];

export default function Home() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { repos, session, t, today, locations, locationName, allergies } = useApp();

  const { data } = useData(async () => {
    const [items, recent, newCounts, newIds, recipes, favourites, staples] = await Promise.all([
      repos.inventory.listActive(session.householdId),
      repos.inventory.recentlyAdded(session.householdId, 5),
      repos.inventory.newCounts(session.userId, session.householdId),
      repos.inventory.newItemIds(session.userId, session.householdId),
      repos.recipes.list(session.householdId, session.userId),
      repos.recipes.favourites(session.userId),
      repos.household.listStaples(session.householdId),
    ]);
    const rec = recommend({ recipes, inventory: items, staples: staples.map((s) => s.name), favourites, today, excludeAllergens: allergies });
    const top = [...rec.useSoon, ...rec.haveEverything, ...rec.missingFew]
      .filter((s, i, arr) => arr.findIndex((x) => x.recipe.id === s.recipe.id) === i)
      // Only suggest recipes that actually use something from the inventory (not just staples).
      .filter((s) => s.matches.some((m) => m.uses.length > 0))
      .slice(0, 3);
    return { items, recent, newCounts, newIds, top };
  }, [today, allergies]);

  const items = data?.items ?? [];
  const grouped = SOON.map((g) => ({ g, list: items.filter((i) => expiryGroup(i, today) === g).sort(byExpiry) })).filter((x) => x.list.length);
  const unknown = items.filter((i) => expiryGroup(i, today) === 'unknown').length;

  return (
    <Screen style={{ paddingTop: insets.top + 12 }}>
      <View style={{ gap: 2 }}>
        <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 14 }}>{BRAND.appName}</Text>
        <H1>{t.home.greeting}</H1>
      </View>

      <Button big icon="barcode-scan" title={t.home.scanCta} onPress={() => router.push('/scan')} />
      <Button big variant="secondary" icon="chef-hat" title={t.home.cookCta} onPress={() => router.push('/cook')} />

      <Row style={{ alignItems: 'stretch' }}>
        {locations.filter((l) => l.kind !== 'custom').map((l) => {
          const count = items.filter((i) => i.locationId === l.id).length;
          const fresh = data?.newCounts[l.id] ?? 0;
          return (
            <Card key={l.id} style={{ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 16 }} onPress={() => router.push({ pathname: '/inventory', params: { location: l.id } })} accessibilityLabel={`${locationName(l.id)} ${count}${fresh ? `, ${fmt(t.home.newBadge, { n: fresh })}` : ''}`}>
              <View>
                <Icon name={LOCATION_ICON[l.kind]} size={30} color={theme.primary} />
                {fresh > 0 && (
                  <View style={{ position: 'absolute', top: -6, right: -14 }}>
                    <Badge count={fresh} />
                  </View>
                )}
              </View>
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 22 }}>{count}</Text>
              <Text style={{ color: theme.muted, fontSize: 13 }}>{locationName(l.id)}</Text>
              {fresh > 0 && <Text style={{ color: theme.badge, fontSize: 11, fontWeight: '700' }}>{fmt(t.home.newBadge, { n: fresh })}</Text>}
            </Card>
          );
        })}
      </Row>

      {data && items.length === 0 ? (
        <Card style={{ gap: 6 }}>
          <H2>{t.home.emptyTitle}</H2>
          <Body muted>{t.home.emptyBody}</Body>
          <Button variant="ghost" icon="text-box-plus-outline" title={t.scan.noBarcode} onPress={() => router.push('/item/quick')} />
        </Card>
      ) : (
        <>
          <H2 right={<Button variant="ghost" title={t.common.seeAll} onPress={() => router.push('/inventory')} />}>{t.home.expiringTitle}</H2>
          {grouped.length === 0 && <Body muted>{t.home.nothingExpiring}</Body>}
          {grouped.map(({ g, list }) => (
            <View key={g} style={{ gap: 8 }}>
              <Text style={{ color: theme.muted, fontWeight: '700', fontSize: 13, textTransform: 'uppercase' }}>
                {t.expiry[g]} · {list.length}
              </Text>
              {list.slice(0, 4).map((i) => (
                <ItemRow key={i.id} item={i} isNew={data?.newIds.has(i.id)} onPress={() => router.push(`/item/${i.id}`)} />
              ))}
            </View>
          ))}

          {!!data?.top.length && (
            <>
              <H2>{t.home.recipesTitle}</H2>
              {data.top.map((s) => (
                <Card key={s.recipe.id} onPress={() => router.push(`/recipe/${s.recipe.id}`)} style={{ gap: 4 }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{s.recipe.title}</Text>
                  <Body muted>
                    {fmt(t.cook.available, { p: s.percent })}
                    {s.expiringUsed.length ? ` · ${t.recipes.usesExpiring}` : ''}
                  </Body>
                </Card>
              ))}
            </>
          )}

          <H2>{t.home.recentTitle}</H2>
          {data?.recent.map((i) => (
            <ItemRow key={i.id} item={i} isNew={data?.newIds.has(i.id)} onPress={() => router.push(`/item/${i.id}`)} />
          ))}

          <Card>
            <Text style={{ color: theme.text, fontWeight: '700' }}>{t.home.summaryTitle}</Text>
            <Body muted>{fmt(t.home.summary, { n: items.length, unknown })}</Body>
          </Card>
        </>
      )}

      <Notice text={t.home.disclaimer} icon="shield-check-outline" />
    </Screen>
  );
}
