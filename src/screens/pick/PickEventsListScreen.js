import React, { useState, useCallback, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator,
  RefreshControl, StatusBar, TextInput, Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import pickEventService from '../../services/pickEvent.service';
import { useTheme } from '../../context/ThemeContext';
import { useThemeColors } from '../../hooks/useThemeColors';
import StatusModal from '../../components/StatusModal';

const formatDate = (d) =>
  new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

export default function PickEventsListScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const C = useThemeColors();
  const { palette } = useTheme();
  const styles = useMemo(() => createStyles(C), [C]);

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [code, setCode] = useState('');
  const [joinVisible, setJoinVisible] = useState(false);
  const [statusModal, setStatusModal] = useState({ visible: false, type: 'error', title: '', message: '' });

  const load = useCallback(async () => {
    try {
      const res = await pickEventService.listEvents();
      setEvents(res.data?.data?.events || []);
    } catch (err) {
      console.error('Error cargando eventos:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openEvent = async (event) => {
    try {
      if (!event.joined) {
        if (event.type === 'private') {
          setJoinVisible(true);
          return;
        }
        await pickEventService.joinEvent(event.id);
      }
      navigation.navigate('PickEventHome', { eventId: event.id });
    } catch (err) {
      if (err.response?.data?.code === 'PICK_EVENT_PRIVATE') {
        setJoinVisible(true);
        return;
      }
      setStatusModal({
        visible: true,
        type: 'error',
        title: 'No se pudo entrar',
        message: err.response?.data?.message || 'Intenta de nuevo',
      });
    }
  };

  const joinByCode = async () => {
    try {
      const res = await pickEventService.joinByCode(code.trim());
      setJoinVisible(false);
      setCode('');
      const eventId = res.data?.data?.event_id;
      if (eventId) navigation.navigate('PickEventHome', { eventId });
      else load();
    } catch (err) {
      setStatusModal({
        visible: true,
        type: 'error',
        title: 'Código inválido',
        message: err.response?.data?.message || 'Revisa el código e intenta de nuevo',
      });
    }
  };

  const renderCard = ({ item }) => (
    <TouchableOpacity style={styles.card} onPress={() => openEvent(item)} activeOpacity={0.85}>
      <View style={styles.cardTop}>
        <Text style={styles.sport}>{item.sport?.name || 'Multideporte'}</Text>
        <Text style={styles.status}>{item.status === 'finished' ? 'Finalizado' : item.joined ? 'Unido' : 'Disponible'}</Text>
      </View>
      <Text style={styles.name}>{item.name}</Text>
      <Text style={styles.meta}>{formatDate(item.start_date)} — {formatDate(item.end_date)}</Text>
      <Text style={styles.meta}>{item.matches_count || 0} partidos · {item.points_per_hit || 2} pts por acierto</Text>
      <View style={styles.cta}>
        <Text style={styles.ctaText}>{item.joined ? 'Ver partidos' : 'Entrar y jugar'}</Text>
        <Ionicons name="chevron-forward" size={16} color={C.primary} />
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle={palette.statusBar} backgroundColor={C.background} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={C.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Eventos de una sola opción</Text>
        <TouchableOpacity onPress={() => setJoinVisible(true)} style={styles.backBtn}>
          <Ionicons name="key-outline" size={20} color={C.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.rules}>
        <Text style={styles.rulesTitle}>Reglas</Text>
        <Text style={styles.rule}>• Solo se elige una opción: gana local o gana visitante. En estos deportes no hay empate.</Text>
        <Text style={styles.rule}>• El formulario es híbrido: sirve para fechas concretas y también para torneos con fase eliminatoria.</Text>
        <Text style={styles.rule}>• Si aciertas quién gana, recibes 2 puntos.</Text>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={C.accent} /></View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(item) => item.id}
          renderItem={renderCard}
          contentContainerStyle={{ padding: 14, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={C.accent} />}
          ListEmptyComponent={(
            <View style={styles.center}>
              <Text style={styles.empty}>Todavía no hay eventos publicados</Text>
            </View>
          )}
        />
      )}

      <Modal visible={joinVisible} transparent animationType="fade" onRequestClose={() => setJoinVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Unirse con código</Text>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={setCode}
              placeholder="Código del evento"
              placeholderTextColor={C.textSecondary}
              autoCapitalize="characters"
            />
            <TouchableOpacity style={styles.saveBtn} onPress={joinByCode}>
              <Text style={styles.saveBtnText}>Unirme</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setJoinVisible(false)}>
              <Text style={styles.cancel}>Cancelar</Text>
            </TouchableOpacity>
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
}

const createStyles = (C) => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12 },
  backBtn: { width: 40, height: 40, justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', color: C.text, fontSize: 16, fontWeight: '800' },
  rules: { marginHorizontal: 14, marginBottom: 8, padding: 12, borderRadius: 14, backgroundColor: C.cardDark, borderWidth: 1, borderColor: `${C.primary}22` },
  rulesTitle: { color: C.text, fontWeight: '800', marginBottom: 6 },
  rule: { color: C.textSecondary, fontSize: 12, marginBottom: 4, lineHeight: 17 },
  card: { backgroundColor: C.cardDark, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: `${C.primary}18` },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  sport: { color: C.primary, fontWeight: '700', fontSize: 12 },
  status: { color: C.textSecondary, fontSize: 11, fontWeight: '700' },
  name: { color: C.text, fontSize: 16, fontWeight: '800' },
  meta: { color: C.textSecondary, fontSize: 12, marginTop: 4 },
  cta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: `${C.primary}18` },
  ctaText: { color: C.primary, fontWeight: '700' },
  empty: { color: C.textSecondary },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 },
  modalCard: { backgroundColor: C.cardDark, borderRadius: 16, padding: 18 },
  modalTitle: { color: C.text, fontWeight: '800', fontSize: 16, marginBottom: 12 },
  input: { borderWidth: 1, borderColor: `${C.primary}33`, borderRadius: 12, color: C.text, padding: 12, marginBottom: 12 },
  saveBtn: { backgroundColor: C.primary, borderRadius: 12, padding: 12, alignItems: 'center' },
  saveBtnText: { color: C.onAccent, fontWeight: '800' },
  cancel: { color: C.textSecondary, textAlign: 'center', marginTop: 12 },
});
