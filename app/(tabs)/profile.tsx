import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const SPORT_ELOS = [
  { sport: 'Basketball', elo: 1480, rank: 'Gold II', change: '+24' },
  { sport: 'Soccer', elo: 1365, rank: 'Silver I', change: '+12' },
  { sport: 'Pickleball', elo: 1290, rank: 'Silver II', change: '-8' },
];

const RECENT_MATCHES = [
  { id: '1', sport: 'Basketball', location: 'Rucker Park', result: 'W', delta: '+18', date: '2d ago' },
  { id: '2', sport: 'Soccer', location: 'Central Turf', result: 'W', delta: '+12', date: '5d ago' },
  { id: '3', sport: 'Pickleball', location: 'Westside Courts', result: 'L', delta: '-8', date: '1w ago' },
];

export default function ProfileScreen() {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('Alex Rivera');
  const [location, setLocation] = useState('San Jose, CA');
  const [bio, setBio] = useState('Always down for 5v5 runs or weekend soccer.');

  const overallElo = 1420;
  const nextTierElo = 1500;
  const progressPercent = Math.min(100, Math.round(((overallElo - 1300) / (nextTierElo - 1300)) * 100));

  const initials = name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* User Info Card */}
      <View style={styles.card}>
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials || 'PG'}</Text>
          </View>
          <View style={styles.userInfo}>
            {editing ? (
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Your Name"
              />
            ) : (
              <Text style={styles.name}>{name}</Text>
            )}
            <View style={styles.locationRow}>
              <Ionicons name="location-outline" size={14} color="#6B7280" />
              {editing ? (
                <TextInput
                  style={[styles.input, styles.smallInput]}
                  value={location}
                  onChangeText={setLocation}
                  placeholder="City, State"
                />
              ) : (
                <Text style={styles.locationText}>{location}</Text>
              )}
            </View>
          </View>
          <Pressable
            onPress={() => setEditing(!editing)}
            style={styles.editBtn}
          >
            <Text style={styles.editBtnText}>{editing ? 'Save' : 'Edit'}</Text>
          </Pressable>
        </View>

        {editing ? (
          <TextInput
            style={[styles.input, styles.bioInput]}
            value={bio}
            onChangeText={setBio}
            multiline
            placeholder="Write a short bio..."
          />
        ) : (
          <Text style={styles.bio}>{bio}</Text>
        )}

        {/* Quick Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statNumber}>28</Text>
            <Text style={styles.statLabel}>Games</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statNumber}>64%</Text>
            <Text style={styles.statLabel}>Win Rate</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statNumber}>98%</Text>
            <Text style={styles.statLabel}>Show-Up</Text>
          </View>
        </View>
      </View>

      {/* Personal Elo Score Hero Card */}
      <View style={styles.eloCard}>
        <View style={styles.eloTopRow}>
          <View>
            <Text style={styles.eloLabel}>PERSONAL ELO SCORE</Text>
            <View style={styles.eloScoreRow}>
              <Text style={styles.eloScore}>{overallElo}</Text>
              <View style={styles.deltaBadge}>
                <Ionicons name="trending-up" size={14} color="#059669" />
                <Text style={styles.deltaBadgeText}>+28 this month</Text>
              </View>
            </View>
          </View>
          <View style={styles.tierBadge}>
            <Ionicons name="trophy" size={16} color="#F59E0B" />
            <Text style={styles.tierText}>Gold II</Text>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
        </View>
        <Text style={styles.progressCaption}>
          {nextTierElo - overallElo} Elo needed for Gold I ({nextTierElo})
        </Text>
      </View>

      {/* Sport Breakdown */}
      <Text style={styles.sectionTitle}>Elo by Sport</Text>
      <View style={styles.card}>
        {SPORT_ELOS.map((item, idx) => {
          const isPositive = item.change.startsWith('+');
          return (
            <View
              key={item.sport}
              style={[styles.listRow, idx !== SPORT_ELOS.length - 1 && styles.rowBorder]}
            >
              <View>
                <Text style={styles.rowTitle}>{item.sport}</Text>
                <Text style={styles.rowSub}>{item.rank}</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={styles.rowElo}>{item.elo}</Text>
                <Text style={[styles.rowDelta, isPositive ? styles.pos : styles.neg]}>
                  {item.change}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* Recent Elo History */}
      <Text style={styles.sectionTitle}>Recent Matches</Text>
      <View style={styles.card}>
        {RECENT_MATCHES.map((match, idx) => {
          const isWin = match.result === 'W';
          return (
            <View
              key={match.id}
              style={[styles.listRow, idx !== RECENT_MATCHES.length - 1 && styles.rowBorder]}
            >
              <View style={styles.matchLeft}>
                <View style={[styles.resultPill, isWin ? styles.winPill : styles.lossPill]}>
                  <Text style={[styles.resultText, isWin ? styles.pos : styles.neg]}>
                    {match.result}
                  </Text>
                </View>
                <View>
                  <Text style={styles.rowTitle}>{match.sport}</Text>
                  <Text style={styles.rowSub}>
                    {match.location} • {match.date}
                  </Text>
                </View>
              </View>
              <Text style={[styles.matchDelta, isWin ? styles.pos : styles.neg]}>
                {match.delta}
              </Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  content: { padding: 16, paddingBottom: 40 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  profileHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  userInfo: { flex: 1 },
  name: { fontSize: 18, fontWeight: '700', color: '#111827' },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2, gap: 4 },
  locationText: { fontSize: 13, color: '#6B7280' },
  editBtn: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editBtnText: { color: '#059669', fontWeight: '700', fontSize: 13 },
  bio: { fontSize: 14, color: '#4B5563', lineHeight: 20, marginBottom: 14 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#F9FAFB',
  },
  smallInput: { flex: 1, paddingVertical: 4, fontSize: 13 },
  bioInput: { marginBottom: 14, minHeight: 56, textAlignVertical: 'top' },
  statsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 12,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statNumber: { fontSize: 17, fontWeight: '800', color: '#111827' },
  statLabel: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  statDivider: { width: 1, backgroundColor: '#E5E7EB' },
  eloCard: {
    backgroundColor: '#064E3B',
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
  },
  eloTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  eloLabel: { color: '#A7F3D0', fontSize: 11, fontWeight: '700', letterSpacing: 1 },
  eloScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  eloScore: { color: '#FFFFFF', fontSize: 38, fontWeight: '900' },
  deltaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 4,
  },
  deltaBadgeText: { color: '#059669', fontSize: 12, fontWeight: '700' },
  tierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 6,
  },
  tierText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  progressTrack: {
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 999,
    marginTop: 16,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: '#34D399', borderRadius: 999 },
  progressCaption: { color: '#D1FAE5', fontSize: 12, marginTop: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 10 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: '#111827' },
  rowSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  rowRight: { alignItems: 'flex-end' },
  rowElo: { fontSize: 16, fontWeight: '800', color: '#111827' },
  rowDelta: { fontSize: 12, fontWeight: '700', marginTop: 2 },
  matchLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resultPill: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  winPill: { backgroundColor: '#ECFDF5' },
  lossPill: { backgroundColor: '#FEF2F2' },
  resultText: { fontWeight: '800', fontSize: 13 },
  matchDelta: { fontSize: 15, fontWeight: '800' },
  pos: { color: '#059669' },
  neg: { color: '#DC2626' },
});