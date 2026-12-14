import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE } from '@/constants/api';


const GENDERS = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];



export default function SignupScreen() {
  const router = useRouter();

  const [name, setName]             = useState('');
  const [phone, setPhone]           = useState('');
  const [email, setEmail]           = useState("");
  const [username, setUsername]     = useState('');
  const [gender, setGender]         = useState('');
  const [genderOpen, setGenderOpen] = useState(false);
  const [age, setAge]               = useState('');
  const [photo, setPhoto]           = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pickPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow photo access to upload a profile picture.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled) setPhoto(result.assets[0].uri);
  };

const handleSignup = async () => {
  if (!name.trim())     { Alert.alert('Missing', 'Please enter your name.');        return; }
  if (!phone.trim())    { Alert.alert('Missing', 'Please enter your phone number.'); return; }
  if (!username.trim()) { Alert.alert('Missing', 'Please choose a username.');      return; }
  if (!gender)          { Alert.alert('Missing', 'Please select your gender.');     return; }
  if (!age.trim())      { Alert.alert('Missing', 'Please enter your age.');         return; }

  const ageNum = parseInt(age);
  if (isNaN(ageNum) || ageNum < 13 || ageNum > 120) {
    Alert.alert('Invalid age', 'Please enter a valid age (13–120).');
    return;
  }

  setSubmitting(true);
  try {
    const uid = "temp"  //DONT TOUCH THIS LINE IT IS INCREDIBLY REDUNDANT YES BUT IF REMOVED 
                        // I WILL HAVE TO REDESIGN THE SERVER PYTHON FILES INPUT HANDELING 
                        // AS WELL. THIS GETS IGNORED ON THE BACKEND RIGHT NOW AND A USER ID IS 
                        // GENERATED THERE THAT WILL BE PULLED AND TEMP OVERWRITTEN. 
                        // A LOT OF THINGS BREAK IF THIS IS REMOVED.
    const profile = {
      uid,
      name:      name.trim(),
      phone:     phone.trim(),
      username:  username.trim(),
      gender,
      age:       ageNum,
      photo:     photo ?? null,
      sports:    [],
      createdAt: new Date().toISOString(),
    };

    // ── Save locally first so app works even if server is down ──
    await AsyncStorage.setItem('player_profile', JSON.stringify(profile));

    // ── Push to backend ──────────────────────────────────────────
    const formData = new FormData();
    formData.append('uid',      uid);
    formData.append('name',     profile.name);
    formData.append("email",    email);
    formData.append('phone',    profile.phone);
    formData.append('username', profile.username);
    formData.append('gender',   profile.gender);
    formData.append('age',      String(profile.age));

    if (photo) {
      const filename = photo.split('/').pop() ?? 'photo.jpg';
      const ext      = filename.split('.').pop() ?? 'jpg';
      formData.append('photo', { uri: photo, name: filename, type: `image/${ext}` } as any);
    }

    const res = await fetch(`${API_BASE}/api/signup`, {
      method:  'POST',
      headers: { 'Content-Type': 'multipart/form-data' },
      body:    formData,
    });
    const data = await res.json();
    if (data.uid) {
      profile.uid = data.uid;
    }

    await AsyncStorage.setItem(
      'player_profile',
      JSON.stringify(profile)
    );

    if (!res.ok) {
      const err = data;
      // Username taken is the only hard block — everything else we allow through
      if (res.status === 409) {
        Alert.alert('Username taken', 'Please choose a different username.');
        return;
      }
      console.warn('Backend signup warning:', err);
    }

    router.replace('/home');
  } catch (err: any) {
    // Server unreachable — still proceed since we saved locally
    console.warn('Backend unreachable, continuing offline:', err.message);
    router.replace('/home');
  } finally {
    setSubmitting(false);
  }
};
  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

          <View style={s.header}>
            <Text style={s.eyebrow}>CREATE ACCOUNT</Text>
            <Text style={s.title}>Sign Up</Text>
            <View style={s.accent} />
          </View>

          {/* Profile photo */}
          <View style={s.photoSection}>
            <Pressable style={s.photoBtn} onPress={pickPhoto}>
              {photo
                ? <Image source={{ uri: photo }} style={s.photoImg} />
                : <View style={s.photoPlaceholder}>
                    <Text style={s.photoIcon}>📷</Text>
                    <Text style={s.photoLabel}>Add Photo</Text>
                  </View>
              }
            </Pressable>
            {photo && <Pressable onPress={pickPhoto}><Text style={s.changePhoto}>Change Photo</Text></Pressable>}
          </View>

          <View style={s.fields}>
            <View style={s.field}>
              <Text style={s.fieldLabel}>FULL NAME</Text>
              <TextInput style={s.input} placeholder="John Smith" placeholderTextColor="#444"
                value={name} onChangeText={setName} autoCapitalize="words" />
            </View>

            <View style={s.field}>
              <Text style={s.fieldLabel}>USERNAME</Text>
              <TextInput style={s.input} placeholder="@yourhandle" placeholderTextColor="#444"
                value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} />
            </View>
              <Text style={s.field}>Email</Text>

              <TextInput
                style={s.input}
                placeholder="Enter your email"
                placeholderTextColor="#888"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
            />
            <View style={s.field}>
              <Text style={s.fieldLabel}>PHONE NUMBER</Text>
              <TextInput style={s.input} placeholder="(555) 000-0000" placeholderTextColor="#444"
                value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            </View>

            <View style={s.row}>
              <View style={[s.field, { flex: 1 }]}>
                <Text style={s.fieldLabel}>AGE</Text>
                <TextInput style={s.input} placeholder="25" placeholderTextColor="#444"
                  value={age} onChangeText={setAge} keyboardType="number-pad" maxLength={3} />
              </View>

              <View style={[s.field, { flex: 2 }]}>
                <Text style={s.fieldLabel}>GENDER</Text>
                <Pressable style={s.dropdown} onPress={() => setGenderOpen(o => !o)}>
                  <Text style={gender ? s.dropVal : s.dropPlaceholder}>{gender || 'Select…'}</Text>
                  <Text style={s.chevron}>{genderOpen ? '▲' : '▼'}</Text>
                </Pressable>
                {genderOpen && (
                  <View style={s.dropList}>
                    {GENDERS.map(g => (
                      <Pressable key={g} style={[s.dropItem, gender === g && s.dropItemActive]}
                        onPress={() => { setGender(g); setGenderOpen(false); }}>
                        <Text style={[s.dropItemText, gender === g && s.dropItemTextActive]}>{g}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </View>
          </View>

          <Pressable style={({ pressed }) => [s.btn, pressed && s.pressed, submitting && s.btnDisabled]}
            onPress={handleSignup} disabled={submitting}>
            {submitting ? <ActivityIndicator color="#000" /> : <Text style={s.btnText}>Create Account →</Text>}
          </Pressable>

          <Pressable onPress={() => router.back()} style={s.back}>
            <Text style={s.backText}>← Back</Text>
          </Pressable>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const BRAND = '#EA4335'; const DARK = '#0D0D0D'; const CARD = '#1C1C1E';
const GREY  = '#6B7280'; const BORDER = '#2C2C2E';

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DARK },
  scroll: { flexGrow: 1, padding: 24, gap: 24, paddingBottom: 48 },
  header: { gap: 6 },
  eyebrow: { fontSize: 11, color: GREY, letterSpacing: 3, fontWeight: '700' },
  title: { fontSize: 44, fontWeight: '900', color: '#FFF', letterSpacing: -1 },
  accent: { width: 40, height: 4, borderRadius: 2, backgroundColor: BRAND },
  photoSection: { alignItems: 'center', gap: 8 },
  photoBtn: { width: 110, height: 110, borderRadius: 55, overflow: 'hidden', borderWidth: 2, borderColor: BRAND },
  photoImg: { width: '100%', height: '100%' },
  photoPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: CARD, gap: 6 },
  photoIcon: { fontSize: 28 },
  photoLabel: { color: GREY, fontSize: 12, fontWeight: '600' },
  changePhoto: { color: BRAND, fontSize: 13, fontWeight: '600' },
  fields: { gap: 16 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 10, color: GREY, letterSpacing: 2, fontWeight: '700' },
  input: { backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, color: '#FFF', fontSize: 15 },
  row: { flexDirection: 'row', gap: 12 },
  dropdown: { backgroundColor: CARD, borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dropPlaceholder: { color: '#444', fontSize: 15 },
  dropVal: { color: '#FFF', fontSize: 15, fontWeight: '600' },
  chevron: { color: GREY, fontSize: 11 },
  dropList: { position: 'absolute', top: 52, left: 0, right: 0, zIndex: 99, backgroundColor: '#2C2C2E', borderRadius: 12, borderWidth: 1, borderColor: BORDER, overflow: 'hidden' },
  dropItem: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: BORDER },
  dropItemActive: { backgroundColor: BRAND + '22' },
  dropItemText: { color: '#BBB', fontSize: 14 },
  dropItemTextActive: { color: BRAND, fontWeight: '700' },
  btn: { backgroundColor: BRAND, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 8 },
  btnText: { color: '#FFF', fontWeight: '900', fontSize: 16 },
  btnDisabled: { opacity: 0.6 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  back: { alignItems: 'center' },
  backText: { color: GREY, fontSize: 13 },
});