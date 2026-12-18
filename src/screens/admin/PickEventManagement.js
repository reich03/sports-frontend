import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  RefreshControl, Modal, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../../constants/theme';
import AdminHeader from '../../components/admin/AdminHeader';
import StatusModal from '../../components/StatusModal';
import pickEventService from '../../services/pickEvent.service';
import { sportService, teamService } from '../../services';

const PickEventManagement = ({ navigation }) => {
  const [events, setEvents] = useState([]);
  const [sports, setSports] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState(null);
  const [matches, setMatches] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showMatch, setShowMatch] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusModal, setStatusModal] = useState({ visible: false, type: 'success', title: '', message: '' });
  const [form, setForm] = useState({
    name: '', description: '', sport_id: '', type: 'public', access_code: '',
    start_date: '', end_date: '',
  });
  const [matchForm, setMatchForm] = useState({
    home_team_id: '', away_team_id: '', match_date: '', round_name: '',
  });
  const [selectedTeamIds, setSelectedTeamIds] = useState([]);

  const show = (type, title, message) => setStatusModal({ visible: true, type, title, message });

  const load = useCallback(async () => {
    try {
      const [ev, sp, tm] = await Promise.all([
        pickEventService.listEvents(),
        sportService.getAllSports(),
        teamService.getAllTeams(),
      ]);
      setEvents(ev.data?.data?.events || []);
      setSports(sp.data?.sports || []);
      setTeams(tm.data?.teams || tm.data?.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openEvent = async (event) => {
    setSelected(event);
    setSelectedTeamIds((event.teams || []).map((t) => t.id));
    try {
      const [detail, mt] = await Promise.all([
        pickEventService.getEvent(event.id),
        pickEventService.getMatches(event.id),
      ]);
      const full = detail.data?.data || event;
      setSelected(full);
      setSelectedTeamIds((full.teams || []).map((t) => t.id));
      setMatches(mt.data?.data || []);
    } catch (err) {
      show('error', 'Error', 'No se pudo abrir el evento');
    }
  };

  const handleCreate = async () => {
    if (!form.name || !form.sport_id || !form.start_date || !form.end_date) {
      show('warning', 'Faltan datos', 'Nombre, deporte y fechas son obligatorios');
      return;
    }
    setSaving(true);
    try {
      await pickEventService.createEvent({
        ...form,
        start_date: new Date(form.start_date).toISOString(),
        end_date: new Date(form.end_date).toISOString(),
        points_per_hit: 2,
      });
      setShowCreate(false);
      setForm({ name: '', description: '', sport_id: '', type: 'public', access_code: '', start_date: '', end_date: '' });
      await load();
      show('success', 'Evento creado', 'Ahora agrega equipos y jornadas');
    } catch (err) {
      show('error', 'Error', err.response?.data?.message || 'No se pudo crear');
    } finally {
      setSaving(false);
    }
  };

  const toggleTeam = (teamId) => {
    setSelectedTeamIds((prev) => (prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]));
  };

  const saveTeams = async () => {
    try {
      await pickEventService.setTeams(selected.id, selectedTeamIds);
      show('success', 'Equipos guardados', 'Ya puedes crear partidos con esos equipos');
      openEvent(selected);
    } catch (err) {
      show('error', 'Error', err.response?.data?.message || 'No se pudieron guardar los equipos');
    }
  };

  const createMatch = async () => {
    if (!matchForm.home_team_id || !matchForm.away_team_id || !matchForm.match_date) {
      show('warning', 'Faltan datos', 'Elige local, visitante y fecha');
      return;
    }
    try {
      await pickEventService.createMatch(selected.id, {
        ...matchForm,
        match_date: new Date(matchForm.match_date).toISOString(),
      });
      setShowMatch(false);
      setMatchForm({ home_team_id: '', away_team_id: '', match_date: '', round_name: '' });
      openEvent(selected);
    } catch (err) {
      show('error', 'Error', err.response?.data?.message || 'No se pudo crear el partido');
    }
  };

  const setWinner = async (match, teamId) => {
    try {
      await pickEventService.submitResult(selected.id, match.id, teamId);
      openEvent(selected);
      show('success', 'Resultado guardado', 'Se asignaron 2 puntos a quienes acertaron');
    } catch (err) {
      show('error', 'Error', err.response?.data?.message || 'No se pudo guardar el resultado');
    }
  };

  const sportTeams = teams.filter((t) => !selected?.sport_id || t.sport_id === selected.sport_id);
  const eventTeams = (selected?.teams || []).length ? selected.teams : sportTeams.filter((t) => selectedTeamIds.includes(t.id));

  return (
    <View style={styles.container}>
      <AdminHeader title="Eventos 1 opción" subtitle="Multideporte: elige quién gana" onBack={() => navigation.goBack()} />
      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: 40 }} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 80 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        >
          {events.map((event) => (
            <TouchableOpacity key={event.id} style={styles.card} onPress={() => openEvent(event)}>
              <Text style={styles.cardTitle}>{event.name}</Text>
              <Text style={styles.cardMeta}>{event.sport?.name} · {event.status} · {event.matches_count || 0} partidos</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      <TouchableOpacity style={styles.fab} onPress={() => setShowCreate(true)}>
        <Ionicons name="add" size={28} color="#005d2c" />
      </TouchableOpacity>

      <Modal visible={showCreate} animationType="slide" transparent>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Nuevo evento</Text>
            <ScrollView>
              {['name', 'description', 'start_date', 'end_date', 'access_code'].map((key) => (
                <TextInput
                  key={key}
                  style={styles.input}
                  placeholder={key === 'start_date' || key === 'end_date' ? `${key} YYYY-MM-DD HH:mm` : key}
                  placeholderTextColor={COLORS.textSecondary}
                  value={form[key]}
                  onChangeText={(v) => setForm((p) => ({ ...p, [key]: v }))}
                />
              ))}
              <Text style={styles.label}>Deporte</Text>
              <ScrollView horizontal>
                {sports.map((s) => (
                  <TouchableOpacity key={s.id} style={[styles.chip, form.sport_id === s.id && styles.chipActive]} onPress={() => setForm((p) => ({ ...p, sport_id: s.id }))}>
                    <Text style={styles.chipText}>{s.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <View style={styles.row}>
                {['public', 'private'].map((t) => (
                  <TouchableOpacity key={t} style={[styles.chip, form.type === t && styles.chipActive]} onPress={() => setForm((p) => ({ ...p, type: t }))}>
                    <Text style={styles.chipText}>{t === 'public' ? 'Público' : 'Privado'}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity style={styles.saveBtn} onPress={handleCreate} disabled={saving}>
                <Text style={styles.saveText}>{saving ? 'Guardando...' : 'Crear evento'}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setShowCreate(false)}><Text style={styles.cancel}>Cerrar</Text></TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={!!selected} animationType="slide" transparent>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>{selected?.name}</Text>
            <ScrollView>
              <Text style={styles.label}>Equipos del evento</Text>
              {sportTeams.map((team) => (
                <TouchableOpacity key={team.id} style={styles.teamRow} onPress={() => toggleTeam(team.id)}>
                  <Ionicons name={selectedTeamIds.includes(team.id) ? 'checkbox' : 'square-outline'} size={20} color={COLORS.primary} />
                  <Text style={styles.teamName}>{team.name}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity style={styles.saveBtn} onPress={saveTeams}>
                <Text style={styles.saveText}>Guardar equipos</Text>
              </TouchableOpacity>

              <Text style={[styles.label, { marginTop: 16 }]}>Partidos / jornadas</Text>
              {matches.map((match) => (
                <View key={match.id} style={styles.matchCard}>
                  <Text style={styles.cardTitle}>{match.home_team?.name} vs {match.away_team?.name}</Text>
                  <Text style={styles.cardMeta}>{match.round_name || 'Jornada'} · {match.status}</Text>
                  {match.status !== 'finished' ? (
                    <View style={styles.row}>
                      <TouchableOpacity style={styles.chip} onPress={() => setWinner(match, match.home_team_id)}>
                        <Text style={styles.chipText}>Gana local</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.chip} onPress={() => setWinner(match, match.away_team_id)}>
                        <Text style={styles.chipText}>Gana visitante</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <Text style={styles.cardMeta}>Ganador: {match.winner_team?.name}</Text>
                  )}
                </View>
              ))}
              <TouchableOpacity style={styles.saveBtn} onPress={() => setShowMatch(true)}>
                <Text style={styles.saveText}>Agregar partido</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setSelected(null)}><Text style={styles.cancel}>Cerrar</Text></TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={showMatch} animationType="slide" transparent>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Nuevo partido</Text>
            <TextInput
              style={styles.input}
              placeholder="Jornada o fase (ej. Jornada 1, Octavos)"
              placeholderTextColor={COLORS.textSecondary}
              value={matchForm.round_name}
              onChangeText={(v) => setMatchForm((p) => ({ ...p, round_name: v }))}
            />
            <TextInput
              style={styles.input}
              placeholder="Fecha YYYY-MM-DD HH:mm"
              placeholderTextColor={COLORS.textSecondary}
              value={matchForm.match_date}
              onChangeText={(v) => setMatchForm((p) => ({ ...p, match_date: v }))}
            />
            <Text style={styles.label}>Local</Text>
            <ScrollView horizontal>
              {eventTeams.map((t) => (
                <TouchableOpacity key={`h-${t.id}`} style={[styles.chip, matchForm.home_team_id === t.id && styles.chipActive]} onPress={() => setMatchForm((p) => ({ ...p, home_team_id: t.id }))}>
                  <Text style={styles.chipText}>{t.short_name || t.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={styles.label}>Visitante</Text>
            <ScrollView horizontal>
              {eventTeams.map((t) => (
                <TouchableOpacity key={`a-${t.id}`} style={[styles.chip, matchForm.away_team_id === t.id && styles.chipActive]} onPress={() => setMatchForm((p) => ({ ...p, away_team_id: t.id }))}>
                  <Text style={styles.chipText}>{t.short_name || t.name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.saveBtn} onPress={createMatch}>
              <Text style={styles.saveText}>Crear partido</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowMatch(false)}><Text style={styles.cancel}>Cerrar</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>

      <StatusModal
        visible={statusModal.visible}
        type={statusModal.type}
        title={statusModal.title}
        message={statusModal.message}
        primaryButtonText="Aceptar"
        onPrimaryPress={() => setStatusModal((p) => ({ ...p, visible: false }))}
        onClose={() => setStatusModal((p) => ({ ...p, visible: false }))}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0e14' },
  card: { backgroundColor: '#151b24', borderRadius: 14, padding: 14, marginBottom: 10 },
  cardTitle: { color: '#fff', fontWeight: '800', fontSize: 15 },
  cardMeta: { color: '#9aa4b2', marginTop: 4, fontSize: 12 },
  fab: { position: 'absolute', right: 20, bottom: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modal: { backgroundColor: '#151b24', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, maxHeight: '90%' },
  modalTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginBottom: 12 },
  input: { borderWidth: 1, borderColor: '#2a3340', borderRadius: 10, color: '#fff', padding: 10, marginBottom: 8 },
  label: { color: '#fff', fontWeight: '700', marginVertical: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: '#1f2733', marginRight: 8, marginBottom: 8 },
  chipActive: { backgroundColor: COLORS.primary },
  chipText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  saveBtn: { backgroundColor: COLORS.primary, borderRadius: 12, padding: 12, alignItems: 'center', marginTop: 10 },
  saveText: { color: '#005d2c', fontWeight: '800' },
  cancel: { color: '#9aa4b2', textAlign: 'center', marginTop: 12, marginBottom: 20 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  teamName: { color: '#fff' },
  matchCard: { backgroundColor: '#10161f', borderRadius: 12, padding: 10, marginBottom: 8 },
});

export default PickEventManagement;
