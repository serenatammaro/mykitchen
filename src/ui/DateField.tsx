import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useState } from 'react';
import { Platform, View } from 'react-native';

import { formatDate, parseISO, toISODate } from '@/domain/dates';
import type { ISODate } from '@/domain/types';
import { useApp } from '@/state/AppContext';

import { Button, Label, Row } from './components';

/** Manual date picker (always available as the fallback for OCR / voice). */
export function DateField({ label, value, onChange, allowClear = true }: { label: string; value: ISODate | null; onChange: (d: ISODate | null) => void; allowClear?: boolean }) {
  const { t, locale, today } = useApp();
  const [open, setOpen] = useState(false);
  const p = parseISO(value ?? today);
  return (
    <View style={{ gap: 6 }}>
      <Label>{label}</Label>
      <Row style={{ flexWrap: 'wrap' }}>
        <Button variant="secondary" icon="calendar" title={value ? formatDate(value, locale) : t.item.pickDate} onPress={() => setOpen(true)} />
        {allowClear && value && <Button variant="ghost" title={t.item.clearDate} onPress={() => onChange(null)} />}
      </Row>
      {open && (
        <DateTimePicker
          value={new Date(p.y, p.m - 1, p.d)}
          mode="date"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(event, date) => {
            if (Platform.OS !== 'ios') setOpen(false);
            if (event.type === 'set' && date) onChange(toISODate(date));
            if (event.type === 'dismissed') setOpen(false);
          }}
        />
      )}
      {open && Platform.OS === 'ios' && <Button variant="ghost" title={t.common.done} onPress={() => setOpen(false)} />}
    </View>
  );
}
