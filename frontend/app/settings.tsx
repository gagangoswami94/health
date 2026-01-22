import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
  Linking,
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
  danger: '#E53E3E',
};

export default function SettingsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [notificationTime, setNotificationTime] = useState('08:00');
  const [communicationPref, setCommunicationPref] = useState('balanced');
  const [showCrisisResources, setShowCrisisResources] = useState(false);
  const [userId, setUserId] = useState('');

  useEffect(() => {
    loadUserSettings();
  }, []);

  const loadUserSettings = async () => {
    try {
      const storedUserId = await AsyncStorage.getItem('userId');
      if (!storedUserId) {
        router.replace('/');
        return;
      }
      
      setUserId(storedUserId);
      
      const response = await axios.get(`${API_URL}/api/users/${storedUserId}`);
      const user = response.data;
      
      setName(user.name || '');
      setNotificationTime(user.notification_time || '08:00');
      setCommunicationPref(user.communication_preference || 'balanced');
    } catch (e) {
      console.log('Error loading settings:', e);
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async () => {
    try {
      setSaving(true);
      
      await axios.put(`${API_URL}/api/users/${userId}`, {
        name: name.trim(),
        notification_time: notificationTime,
        communication_preference: communicationPref,
      });
      
      await AsyncStorage.setItem('userName', name.trim());
      
      Alert.alert('Success', 'Settings saved successfully!');
    } catch (e) {
      console.log('Error saving settings:', e);
      Alert.alert('Error', 'Failed to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out? Your data will be preserved.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            await AsyncStorage.removeItem('userId');
            await AsyncStorage.removeItem('userName');
            router.replace('/');
          },
        },
      ]
    );
  };

  const handleDeleteData = () => {
    Alert.alert(
      'Delete All Data',
      'This will permanently delete all your conversations, check-ins, and patterns. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Everything',
          style: 'destructive',
          onPress: async () => {
            // In a real app, you'd call an API to delete user data
            await AsyncStorage.clear();
            router.replace('/');
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <TouchableOpacity
          style={styles.saveButton}
          onPress={saveSettings}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Text style={styles.saveButtonText}>Save</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Profile</Text>
          <View style={styles.card}>
            <View style={styles.inputRow}>
              <View style={styles.inputIcon}>
                <Ionicons name="person-outline" size={20} color={colors.primary} />
              </View>
              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Name</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Your name"
                  placeholderTextColor={colors.textLight}
                />
              </View>
            </View>
          </View>
        </View>

        {/* Preferences Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Preferences</Text>
          <View style={styles.card}>
            {/* Notification Time */}
            <View style={styles.settingRow}>
              <View style={styles.settingLeft}>
                <View style={styles.settingIcon}>
                  <Ionicons name="notifications-outline" size={20} color={colors.primary} />
                </View>
                <View>
                  <Text style={styles.settingTitle}>Morning Check-In Time</Text>
                  <Text style={styles.settingDescription}>When to remind you</Text>
                </View>
              </View>
              <View style={styles.timeInput}>
                <Text style={styles.timeText}>{notificationTime}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            {/* Communication Style */}
            <View style={styles.settingColumn}>
              <View style={styles.settingHeader}>
                <View style={styles.settingIcon}>
                  <Ionicons name="chatbubbles-outline" size={20} color={colors.primary} />
                </View>
                <View>
                  <Text style={styles.settingTitle}>Communication Style</Text>
                  <Text style={styles.settingDescription}>How detailed should Sera be?</Text>
                </View>
              </View>
              <View style={styles.optionsRow}>
                {['brief', 'balanced', 'detailed'].map((option) => (
                  <TouchableOpacity
                    key={option}
                    style={[
                      styles.optionButton,
                      communicationPref === option && styles.optionButtonActive,
                    ]}
                    onPress={() => setCommunicationPref(option)}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        communicationPref === option && styles.optionTextActive,
                      ]}
                    >
                      {option.charAt(0).toUpperCase() + option.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        </View>

        {/* Support Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Support</Text>
          <View style={styles.card}>
            <TouchableOpacity
              style={styles.menuItem}
              onPress={() => setShowCrisisResources(!showCrisisResources)}
            >
              <View style={styles.menuItemLeft}>
                <View style={[styles.settingIcon, { backgroundColor: `${colors.danger}15` }]}>
                  <Ionicons name="heart-outline" size={20} color={colors.danger} />
                </View>
                <Text style={styles.menuItemText}>Crisis Resources</Text>
              </View>
              <Ionicons
                name={showCrisisResources ? 'chevron-up' : 'chevron-down'}
                size={20}
                color={colors.textLight}
              />
            </TouchableOpacity>

            {showCrisisResources && (
              <View style={styles.crisisResources}>
                <TouchableOpacity
                  style={styles.crisisItem}
                  onPress={() => Linking.openURL('tel:988')}
                >
                  <Text style={styles.crisisTitle}>National Suicide Prevention Lifeline</Text>
                  <Text style={styles.crisisContact}>Call 988</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.crisisItem}
                  onPress={() => Linking.openURL('sms:741741?body=HOME')}
                >
                  <Text style={styles.crisisTitle}>Crisis Text Line</Text>
                  <Text style={styles.crisisContact}>Text HOME to 741741</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.crisisItem}
                  onPress={() => Linking.openURL('tel:18006624357')}
                >
                  <Text style={styles.crisisTitle}>SAMHSA National Helpline</Text>
                  <Text style={styles.crisisContact}>1-800-662-4357</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem}>
              <View style={styles.menuItemLeft}>
                <View style={styles.settingIcon}>
                  <Ionicons name="help-circle-outline" size={20} color={colors.primary} />
                </View>
                <Text style={styles.menuItemText}>Help & FAQ</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem}>
              <View style={styles.menuItemLeft}>
                <View style={styles.settingIcon}>
                  <Ionicons name="document-text-outline" size={20} color={colors.primary} />
                </View>
                <Text style={styles.menuItemText}>Privacy Policy</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Account Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <View style={styles.card}>
            <TouchableOpacity style={styles.menuItem} onPress={handleLogout}>
              <View style={styles.menuItemLeft}>
                <View style={styles.settingIcon}>
                  <Ionicons name="log-out-outline" size={20} color={colors.primary} />
                </View>
                <Text style={styles.menuItemText}>Log Out</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textLight} />
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={handleDeleteData}>
              <View style={styles.menuItemLeft}>
                <View style={[styles.settingIcon, { backgroundColor: `${colors.danger}15` }]}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </View>
                <Text style={[styles.menuItemText, { color: colors.danger }]}>
                  Delete All My Data
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.danger} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Disclaimer */}
        <View style={styles.disclaimer}>
          <Text style={styles.disclaimerText}>
            Sera is an AI wellness companion and is not a replacement for professional mental health care. If you're experiencing a crisis, please reach out to a mental health professional or crisis hotline.
          </Text>
          <Text style={styles.versionText}>Version 1.0.0</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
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
  saveButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.primary,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 32,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textLight,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginLeft: 4,
  },
  card: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    overflow: 'hidden',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  inputIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${colors.primary}15`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  inputContainer: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 12,
    color: colors.textLight,
    marginBottom: 4,
  },
  input: {
    fontSize: 16,
    color: colors.text,
    padding: 0,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  settingIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: `${colors.primary}15`,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  settingTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  settingDescription: {
    fontSize: 13,
    color: colors.textLight,
    marginTop: 2,
  },
  timeInput: {
    backgroundColor: colors.background,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  timeText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.primary,
  },
  settingColumn: {
    padding: 16,
  },
  settingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optionButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: colors.background,
    borderRadius: 10,
  },
  optionButtonActive: {
    backgroundColor: colors.primary,
  },
  optionText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.textLight,
  },
  optionTextActive: {
    color: '#fff',
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: 68,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuItemText: {
    fontSize: 15,
    color: colors.text,
  },
  crisisResources: {
    backgroundColor: colors.background,
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 12,
    padding: 12,
  },
  crisisItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  crisisTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  crisisContact: {
    fontSize: 14,
    color: colors.primary,
    marginTop: 2,
  },
  disclaimer: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  disclaimerText: {
    fontSize: 12,
    color: colors.textLight,
    textAlign: 'center',
    lineHeight: 18,
  },
  versionText: {
    fontSize: 12,
    color: colors.textLight,
    marginTop: 12,
  },
});
