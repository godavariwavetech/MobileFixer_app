import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardTypeOptions, Modal, NativeModules, Platform, Pressable, ReturnKeyTypeOptions, ScrollView, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { showError } from '../notify';
import DateTimePicker from '@react-native-community/datetimepicker';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import type { Attachment } from '../api';
import { fmtDate } from '../format';
import { colors } from '../theme';
import { Sheet } from './ui';
import ArrowDown from '../assets/ic/arrow-down.svg';
import Calendar from '../assets/ic/calendar.svg';
import Upload from '../assets/ic/upload.svg';
import Trash from '../assets/ic/trash.svg';
import { src } from '../http';

const LINE = '#d4d4d4';
const ERR = '#dc2626';

// White card with an uppercase title underlined in primary blue.
export function Section({ title, children, style, right }: { title: string; children: React.ReactNode; style?: ViewStyle; right?: React.ReactNode }) {
  return (
    <View style={[s.section, style]}>
      <View style={[s.sectionHead, { flexDirection: 'row', alignItems: 'center' }]}>
        <Text style={[s.sectionTitle, { flex: 1 }]}>{title}</Text>
        {right}
      </View>
      {children}
    </View>
  );
}

// wrap: children move to the next line on narrow phones (tick boxes).
export function Row({ children, gap = 12, wrap }: { children: React.ReactNode; gap?: number; wrap?: boolean }) {
  return <View style={{ flexDirection: 'row', gap, alignItems: 'flex-start', flexWrap: wrap ? 'wrap' : 'nowrap' }}>{children}</View>;
}

function Label({ text, required }: { text: string; required?: boolean }) {
  if (!text) return null;
  return (
    <Text style={s.label}>
      {text}
      {required && <Text style={{ color: 'red' }}> *</Text>}
    </Text>
  );
}

type Common = { label: string; required?: boolean; error?: boolean; style?: ViewStyle };

