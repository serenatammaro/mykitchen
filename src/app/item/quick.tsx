import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { LOCATION_ICON, suggestLocation } from '@/domain/categories';
import { normaliseText } from '@/domain/ingredients';
import { parseQuickAdd, type DraftField, type QuickAddDraft } from '@/domain/quickAdd';
import { UNITS, type DateType, type FoodCategory } from '@/domain/types';
import { fmt } from '@/i18n';
import { useApp } from '@/state/AppContext';
import { Body, Button, Card, Chip, ChipRow, Field, Icon, Label, Row, Screen } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { useTheme } from '@/ui/theme';
import { startDictation } from '@/ui/voice';

interface Draft extends QuickAddDraft {
  key: string;
  locationId: string | null;
  category: FoodCategory;
  productId: string | null;
  brand: string | null;
  imageUrl: string | null;
}

const DATE_TYPES: DateType[] = ['use_by', 'best_before', 'estimated', 'unknown', 'none'];

/**
 * Quick add: one sentence (typed today, dictated from Phase 2) → several draft items.
 * Nothing is saved until the user has reviewed the drafts and pressed Save.
 */
export default function QuickAdd() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ text?: string }>();
  const { repos, session, t, lang, today, locations, locationByKind, locationName, bump } = useApp();
  const [text, setText] = useState(params.text ?? '');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saving, setSaving] = useState(false);

  const parse = async (input = text) => {
    const parsed = parseQuickAdd(input, { today });
    if (!parsed.length) {
      Alert.alert(t.quickAdd.nothingFound);
      return;
    }
    const enriched: Draft[] = [];
    for (const [i, d] of parsed.entries()) {
      // Reuse what we know from earlier scans / registrations of the same product name.
      const known = d.name ? (await repos.products.searchByName(d.name, 5)).find((p) => normaliseText(p.name) === normaliseText(d.name)) : undefined;
      const category = known?.category ?? (/(avanz|leftover)/i.test(d.name) ? 'leftovers' : 'other');
      let locationId = d.location ? locationByKind(d.location)?.id ?? null : null;
      const flags = [...d.flags];
      if (!locationId) {
        const kind = suggestLocation(category);
        if (kind) {
          locationId = locationByKind(kind)?.id ?? null;
          const f = flags.find((x) => x.field === 'location');
          if (f) f.reason = 'assumed';
        }
      }
      enriched.push({ ...d, flags, key: `${Date.now()}-${i}`, locationId, category, productId: known?.id ?? null, brand: known?.brand ?? null, imageUrl: known?.imageUrl ?? null });
    }
    setDrafts(enriched);
  };

  useEffect(() => {
    // Text handed over from dictation: parse it once on arrival (async, user still reviews).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (params.text) parse(params.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (key: string, patch: Partial<Draft>, clearFlag?: DraftField) =>
    setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...patch, flags: clearFlag ? d.flags.filter((f) => f.field !== clearFlag) : d.flags } : d)));

  const saveAll = async () => {
    if (drafts.some((d) => !d.name.trim())) return Alert.alert(t.quickAdd.needsName);
    if (drafts.some((d) => !d.locationId)) return Alert.alert(t.quickAdd.needsLocation);
    setSaving(true);
    try {
      for (const d of drafts) {
        await repos.inventory.add(
          {
            householdId: session.householdId, productId: d.productId, name: d.name.trim(), brand: d.brand, imageUrl: d.imageUrl,
            category: d.category, quantity: d.quantity, unit: d.unit, locationId: d.locationId!,
            expiryDate: d.expiryDate, dateType: d.expiryDate ? (d.dateType === 'unknown' ? 'estimated' : d.dateType) : d.dateType === 'none' ? 'none' : 'unknown',
            opened: d.opened,
          },
          session.userId,
        );
      }
      bump();
      Alert.alert(fmt(t.quickAdd.savedN, { n: drafts.length }));
      router.back();
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const flagText = (d: Draft, field: DraftField) => {
    const f = d.flags.find((x) => x.field === field);
    return f ? t.quickAdd.flags[f.reason] : null;
  };

  const FlagNote = ({ d, field }: { d: Draft; field: DraftField }) => {
    const s = flagText(d, field);
    if (!s) return null;
    return (
      <Row style={{ gap: 4 }}>
        <Icon name="alert-circle-outline" size={14} color={theme.warning} />
        <Text style={{ color: theme.warning, fontSize: 12, fontWeight: '600' }}>{`${t.quickAdd.fields[field]}: ${s}`}</Text>
      </Row>
    );
  };

  return (
    <Screen>
      <Body muted>{t.quickAdd.hint}</Body>
      <Field label={t.quickAdd.title} placeholder={t.quickAdd.placeholder} value={text} onChangeText={setText} multiline />
      <Row>
        <Button style={{ flex: 1 }} icon="text-search" title={t.quickAdd.parse} disabled={!text.trim()} onPress={() => parse()} />
        <Button variant="secondary" icon="microphone-outline" title={t.quickAdd.mic} onPress={() => startDictation(t, lang, (s) => { setText(s); parse(s); })} />
      </Row>

      {drafts.length > 0 && <Text style={{ color: theme.text, fontWeight: '700', fontSize: 18 }}>{t.quickAdd.reviewTitle}</Text>}
      {drafts.map((d) => (
        <Card key={d.key} style={{ gap: 10 }}>
          <Text style={{ color: theme.muted, fontSize: 12, fontStyle: 'italic' }}>“{d.raw}”</Text>
          <Field label={t.item.name} value={d.name} onChangeText={(v) => update(d.key, { name: v }, 'name')} />
          <Row style={{ alignItems: 'flex-end' }}>
            <View style={{ width: 100 }}>
              <Field label={t.item.quantity} keyboardType="decimal-pad" value={String(d.quantity)} onChangeText={(v) => update(d.key, { quantity: Number(v.replace(',', '.')) || 0 }, 'quantity')} />
            </View>
            <View style={{ flex: 1 }}>
              <ChipRow scroll options={UNITS} value={d.unit} onChange={(u) => update(d.key, { unit: u }, 'quantity')} labels={(u) => t.units[u]} />
            </View>
          </Row>
          <FlagNote d={d} field="quantity" />
          <Label>{t.item.location}</Label>
          <Row style={{ flexWrap: 'wrap', gap: 8 }}>
            {locations.map((l) => (
              <Chip key={l.id} icon={LOCATION_ICON[l.kind]} label={locationName(l.id)} active={d.locationId === l.id} onPress={() => update(d.key, { locationId: l.id }, 'location')} />
            ))}
          </Row>
          <FlagNote d={d} field="location" />
          <Label>{t.item.dateType}</Label>
          <ChipRow
            options={DATE_TYPES}
            value={d.expiryDate ? d.dateType : d.dateType === 'none' ? 'none' : 'unknown'}
            onChange={(dt) => update(d.key, dt === 'unknown' || dt === 'none' ? { dateType: dt, expiryDate: null } : { dateType: dt }, 'expiry')}
            labels={(x) => t.dateTypes[x]}
          />
          {d.dateType !== 'none' && (
            <DateField label={t.item.expiry} value={d.expiryDate} onChange={(v) => update(d.key, { expiryDate: v, dateType: v && (d.dateType === 'unknown' || d.dateType === 'none') ? 'estimated' : d.dateType }, 'expiry')} />
          )}
          <FlagNote d={d} field="expiry" />
          {d.opened && <Body muted>{t.inventory.opened}</Body>}
          <Pressable onPress={() => setDrafts((ds) => ds.filter((x) => x.key !== d.key))} accessibilityRole="button">
            <Text style={{ color: theme.danger, fontWeight: '600' }}>{t.quickAdd.remove}</Text>
          </Pressable>
        </Card>
      ))}
      {drafts.length > 0 && <Button big icon="check-all" title={fmt(t.quickAdd.saveAll, { n: drafts.length })} disabled={saving} onPress={saveAll} />}
    </Screen>
  );
}
