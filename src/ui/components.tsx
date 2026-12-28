import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { CATEGORY_ICON } from '@/domain/categories';
import { daysLeft, expiryGroup, safetyLevel } from '@/domain/expiry';
import type { InventoryItem } from '@/domain/types';
import { formatQuantity } from '@/domain/units';
import { fmt } from '@/i18n';
import { useApp } from '@/state/AppContext';

import { expiryColor, useTheme } from './theme';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({ name, size = 22, color }: { name: string; size?: number; color?: string }) {
  const t = useTheme();
  return <MaterialCommunityIcons name={name as IconName} size={size} color={color ?? t.text} />;
}

export function Screen({ children, scroll = true, style }: { children: React.ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: t.bg, padding: 16 }, style]}>{children}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: t.bg }} contentContainerStyle={[{ padding: 16, paddingBottom: 48, gap: 14 }, style]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const t = useTheme();
  const base = [{ backgroundColor: t.card, borderRadius: 14, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: t.border }, style];
  if (onPress)
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [...base, pressed && { opacity: 0.7 }]}>
        {children}
      </Pressable>
    );
  return <View style={base}>{children}</View>;
}

export function H1({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <Text style={{ fontSize: 26, fontWeight: '700', color: t.text }} accessibilityRole="header">{children}</Text>;
}

export function H2({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
      <Text style={{ fontSize: 18, fontWeight: '700', color: t.text }} accessibilityRole="header">{children}</Text>
      {right}
    </View>
  );
}

export function Body({ children, muted, style, numberOfLines }: { children: React.ReactNode; muted?: boolean; style?: object; numberOfLines?: number }) {
  const t = useTheme();
  return <Text numberOfLines={numberOfLines} style={[{ fontSize: 15, lineHeight: 21, color: muted ? t.muted : t.text }, style]}>{children}</Text>;
}

export function Button({
  title, onPress, variant = 'primary', icon, disabled, big, style,
}: { title: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; icon?: string; disabled?: boolean; big?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const bg = variant === 'primary' ? t.primary : variant === 'danger' ? t.danger : variant === 'secondary' ? t.chip : 'transparent';
  const fg = variant === 'primary' ? t.onPrimary : variant === 'danger' ? '#fff' : variant === 'ghost' ? t.primary : t.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        { backgroundColor: bg, borderRadius: 12, paddingVertical: big ? 18 : 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
        style,
      ]}
    >
      {icon && <Icon name={icon} size={big ? 26 : 20} color={fg} />}
      <Text style={{ color: fg, fontSize: big ? 18 : 16, fontWeight: '600', textAlign: 'center', flexShrink: 1 }}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: string }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, backgroundColor: active ? t.chipActive : t.chip, borderWidth: active ? 1.5 : 0, borderColor: t.primary }}
    >
      {icon && <Icon name={icon} size={16} color={active ? t.primary : t.muted} />}
      <Text style={{ color: active ? t.text : t.muted, fontWeight: active ? '700' : '500', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow<T extends string>({ options, value, onChange, labels, icons, scroll }: { options: readonly T[]; value: T | null; onChange: (v: T) => void; labels: (v: T) => string; icons?: (v: T) => string; scroll?: boolean }) {
  const chips = options.map((o) => <Chip key={o} label={labels(o)} icon={icons?.(o)} active={value === o} onPress={() => onChange(o)} />);
  if (scroll)
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {chips}
      </ScrollView>
    );
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips}</View>;
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: t.muted, fontSize: 13, fontWeight: '600' }}>{label}</Text>
      <TextInput
        placeholderTextColor={t.muted}
        accessibilityLabel={label}
        {...props}
        style={[{ backgroundColor: t.card, color: t.text, borderRadius: 10, borderWidth: 1, borderColor: t.border, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 }, props.multiline && { minHeight: 90, textAlignVertical: 'top' }, props.style]}
      />
      {hint && <Text style={{ color: t.muted, fontSize: 12 }}>{hint}</Text>}
    </View>
  );
}

export function Label({ children }: { children: React.ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.muted, fontSize: 13, fontWeight: '600' }}>{children}</Text>;
}

