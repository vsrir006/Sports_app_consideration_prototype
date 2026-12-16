import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Game, SPORT_COLORS, sportColors, SportType, Timeframe } from '@/constants/mockData';
import { useGames } from '@/context/GamesContext';

const SPORTS: ('All' | SportType)[] = [
  'All',
  'Basketball',
  'Soccer',
  'Tennis',
  'Volleyball',
];

const TIMEFRAMES: ('All' | Timeframe)[] = ['All', 'Today', 'This Week'];

export default function GamesScreen() {
  const router = useRouter();
  const { games, source, refresh, toggleJoin, toggleWaitlist } = useGames();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const [selectedSport, setSelectedSport] = useState<'All' | SportType>('All');
  const [selectedTime, setSelectedTime] = useState<'All' | Timeframe>('All');
  const [openSpotsOnly, setOpenSpotsOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedGame = useMemo(
    () => games.find((g) => g.id === selectedGameId) ?? null,
    [games, selectedGameId]
  );

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return games.filter((game) => {
      if (selectedSport !== 'All' && game.sport !== selectedSport) return false;
      if (selectedTime !== 'All' && game.timeframe !== selectedTime) return false;
      if (openSpotsOnly && game.playersJoined >= game.maxPlayers) return false;
      if (
        q &&
        !game.title.toLowerCase().includes(q) &&
        !game.locationName.toLowerCase().includes(q) &&
        !game.sport.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [games, selectedSport, selectedTime, openSpotsOnly, searchQuery]);

  const handleShareInvite = async (game: Game) => {
    const inviteText = `Join my ${game.sport} run: "${game.title}" at ${game.locationName} (${game.time}). https://sportsapp.local/game/${game.id}`;
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(inviteText);
        }
      } else {
        await Share.share({ message: inviteText });
      }
      setCopiedId(game.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      setCopiedId(game.id);
      setTimeout(() => setCopiedId(null), 2200);
    }
  };

  const renderCard = ({ item }: { item: Game }) => {
    const sportTheme = sportColors(item.sport);
    const spotsLeft = item.maxPlayers - item.playersJoined;
    const isFull = spotsLeft <= 0;
    const isAlmostFull = spotsLeft > 0 && spotsLeft <= 2;
    const fillPercent = Math.min(100, Math.round((item.playersJoined / item.maxPlayers) * 100));

    return (
      <Pressable
        style={styles.card}
        onPress={() => setSelectedGameId(item.id)}
      >
        {/* Top Badges Row */}
        <View style={styles.cardHeader}>
          <View style={styles.badgeGroup}>
            <View style={[styles.sportPill, { backgroundColor: sportTheme.light }]}>
              <View style={[styles.sportDot, { backgroundColor: sportTheme.main }]} />
              <Text style={[styles.sportBadgeText, { color: sportTheme.main }]}>
                {item.sport}
              </Text>
            </View>
            <View style={styles.skillBadge}>
              <Text style={styles.skillBadgeText}>{item.skillLevel}</Text>
            </View>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
        </View>

        <Text style={styles.title}>{item.title}</Text>

        {/* Metadata with Icons */}
        <View style={styles.metaList}>
          <View style={styles.metaRow}>
            <Ionicons name="location-outline" size={15} color="#6B7280" />
            <Text style={styles.metaText}>{item.locationName}</Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={15} color="#6B7280" />
            <Text style={styles.metaText}>{item.time}</Text>
          </View>
        </View>

        {/* Weather / Venue Status Tag for Outdoor Games */}
        {item.weatherNote ? (
          <View style={styles.weatherBanner}>
            <Ionicons
              name={
                item.weatherNote.toLowerCase().includes('drizzle') ||
                item.weatherNote.toLowerCase().includes('rain')
                  ? 'rainy-outline'
                  : 'partly-sunny-outline'
              }
              size={14}
              color="#0369A1"
            />
            <Text style={styles.weatherText}>{item.weatherNote}</Text>
          </View>
        ) : null}

        {/* Capacity Bar & Action Footer */}
        <View style={styles.cardFooter}>
          <View style={styles.capacityBlock}>
            <View style={styles.capacityLabelRow}>
              <Text style={styles.spotsText}>
                {item.playersJoined} / {item.maxPlayers} players
              </Text>
              {isAlmostFull && (
                <Text style={styles.urgencyText}>
                  {spotsLeft === 1 ? '1 spot left' : `${spotsLeft} spots left`}
                </Text>
              )}
              {isFull && (
                <Text style={styles.fullText}>
                  Full{item.waitlistCount > 0 ? ` • ${item.waitlistCount} waitlisted` : ''}
                </Text>
              )}
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${fillPercent}%`,
                    backgroundColor: isFull
                      ? '#DC2626'
                      : isAlmostFull
                      ? '#D97706'
                      : sportTheme.main,
                  },
                ]}
              />
            </View>
          </View>

          {isFull && !item.joined ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                toggleWaitlist(item.id);
              }}
              style={[
                styles.actionBtn,
                item.waitlisted ? styles.waitlistedBtn : styles.waitlistBtn,
              ]}
            >
              <Ionicons
                name={item.waitlisted ? 'notifications' : 'notifications-outline'}
                size={14}
                color={item.waitlisted ? '#B45309' : '#374151'}
              />
              <Text
                style={[
                  styles.actionBtnText,
                  item.waitlisted ? styles.waitlistedBtnText : styles.waitlistBtnText,
                ]}
              >
                {item.waitlisted ? 'Waitlisted' : 'Waitlist'}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                toggleJoin(item.id);
              }}
              style={[
                styles.actionBtn,
                item.joined
                  ? styles.joinedBtn
                  : { backgroundColor: sportTheme.main },
              ]}
            >
              <Text
                style={[
                  styles.actionBtnText,
                  item.joined && styles.joinedBtnText,
                ]}
              >
                {item.joined ? 'Joined ✓' : 'Join Game'}
              </Text>
            </Pressable>
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {/* Search + Quick Host Row */}
      <View style={styles.topControls}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color="#6B7280" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search RIMAC, 5v5, tennis..."
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <Pressable onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#9CA3AF" />
              </Pressable>
            )}
          </View>
          <Pressable
            style={styles.createQuickBtn}
            onPress={() => router.push('/(tabs)/create')}
          >
            <Ionicons name="add" size={20} color="#FFFFFF" />
            <Text style={styles.createQuickText}>Host</Text>
          </Pressable>
        </View>

        {/* Semantic Sport Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {SPORTS.map((sport) => {
            const active = selectedSport === sport;
            const activeBg =
              sport === 'All' ? '#111827' : SPORT_COLORS[sport].main;

            return (
              <Pressable
                key={sport}
                onPress={() => setSelectedSport(sport)}
                style={[
                  styles.chip,
                  active && { backgroundColor: activeBg, borderColor: activeBg },
                ]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {sport}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Time & Availability Filters */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.subFilterRow}
        >
          {TIMEFRAMES.map((tf) => {
            const active = selectedTime === tf;
            return (
              <Pressable
                key={tf}
                onPress={() => setSelectedTime(tf)}
                style={[styles.subChip, active && styles.subChipActive]}
              >
                <Text style={[styles.subChipText, active && styles.subChipTextActive]}>
                  {tf === 'All' ? 'Any Time' : tf}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            style={({ pressed }) => [styles.authBtn, pressed && styles.pressed]}
            onPress={() => Alert.alert('Login', 'Login is not available yet. Please sign up to continue.')}
          >
            <Ionicons
              name={openSpotsOnly ? 'checkmark-circle' : 'ellipse-outline'}
              size={14}
              color={openSpotsOnly ? '#065F46' : '#4B5563'}
            />
            <Text
              style={[
                styles.subChipText,
                openSpotsOnly && styles.openOnlyTextActive,
              ]}
            >
              Open Spots Only
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      {/* Backend status + matchmaking entry point */}
      {source === 'mock' && (
        <Pressable style={styles.demoBanner} onPress={onRefresh}>
          <Ionicons name="cloud-offline-outline" size={16} color="#92400E" />
          <Text style={styles.demoBannerText}>
            Server unreachable — showing demo games. Tap to retry.
          </Text>
        </Pressable>
      )}
      <Pressable style={styles.matchBtn} onPress={() => router.push('/request_match')}>
        <Ionicons name="flash-outline" size={18} color="#FFFFFF" />
        <Text style={styles.matchBtnText}>Find me a game (auto-match)</Text>
      </Pressable>

      {/* Games List */}
      <FlatList
        refreshing={refreshing}
        onRefresh={onRefresh}
        data={filteredGames}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="calendar-outline" size={32} color="#9CA3AF" />
            <Text style={styles.emptyTitle}>No matching games</Text>
            <Text style={styles.emptyText}>
              Try clearing a filter or host a new run yourself.
            </Text>
          </View>
        }
        renderItem={renderCard}
      />

      {/* Game Details Sheet / Modal */}
      <Modal
        visible={!!selectedGame}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedGameId(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSelectedGameId(null)}
        >
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            {selectedGame && (() => {
              const theme = sportColors(selectedGame.sport);
              const isFull = selectedGame.playersJoined >= selectedGame.maxPlayers;

              return (
                <>
                  <View style={styles.sheetHandle} />
                  <View style={styles.sheetHeader}>
                    <View style={styles.badgeGroup}>
                      <View style={[styles.sportPill, { backgroundColor: theme.light }]}>
                        <Text style={[styles.sportBadgeText, { color: theme.main }]}>
                          {selectedGame.sport}
                        </Text>
                      </View>
                      <View style={styles.skillBadge}>
                        <Text style={styles.skillBadgeText}>
                          {selectedGame.skillLevel}
                        </Text>
                      </View>
                    </View>
                    <Pressable onPress={() => setSelectedGameId(null)}>
                      <Ionicons name="close" size={24} color="#6B7280" />
                    </Pressable>
                  </View>

                  <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.sheetBody}
                  >
                    <Text style={styles.sheetTitle}>{selectedGame.title}</Text>

                    <View style={styles.detailBlock}>
                      <View style={styles.metaRow}>
                        <Ionicons name="location-outline" size={16} color="#374151" />
                        <Text style={styles.detailStrong}>
                          {selectedGame.locationName}
                        </Text>
                      </View>
                      <Text style={styles.detailSub}>{selectedGame.courtNotes}</Text>
                    </View>

                    <View style={styles.detailBlock}>
                      <View style={styles.metaRow}>
                        <Ionicons name="time-outline" size={16} color="#374151" />
                        <Text style={styles.detailStrong}>{selectedGame.time}</Text>
                      </View>
                    </View>

                    {selectedGame.weatherNote ? (
                      <View style={styles.weatherBanner}>
                        <Ionicons name="partly-sunny-outline" size={16} color="#0369A1" />
                        <Text style={styles.weatherText}>
                          {selectedGame.weatherNote}
                        </Text>
                      </View>
                    ) : null}

                    <View style={styles.detailBlock}>
                      <View style={styles.metaRow}>
                        <Ionicons name="trophy-outline" size={16} color="#374151" />
                        <Text style={styles.detailStrong}>Game Notes & Level</Text>
                      </View>
                      <Text style={styles.detailSub}>{selectedGame.skillNotes}</Text>
                    </View>

                    <View style={styles.detailBlock}>
                      <View style={styles.metaRow}>
                        <Ionicons name="people-outline" size={16} color="#374151" />
                        <Text style={styles.detailStrong}>
                          Who&apos;s Playing ({selectedGame.playersJoined} / {selectedGame.maxPlayers})
                        </Text>
                      </View>
                      <View style={styles.rosterWrap}>
                        {selectedGame.roster.map((player) => (
                          <View key={player} style={styles.rosterChip}>
                            <Text style={styles.rosterChipText}>{player}</Text>
                          </View>
                        ))}
                      </View>
                    </View>

                    {selectedGame.waitlisted && (
                      <View style={styles.alertBanner}>
                        <Ionicons name="notifications" size={16} color="#B45309" />
                        <Text style={styles.alertBannerText}>
                          Spot alert active — you&apos;ll be notified if someone drops out before start time.
                        </Text>
                      </View>
                    )}
                  </ScrollView>

                  {/* Sheet Footer Actions */}
                  <View style={styles.sheetFooter}>
                    <Pressable
                      style={styles.shareBtn}
                      onPress={() => handleShareInvite(selectedGame)}
                    >
                      <Ionicons
                        name={copiedId === selectedGame.id ? 'checkmark' : 'share-outline'}
                        size={18}
                        color="#111827"
                      />
                      <Text style={styles.shareBtnText}>
                        {copiedId === selectedGame.id ? 'Link Copied' : 'Share Invite'}
                      </Text>
                    </Pressable>

                    {isFull && !selectedGame.joined ? (
                      <Pressable
                        style={[
                          styles.sheetPrimaryBtn,
                          selectedGame.waitlisted
                            ? styles.waitlistedBtn
                            : { backgroundColor: '#111827' },
                        ]}
                        onPress={() => toggleWaitlist(selectedGame.id)}
                      >
                        <Text
                          style={[
                            styles.sheetPrimaryText,
                            selectedGame.waitlisted && styles.waitlistedBtnText,
                          ]}
                        >
                          {selectedGame.waitlisted ? 'On Waitlist 🔔' : 'Join Waitlist'}
                        </Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        style={[
                          styles.sheetPrimaryBtn,
                          selectedGame.joined
                            ? styles.joinedBtn
                            : { backgroundColor: theme.main },
                        ]}
                        onPress={() => toggleJoin(selectedGame.id)}
                      >
                        <Text
                          style={[
                            styles.sheetPrimaryText,
                            selectedGame.joined && styles.joinedBtnText,
                          ]}
                        >
                          {selectedGame.joined ? 'Leave Game' : 'Join Game'}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </>
              );
            })()}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FFFBEB',
  },
  demoBannerText: { flex: 1, fontSize: 13, color: '#92400E' },
  matchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginHorizontal: 16,
    marginTop: 8,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#111827',
  },
  matchBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  topControls: {
    backgroundColor: '#FFFFFF',
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    gap: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#111827' },
  createQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
    gap: 4,
  },
  createQuickText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  filterRow: { paddingHorizontal: 16, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  chipText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  chipTextActive: { color: '#FFFFFF' },
  subFilterRow: { paddingHorizontal: 16, gap: 8 },
  subChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  subChipActive: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' },
  subChipText: { fontSize: 12, fontWeight: '600', color: '#4B5563' },
  subChipTextActive: { color: '#1D4ED8' },
  openOnlyActive: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  openOnlyTextActive: { color: '#065F46' },
  listContent: { padding: 16, gap: 12 },
  emptyBox: { alignItems: 'center', marginTop: 48, gap: 6 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#374151' },
  emptyText: { fontSize: 14, color: '#6B7280', textAlign: 'center' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  badgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sportDot: { width: 7, height: 7, borderRadius: 4 },
  sportBadgeText: { fontSize: 12, fontWeight: '700' },
  skillBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  skillBadgeText: { fontSize: 12, fontWeight: '600', color: '#4B5563' },
  title: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 8 },
  metaList: { gap: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 14, color: '#4B5563' },
  weatherBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0F9FF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 10,
  },
  weatherText: { fontSize: 12, color: '#0369A1', fontWeight: '600', flex: 1 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    gap: 12,
  },
  capacityBlock: { flex: 1, gap: 6 },
  capacityLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  spotsText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  urgencyText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  fullText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  progressTrack: {
    height: 6,
    backgroundColor: '#E5E7EB',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 3 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
  },
  actionBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  joinedBtn: { backgroundColor: '#DCFCE7' },
  joinedBtnText: { color: '#166534' },
  waitlistBtn: { backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: '#D1D5DB' },
  waitlistBtnText: { color: '#374151' },
  waitlistedBtn: { backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FCD34D' },
  waitlistedBtnText: { color: '#B45309' },

  // Modal Sheet
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#D1D5DB',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sheetBody: { gap: 14, paddingBottom: 16 },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: '#111827' },
  detailBlock: { gap: 4 },
  detailStrong: { fontSize: 15, fontWeight: '700', color: '#111827' },
  detailSub: { fontSize: 14, color: '#4B5563', lineHeight: 20, paddingLeft: 22 },
  rosterWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  rosterChip: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  rosterChipText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: 10,
    borderRadius: 10,
  },
  alertBannerText: { fontSize: 13, color: '#92400E', flex: 1 },
  sheetFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F3F4F6',
    paddingVertical: 13,
    borderRadius: 10,
  },
  shareBtnText: { fontSize: 14, fontWeight: '700', color: '#111827' },
  sheetPrimaryBtn: {
    flex: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 10,
  },
  sheetPrimaryText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
});