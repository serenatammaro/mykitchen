import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { CATEGORY_ICON } from '@/domain/categories';
import { formatDate } from '@/domain/dates';
import { formatQuantity } from '@/domain/units';
import { fmt } from '@/i18n';
import { useApp, useData } from '@/state/AppContext';
import { Body, Button, Card, ExpiryBadge, Field, H1, H2, Icon, Row, Screen, Stepper } from '@/ui/components';
import { useTheme } from '@/ui/theme';

export default function ItemDetail() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repos, session, t, locale, locations, locationName, locationByKind, bump } = useApp();
  const [qtyText, setQtyText] = useState<string | null>(null);

  const { data } = useData(async () => {
    const [item, txs, canUndo, members] = await Promise.all([
      repos.inventory.get(id),
      repos.inventory.transactions(id),
      repos.inventory.canUndo(id),
      repos.household.members(session.householdId),
    ]);
    return { item, txs, canUndo, members };
  }, [id]);

  const item = data?.item;
  if (!data) return null;
  if (!item) return <Screen><Body muted>—</Body></Screen>;

  const nameOf = (uid: string) => (uid === session.userId ? t.common.you : data.members.find((m) => m.userId === uid)?.displayName ?? '?');
  const run = async (fn: () => Promise<unknown>, back = false) => {
    try {
      await fn();
      bump();
      if (back) router.back();
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message);
    }
  };
  const step = item.unit === 'g' || item.unit === 'ml' ? 50 : item.unit === 'kg' || item.unit === 'l' ? 0.1 : 1;
  const freezer = locationByKind('freezer');
  const inactive = item.status !== 'active';

  return (
    <Screen>
      <Stack.Screen options={{ title: item.name, headerRight: () => <Button variant="ghost" title={t.common.edit} onPress={() => router.push({ pathname: '/item/new', params: { id: item.id } })} /> }} />
      <Row style={{ alignItems: 'flex-start' }}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: theme.chip }} contentFit="contain" />
        ) : (
          <View style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: theme.chip, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={CATEGORY_ICON[item.category]} size={34} color={theme.primary} />
          </View>
        )}
        <View style={{ flex: 1, gap: 4 }}>
          <H1>{item.name}</H1>
          {item.brand && <Body muted>{item.brand}</Body>}
          <Body muted>
            {t.categories[item.category]} · {locationName(item.locationId)}
            {item.packageSize ? ` · ${item.packageSize}` : ''}
          </Body>
        </View>
      </Row>

      <Card style={{ gap: 6 }}>
        <ExpiryBadge item={item} />
        <Body muted>
          {t.dateTypes[item.dateType]}
          {item.expiryDate ? `: ${formatDate(item.expiryDate, locale)}` : ''}
        </Body>
        {item.opened && item.openedAt && <Body muted>{`${t.inventory.opened}: ${formatDate(item.openedAt.slice(0, 10), locale)}`}</Body>}
        {item.frozenAt && <Body muted>{`${t.inventory.frozen}: ${formatDate(item.frozenAt.slice(0, 10), locale)}`}</Body>}
        {item.status !== 'active' && <Text style={{ color: theme.warning, fontWeight: '700' }}>{item.status === 'consumed' ? t.item.consumed : t.item.discarded}</Text>}
      </Card>

      <Card style={{ gap: 10 }}>
        <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{t.item.quantity}</Text>
        <Row style={{ justifyContent: 'space-between' }}>
          <Stepper label={t.item.quantity} value={item.quantity} step={step} onChange={(v) => run(() => repos.inventory.setQuantity(item.id, v, session.userId))} />
          <Body>{formatQuantity(item.quantity, item.unit).replace(` ${item.unit}`, ` ${t.units[item.unit]}`)}</Body>
        </Row>
        {qtyText === null ? (
          <Button variant="ghost" title={t.item.setQuantity} onPress={() => setQtyText(String(item.quantity))} />
        ) : (
          <Row style={{ alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Field label={t.item.setQuantity} keyboardType="decimal-pad" value={qtyText} onChangeText={setQtyText} autoFocus />
            </View>
            <Button title={t.common.save} onPress={() => { const v = Number(qtyText.replace(',', '.')); setQtyText(null); if (v >= 0) run(() => repos.inventory.setQuantity(item.id, v, session.userId)); }} />
          </Row>
        )}
      </Card>

      <H2>{t.item.actions}</H2>
      {data.canUndo && <Button variant="secondary" icon="undo" title={t.common.undo} onPress={() => run(() => repos.inventory.undoLast(item.id, session.userId))} />}
      {!inactive && (
        <>
          <Row>
            <Button style={{ flex: 1 }} icon="check-circle-outline" title={t.item.consumed} onPress={() => run(() => repos.inventory.consume(item.id, session.userId))} />
            <Button style={{ flex: 1 }} variant="secondary" icon="delete-outline" title={t.item.discarded} onPress={() => run(() => repos.inventory.discard(item.id, session.userId))} />
          </Row>
          <Row>
            {!item.opened && <Button style={{ flex: 1 }} variant="secondary" icon="package-variant" title={t.item.markOpened} onPress={() => run(() => repos.inventory.markOpened(item.id, session.userId))} />}
            {freezer && item.locationId !== freezer.id && <Button style={{ flex: 1 }} variant="secondary" icon="snowflake" title={t.item.freeze} onPress={() => run(() => repos.inventory.freeze(item.id, freezer.id, session.userId))} />}
          </Row>
          <Body muted>{t.item.moveTo}</Body>
          <Row style={{ flexWrap: 'wrap' }}>
            {locations.filter((l) => l.id !== item.locationId).map((l) => (
              <Button key={l.id} variant="secondary" icon="swap-horizontal" title={locationName(l.id)} onPress={() => run(() => repos.inventory.move(item.id, l.id, session.userId))} />
            ))}
          </Row>
        </>
      )}

      <Body muted style={{ fontSize: 13 }}>{fmt(t.item.addedBy, { name: nameOf(item.addedBy), date: formatDate(item.addedAt.slice(0, 10), locale) })}</Body>
      {item.updatedBy !== item.addedBy && <Body muted style={{ fontSize: 13 }}>{fmt(t.item.updatedBy, { name: nameOf(item.updatedBy) })}</Body>}

      <H2>{t.item.history}</H2>
      {data.txs.map((tx) => (
        <Body key={tx.id} muted style={{ fontSize: 13, textDecorationLine: tx.undone ? 'line-through' : 'none' }}>
          {`${formatDate(tx.createdAt.slice(0, 10), locale)} · ${tx.userName ?? nameOf(tx.userId)} ${t.item.tx[tx.type]}${tx.quantityDelta && tx.type === 'adjust' ? ` (${tx.quantityDelta > 0 ? '+' : ''}${tx.quantityDelta})` : ''}${tx.toLocationId && (tx.type === 'move' || tx.type === 'freeze') ? ` → ${locationName(tx.toLocationId)}` : ''}`}
        </Body>
      ))}
      {item.notes && <Card><Body>{item.notes}</Body></Card>}

      <Button
        variant="ghost"
        icon="trash-can-outline"
        title={t.item.deleteEntry}
        onPress={() =>
          Alert.alert(t.item.deleteEntry, t.item.deleteConfirm, [
            { text: t.common.cancel, style: 'cancel' },
            { text: t.common.delete, style: 'destructive', onPress: () => run(() => repos.inventory.remove(item.id), true) },
          ])
        }
      />
    </Screen>
  );
}