export function Badge({ count, label }: { count?: number; label?: string }) {
  const t = useTheme();
  if (!label && !count) return null;
  return (
    <View style={{ backgroundColor: t.badge, borderRadius: 10, minWidth: 20, paddingHorizontal: 6, height: 20, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{label ?? count}</Text>
    </View>
  );
}

export function useExpiryText() {
  const { t, today } = useApp();
  return (item: Pick<InventoryItem, 'expiryDate' | 'dateType'>) => {
    const group = expiryGroup(item, today);
    if (group === 'expired') return item.dateType === 'use_by' ? t.expiry.pastUseBy : item.dateType === 'best_before' ? t.expiry.pastBestBefore : t.expiry.pastEstimate;
    if (group === 'within3' || group === 'within7' || group === 'later') {
      const d = daysLeft(item, today)!;
      return group === 'later' ? `${t.expiry.later} · ${fmt(t.expiry.daysLeft, { n: d })}` : fmt(t.expiry.daysLeft, { n: d });
    }
    return t.expiry[group];
  };
}

/** Status pill: icon + text + colour, so it never relies on colour alone. */
export function ExpiryBadge({ item }: { item: Pick<InventoryItem, 'expiryDate' | 'dateType'> }) {
  const theme = useTheme();
  const { today } = useApp();
  const text = useExpiryText()(item);
  const group = expiryGroup(item, today);
  const safety = safetyLevel(item, today);
  const color = expiryColor(theme, group, safety);
  const icon = group === 'expired' ? (safety === 'do_not_use' ? 'close-octagon' : 'alert') : group === 'today' || group === 'tomorrow' ? 'clock-alert-outline' : group === 'unknown' ? 'help-circle-outline' : group === 'none' ? 'infinity' : 'calendar-check';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessible accessibilityLabel={text}>
      <Icon name={icon} size={14} color={color} />
      <Text style={{ color, fontSize: 13, fontWeight: '600', flexShrink: 1 }}>{text}</Text>
    </View>
  );
}

export function ItemRow({ item, isNew, onPress }: { item: InventoryItem; isNew?: boolean; onPress: () => void }) {
  const theme = useTheme();
  const { t, locationName } = useApp();
  return (
    <Card onPress={onPress} accessibilityLabel={item.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      {item.imageUrl ? (
        <Image source={{ uri: item.imageUrl }} style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: theme.chip }} contentFit="cover" />
      ) : (
        <View style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: theme.chip, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={CATEGORY_ICON[item.category]} color={theme.primary} />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>{item.name}</Text>
          {isNew && <Badge label={t.inventory.new} />}
        </View>
        <Text style={{ color: theme.muted, fontSize: 13 }} numberOfLines={1}>
          {formatQuantity(item.quantity, item.unit).replace(` ${item.unit}`, ` ${t.units[item.unit]}`)} · {locationName(item.locationId)}
          {item.opened ? ` · ${t.inventory.opened}` : ''}
          {item.frozenAt ? ` · ${t.inventory.frozen}` : ''}
        </Text>
        <ExpiryBadge item={item} />
      </View>
      <Icon name="chevron-right" color={theme.muted} />
    </Card>
  );
}

export function Stepper({ value, onChange, min = 0, step = 1, label }: { value: number; onChange: (v: number) => void; min?: number; step?: number; label: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLabel={label}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} −`} onPress={() => onChange(Math.max(min, Math.round((value - step) * 100) / 100))} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.chip, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="minus" />
      </Pressable>
      <Text style={{ color: t.text, fontSize: 18, fontWeight: '700', minWidth: 48, textAlign: 'center' }}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label} +`} onPress={() => onChange(Math.round((value + step) * 100) / 100)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.chip, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="plus" />
      </Pressable>
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
}

export function Notice({ text, icon = 'information-outline', tone = 'info' }: { text: string; icon?: string; tone?: 'info' | 'warning' }) {
  const t = useTheme();
  const color = tone === 'warning' ? t.warning : t.muted;
  return (
    <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderRadius: 10, backgroundColor: t.chip, alignItems: 'flex-start' }}>
      <Icon name={icon} size={18} color={color} />
      <Text style={{ color: t.text, fontSize: 13, lineHeight: 19, flex: 1 }}>{text}</Text>
    </View>
  );
}
