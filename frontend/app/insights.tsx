import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { LineChart } from 'react-native-gifted-charts';

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || '';
const screenWidth = Dimensions.get('window').width;

const colors = {
  primary: '#4A90A4',
  secondary: '#7BC9B8',
  accent: '#F5A962',
  background: '#F8FAFB',
  cardBg: '#FFFFFF',
  text: '#2D3748',
  textLight: '#718096',
  border: '#E2E8F0',
  mood: '#4A90A4',
  sleep: '#7BC9B8',
  energy: '#F5A962',
  anxiety: '#E53E3E',
};

interface PatternData {
  daily_data: Array<{
    date: string;
    mood: number;
    sleep: number;
    energy: number;
    anxiety: number;
  }>;
  averages: {
    mood: number;
    sleep: number;
    energy: number;
    anxiety: number;
  };
  trends: {
    mood: string;
  };
  insights: string[];
}

export default function InsightsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [patternData, setPatternData] = useState<PatternData | null>(null);
  const [selectedMetric, setSelectedMetric] = useState<'mood' | 'sleep' | 'energy' | 'anxiety'>('mood');
  const [timeRange, setTimeRange] = useState<7 | 14 | 30>(7);

  useEffect(() => {
    loadPatternData();
  }, [timeRange]);

  const loadPatternData = async () => {
    try {
      setLoading(true);
      const userId = await AsyncStorage.getItem('userId');
      if (!userId) {
        router.replace('/');
        return;
      }

      const response = await axios.get(
        `${API_URL}/api/patterns/${userId}?days=${timeRange}`
      );
      setPatternData(response.data);
    } catch (e) {
      console.log('Error loading patterns:', e);
    } finally {
      setLoading(false);
    }
  };

  const getChartData = () => {
    if (!patternData?.daily_data?.length) return [];

    return patternData.daily_data.map((day, index) => ({
      value: day[selectedMetric],
      label: new Date(day.date).toLocaleDateString('en-US', { weekday: 'short' }).charAt(0),
      dataPointText: day[selectedMetric].toString(),
    }));
  };

  const getMetricColor = (metric: string) => {
    switch (metric) {
      case 'mood':
        return colors.mood;
      case 'sleep':
        return colors.sleep;
      case 'energy':
        return colors.energy;
      case 'anxiety':
        return colors.anxiety;
      default:
        return colors.primary;
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'improving':
        return 'trending-up';
      case 'declining':
        return 'trending-down';
      default:
        return 'remove';
    }
  };

  const getTrendColor = (trend: string) => {
    switch (trend) {
      case 'improving':
        return colors.secondary;
      case 'declining':
        return colors.anxiety;
      default:
        return colors.textLight;
    }
  };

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
        <Text style={styles.headerTitle}>Your Insights</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.contentContainer}
      >
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Loading your patterns...</Text>
          </View>
        ) : !patternData?.daily_data?.length ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIcon}>
              <Ionicons name="analytics-outline" size={48} color={colors.textLight} />
            </View>
            <Text style={styles.emptyTitle}>No Data Yet</Text>
            <Text style={styles.emptyText}>
              Complete a few daily check-ins to start seeing your wellness patterns.
            </Text>
            <TouchableOpacity
              style={styles.checkInButton}
              onPress={() => router.push('/checkin')}
            >
              <Text style={styles.checkInButtonText}>Start Check-In</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {/* Time Range Selector */}
            <View style={styles.timeRangeContainer}>
              {[7, 14, 30].map((range) => (
                <TouchableOpacity
                  key={range}
                  style={[
                    styles.timeRangeButton,
                    timeRange === range && styles.timeRangeButtonActive,
                  ]}
                  onPress={() => setTimeRange(range as 7 | 14 | 30)}
                >
                  <Text
                    style={[
                      styles.timeRangeText,
                      timeRange === range && styles.timeRangeTextActive,
                    ]}
                  >
                    {range}d
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Metric Selector */}
            <View style={styles.metricsRow}>
              {(['mood', 'sleep', 'energy', 'anxiety'] as const).map((metric) => (
                <TouchableOpacity
                  key={metric}
                  style={[
                    styles.metricCard,
                    selectedMetric === metric && {
                      borderColor: getMetricColor(metric),
                      borderWidth: 2,
                    },
                  ]}
                  onPress={() => setSelectedMetric(metric)}
                >
                  <Ionicons
                    name={
                      metric === 'mood'
                        ? 'happy-outline'
                        : metric === 'sleep'
                        ? 'moon-outline'
                        : metric === 'energy'
                        ? 'flash-outline'
                        : 'pulse-outline'
                    }
                    size={24}
                    color={getMetricColor(metric)}
                  />
                  <Text style={styles.metricValue}>
                    {patternData.averages[metric].toFixed(1)}
                  </Text>
                  <Text style={styles.metricLabel}>
                    {metric.charAt(0).toUpperCase() + metric.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Chart */}
            <View style={styles.chartCard}>
              <View style={styles.chartHeader}>
                <Text style={styles.chartTitle}>
                  {selectedMetric.charAt(0).toUpperCase() + selectedMetric.slice(1)} Over Time
                </Text>
                {patternData.trends.mood && (
                  <View style={styles.trendBadge}>
                    <Ionicons
                      name={getTrendIcon(patternData.trends.mood) as any}
                      size={16}
                      color={getTrendColor(patternData.trends.mood)}
                    />
                    <Text
                      style={[
                        styles.trendText,
                        { color: getTrendColor(patternData.trends.mood) },
                      ]}
                    >
                      {patternData.trends.mood}
                    </Text>
                  </View>
                )}
              </View>
              
              <View style={styles.chartContainer}>
                <LineChart
                  data={getChartData()}
                  width={screenWidth - 80}
                  height={180}
                  color={getMetricColor(selectedMetric)}
                  thickness={3}
                  dataPointsColor={getMetricColor(selectedMetric)}
                  dataPointsRadius={4}
                  maxValue={5}
                  noOfSections={5}
                  yAxisThickness={0}
                  xAxisThickness={1}
                  xAxisColor={colors.border}
                  hideRules
                  curved
                  areaChart
                  startFillColor={`${getMetricColor(selectedMetric)}40`}
                  endFillColor={`${getMetricColor(selectedMetric)}10`}
                  startOpacity={0.8}
                  endOpacity={0.1}
                  yAxisTextStyle={{ color: colors.textLight, fontSize: 11 }}
                  xAxisLabelTextStyle={{ color: colors.textLight, fontSize: 11 }}
                />
              </View>
            </View>

            {/* Insights */}
            {patternData.insights?.length > 0 && (
              <View style={styles.insightsCard}>
                <Text style={styles.insightsTitle}>Insights</Text>
                {patternData.insights.map((insight, index) => (
                  <View key={index} style={styles.insightItem}>
                    <Ionicons
                      name="sparkles"
                      size={18}
                      color={colors.accent}
                    />
                    <Text style={styles.insightText}>{insight}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Quick Check-In CTA */}
            <TouchableOpacity
              style={styles.ctaCard}
              onPress={() => router.push('/checkin')}
            >
              <View style={styles.ctaIcon}>
                <Ionicons name="add-circle" size={32} color={colors.primary} />
              </View>
              <View style={styles.ctaText}>
                <Text style={styles.ctaTitle}>Log Today's Check-In</Text>
                <Text style={styles.ctaSubtitle}>Track your daily wellness metrics</Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color={colors.textLight} />
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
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
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 15,
    color: colors.textLight,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.cardBg,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 15,
    color: colors.textLight,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 32,
    marginBottom: 24,
  },
  checkInButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  checkInButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  timeRangeContainer: {
    flexDirection: 'row',
    backgroundColor: colors.cardBg,
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  timeRangeButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  timeRangeButtonActive: {
    backgroundColor: colors.primary,
  },
  timeRangeText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textLight,
  },
  timeRangeTextActive: {
    color: '#fff',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  metricCard: {
    flex: 1,
    backgroundColor: colors.cardBg,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  metricValue: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginTop: 6,
  },
  metricLabel: {
    fontSize: 11,
    color: colors.textLight,
    marginTop: 2,
  },
  chartCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  trendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  trendText: {
    fontSize: 12,
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  chartContainer: {
    alignItems: 'center',
  },
  insightsCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  insightsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
  },
  insightItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  insightText: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
  },
  ctaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBg,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  ctaIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: `${colors.primary}15`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ctaText: {
    flex: 1,
  },
  ctaTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  ctaSubtitle: {
    fontSize: 13,
    color: colors.textLight,
    marginTop: 2,
  },
});
