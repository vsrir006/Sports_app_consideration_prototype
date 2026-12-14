import { MOCK_USER } from '@/constants/mockData';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ProfileScreen() {
  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={styles.headerCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {MOCK_USER.name
              .split(' ')
              .map((n) => n[0])
              .join('')}
          </Text>
        </View>
        <Text style={styles.name}>{MOCK_USER.name}</Text>
        <Text style={styles.username}>{MOCK_USER.username}</Text>
        <Text style={styles.stat}>{MOCK_USER.gamesPlayed} Games Played</Text>
      </View>

      <Text style={styles.sectionTitle}>My Sports</Text>
      <View style={styles.list}>
        {MOCK_USER.sports.map((item) => (
          <View key={item.sport} style={styles.sportCard}>
            <Text style={styles.sportName}>{item.sport}</Text>
            <Text style={styles.skillBadge}>{item.skillLevel}</Text>
          </View>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6', padding: 16 },
  headerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: { color: '#FFFFFF', fontSize: 24, fontWeight: '700' },
  name: { fontSize: 20, fontWeight: '700', color: '#111827' },
  username: { fontSize: 14, color: '#6B7280', marginBottom: 8 },
  stat: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563EB',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
  },
  list: { gap: 10 },
  sportCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sportName: { fontSize: 16, fontWeight: '600', color: '#111827' },
  skillBadge: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
});