import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { Alert, Switch, Text, View } from 'react-native';

import { CATEGORY_ICON, FOOD_CATEGORIES, LOCATION_ICON, suggestLocation } from '@/domain/categories';
import { UNITS, type DateType, type FoodCategory, type ISODate, type Unit } from '@/domain/types';
import { fmt } from '@/i18n';
import { useApp } from '@/state/AppContext';
import { Body, Button, Card, Chip, ChipRow, Field, Label, Notice, Row, Screen } from '@/ui/components';
import { DateField } from '@/ui/DateField';
import { useTheme } from '@/ui/theme';
import { startDictation } from '@/ui/voice';

const DATE_TYPES: DateType[] = ['use_by', 'best_before', 'estimated', 'unknown', 'none'];

type Params = {
  id?: string; productId?: string; barcode?: string; expiryDate?: string; dateType?: string; gs1?: string;
  fromOff?: string; continuous?: string; locationId?: string; batch?: string;
};

export default function ItemForm() {
  const theme = useTheme();
  const p = useLocalSearchParams<Params>();
  const { repos, session, t, lang, locations, locationName, bump, today } = useApp();
  const editing = !!p.id;

  const [productId, setProductId] = useState<string | null>(p.productId ?? null);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState(p.barcode ?? '');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [category, setCategory] = useState<FoodCategory>('other');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<Unit>('pcs');
  const [packageSize, setPackageSize] = useState('');
  const [locationId, setLocationId] = useState<string | null>(p.locationId ?? null);
  const [locationTouched, setLocationTouched] = useState(!!p.locationId);
  const [expiryDate, setExpiryDate] = useState<ISODate | null>(p.expiryDate ?? null);
  const [dateType, setDateType] = useState<DateType>((p.dateType as DateType) ?? 'unknown');
  const [purchaseDate, setPurchaseDate] = useState<ISODate | null>(today);
  const [opened, setOpened] = useState(false);
  const [notes, setNotes] = useState(p.batch ? `${lang === 'it' ? 'Lotto' : 'Batch'}: ${p.batch}` : '');
  const [fromOff, setFromOff] = useState(p.fromOff === '1');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      if (editing) {
        const it = await repos.inventory.get(p.id!);
        if (!it) return;
        setProductId(it.productId);
        setName(it.name);
        setBrand(it.brand ?? '');
        setBarcode(it.barcode ?? '');
        setImageUrl(it.imageUrl);
        setCategory(it.category);
        setQuantity(String(it.quantity));
        setUnit(it.unit);
        setPackageSize(it.packageSize ?? '');
        setLocationId(it.locationId);
        setLocationTouched(true);
        setExpiryDate(it.expiryDate);
        setDateType(it.dateType);
        setPurchaseDate(it.purchaseDate);
        setOpened(it.opened);
        setNotes(it.notes ?? '');
        return;
      }
      if (p.productId) {
        const prod = await repos.products.get(p.productId);
        if (prod) {
          setName(prod.name);
          setBrand(prod.brand ?? '');
          setBarcode(prod.barcode ?? '');
          setImageUrl(prod.imageUrl);
          setCategory(prod.category);
          setPackageSize(prod.packageSize ?? '');
          if (prod.unit) setUnit(prod.unit);
          setFromOff(prod.source === 'off');
        }
      }
      if (!p.locationId) {
        const last = await repos.settings.get('lastLocation');
        if (last && locations.some((l) => l.id === last)) setLocationId(last);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Suggest a location from the category until the user picks one themselves.
  const suggestedKind = suggestLocation(category);
  const suggested = suggestedKind ? locations.find((l) => l.kind === suggestedKind) : undefined;
  const effectiveLocationId = locationTouched ? locationId : suggested?.id ?? locationId;

  const chooseDateType = (d: DateType) => {
    setDateType(d);
    if (d === 'unknown' || d === 'none') setExpiryDate(null);
  };
  const chooseDate = (d: ISODate | null) => {
    setExpiryDate(d);
    if (d && (dateType === 'unknown' || dateType === 'none')) setDateType('estimated');
    if (!d && dateType !== 'none') setDateType('unknown');
  };

  const save = async () => {
    const qty = Number(quantity.replace(',', '.'));
    if (!name.trim()) return Alert.alert(t.item.nameRequired);
    const locationId = effectiveLocationId;
    if (!locationId) return Alert.alert(t.quickAdd.needsLocation);
    if (!(qty >= 0)) return Alert.alert(t.item.quantity);
    if (expiryDate && (dateType === 'unknown' || dateType === 'none')) return Alert.alert(t.item.dateNeedsType);
    setSaving(true);
    try {
      // Remember the product for future scans (user corrections overwrite cached data).
      let pid = productId;
      if (barcode.trim()) {
        const existing = pid ? await repos.products.get(pid) : null;
        const changed = !existing || existing.name !== name.trim() || (existing.brand ?? '') !== brand.trim() || existing.category !== category || (existing.packageSize ?? '') !== packageSize.trim();
        if (changed) {
          const prod = await repos.products.upsert({
            barcode: barcode.trim(), name: name.trim(), brand: brand.trim() || null, imageUrl, category,
            packageSize: packageSize.trim() || null, unit, ingredientsText: existing?.ingredientsText ?? null,
            allergens: existing?.allergens ?? [], nutriments: existing?.nutriments ?? null, source: 'manual',
          });
          pid = prod.id;
        }
      }
      const fields = {
        productId: pid, name: name.trim(), barcode: barcode.trim() || null, brand: brand.trim() || null, imageUrl, category,
        packageSize: packageSize.trim() || null, unit, quantity: qty, locationId, expiryDate, dateType, purchaseDate, opened,
        notes: notes.trim() || null,
      };
      if (editing) {
        await repos.inventory.edit(p.id!, fields, session.userId);
        bump();
        router.back();
        return;
      }
      await repos.inventory.add({ householdId: session.householdId, ...fields }, session.userId);
      await repos.settings.set('lastLocation', locationId);
      bump();
      if (p.continuous === '1') {
        router.back(); // straight back to the scanner
        return;
      }
      Alert.alert(t.item.saved, fmt(t.item.savedBody, { name: name.trim(), place: locationName(locationId) }), [
        { text: t.item.scanAnother, onPress: () => router.replace('/scan') },
        { text: t.item.addAnother, onPress: () => router.replace('/item/new') },
        { text: t.common.done, style: 'cancel', onPress: () => router.back() },
      ]);
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: editing ? t.item.editTitle : t.item.newTitle }} />
      {imageUrl && (
        <Row>
          <Image source={{ uri: imageUrl }} style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: theme.chip }} contentFit="contain" />
          {fromOff && <Body muted style={{ flex: 1, fontSize: 12 }}>{t.item.fromOff}</Body>}
        </Row>
      )}
      {!imageUrl && fromOff && <Body muted style={{ fontSize: 12 }}>{t.item.fromOff}</Body>}

      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field label={t.item.name} placeholder={t.item.namePlaceholder} value={name} onChangeText={setName} autoFocus={!p.productId && !editing} />
        </View>
        <Button variant="secondary" icon="microphone-outline" title={t.quickAdd.mic} onPress={() => startDictation(t, lang, setName)} />
      </Row>
      <Field label={t.item.brand} value={brand} onChangeText={setBrand} />

      <Label>{t.item.category}</Label>
      <ChipRow scroll options={FOOD_CATEGORIES} value={category} onChange={setCategory} labels={(c) => t.categories[c]} icons={(c) => CATEGORY_ICON[c]} />

      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ width: 110 }}>
          <Field label={t.item.quantity} keyboardType="decimal-pad" value={quantity} onChangeText={setQuantity} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={t.item.packageSize} placeholder={t.item.packageSizePlaceholder} value={packageSize} onChangeText={setPackageSize} />
        </View>
      </Row>
      <ChipRow scroll options={UNITS} value={unit} onChange={setUnit} labels={(u) => t.units[u]} />

      <Label>{t.item.location}</Label>
      <Row style={{ flexWrap: 'wrap', gap: 8 }}>
        {locations.map((l) => (
          <Chip key={l.id} icon={LOCATION_ICON[l.kind]} label={locationName(l.id)} active={effectiveLocationId === l.id} onPress={() => { setLocationId(l.id); setLocationTouched(true); }} />
        ))}
      </Row>
      {suggested && <Body muted style={{ fontSize: 12 }}>{fmt(t.item.suggestedLocation, { place: locationName(suggested.id) })}</Body>}

      <Card style={{ gap: 10 }}>
        <Text style={{ color: theme.text, fontWeight: '700', fontSize: 16 }}>{t.item.expiry}</Text>
        {p.gs1 === '1' && <Notice tone="warning" icon="barcode" text={t.item.gs1Date} />}
        <Label>{t.item.dateType}</Label>
        <ChipRow options={DATE_TYPES} value={dateType} onChange={chooseDateType} labels={(d) => t.dateTypes[d]} />
        {dateType !== 'none' && dateType !== 'unknown' && <DateField label={t.item.expiry} value={expiryDate} onChange={chooseDate} />}
        {dateType === 'unknown' && <DateField label={t.item.expiry} value={null} onChange={chooseDate} allowClear={false} />}
        {!expiryDate && dateType !== 'none' && <Body muted style={{ fontSize: 13 }}>{t.item.noDateHint}</Body>}
        <Button variant="ghost" icon="camera-outline" title={t.item.scanDate} onPress={() => Alert.alert(t.item.scanDate, t.item.scanDateUnavailable)} />
      </Card>

      <DateField label={t.item.purchaseDate} value={purchaseDate} onChange={setPurchaseDate} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Label>{t.item.opened}</Label>
        <Switch value={opened} onValueChange={setOpened} accessibilityLabel={t.item.opened} />
      </Row>
      <Field label={t.item.barcode} value={barcode} onChangeText={setBarcode} keyboardType="number-pad" />
      <Field label={t.item.notes} value={notes} onChangeText={setNotes} multiline />

      <Button big icon="check" title={t.common.save} onPress={save} disabled={saving} />
    </Screen>
  );
}
