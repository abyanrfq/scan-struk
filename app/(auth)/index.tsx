// app/(auth)/index.tsx - Dashboard with Monthly Report
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, Modal, TextInput, Alert, RefreshControl, GestureResponderEvent, Animated, PanResponder } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useState, useEffect, useRef } from 'react';
import { LineChart, PieChart } from 'react-native-chart-kit';
import DatabaseService from '../../lib/database';
import {
  getResponsiveFontSize,
  getResponsivePadding,
  getResponsiveMargin,
  getResponsiveIconSize,
  SCREEN_WIDTH,
  moderateScale,
} from '../../utils/responsive';
import { lightColors, darkColors } from '../../constants/colors';

const screenWidth = SCREEN_WIDTH;

export default function DashboardScreen() {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const colors = isDarkMode ? darkColors : lightColors;
  const [balance, setBalance] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showTopUp, setShowTopUp] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState<string>('');
  const [toppingUp, setToppingUp] = useState(false);
  const [showEditBalance, setShowEditBalance] = useState(false);
  const [editBalanceAmount, setEditBalanceAmount] = useState<string>('');
  const [editingBalance, setEditingBalance] = useState(false);
  const [stats, setStats] = useState({
    total: 0,
    count: 0,
    categories: {} as Record<string, number>,
    receipts: [] as any[]
  });
  const [chartContainerSize, setChartContainerSize] = useState({ width: screenWidth - getResponsivePadding(96), height: moderateScale(140) });
  
  // Track touch position for swipe detection
  const touchStartX = useRef<number>(0);
  const touchStartY = useRef<number>(0);
  const swipeProgress = useRef(new Animated.Value(0)).current;
  const headerTranslateX = useRef(new Animated.Value(0)).current;
  const isSwiping = useRef(false);
  const currentProgress = useRef<number>(0);

  // PanResponder for better gesture handling
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 5 && Math.abs(gestureState.dy) < 30;
      },
      onPanResponderGrant: (event) => {
        touchStartX.current = event.nativeEvent.pageX;
        touchStartY.current = event.nativeEvent.pageY;
        isSwiping.current = false;
        currentProgress.current = 0;
      },
      onPanResponderMove: (event, gestureState) => {
        const deltaX = gestureState.dx;
        const deltaY = Math.abs(gestureState.dy);

        if (deltaX > 5 && deltaY < 30) {
          isSwiping.current = true;
          const maxSwipe = 120;
          const progress = Math.min(Math.max(deltaX / maxSwipe, 0), 1);
          currentProgress.current = progress;
          
          headerTranslateX.setValue(Math.min(deltaX, maxSwipe));
          swipeProgress.setValue(progress);
          
          if (progress >= 0.5) {
            if (!isDarkMode) {
              setIsDarkMode(true);
            }
          } else {
            if (isDarkMode) {
              setIsDarkMode(false);
            }
          }
        }
      },
      onPanResponderRelease: (event, gestureState) => {
        const deltaX = gestureState.dx;
        const deltaY = Math.abs(gestureState.dy);

        if (isSwiping.current && deltaX > 0) {
          if (deltaX > 40 && deltaY < 30) {
            const shouldBeDark = currentProgress.current >= 0.5;
            if (shouldBeDark !== isDarkMode) {
              setIsDarkMode(shouldBeDark);
            }
            
            // Animate to completion then reset
            Animated.parallel([
              Animated.timing(swipeProgress, {
                toValue: shouldBeDark ? 1 : 0,
                duration: 200,
                useNativeDriver: false,
              }),
              Animated.timing(headerTranslateX, {
                toValue: shouldBeDark ? 120 : 0,
                duration: 200,
                useNativeDriver: false,
              }),
            ]).start(() => {
              // Reset header position after completion
              Animated.parallel([
                Animated.spring(headerTranslateX, {
                  toValue: 0,
                  useNativeDriver: false,
                  tension: 50,
                  friction: 7,
                }),
                Animated.timing(swipeProgress, {
                  toValue: 0,
                  duration: 200,
                  useNativeDriver: false,
                }),
              ]).start();
            });
          } else {
            // Reset if swipe not completed - animate back to center
            const shouldResetDark = currentProgress.current < 0.5;
            if (shouldResetDark && isDarkMode) {
              setIsDarkMode(false);
            } else if (!shouldResetDark && !isDarkMode) {
              setIsDarkMode(true);
            }
            
            Animated.parallel([
              Animated.spring(headerTranslateX, {
                toValue: 0,
                useNativeDriver: false,
                tension: 50,
                friction: 7,
              }),
              Animated.timing(swipeProgress, {
                toValue: 0,
                duration: 200,
                useNativeDriver: false,
              }),
            ]).start();
          }
        } else {
          // If not swiping, ensure header is at center
          Animated.parallel([
            Animated.spring(headerTranslateX, {
              toValue: 0,
              useNativeDriver: false,
              tension: 50,
              friction: 7,
            }),
            Animated.timing(swipeProgress, {
              toValue: 0,
              duration: 200,
              useNativeDriver: false,
            }),
          ]).start();
        }
        
        isSwiping.current = false;
        currentProgress.current = 0;
      },
      onPanResponderTerminate: () => {
        // Reset header position if gesture is terminated
        Animated.parallel([
          Animated.spring(headerTranslateX, {
            toValue: 0,
            useNativeDriver: false,
            tension: 50,
            friction: 7,
          }),
          Animated.timing(swipeProgress, {
            toValue: 0,
            duration: 200,
            useNativeDriver: false,
          }),
        ]).start();
        isSwiping.current = false;
        currentProgress.current = 0;
      },
    })
  ).current;

  const handleTouchStart = (event: GestureResponderEvent) => {
    touchStartX.current = event.nativeEvent.pageX;
    touchStartY.current = event.nativeEvent.pageY;
    isSwiping.current = false;
    currentProgress.current = 0;
  };

  const handleTouchMove = (event: GestureResponderEvent) => {
    const currentX = event.nativeEvent.pageX;
    const currentY = event.nativeEvent.pageY;
    const deltaX = currentX - touchStartX.current;
    const deltaY = Math.abs(currentY - touchStartY.current);

    // Only track horizontal swipe with minimal vertical movement
    if (deltaX > 5 && deltaY < 30) {
      isSwiping.current = true;
      const maxSwipe = 120; // Maximum swipe distance
      const progress = Math.min(Math.max(deltaX / maxSwipe, 0), 1);
      currentProgress.current = progress;
      
      // Update header position (limit to maxSwipe)
      headerTranslateX.setValue(Math.min(deltaX, maxSwipe));
      
      // Update swipe progress for color interpolation
      swipeProgress.setValue(progress);
      
      // Switch to dark mode when progress reaches 0.5 (50%)
      if (progress >= 0.5) {
        if (!isDarkMode) {
          setIsDarkMode(true);
        }
      } else {
        if (isDarkMode) {
          setIsDarkMode(false);
        }
      }
    }
  };

  const handleTouchEnd = (event: GestureResponderEvent) => {
    const touchEndX = event.nativeEvent.pageX;
    const touchEndY = event.nativeEvent.pageY;
    const deltaX = touchEndX - touchStartX.current;
    const deltaY = Math.abs(touchEndY - touchStartY.current);

    if (isSwiping.current && deltaX > 0) {
      // Swipe right detected: horizontal movement > 40px and vertical movement < 30px
      if (deltaX > 40 && deltaY < 30) {
        // Ensure dark mode is toggled
        const shouldBeDark = currentProgress.current >= 0.5;
        if (shouldBeDark !== isDarkMode) {
          setIsDarkMode(shouldBeDark);
        }
        
        // Animate to completion
        Animated.parallel([
          Animated.timing(swipeProgress, {
            toValue: shouldBeDark ? 1 : 0,
            duration: 250,
            useNativeDriver: false,
          }),
          Animated.timing(headerTranslateX, {
            toValue: shouldBeDark ? 120 : 0,
            duration: 250,
            useNativeDriver: false,
          }),
        ]).start(() => {
          // Reset animations after completion
          setTimeout(() => {
            swipeProgress.setValue(0);
            headerTranslateX.setValue(0);
          }, 100);
        });
      } else {
        // Reset if swipe not completed - animate back to center
        const shouldResetDark = currentProgress.current < 0.5;
        if (shouldResetDark && isDarkMode) {
          setIsDarkMode(false);
        } else if (!shouldResetDark && !isDarkMode) {
          setIsDarkMode(true);
        }
        
        Animated.parallel([
          Animated.spring(headerTranslateX, {
            toValue: 0,
            useNativeDriver: false,
            tension: 50,
            friction: 7,
          }),
          Animated.timing(swipeProgress, {
            toValue: 0,
            duration: 200,
            useNativeDriver: false,
          }),
        ]).start();
      }
    }
    
    isSwiping.current = false;
    currentProgress.current = 0;
  };

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const bal = await DatabaseService.getUserBalance();
      setBalance(bal);
      
      const allTimeStats = await DatabaseService.getAllTimeStats();
      setStats(allTimeStats);
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleTopUp = async () => {
    const amount = parseInt(topUpAmount);
    
    if (!amount || amount <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }

    if (amount > 100000000) {
      Alert.alert('Error', 'Maximum top-up amount is Rp 100,000,000');
      return;
    }

    setToppingUp(true);
    try {
      await DatabaseService.addBalance(amount);
      await loadData(); // Reload balance
      setShowTopUp(false);
      setTopUpAmount('');
      Alert.alert('Success', `Balance added: Rp ${amount.toLocaleString('id-ID')}`);
    } catch (error: any) {
      console.error('Top-up error:', error);
      Alert.alert('Error', error.message || 'Failed to top up balance');
    } finally {
      setToppingUp(false);
    }
  };

  const handleEditBalance = async () => {
    const newBalance = parseInt(editBalanceAmount);
    
    if (isNaN(newBalance)) {
      Alert.alert('Error', 'Masukkan jumlah saldo yang valid');
      return;
    }

    if (newBalance < -100000000 || newBalance > 100000000) {
      Alert.alert('Error', 'Saldo harus antara -Rp 100,000,000 dan Rp 100,000,000');
      return;
    }

    setEditingBalance(true);
    try {
      await DatabaseService.setBalance(newBalance);
      await loadData(); // Reload balance
      setShowEditBalance(false);
      setEditBalanceAmount('');
      Alert.alert('Berhasil', `Saldo diubah menjadi: Rp ${newBalance.toLocaleString('id-ID')}`);
    } catch (error: any) {
      console.error('Edit balance error:', error);
      Alert.alert('Error', error.message || 'Gagal mengubah saldo');
    } finally {
      setEditingBalance(false);
    }
  };

  const chartConfig = {
    backgroundColor: colors.backgroundSecondary,
    backgroundGradientFrom: colors.backgroundSecondary,
    backgroundGradientTo: colors.backgroundSecondary,
    decimalPlaces: 0,
    color: (opacity = 1) => {
      // Extract RGB from colors.primary
      const hex = colors.primary.replace('#', '');
      const r = parseInt(hex.substring(0, 2), 16);
      const g = parseInt(hex.substring(2, 4), 16);
      const b = parseInt(hex.substring(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    },
    labelColor: (opacity = 1) => {
      // Extract RGB from colors.textPrimary
      const hex = colors.textPrimary.replace('#', '');
      const r = parseInt(hex.substring(0, 2), 16);
      const g = parseInt(hex.substring(2, 4), 16);
      const b = parseInt(hex.substring(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${opacity})`;
    },
    style: {
      borderRadius: 16
    },
    propsForDots: {
      r: '6',
      strokeWidth: '2',
      stroke: colors.primary
    },
    propsForBackgroundLines: {
      strokeDasharray: '', // solid lines
      stroke: colors.border,
      strokeWidth: 1,
    },
    fillShadowGradient: colors.primary,
    fillShadowGradientOpacity: 0.1,
  };

  // Prepare sorted categories for consistent color mapping
  const sortedCategories = Object.entries(stats.categories).sort(([, a], [, b]) => b - a);
  const chartColors = [colors.primary, colors.info, colors.warning, colors.error, '#9C27B0', '#00BCD4'];
  
  // Calculate total for percentage calculation
  const totalAmount = sortedCategories.reduce((sum, [, value]) => sum + value, 0);
  
  // Calculate slice positions for labels
  const calculateSliceLabelPosition = (index: number, totalSlices: number, radius: number = 50) => {
    let cumulativeAngle = -90; // Start from top
    for (let i = 0; i < index; i++) {
      const percentage = sortedCategories[i][1] / totalAmount;
      cumulativeAngle += percentage * 360;
    }
    const currentPercentage = sortedCategories[index][1] / totalAmount;
    const midAngle = cumulativeAngle + (currentPercentage * 360) / 2;
    const angleInRadians = (midAngle * Math.PI) / 180;
    const distance = radius * 0.6; // Position label at 60% of radius
    const x = Math.cos(angleInRadians) * distance;
    const y = Math.sin(angleInRadians) * distance;
    return { x: x + 50, y: y + 50 }; // Center at 50%
  };
  
  // Prepare data for pie chart (categories) - without legend (moved to bottom)
  const categoryData = sortedCategories.map(([name, value], index) => {
    return {
      name: '', // Empty name to hide legend
      amount: value,
      color: chartColors[index % chartColors.length],
      legendFontColor: 'transparent',
      legendFontSize: 0
    };
  });

  // Prepare data for line chart (last 7 days spending)
  const last7Days = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateStr = date.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit' });
    
    const dayReceipts = stats.receipts.filter(receipt => {
      const receiptDate = new Date(receipt.date);
      return receiptDate.toDateString() === date.toDateString();
    });
    const dayTotal = dayReceipts.reduce((sum, r) => sum + (r.total || 0), 0);
    last7Days.push({ date: dateStr, total: dayTotal });
  }

  const lineChartData = {
    labels: last7Days.map(d => d.date),
    datasets: [{
      data: last7Days.map(d => d.total),
      color: (opacity = 1) => `rgba(76, 175, 80, ${opacity})`,
      strokeWidth: 2
    }]
  };

  const styles = getStyles(colors);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Animated.View 
        style={[
          styles.header, 
          {
            backgroundColor: swipeProgress.interpolate({
              inputRange: [0, 1],
              outputRange: [lightColors.primary, darkColors.primary],
            }),
            transform: [{ translateX: headerTranslateX }],
          }
        ]}
        {...panResponder.panHandlers}
      >
        <Text style={[styles.title, { color: colors.backgroundSecondary }]}>Dashboard</Text>
        
      </Animated.View>

      <View style={styles.content}>
        {/* Balance Card */}
        <View style={styles.card}>
          <MaterialIcons name="account-balance-wallet" size={getResponsiveIconSize(48)} color={balance >= 0 ? colors.primary : colors.error} />
          <Text style={styles.cardTitle}>Saldo Saat Ini</Text>
          <Text style={[styles.cardAmount, balance < 0 && styles.cardAmountNegative]}>
            Rp {balance.toLocaleString('id-ID')}
          </Text>
          
          <View style={styles.balanceButtons}>
            <TouchableOpacity 
              style={[styles.balanceButton, styles.editButton]}
              onPress={() => {
                setEditBalanceAmount(balance.toString());
                setShowEditBalance(true);
              }}
            >
              <MaterialIcons name="edit" size={getResponsiveIconSize(18)} color={colors.info} />
              <Text style={styles.editButtonText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                Edit Saldo
              </Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.balanceButton, styles.topUpButton]}
              onPress={() => setShowTopUp(true)}
            >
              <MaterialIcons name="add-circle" size={getResponsiveIconSize(18)} color={colors.backgroundSecondary} />
              <Text style={styles.topUpButtonText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                Tambah Saldo
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* All-Time Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <MaterialIcons name="receipt" size={getResponsiveIconSize(24)} color={colors.info} />
            <Text style={styles.statLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              Transaksi
            </Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {stats.count}
            </Text>
          </View>
          <View style={styles.statCard}>
            <MaterialIcons name="arrow-upward" size={getResponsiveIconSize(24)} color={colors.error} />
            <Text style={styles.statLabel} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
              {SCREEN_WIDTH < 375 ? 'Total\nPengeluaran' : 'Total Pengeluaran'}
            </Text>
            <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              Rp {stats.total.toLocaleString('id-ID')}
            </Text>
          </View>
        </View>

        {/* 7 Days Spending Chart */}
        {last7Days.some(d => d.total > 0) && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Pengeluaran 7 Hari Terakhir</Text>
            <View style={styles.chartContainer}>
              <LineChart
                data={lineChartData}
                width={screenWidth - getResponsivePadding(96)}
                height={moderateScale(240)}
                chartConfig={chartConfig}
                bezier
                style={styles.chart}
                withInnerLines={false}
                withOuterLines={true}
                withVerticalLabels={true}
                withHorizontalLabels={true}
                fromZero={true}
                segments={4}
                yAxisInterval={1}
              />
            </View>
          </View>
        )}

        {/* Category Breakdown - Combined */}
        {categoryData.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Pengeluaran per Kategori</Text>
            <View 
              style={styles.chartContainer}
              onLayout={(event) => {
                const { width, height } = event.nativeEvent.layout;
                const chartWidth = Math.max(width - getResponsivePadding(16), 200);
                const chartHeight = Math.min(chartWidth, Math.max(height - getResponsivePadding(16), 140));
                setChartContainerSize({ width: chartWidth, height: chartHeight });
              }}
            >
              <View style={styles.pieChartWrapper}>
                <View style={styles.pieChartInnerWrapper}>
                  <View style={styles.pieChartClipContainer}>
                    <View style={styles.pieChartTransformWrapper}>
                      <View style={styles.pieChartMask}>
                        <PieChart
                          data={categoryData}
                          width={chartContainerSize.width}
                          height={chartContainerSize.height}
                          chartConfig={chartConfig}
                          accessor="amount"
                          backgroundColor="transparent"
                          paddingLeft="0"
                          absolute
                        />
                      </View>
                    </View>
                  </View>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Empty State */}
        {stats.count === 0 && (
          <View style={styles.card}>
            <View style={styles.emptyState}>
              <MaterialIcons name="receipt" size={getResponsiveIconSize(48)} color={colors.textLight} />
              <Text style={styles.emptyText}>Belum ada transaksi</Text>
              <Text style={styles.emptySubtext}>Mulai dengan memindai struk</Text>
            </View>
          </View>
        )}
      </View>

      {/* Top Up Modal */}
      <Modal
        visible={showTopUp}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowTopUp(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tambah Saldo</Text>
              <TouchableOpacity 
                onPress={() => setShowTopUp(false)}
                style={styles.closeButton}
              >
                <MaterialIcons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.modalLabel}>Saldo Saat Ini</Text>
              <Text style={styles.currentBalance}>Rp {balance.toLocaleString('id-ID')}</Text>

              <Text style={styles.modalLabel}>Jumlah yang Ditambahkan (Rp)</Text>
              <TextInput
                style={styles.modalInput}
                value={topUpAmount}
                onChangeText={setTopUpAmount}
                placeholder="Masukkan jumlah"
                keyboardType="numeric"
                autoFocus
              />

              <View style={styles.quickAmountButtons}>
                <TouchableOpacity 
                  style={styles.quickAmountButton}
                  onPress={() => setTopUpAmount('50000')}
                >
                  <Text style={styles.quickAmountText}>50k</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.quickAmountButton}
                  onPress={() => setTopUpAmount('100000')}
                >
                  <Text style={styles.quickAmountText}>100k</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.quickAmountButton}
                  onPress={() => setTopUpAmount('500000')}
                >
                  <Text style={styles.quickAmountText}>500k</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.quickAmountButton}
                  onPress={() => setTopUpAmount('1000000')}
                >
                  <Text style={styles.quickAmountText}>1M</Text>
                </TouchableOpacity>
              </View>

              {topUpAmount && parseInt(topUpAmount) > 0 && (
                <View style={styles.newBalancePreview}>
                  <Text style={styles.newBalanceLabel}>Saldo Baru:</Text>
                  <Text style={styles.newBalanceAmount}>
                    Rp {(balance + parseInt(topUpAmount)).toLocaleString('id-ID')}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity 
                style={styles.modalCancelButton}
                onPress={() => {
                  setShowTopUp(false);
                  setTopUpAmount('');
                }}
              >
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalConfirmButton, toppingUp && styles.modalConfirmButtonDisabled]}
                onPress={handleTopUp}
                disabled={toppingUp}
              >
                {toppingUp ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <MaterialIcons name="check-circle" size={20} color="#fff" />
                    <Text style={styles.modalConfirmText}>Konfirmasi</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Balance Modal */}
      <Modal
        visible={showEditBalance}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowEditBalance(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Saldo</Text>
              <TouchableOpacity 
                onPress={() => setShowEditBalance(false)}
                style={styles.closeButton}
              >
                <MaterialIcons name="close" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalBody}>
              <Text style={styles.modalLabel}>Saldo Saat Ini</Text>
              <Text style={styles.currentBalance}>Rp {balance.toLocaleString('id-ID')}</Text>

              <Text style={styles.modalLabel}>Saldo Baru (Rp)</Text>
              <TextInput
                style={styles.modalInput}
                value={editBalanceAmount}
                onChangeText={setEditBalanceAmount}
                placeholder="Masukkan saldo baru"
                keyboardType="numeric"
                autoFocus
              />

              <Text style={styles.modalHint}>
                Saldo dapat berupa angka negatif (min: -Rp 100,000,000)
              </Text>
            </View>

            <View style={styles.modalFooter}>
              <TouchableOpacity 
                style={styles.modalCancelButton}
                onPress={() => {
                  setShowEditBalance(false);
                  setEditBalanceAmount('');
                }}
              >
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={[styles.modalConfirmButton, editingBalance && styles.modalConfirmButtonDisabled]}
                onPress={handleEditBalance}
                disabled={editingBalance}
              >
                {editingBalance ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <MaterialIcons name="check-circle" size={20} color="#fff" />
                    <Text style={styles.modalConfirmText}>Simpan</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const getStyles = (colors: typeof lightColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    backgroundColor: colors.primary,
    padding: getResponsivePadding(24),
    paddingTop: getResponsivePadding(60),
    paddingBottom: getResponsivePadding(36),
    alignItems: 'flex-start',
  },
  title: {
    fontSize: getResponsiveFontSize(36),
    fontWeight: '700',
    alignSelf: 'flex-start',
    color: colors.backgroundSecondary,
    marginBottom: getResponsiveMargin(8),
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: getResponsiveFontSize(17),
    color: colors.backgroundSecondary,
    opacity: 0.95,
    fontWeight: '400',
    lineHeight: getResponsiveFontSize(24),
  },
  content: {
    padding: getResponsivePadding(20),
    paddingBottom: getResponsivePadding(32),
  },
  card: {
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 20,
    padding: getResponsivePadding(28),
    marginBottom: getResponsiveMargin(24),
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardTitle: {
    fontSize: getResponsiveFontSize(16),
    color: colors.textSecondary,
    marginTop: getResponsiveMargin(20),
    marginBottom: getResponsiveMargin(14),
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  cardAmount: {
    fontSize: getResponsiveFontSize(40),
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: getResponsiveMargin(28),
    letterSpacing: -0.8,
    textAlign: 'center',
  },
  cardAmountNegative: {
    color: colors.error,
  },
  balanceButtons: {
    flexDirection: 'row',
    gap: moderateScale(12),
    width: '100%',
    marginTop: getResponsiveMargin(12),
  },
  balanceButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: getResponsivePadding(16),
    paddingHorizontal: getResponsivePadding(14),
    borderRadius: 16,
    gap: moderateScale(8),
    minHeight: 56,
    minWidth: 0,
  },
  editButton: {
    backgroundColor: colors.backgroundSecondary,
    borderWidth: 1.5,
    borderColor: colors.info,
    shadowColor: colors.info,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  editButtonText: {
    color: colors.info,
    fontSize: getResponsiveFontSize(15),
    fontWeight: '600',
    flexShrink: 1,
    flex: 1,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  topUpButton: {
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  topUpButtonText: {
    color: colors.backgroundSecondary,
    fontSize: getResponsiveFontSize(14),
    fontWeight: '600',
    flexShrink: 1,
    flex: 1,
    textAlign: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: getResponsiveMargin(20),
    gap: moderateScale(12),
    flexWrap: 'wrap',
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 16,
    paddingVertical: getResponsivePadding(14),
    paddingHorizontal: getResponsivePadding(12),
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: colors.borderLight,
    minHeight: 100,
    justifyContent: 'center',
    minWidth: SCREEN_WIDTH < 375 ? 140 : 160,
  },
  statLabel: {
    fontSize: getResponsiveFontSize(12),
    color: colors.textSecondary,
    marginTop: getResponsiveMargin(8),
    marginBottom: getResponsiveMargin(4),
    fontWeight: '500',
    textAlign: 'center',
    width: '100%',
  },
  statValue: {
    fontSize: getResponsiveFontSize(18),
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.2,
    textAlign: 'center',
    width: '100%',
  },
  sectionTitle: {
    fontSize: getResponsiveFontSize(22),
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: getResponsiveMargin(20),
    alignSelf: 'flex-start',
    width: '100%',
    letterSpacing: -0.4,
  },
  chartContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: getResponsiveMargin(8),
    marginBottom: getResponsiveMargin(4),
    overflow: 'hidden',
    borderRadius: 16,
    width: '100%',
  },
  pieChartWrapper: {
    width: '100%',
    flex: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pieChartInnerWrapper: {
    width: '100%',
    flex: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pieChartClipContainer: {
    width: '100%',
    flex: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pieChartTransformWrapper: {
    width: '100%',
    flex: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pieChartMask: {
    width: '100%',
    flex: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  pieChartSliceLabel: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 100,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginLeft: -50,
    marginTop: -15,
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  pieChartSliceLabelText: {
    fontSize: getResponsiveFontSize(22),
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.3,
    color: colors.textPrimary,
  },
  chart: {
    borderRadius: 16,
    marginLeft: getResponsiveMargin(-20),
  },
  categoryListContainer: {
    marginTop: getResponsiveMargin(24),
    paddingTop: getResponsiveMargin(20),
    borderTopWidth: 1.5,
    borderTopColor: colors.border,
  },
  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: getResponsivePadding(14),
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    width: '100%',
  },
  categoryListOverlay: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingLeft: getResponsivePadding(16),
    paddingRight: getResponsivePadding(8),
    flex: 1,
    maxWidth: '50%',
  },
  categoryRowOverlay: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: getResponsivePadding(8),
    marginBottom: getResponsiveMargin(4),
    width: '100%',
  },
  categoryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryDot: {
    width: moderateScale(12),
    height: moderateScale(12),
    borderRadius: moderateScale(6),
    marginRight: moderateScale(10),
  },
  categoryName: {
    fontSize: getResponsiveFontSize(16),
    color: colors.textPrimary,
    flex: 1,
    fontWeight: '500',
  },
  categoryAmount: {
    fontSize: getResponsiveFontSize(16),
    fontWeight: '600',
    color: colors.textPrimary,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: getResponsivePadding(48),
  },
  emptyText: {
    fontSize: getResponsiveFontSize(18),
    color: colors.textTertiary,
    marginTop: getResponsiveMargin(16),
    marginBottom: getResponsiveMargin(8),
    fontWeight: '500',
  },
  emptySubtext: {
    fontSize: getResponsiveFontSize(14),
    color: colors.textLight,
    fontWeight: '400',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 20,
    width: '90%',
    maxWidth: moderateScale(400),
    maxHeight: '80%',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: getResponsivePadding(24),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    fontSize: getResponsiveFontSize(22),
    fontWeight: '700',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  closeButton: {
    padding: getResponsivePadding(5),
  },
  modalBody: {
    padding: getResponsivePadding(24),
  },
  modalLabel: {
    fontSize: getResponsiveFontSize(15),
    color: colors.textSecondary,
    marginBottom: getResponsiveMargin(10),
    marginTop: getResponsiveMargin(12),
    fontWeight: '500',
  },
  modalHint: {
    fontSize: getResponsiveFontSize(13),
    color: colors.textTertiary,
    marginTop: getResponsiveMargin(6),
    fontStyle: 'italic',
    fontWeight: '400',
  },
  currentBalance: {
    fontSize: getResponsiveFontSize(26),
    fontWeight: '700',
    color: colors.primary,
    marginBottom: getResponsiveMargin(24),
    letterSpacing: -0.3,
  },
  modalInput: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    padding: getResponsivePadding(16),
    fontSize: getResponsiveFontSize(17),
    color: colors.textPrimary,
    marginBottom: getResponsiveMargin(16),
    backgroundColor: colors.background,
    fontWeight: '400',
  },
  quickAmountButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: getResponsiveMargin(24),
    gap: moderateScale(10),
  },
  quickAmountButton: {
    flex: 1,
    backgroundColor: colors.background,
    padding: getResponsivePadding(14),
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  quickAmountText: {
    fontSize: getResponsiveFontSize(15),
    fontWeight: '600',
    color: colors.textPrimary,
  },
  newBalancePreview: {
    backgroundColor: colors.background,
    padding: getResponsivePadding(18),
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.primaryLight,
  },
  newBalanceLabel: {
    fontSize: getResponsiveFontSize(13),
    color: colors.textSecondary,
    marginBottom: getResponsiveMargin(6),
    fontWeight: '500',
  },
  newBalanceAmount: {
    fontSize: getResponsiveFontSize(22),
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: -0.3,
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: getResponsivePadding(24),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: moderateScale(12),
  },
  modalCancelButton: {
    padding: getResponsivePadding(12),
    paddingHorizontal: getResponsivePadding(24),
  },
  modalCancelText: {
    color: colors.textSecondary,
    fontSize: getResponsiveFontSize(16),
    fontWeight: '600',
  },
  modalConfirmButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    padding: getResponsivePadding(12),
    paddingHorizontal: getResponsivePadding(24),
    borderRadius: 12,
    gap: moderateScale(8),
  },
  modalConfirmButtonDisabled: {
    backgroundColor: colors.textLight,
  },
  modalConfirmText: {
    color: colors.backgroundSecondary,
    fontSize: getResponsiveFontSize(16),
    fontWeight: '600',
  },
});