export function Field({
  label,
  required,
  error,
  style,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  maxLength,
  multiline,
  tint,
  left,
  right,
  secure,
  returnKeyType,
  onSubmitEditing,
  editable = true,
}: Common & {
  editable?: boolean;
  left?: React.ReactNode;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
  maxLength?: number;
  multiline?: boolean;
  tint?: boolean;
  right?: React.ReactNode;
  secure?: boolean;
}) {
  return (
    <View style={[s.field, style]}>
      <Label text={label} required={required} />
      <View style={[s.box, tint && s.tint, multiline && s.multi, error && s.err]}>
        {left}
        <TextInput
          style={[s.input, multiline && { textAlignVertical: 'top' }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#9ca3af"
          keyboardType={keyboardType}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          maxLength={maxLength}
          multiline={multiline}
          secureTextEntry={secure}
          editable={editable}
          accessibilityLabel={label}
        />
        {right}
      </View>
    </View>
  );
}

// Dropdown: tapping opens the options in a bottom sheet, so the list is never hidden under other fields or the footer.
// `onAdd` adds an "+ Add new" row: it saves the typed name and resolves to the name to select (an existing spelling may win).
export function Select({
  label,
  required,
  error,
  style,
  value,
  options,
  onChange,
  icon,
  emptyHint = 'Nothing to choose yet',
  onAdd,
}: Common & { value: string; options: string[]; onChange: (v: string) => void; icon?: React.ReactNode; emptyHint?: string; onAdd?: (name: string) => Promise<string> }) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState<{ text: string; busy?: boolean } | null>(null);
  const [query, setQuery] = useState('');
  const close = () => {
    setOpen(false);
    setAdding(null);
    setQuery('');
  };
  const add = async () => {
    const name = adding?.text.trim();
    if (!name || !onAdd) return;
    setAdding({ text: name, busy: true });
    try {
      onChange(await onAdd(name));
      close();
    } catch (e) {
      setAdding({ text: name });
      showError(e, 'Could not add');
    }
  };
  const filteredOptions = query.trim()
    ? options.filter(o => o.toLowerCase().includes(query.trim().toLowerCase()))
    : options;
  return (
    <View style={[s.field, style]}>
      <Label text={label} required={required} />
      <Pressable
        style={[s.box, (open || (required && !!value && !!icon)) && s.active, error && s.err]}
        onPress={() => setOpen(true)}
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}>
        {icon}
        <Text style={[s.value, !value && s.placeholder]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {value || 'Select'}
        </Text>
        <ArrowDown width={20} height={20} />
      </Pressable>
      <Sheet visible={open} onClose={close}>
        <Text style={s.sheetTitle}>{label || 'Select'}</Text>
        {options.length > 5 && (
          <View style={[s.box, { marginBottom: 8, height: 42, paddingHorizontal: 12 }]}>
            <TextInput
              style={{ flex: 1, fontSize: 14, color: colors.refInk, padding: 0 }}
              value={query}
              onChangeText={setQuery}
              placeholder={`Search ${(label || '').toLowerCase()}...`}
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        )}
        {onAdd &&
          (adding ? (
            <View style={s.addRow}>
              <TextInput
                style={[s.box, { flex: 1 }]}
                value={adding.text}
                onChangeText={text => setAdding({ text })}
                placeholder={`New ${(label || '').toLowerCase()}`}
                placeholderTextColor="#9ca3af"
                autoFocus
                maxLength={80}
                onSubmitEditing={add}
              />
              <Pressable style={[s.addBtn, (!adding.text.trim() || adding.busy) && { opacity: 0.5 }]} onPress={add} disabled={!adding.text.trim() || adding.busy} accessibilityRole="button">
                {adding.busy ? <ActivityIndicator color={colors.white} /> : <Text style={s.addBtnText}>Add</Text>}
              </Pressable>
            </View>
          ) : (
            <Pressable style={s.sheetOption} onPress={() => setAdding({ text: query.trim() || '' })} accessibilityRole="button">
              <Text style={[s.sheetOptionText, { color: colors.primary, fontWeight: '600' }]}>{`+ Add new ${(label || '').toLowerCase()}`}</Text>
            </Pressable>
          ))}
        {options.length === 0 ? (
          <Text style={s.sheetEmpty}>{emptyHint}</Text>
        ) : filteredOptions.length === 0 ? (
          <Text style={s.sheetEmpty}>No matching {(label || '').toLowerCase()} found</Text>
        ) : (
          <ScrollView keyboardShouldPersistTaps="handled">
            {filteredOptions.map(o => {
              const on = o === value;
              return (
                <Pressable
                  key={o}
                  style={s.sheetOption}
                  onPress={() => {
                    onChange(o);
                    close();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}>
                  <Text style={[s.sheetOptionText, on && { color: colors.primary, fontWeight: '600' }]}>{o}</Text>
                  {on && <Text style={s.sheetCheck}>✓</Text>}
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </Sheet>
    </View>
  );
}

// `future` = pick upcoming dates (delivery); default allows only today and earlier (bills, purchases).
// Android: the system date dialog. iOS has no dialog (the picker draws in place and reports every scroll),
// so there it is a calendar in a bottom sheet with Cancel / Done.
export function DateField({ label, required, error, style, value, onChange, future }: Common & { value: string | null; onChange: (iso: string) => void; future?: boolean }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(new Date());
  const show = () => {
    setDraft(value ? new Date(value) : new Date());
    setOpen(true);
  };
  return (
    <View style={[s.field, style]}>
      <Label text={label} required={required} />
      <Pressable style={[s.box, error && s.err]} onPress={show} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={[s.value, !value && s.placeholder]}>{value ? fmtDate(value) : 'Select date'}</Text>
        <Calendar width={20} height={20} />
      </Pressable>
      {Platform.OS === 'ios' ? (
        <Sheet visible={open} onClose={() => setOpen(false)}>
          <View style={s.dateBar}>
            <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button">
              <Text style={s.dateCancel}>Cancel</Text>
            </Pressable>
            <Text style={s.sheetTitle}>{label || 'Select date'}</Text>
            <Pressable
              onPress={() => {
                setOpen(false);
                onChange(draft.toISOString());
              }}
              hitSlop={10}
              accessibilityRole="button">
              <Text style={s.dateDone}>Done</Text>
            </Pressable>
          </View>
          <DateTimePicker
            value={draft}
            mode="date"
            display="inline"
            themeVariant="light"
            accentColor={colors.primary}
            minimumDate={future ? new Date() : undefined}
            maximumDate={future ? undefined : new Date()}
            onChange={(_, d) => d && setDraft(d)}
          />
        </Sheet>
      ) : open && (
        <DateTimePicker
          value={value ? new Date(value) : new Date()}
          mode="date"
          minimumDate={future ? new Date() : undefined}
          maximumDate={future ? undefined : new Date()}
          onChange={(e, d) => {
            setOpen(false);
            if (e.type === 'set' && d) onChange(d.toISOString());
          }}
        />
      )}
    </View>
  );
}

export function Checkbox({ label, value, onChange, size = 18 }: { label: string; value: boolean; onChange: (v: boolean) => void; size?: number }) {
  return (
    <Pressable style={s.check} onPress={() => onChange(!value)} accessibilityRole="checkbox" accessibilityState={{ checked: value }} hitSlop={6}>
      <View style={[s.checkBox, { width: size, height: size }, value && s.checkOn]}>
        {value && <Text style={s.tick}>✓</Text>}
      </View>
      <Text style={s.checkLabel}>{label}</Text>
    </Pressable>
  );
}

// Phone's camera app (android/.../CameraModule.kt): { uri: file://…, name, type } or null when cancelled.
const camera: { takePhoto(): Promise<Attachment | null>; shrinkImage(uri: string): Promise<Attachment> } | undefined = NativeModules.Camera;

export async function pickFile(imagesOnly = false): Promise<Attachment | null> {
  try {
    const [f] = await pick({ type: imagesOnly ? [types.images] : [types.images, types.pdf, types.zip] });
    const file = { name: f.name ?? 'file', uri: f.uri, type: f.type ?? null };
    // Photos are shrunk before upload (CameraModule.shrinkImage); if that fails, the original is used.
    if (camera && file.type?.startsWith('image/')) return await camera.shrinkImage(file.uri).catch(() => file);
    return file;
  } catch (e) {
    if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return null;
    throw e;
  }
}


// "Take Photo" or "Choose from Gallery" -> the image, or null when cancelled.
// anyFile: the second choice also allows PDFs ("Choose File") - used by document rows.
export function pickPhoto(title = 'Add photo', anyFile = false): Promise<Attachment | null> {
  return new Promise((ok, fail) => {
    const run = (f: () => Promise<Attachment | null>) => () => f().then(ok, fail);
    Alert.alert(title, undefined, [
      ...(camera ? [{ text: 'Take Photo', onPress: run(() => camera.takePhoto()) }] : []),
      { text: anyFile ? 'Choose File' : 'Choose from Gallery', onPress: run(() => pickFile(!anyFile)) },
      { text: 'Cancel', style: 'cancel' as const, onPress: () => ok(null) },
    ], { cancelable: true, onDismiss: () => ok(null) });
  });
}

// One "Upload File(s)" row: empty -> upload button; filled -> open preview box + remove with confirmation.
export function DocRow({ label, file, onChange }: { label: string; file?: Attachment; onChange: (f?: Attachment) => void }) {
  const [preview, setPreview] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const confirmDelete = () => {
    Alert.alert(
      'Delete Attachment',
      `Are you sure you want to delete the ${label} attachment?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onChange(undefined) },
      ],
      { cancelable: true },
    );
  };

  const isImg =
    file &&
    (file.type?.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|heic|svg)$/i.test(file.uri || file.name || '') ||
      !(file.name || '').toLowerCase().endsWith('.pdf'));

  return (
    <View style={s.docRow}>
      <Upload width={24} height={24} />
      <Text style={s.docLabel} numberOfLines={1}>
        {label}
      </Text>
      {file ? (
        <>
          <Pressable
            onPress={() => setPreview(true)}
            style={s.docOpenBox}
            accessibilityRole="button"
            accessibilityLabel={`View ${label} full size`}>
            {isImg ? (
              <Image source={src(file.uri)} style={s.docThumb} resizeMode="cover" />
            ) : (
              <View style={s.pdfThumb}>
                <Text style={s.pdfText}>PDF</Text>
              </View>
            )}
          </Pressable>
          <Pressable
            onPress={confirmDelete}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${label}`}>
            <Trash width={20} height={20} />
          </Pressable>
          <Modal visible={preview} transparent animationType="fade" onRequestClose={() => setPreview(false)}>
            <Pressable style={s.previewScrim} onPress={() => setPreview(false)}>
              <View style={s.modalCloseBtn}>
                <Text style={s.modalCloseText}>✕</Text>
              </View>
              {isImg ? (
                <Image source={src(file.uri)} style={s.previewImg} resizeMode="contain" />
              ) : (
                <Text style={{ color: colors.white }}>{file.name}</Text>
              )}
            </Pressable>
          </Modal>
        </>
      ) : (
        <>
          <Pressable
            style={s.uploadBtn}
            onPress={() => setPickerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Upload ${label}`}>
            <Text style={s.uploadBtnText}>Upload File(s)</Text>
          </Pressable>
          <MediaPickerModal
            visible={pickerOpen}
            onClose={() => setPickerOpen(false)}
            onPick={onChange}
            imagesOnly={false}
          />
        </>
      )}
    </View>
  );
}

function GalleryIcon({ color = '#8B2844', size = 22 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="2.5" y="3.5" width="19" height="17" rx="3.5" fill={color} />
      <Circle cx="8" cy="8.5" r="1.6" fill="#FDF2F4" />
      <Path d="M4.5 17.5L9.5 11.5L13.5 15.5L16 13L19.5 17.5H4.5Z" fill="#FDF2F4" />
    </Svg>
  );
}

function ApertureIcon({ color = '#8B2844', size = 22 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.5" stroke={color} strokeWidth="1.8" />
      <Path d="M14.31 8L20.05 17.94" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M9.69 8H21.21" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M7.38 12L13.12 2.06" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M9.69 16L3.95 6.06" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M14.31 16H2.79" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <Path d="M16.62 12L10.88 21.94" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    </Svg>
  );
}

// "CHOOSE A MEDIA" popup modal matching Figma / reference design
export function MediaPickerModal({
  visible,
  onClose,
  onPick,
  imagesOnly = false,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (file: Attachment) => void;
  imagesOnly?: boolean;
}) {
  const chooseGallery = async () => {
    onClose();
    try {
      const f = await pickFile(imagesOnly);
      if (f) onPick(f);
    } catch (e) {
      showError(e, 'Could not add file');
    }
  };

  const chooseCamera = async () => {
    onClose();
    try {
      if (camera) {
        const f = await camera.takePhoto();
        if (f) onPick(f);
      } else {
        const f = await pickFile(imagesOnly);
        if (f) onPick(f);
      }
    } catch (e) {
      showError(e, 'Could not take photo');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.mediaScrim} onPress={onClose}>
        <Pressable style={s.mediaCard} onPress={e => e.stopPropagation()}>
          <Text style={s.mediaTitle}>CHOOSE A MEDIA</Text>

          <Pressable style={s.mediaBtn} onPress={chooseGallery} accessibilityRole="button">
            <GalleryIcon color="#8B2844" size={22} />
            <Text style={s.mediaBtnText}>From Gallery</Text>
          </Pressable>

          <Pressable style={[s.mediaBtn, { marginTop: 12 }]} onPress={chooseCamera} accessibilityRole="button">
            <ApertureIcon color="#8B2844" size={22} />
            <Text style={s.mediaBtnText}>From Camera</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  section: { backgroundColor: colors.white, borderRadius: 12, padding: 12, gap: 16 },
  sectionHead: { borderBottomWidth: 0.5, borderBottomColor: colors.primary, paddingVertical: 8 },
  sectionTitle: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: '#000', textTransform: 'uppercase' },
  field: { flex: 1, gap: 8 },
  label: { fontSize: 12, color: colors.muted },
  box: { minHeight: 46, borderRadius: 8, borderWidth: 1, borderColor: LINE, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  tint: { backgroundColor: '#f4f7ff', borderColor: '#f4f7ff' },
  multi: { minHeight: 72, alignItems: 'flex-start', paddingVertical: 10 },
  active: { borderColor: colors.primary },
  err: { borderColor: ERR },
  input: { flex: 1, fontSize: 14, fontWeight: '500', color: '#000', paddingVertical: 12 },
  value: { flex: 1, fontSize: 14, fontWeight: '500', color: '#000' },
  placeholder: { color: '#9ca3af' },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 8 },
  addBtn: { height: 46, paddingHorizontal: 18, borderRadius: 8, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  addBtnText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.refInk },
  dateBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  dateCancel: { fontSize: 16, color: colors.gray },
  dateDone: { fontSize: 16, fontWeight: '700', color: colors.primary },
  sheetEmpty: { fontSize: 14, color: colors.gray, paddingVertical: 24, textAlign: 'center' },
  sheetOption: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.divider },
  sheetOptionText: { flex: 1, fontSize: 16, color: colors.refInk },
  sheetCheck: { fontSize: 16, fontWeight: '700', color: colors.primary },
  check: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkBox: { borderRadius: 3, borderWidth: 1, borderColor: colors.gray, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { color: colors.white, fontSize: 12, fontWeight: '700' },
  checkLabel: { fontSize: 13, color: colors.gray },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  docLabel: { flex: 1, fontSize: 14, fontWeight: '500', color: colors.ink },
  uploadBtn: { backgroundColor: '#e3eaff', borderWidth: 0.5, borderColor: '#1849d6', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4 },
  uploadBtnText: { fontSize: 10, lineHeight: 18, fontWeight: '500', color: '#1849d6' },
  uploaded: { backgroundColor: '#12aa12', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4 },
  uploadedText: { fontSize: 10, lineHeight: 18, fontWeight: '500', color: colors.white },
  docOpenBox: {
    width: 56,
    height: 56,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d6e2fb',
    backgroundColor: '#f4f7ff',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  docThumb: {
    width: '100%',
    height: '100%',
  },
  pdfThumb: {
    width: '100%',
    height: '100%',
    backgroundColor: '#fee2e2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pdfText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#dc2626',
    letterSpacing: 0.5,
  },
  previewScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', alignItems: 'center', justifyContent: 'center' },
  previewImg: { width: '90%', height: '80%' },
  modalCloseBtn: {
    position: 'absolute',
    top: 40,
    right: 20,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  modalCloseText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 20,
  },
  mediaScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  mediaCard: { width: '100%', maxWidth: 330, backgroundColor: colors.white, borderRadius: 20, paddingVertical: 26, paddingHorizontal: 22, alignItems: 'stretch', elevation: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12 },
  mediaTitle: { fontSize: 18, fontWeight: '700', color: '#1F2937', textAlign: 'center', letterSpacing: 0.5, marginBottom: 20 },
  mediaBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FDF2F4', borderWidth: 1, borderColor: '#FCE7EB', borderRadius: 28, paddingVertical: 14, paddingHorizontal: 22, gap: 14 },
  mediaBtnText: { fontSize: 16, fontWeight: '600', color: '#7A283C' },
});
