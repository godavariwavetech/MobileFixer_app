// Shop Notes (More → Shop Notes): the shop's own reminders. No Figma frame; built in the app's style.
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStack } from '../../App';
import { createNote, deleteNote, getNotes, Note, updateNote } from '../api';
import { Button } from '../components/Button';
import { RoundHeader } from '../components/ui';
import { when } from '../format';
import { showError, showSuccess } from '../notify';
import { colors } from '../theme';
import { bs, Footer } from './bill/shared';
import Search from '../assets/chat/search.svg';
import PlusWhite from '../assets/tech/plus-white.svg';

export function NotesScreen({ navigation }: NativeStackScreenProps<RootStack, 'Notes'>) {
  const [notes, setNotes] = useState<Note[]>();
  const [q, setQ] = useState('');

  useFocusEffect(
    useCallback(() => {
      getNotes().then(setNotes).catch(e => showError(e, 'Could not load notes'));
    }, []),
  );

  const needle = q.trim().toLowerCase();
  const shown = (notes ?? []).filter(n => !needle || `${n.title} ${n.body}`.toLowerCase().includes(needle));

  return (
    <View style={bs.screen}>
      <RoundHeader title="Shop Notes" onBack={navigation.goBack}>
        <View style={bs.search}>
          <Search width={20} height={20} />
          <TextInput style={bs.searchInput} value={q} onChangeText={setQ} placeholder="Search notes" placeholderTextColor="#9ca3af" />
        </View>
      </RoundHeader>
      {!notes ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          {shown.length === 0 && <Text style={bs.empty}>{notes.length ? 'No notes match.' : 'No notes yet. Keep supplier numbers, pending orders or anything to remember.'}</Text>}
          {shown.map(n => (
            <Pressable key={n.id} style={s.note} onPress={() => navigation.navigate('NoteEdit', { note: n })} accessibilityRole="button">
              <Text style={bs.name15} numberOfLines={1}>
                {n.title}
              </Text>
              {!!n.body && (
                <Text style={s.body} numberOfLines={3}>
                  {n.body}
                </Text>
              )}
              <Text style={bs.small}>{when(n.updatedAt)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <Footer>
        <Pressable style={s.primary} onPress={() => navigation.navigate('NoteEdit', {})} accessibilityRole="button">
          <PlusWhite width={20} height={20} />
          <Text style={s.primaryText}>New Note</Text>
        </Pressable>
      </Footer>
    </View>
  );
}

export function NoteEditScreen({ navigation, route }: NativeStackScreenProps<RootStack, 'NoteEdit'>) {
  const note = route.params?.note;
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!title.trim() && !body.trim()) return showError(new Error('Write a title or a note.'), 'Empty note');
    setSaving(true);
    try {
      if (note) await updateNote(note.id, { title, body });
      else await createNote({ title, body });
      navigation.goBack();
      showSuccess(note ? 'Note updated' : 'Note saved');
    } catch (e) {
      showError(e, 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete note?', `"${note!.title}" will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          deleteNote(note!.id)
            .then(() => {
              navigation.goBack();
              showSuccess('Note deleted');
            })
            .catch(e => showError(e, 'Could not delete')),
      },
    ]);

  return (
    <View style={bs.screen}>
      <RoundHeader title={note ? 'Edit Note' : 'New Note'} onBack={navigation.goBack} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView contentContainerStyle={bs.body} keyboardShouldPersistTaps="handled">
          <View style={[bs.card, { padding: 14, gap: 10 }]}>
            <TextInput style={s.title} value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor="#9ca3af" maxLength={120} accessibilityLabel="Title" />
            <View style={{ height: 1, backgroundColor: colors.divider }} />
            <TextInput style={s.input} value={body} onChangeText={setBody} placeholder="Write your note…" placeholderTextColor="#9ca3af" multiline textAlignVertical="top" accessibilityLabel="Note" />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
      <Footer row={!!note}>
        {note && <Button kind="dangerOutline" title="Delete" onPress={remove} style={{ ...bs.btn, flex: 1 }} />}
        <Button title="Save Note" onPress={save} loading={saving} style={{ ...bs.btn, flex: note ? 2 : undefined }} />
      </Footer>
    </View>
  );
}

const s = StyleSheet.create({
  note: { backgroundColor: colors.white, borderRadius: 16, padding: 14, gap: 6 },
  body: { fontSize: 13, lineHeight: 19, color: colors.refInk },
  title: { fontSize: 17, fontWeight: '700', color: colors.refInk, padding: 0 },
  input: { minHeight: 220, fontSize: 15, lineHeight: 22, color: colors.refInk, padding: 0 },
  primary: { height: 52, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { fontSize: 16, fontWeight: '600', color: colors.white },
});
