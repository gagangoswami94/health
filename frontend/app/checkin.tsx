import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';

const colors = {
  primary: '#4A90A4',
  secondary: '#7BC9B8',
  accent: '#F5A962',
  background: '#F8FAFB',
  cardBg: '#FFFFFF',
  text: '#2D3748',
  textLight: '#718096',
  border: '#E2E8F0',
};

const moodEmojis = [
  { value: 1, emoji: '😔', label: 'Very Low' },
  { value: 2, emoji: '😕', label: 'Low' },
  { value: 3, emoji: '😐', label: 'Okay' },
  { value: 4, emoji: '🙂', label: 'Good' },
  { value: 5, emoji: '😊', label: 'Great' },
];

export default function CheckInScreen() {
  const router = useRouter();
  const [mood, setMood] = useState<number>(3);
  const [sleep, setSleep] = useState<number>(3);
  const [energy, setEnergy] = useState<number>(3);
  const [anxiety, setAnxiety] = useState<number>(3);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    try {
      setSubmitting(true);
      const userId = await AsyncStorage.getItem('userId');
      
      if (!userId) {
        router.replace('/');
        return;
      }

      await axios.post(`${API_URL}/api/checkins`, {
        user_id: userId,
        mood_score: mood,
        sleep_quality: sleep,
        energy_level: energy,
        anxiety_level: anxiety,
        notes: notes.trim() || undefined,
      });

      router.back();
    } catch (e) {
      console.log('Error submitting check-in:', e);
      alert('Failed to save check-in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const SliderRow = ({
    label,
    icon,
    value,
    onChange,
    lowLabel,
    highLabel,
    color,
  }: {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    value: number;
    onChange: (v: number) => void;
    lowLabel: string;
    highLabel: string;
    color: string;
  }) => (
    <View style={styles.sliderCard}>
      <View style={styles.sliderHeader}>
        <View style={[styles.sliderIcon, { backgroundColor: `${color}15` }]}>
          <Ionicons name={icon} size={20} color={color} />
        </View>
        <Text style={styles.sliderLabel}>{label}</Text>
        <Text style={[styles.sliderValue, { color }]}>{value}/5</Text>
      </View>
      <View style={styles.sliderRow}>
        {[1, 2, 3, 4, 5].map((v) => (
          <TouchableOpacity
            key={v}
            style={[
              styles.sliderDot,
              value >= v && { backgroundColor: color },
            ]}
            onPress={() => onChange(v)}
          />
        ))}
      </View>
      <View style={styles.sliderLabels}>
        <Text style={styles.sliderLabelText}>{lowLabel}</Text>
        <Text style={styles.sliderLabelText}>{highLabel}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flex}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Ionicons name="close" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Daily Check-In</Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          {/* Mood */}
          <View style={styles.moodSection}>
            <Text style={styles.sectionTitle}>How are you feeling?</Text>
            <View style={styles.moodRow}>
              {moodEmojis.map((item) => (
                <TouchableOpacity
                  key={item.value}
                  style={[
                    styles.moodItem,
                    mood === item.value && styles.moodItemSelected,
                  ]}
                  onPress={() => setMood(item.value)}
                >
                  <Text style={styles.moodEmoji}>{item.emoji}</Text>
                  <Text
                    style={[
                      styles.moodLabel,
                      mood === item.value && styles.moodLabelSelected,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Metrics */}
          <SliderRow
            label="Sleep Quality"
            icon="moon-outline"
            value={sleep}
            onChange={setSleep}
            lowLabel="Poor"
            highLabel="Excellent"
            color={colors.secondary}
          />

          <SliderRow
            label="Energy Level"
            icon="flash-outline"
            value={energy}
            onChange={setEnergy}
            lowLabel="Drained"
            highLabel="Energized"
            color={colors.accent}
          />

          <SliderRow
            label="Anxiety Level"
            icon="pulse-outline"
            value={anxiety}
            onChange={setAnxiety}
            lowLabel="Calm"
            highLabel="Anxious"
            color="#E53E3E"
          />

          {/* Notes */}
          <View style={styles.notesSection}>
            <Text style={styles.sectionTitle}>Any thoughts? (Optional)</Text>
            <TextInput
              style={styles.notesInput}
              placeholder="What's on your mind today?"
              placeholderTextColor={colors.textLight}
              value={notes}
              onChangeText={setNotes}
              multiline
              maxLength={500}
              textAlignVertical="top"
            />
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Text style={styles.submitButtonText}>Save Check-In</Text>
                <Ionicons name="checkmark-circle" size={22} color="#fff" />
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.cardBg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  headerSpacer: {
    width: 44,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 32,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
  },
  moodSection: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  moodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  moodItem: {
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    flex: 1,
  },
  moodItemSelected: {
    backgroundColor: `${colors.primary}15`,
  },
  moodEmoji: {
    fontSize: 28,
    marginBottom: 4,
  },
  moodLabel: {
    fontSize: 11,
    color: colors.textLight,
    textAlign: 'center',
  },
  moodLabelSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  sliderCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  sliderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sliderIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  sliderLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  sliderValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  sliderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginBottom: 8,
  },
  sliderDot: {
    width: 44,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.border,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  sliderLabelText: {
    fontSize: 11,
    color: colors.textLight,
  },
  notesSection: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  notesInput: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: colors.text,
    minHeight: 100,
  },
  submitButton: {
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    borderRadius: 14,
    gap: 8,
  },
  submitButtonDisabled: {
    backgroundColor: `${colors.primary}60`,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '600',
  },
});
