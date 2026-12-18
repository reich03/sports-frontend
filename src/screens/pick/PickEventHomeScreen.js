import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator,
  RefreshControl, StatusBar, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import pickEventService from '../../services/pickEvent.service';
import { useTheme } from '../../context/ThemeContext';
import { useThemeColors } from '../../hooks/useThemeColors';
import { BASE_URL } from '../../constants/config';
import { sortMatchesForPlay } from '../../utils/predictions';
import StatusModal from '../../components/StatusModal';

const getLogo = (team) => {
  if (!team?.logo) return null;
  if (team.logo.startsWith('file://') || team.logo.startsWith('http')) return team.logo;
  return `${BASE_URL}${team.logo}`;
};

const formatDate = (d) =>
  new Date(d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const formatTime = (d) =>
  new Date(d).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

export default function PickEventHomeScreen({ navigation, route }) {
  const { eventId } = route.params;
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const { palette } = useTheme();
  const styles = useMemo(() => createStyles(C), [C]);

  const [event, setEvent] = useState(null);
  const [matches, setMatches] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [tab, setTab] = useState('matches');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusModal, setStatusModal] = useState({ visible: false, type: 'error', title: '', message: '' });

  const load = useCallback(async () => {
    try {
      const [ev, mt, lb] = await Promise.all([
        pickEventService.getEvent(eventId),
        pickEventService.getMatches(eventId),
        pickEventService.getLeaderboard(eventId).catch(() => ({ data: { data: [] } })),
      ]);
      setEvent(ev.data?.data || null);
      const raw = mt.data?.data || [];
      setMatches(sortMatchesForPlay(raw.map((m) => ({
        ...m,
        user_prediction: m.user_prediction,
      }))));
      setLeaderboard(lb.data?.data || []);
    } catch (err) {
      if (err.response?.status === 403) {
        navigation.replace('PickEventsList');
        return;
      }
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventId, navigation]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pickWinner = async (match, teamId) => {
    if (match.predictions_closed) {
      setStatusModal({
        visible: true,
        type: 'warning',
        title: 'Cerrado',
        message: 'Ya no puedes modificar esta predicción. El partido llegó a su hora límite.',
      });
      return;
    }
    try {
      await pickEventService.predictMatch(eventId, match.id, teamId);
      load();
    } catch (err) {
      setStatusModal({
        visible: true,
        type: 'error',
        title: 'No se pudo guardar',
        message: err.response?.data?.message || 'Intenta de nuevo',
      });
    }
  };

  const renderMatch = ({ item }) => {
    const picked = item.user_prediction?.picked_team_id;
    const closed = item.predictions_closed || item.status === 'finished';
    const homeLogo = getLogo(item.home_team);
    const awayLogo = getLogo(item.away_team);
    return (
      <View style={styles.card}>
        <Text style={styles.round}>{item.round_name || 'Partido'} · {formatDate(item.match_date)} {formatTime(item.match_date)}</Text>
        <View style={styles.teamsRow}>
          <TouchableOpacity
            style={[styles.teamPick, picked === item.home_team_id && styles.teamPickActive]}
            disabled={closed}
            onPress={() => pickWinner(item, item.home_team_id)}
          >
            {homeLogo ? <Image source={{ uri: homeLogo }} style={styles.logo} /> : <Ionicons name="shield" size={28} color={C.primary} />}
            <Text style={styles.teamName} numberOfLines={2}>{item.home_team?.name}</Text>
            <Text style={styles.pickHint}>{picked === item.home_team_id ? 'Tu elección' : 'Gana local'}</Text>
          </TouchableOpacity>
          <Text style={styles.vs}>VS</Text>
          <TouchableOpacity
            style={[styles.teamPick, picked === item.away_team_id && styles.teamPickActive]}
            disabled={closed}
            onPress={() => pickWinner(item, item.away_team_id)}
          >
            {awayLogo ? <Image source={{ uri: awayLogo }} style={styles.logo} /> : <Ionicons name="shield" size={28} color={C.primary} />}
            <Text style={styles.teamName} numberOfLines={2}>{item.away_team?.name}</Text>
            <Text style={styles.pickHint}>{picked === item.away_team_id ? 'Tu elección' : 'Gana visitante'}</Text>
          </TouchableOpacity>
        </View>
        {item.status === 'finished' ? (
          <Text style={styles.result}>
            Ganó {item.winner_team?.name || '—'}
            {item.user_prediction ? ` · ${item.user_prediction.points_earned || 0} pts` : ''}
          </Text>
        ) : closed ? (
          <Text style={styles.closed}>Predicción cerrada</Text>
        ) : (
          <Text style={styles.open}>Puedes cambiar tu elección hasta la hora del partido</Text>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={C.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle={palette.statusBar} backgroundColor={C.background} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={C.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>{event?.name || 'Evento'}</Text>
          <Text style={styles.headerSub}>{event?.sport?.name || 'Multideporte'} · 2 pts si aciertas</Text>
        </View>
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity style={[styles.tab, tab === 'matches' && styles.tabActive]} onPress={() => setTab('matches')}>
          <Text style={[styles.tabText, tab === 'matches' && styles.tabTextActive]}>Partidos</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'table' && styles.tabActive]} onPress={() => setTab('table')}>
          <Text style={[styles.tabText, tab === 'table' && styles.tabTextActive]}>Tabla</Text>
        </TouchableOpacity>
      </View>

      {tab === 'matches' ? (
        <FlatList
          data={matches}
          keyExtractor={(m) => m.id}
          renderItem={renderMatch}
          contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.accent} />}
          ListEmptyComponent={<Text style={styles.empty}>Aún no hay partidos cargados</Text>}
        />
      ) : (
        <FlatList
          data={leaderboard}
          keyExtractor={(row) => row.id}
          contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32 }}
          renderItem={({ item, index }) => (
            <View style={styles.lbRow}>
              <Text style={styles.lbPos}>{index + 1}</Text>
              <Text style={styles.lbName}>{item.user?.username || 'Usuario'}</Text>
              <Text style={styles.lbPts}>{item.total_points || 0} pts</Text>
            </View>
          )}
          ListEmptyComponent={<Text style={styles.empty}>Todavía no hay participantes</Text>}
        />
      )}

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
}

const createStyles = (C) => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12 },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { color: C.text, fontSize: 17, fontWeight: '800' },
  headerSub: { color: C.textSecondary, fontSize: 12, marginTop: 2 },
  tabs: { flexDirection: 'row', paddingHorizontal: 12, gap: 8, marginBottom: 8 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 20, alignItems: 'center', borderWidth: 1, borderColor: `${C.primary}44` },
  tabActive: { backgroundColor: `${C.primary}18`, borderColor: C.primary },
  tabText: { color: C.textSecondary, fontWeight: '700' },
  tabTextActive: { color: C.primary },
  card: { backgroundColor: C.cardDark, borderRadius: 16, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: `${C.primary}18` },
  round: { color: C.textSecondary, fontSize: 11, marginBottom: 10 },
  teamsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  teamPick: { flex: 1, alignItems: 'center', padding: 10, borderRadius: 14, borderWidth: 1, borderColor: `${C.primary}22` },
  teamPickActive: { borderColor: C.primary, backgroundColor: `${C.primary}18` },
  logo: { width: 42, height: 42, marginBottom: 6 },
  teamName: { color: C.text, fontWeight: '700', fontSize: 12, textAlign: 'center' },
  pickHint: { color: C.primary, fontSize: 10, marginTop: 4, fontWeight: '700' },
  vs: { color: C.textSecondary, fontWeight: '900' },
  result: { color: C.primary, marginTop: 10, fontWeight: '700', fontSize: 12 },
  closed: { color: C.textSecondary, marginTop: 10, fontSize: 12 },
  open: { color: C.textSecondary, marginTop: 10, fontSize: 11 },
  empty: { color: C.textSecondary, textAlign: 'center', marginTop: 40 },
  lbRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, backgroundColor: C.cardDark, marginBottom: 8 },
  lbPos: { width: 28, color: C.primary, fontWeight: '800' },
  lbName: { flex: 1, color: C.text, fontWeight: '700' },
  lbPts: { color: C.primary, fontWeight: '800' },
});
