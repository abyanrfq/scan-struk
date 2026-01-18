// app/(auth)/history/index.tsx - COMPLETE VERSION
import { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  Pressable,
  Platform,
  Animated,
  PanResponder
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import DatabaseService, { Receipt } from '../../../lib/database';
import { ConfirmDialog } from '../../../components/confirm-dialog';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  getResponsiveFontSize,
  getResponsivePadding,
  getResponsiveMargin,
  getResponsiveIconSize,
  moderateScale,
} from '../../../utils/responsive';
import { useTheme } from '../../../context/ThemeContext';
import { lightColors } from '../../../constants/colors';

export default function HistoryScreen() {
  const { isDarkMode, setTheme, colors } = useTheme();
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState({
    total: 0,
    count: 0,
    categories: {} as Record<string, number>
  });
  const [editingReceipt, setEditingReceipt] = useState<Receipt | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [receiptToDelete, setReceiptToDelete] = useState<string | null>(null);
  const [backingUp, setBackingUp] = useState(false);

  // Get styles based on current theme
  const styles = getStyles(colors);

  const isDarkModeRef = useRef(isDarkMode);
  useEffect(() => {
    isDarkModeRef.current = isDarkMode;
  }, [isDarkMode]);

  const headerTranslateX = useRef(new Animated.Value(0)).current;
  const headerTranslateXClamped = useRef(Animated.diffClamp(headerTranslateX, -120, 120)).current;
  const isSwiping = useRef(false);
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dx) > 5 && Math.abs(gestureState.dy) < 30;
      },
      onPanResponderMove: (event, gestureState) => {
        const deltaX = gestureState.dx;
        const deltaY = Math.abs(gestureState.dy);
        if (Math.abs(deltaX) > 5 && deltaY < 30) {
          isSwiping.current = true;
          Animated.event([null, { dx: headerTranslateX }], { useNativeDriver: true })(event, gestureState);
        }
      },
      onPanResponderRelease: (event, gestureState) => {
        const deltaX = gestureState.dx;
        const deltaY = Math.abs(gestureState.dy);

        isSwiping.current = false;

        if (Math.abs(deltaX) > 40 && deltaY < 30) {
          const targetDark = !isDarkModeRef.current;
          setTheme(targetDark);
          headerTranslateX.stopAnimation(() => {
            Animated.sequence([
              Animated.timing(headerTranslateX, {
                toValue: deltaX > 0 ? 150 : -150,
                duration: 200,
                useNativeDriver: true,
              }),
              Animated.spring(headerTranslateX, {
                toValue: 0,
                useNativeDriver: true,
                tension: 50,
                friction: 7,
              }),
            ]).start(() => {
              headerTranslateX.setValue(0);
            });
          });
        } else {
          headerTranslateX.stopAnimation(() => {
            Animated.spring(headerTranslateX, {
              toValue: 0,
              useNativeDriver: true,
              tension: 50,
              friction: 7,
            }).start(() => {
              headerTranslateX.setValue(0);
            });
          });
        }
      },
      onPanResponderTerminate: () => {
        headerTranslateX.stopAnimation(() => {
          Animated.spring(headerTranslateX, {
            toValue: 0,
            useNativeDriver: true,
            tension: 50,
            friction: 7,
          }).start(() => {
            headerTranslateX.setValue(0);
          });
        });
        isSwiping.current = false;
      },
    })
  ).current;

  const loadReceipts = async () => {
    try {
      console.log('🔄 Loading receipts...');
      const userReceipts = await DatabaseService.getUserReceipts();
      console.log('📦 Receipts loaded:', userReceipts.length);
      console.log('📄 Receipts data:', userReceipts);

      setReceipts(userReceipts);

      // Calculate stats
      const total = userReceipts.reduce((sum, receipt) => sum + receipt.total, 0);
      const categories: Record<string, number> = {};

      userReceipts.forEach(receipt => {
        receipt.items.forEach(item => {
          categories[item.category] = (categories[item.category] || 0) + (item.price * item.quantity);
        });
      });

      setStats({
        total,
        count: userReceipts.length,
        categories
      });

      console.log('✅ Stats updated:', { total, count: userReceipts.length });
    } catch (error: any) {
      console.error('❌ Error loading receipts:', error);
      console.error('Error message:', error.message);
      console.error('Error stack:', error.stack);
      Alert.alert('Error', `Failed to load receipts: ${error.message || 'Unknown error'}`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadReceipts();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadReceipts();
  };

  const handleDeleteReceipt = (receiptId: string) => {
    console.log('🗑️ Handle delete called for receipt:', receiptId);
    setReceiptToDelete(receiptId);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (receiptToDelete) {
      setShowDeleteDialog(false);
      await performDelete(receiptToDelete);
      setReceiptToDelete(null);
    }
  };

  const cancelDelete = () => {
    setShowDeleteDialog(false);
    setReceiptToDelete(null);
  };

  const performDelete = async (receiptId: string) => {
    try {
      console.log('🗑️ Deleting receipt:', receiptId);
      const success = await DatabaseService.deleteReceipt(receiptId);
      if (success) {
        console.log('✅ Receipt deleted successfully');
        loadReceipts();
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          // No need for alert on success
        }
      } else {
        console.log('❌ Failed to delete receipt');
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          alert('Failed to delete receipt');
        } else {
          Alert.alert('Error', 'Failed to delete receipt');
        }
      }
    } catch (error: any) {
      console.error('❌ Error deleting receipt:', error);
      const errorMsg = error.message || 'Unknown error';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        alert(`Failed to delete receipt: ${errorMsg}`);
      } else {
        Alert.alert('Error', `Failed to delete receipt: ${errorMsg}`);
      }
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rp ${amount.toLocaleString('id-ID')}`;
  };

  const handleBackupToDrive = async () => {
    if (receipts.length === 0) {
      Alert.alert('Info', 'Tidak ada data untuk di-backup');
      return;
    }

    setBackingUp(true);
    try {
      // Convert receipts to CSV format
      // CSV Header
      const csvHeader = 'Store Name,Date,Total,Item Name,Item Price,Item Quantity,Item Category,Item Subtotal\n';

      // CSV Rows - one row per item
      const csvRows: string[] = [];

      receipts.forEach(receipt => {
        if (receipt.items && receipt.items.length > 0) {
          receipt.items.forEach(item => {
            const storeName = `"${(receipt.storeName || '').replace(/"/g, '""')}"`;
            const date = `"${receipt.date || ''}"`;
            const total = receipt.total || 0;
            const itemName = `"${(item.name || '').replace(/"/g, '""')}"`;
            const itemPrice = item.price || 0;
            const itemQuantity = item.quantity || 0;
            const itemCategory = `"${(item.category || '').replace(/"/g, '""')}"`;
            const itemSubtotal = (itemPrice * itemQuantity);

            csvRows.push(`${storeName},${date},${total},${itemName},${itemPrice},${itemQuantity},${itemCategory},${itemSubtotal}`);
          });
        } else {
          // If receipt has no items, add one row with receipt info only
          const storeName = `"${(receipt.storeName || '').replace(/"/g, '""')}"`;
          const date = `"${receipt.date || ''}"`;
          const total = receipt.total || 0;
          csvRows.push(`${storeName},${date},${total},,,,`);
        }
      });

      const csvString = csvHeader + csvRows.join('\n');

      // Create filename with timestamp
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      const filename = `smartmoney-backup-${timestamp}.csv`;

      if (Platform.OS === 'web') {
        // For web, download file
        const blob = new Blob(['\ufeff' + csvString], { type: 'text/csv;charset=utf-8;' }); // BOM for Excel UTF-8 support
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        Alert.alert('Sukses', 'Backup CSV berhasil didownload. Silakan upload ke Google Drive secara manual.');
      } else {
        const dir = (FileSystem as any).documentDirectory || (FileSystem as any).cacheDirectory || '';
        const fileUri = dir + filename;
        await FileSystem.writeAsStringAsync(fileUri, '\ufeff' + csvString, {
          encoding: 'utf8'
        });

        // Check if sharing is available
        const isAvailable = await Sharing.isAvailableAsync();
        if (isAvailable) {
          await Sharing.shareAsync(fileUri, {
            mimeType: 'text/csv',
            dialogTitle: 'Backup ke Google Drive',
            UTI: 'public.comma-separated-values-text'
          });
          Alert.alert('Sukses', 'File backup CSV siap. Pilih Google Drive untuk menyimpan.');
        } else {
          Alert.alert('Error', 'Sharing tidak tersedia di perangkat ini');
        }
      }
    } catch (error: any) {
      console.error('Error backing up:', error);
      Alert.alert('Error', `Gagal membuat backup: ${error.message || 'Unknown error'}`);
    } finally {
      setBackingUp(false);
    }
  };

  const openEditModal = (receipt: Receipt) => {
    setEditingReceipt({ ...receipt });
    setShowEditModal(true);
  };

  const closeEditModal = () => {
    setShowEditModal(false);
    setEditingReceipt(null);
  };

  const updateReceipt = async () => {
    if (!editingReceipt || !editingReceipt.id) return;

    try {
      console.log('✏️ Updating receipt:', editingReceipt.id);
      await DatabaseService.updateReceipt(editingReceipt.id, {
        storeName: editingReceipt.storeName,
        date: editingReceipt.date,
        total: editingReceipt.total,
        items: editingReceipt.items,
      });
      console.log('✅ Receipt updated successfully');
      closeEditModal();
      loadReceipts();
      Alert.alert('Success', 'Receipt updated successfully');
    } catch (error: any) {
      console.error('❌ Error updating receipt:', error);
      Alert.alert('Error', `Failed to update receipt: ${error.message || 'Unknown error'}`);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading receipts...</Text>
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
        style={[styles.headerRow, { transform: [{ translateX: headerTranslateXClamped }] }]}
        {...panResponder.panHandlers}
      >
        <Text style={styles.title}>Receipt History</Text>
        <TouchableOpacity
          onPress={handleBackupToDrive}
          disabled={backingUp || receipts.length === 0}
          style={[styles.backupButton, (backingUp || receipts.length === 0) && styles.backupButtonDisabled]}
          activeOpacity={0.7}
        >
          {backingUp ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <MaterialIcons name="cloud-upload" size={getResponsiveIconSize(20)} color={colors.backgroundSecondary} />
              <Text style={styles.backupButtonText}>Backup</Text>
            </>
          )}
        </TouchableOpacity>
      </Animated.View>

      {/* Stats Summary */}
      <View style={styles.statsCard}>
        <View style={styles.statItem}>
          <MaterialIcons name="receipt" size={getResponsiveIconSize(24)} color={colors.primary} />
          <Text style={styles.statValue}>{stats.count}</Text>
          <Text style={styles.statLabel}>Receipts</Text>
        </View>
        <View style={styles.statItem}>
          <MaterialIcons name="account-balance-wallet" size={getResponsiveIconSize(24)} color={colors.info} />
          <Text style={styles.statValue}>{formatCurrency(stats.total)}</Text>
          <Text style={styles.statLabel}>Total Spent</Text>
        </View>
      </View>

      {/* Category Breakdown */}
      {Object.keys(stats.categories).length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Spending by Category</Text>
          {Object.entries(stats.categories).map(([category, amount]) => (
            <View key={category} style={styles.categoryRow}>
              <Text style={styles.categoryName}>{category}</Text>
              <Text style={styles.categoryAmount}>{formatCurrency(amount)}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Receipts List */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Recent Receipts</Text>

        {receipts.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialIcons name="receipt-long" size={getResponsiveIconSize(60)} color={colors.textLight} />
            <Text style={styles.emptyText}>No receipts yet</Text>
            <Text style={styles.emptySubtext}>Scan your first receipt to get started</Text>
          </View>
        ) : (
          receipts.map((receipt) => (
            <View
              key={receipt.id}
              style={styles.receiptCard}
            >
              <View style={styles.receiptHeader}>
                <MaterialIcons name="store" size={getResponsiveIconSize(20)} color={colors.textSecondary} />
                <Text style={styles.storeName}>{receipt.storeName}</Text>
                <View style={styles.actionButtons}>
                  <TouchableOpacity
                    onPress={() => {
                      if (receipt.id) {
                        openEditModal(receipt);
                      }
                    }}
                    style={styles.editButton}
                    activeOpacity={0.7}
                  >
                    <MaterialIcons name="edit" size={getResponsiveIconSize(18)} color={colors.info} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      console.log('🗑️ Delete button clicked');
                      console.log('Receipt:', receipt);
                      console.log('Receipt ID:', receipt?.id);
                      if (receipt && receipt.id) {
                        await handleDeleteReceipt(receipt.id);
                      } else {
                        console.error('❌ Receipt ID missing');
                        if (Platform.OS === 'web' && typeof window !== 'undefined') {
                          alert('Receipt ID not found');
                        } else {
                          Alert.alert('Error', 'Receipt ID not found');
                        }
                      }
                    }}
                    style={styles.deleteButton}
                    activeOpacity={0.6}
                  >
                    <MaterialIcons name="delete" size={getResponsiveIconSize(24)} color={colors.error} />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  // TODO: Navigate to receipt detail
                  Alert.alert('Receipt Details',
                    `Store: ${receipt.storeName}\nDate: ${receipt.date}\nTotal: ${formatCurrency(receipt.total)}\nItems: ${receipt.items.length}`
                  );
                }}
              >
                <View style={styles.receiptDetails}>
                  <Text style={styles.receiptDate}>{receipt.date}</Text>
                  <Text style={styles.receiptTotal}>{formatCurrency(receipt.total)}</Text>
                </View>

                <View style={styles.itemsPreview}>
                  {receipt.items.slice(0, 2).map((item, index) => (
                    <Text key={index} style={styles.itemPreview}>
                      • {item.name} ({item.quantity}x)
                    </Text>
                  ))}
                  {receipt.items.length > 2 && (
                    <Text style={styles.moreItems}>+ {receipt.items.length - 2} more items</Text>
                  )}
                </View>
              </TouchableOpacity>
            </View>
          ))
        )}
      </View>

      {/* Edit Receipt Modal */}
      <Modal
        visible={showEditModal}
        transparent={true}
        animationType="slide"
        onRequestClose={closeEditModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Edit Receipt</Text>

            {editingReceipt && (
              <ScrollView style={styles.modalScrollView}>
                <Text style={styles.modalLabel}>Store Name</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editingReceipt.storeName}
                  onChangeText={(text) => setEditingReceipt({ ...editingReceipt, storeName: text })}
                />

                <Text style={styles.modalLabel}>Date</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editingReceipt.date}
                  onChangeText={(text) => setEditingReceipt({ ...editingReceipt, date: text })}
                  placeholder="DD/MM/YYYY"
                />

                <Text style={styles.modalLabel}>Total Amount</Text>
                <TextInput
                  style={styles.modalInput}
                  value={editingReceipt.total.toString()}
                  onChangeText={(text) => {
                    const num = parseInt(text) || 0;
                    setEditingReceipt({ ...editingReceipt, total: num });
                  }}
                  keyboardType="numeric"
                />

                <Text style={[styles.modalLabel, { marginTop: 20 }]}>Items</Text>
                {editingReceipt.items.map((item, index) => (
                  <View key={item.id || index} style={styles.editItemCard}>
                    <Text style={styles.editItemLabel}>Item {index + 1}</Text>
                    <TextInput
                      style={styles.modalInput}
                      value={item.name}
                      onChangeText={(text) => {
                        const newItems = [...editingReceipt.items];
                        newItems[index] = { ...item, name: text };
                        setEditingReceipt({ ...editingReceipt, items: newItems });
                      }}
                      placeholder="Item name"
                    />
                    <View style={styles.editItemRow}>
                      <View style={styles.editItemHalf}>
                        <Text style={styles.editItemSubLabel}>Price</Text>
                        <TextInput
                          style={styles.modalInput}
                          value={item.price.toString()}
                          onChangeText={(text) => {
                            const newItems = [...editingReceipt.items];
                            newItems[index] = { ...item, price: parseInt(text) || 0 };
                            const newTotal = newItems.reduce((sum, it) => sum + (it.price * it.quantity), 0);
                            setEditingReceipt({ ...editingReceipt, items: newItems, total: newTotal });
                          }}
                          keyboardType="numeric"
                        />
                      </View>
                      <View style={styles.editItemHalf}>
                        <Text style={styles.editItemSubLabel}>Quantity</Text>
                        <TextInput
                          style={styles.modalInput}
                          value={item.quantity.toString()}
                          onChangeText={(text) => {
                            const newItems = [...editingReceipt.items];
                            newItems[index] = { ...item, quantity: parseInt(text) || 1 };
                            const newTotal = newItems.reduce((sum, it) => sum + (it.price * it.quantity), 0);
                            setEditingReceipt({ ...editingReceipt, items: newItems, total: newTotal });
                          }}
                          keyboardType="numeric"
                        />
                      </View>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={closeEditModal}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalSaveButton]}
                onPress={updateReceipt}
              >
                <Text style={styles.modalSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        visible={showDeleteDialog}
        title="Delete Receipt"
        message="Are you sure you want to delete this receipt? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
        destructive={true}
      />
    </ScrollView>
  );
}

const getStyles = (colors: typeof lightColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: getResponsivePadding(20),
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: getResponsiveMargin(28),
    paddingTop: getResponsivePadding(8),
  },
  title: {
    fontSize: getResponsiveFontSize(32),
    fontWeight: '700',
    color: colors.textPrimary,
    flex: 1,
    letterSpacing: -0.4,
  },
  backupButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: getResponsivePadding(20),
    paddingVertical: getResponsivePadding(14),
    borderRadius: 14,
    gap: moderateScale(8),
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
    minHeight: 48,
  },
  backupButtonDisabled: {
    backgroundColor: colors.textLight,
    opacity: 0.6,
    shadowOpacity: 0,
    elevation: 0,
  },
  backupButtonText: {
    color: colors.backgroundSecondary,
    fontSize: getResponsiveFontSize(15),
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  statsCard: {
    flexDirection: 'row',
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 20,
    padding: getResponsivePadding(28),
    marginBottom: getResponsiveMargin(24),
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: moderateScale(16),
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: getResponsiveFontSize(22),
    fontWeight: '700',
    color: colors.textPrimary,
    marginVertical: getResponsiveMargin(8),
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  statLabel: {
    fontSize: getResponsiveFontSize(12),
    color: colors.textSecondary,
    fontWeight: '500',
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 20,
    padding: getResponsivePadding(28),
    marginBottom: getResponsiveMargin(24),
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 3,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  cardTitle: {
    fontSize: getResponsiveFontSize(22),
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: getResponsiveMargin(22),
    letterSpacing: -0.4,
  },
  categoryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: getResponsivePadding(12),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  categoryName: {
    fontSize: getResponsiveFontSize(15),
    color: colors.textPrimary,
    fontWeight: '500',
  },
  categoryAmount: {
    fontSize: getResponsiveFontSize(15),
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
  receiptCard: {
    backgroundColor: colors.background,
    borderRadius: 16,
    padding: getResponsivePadding(20),
    marginBottom: getResponsiveMargin(16),
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadowLight,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 1,
  },
  receiptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: getResponsiveMargin(14),
  },
  storeName: {
    flex: 1,
    fontSize: getResponsiveFontSize(18),
    fontWeight: '600',
    color: colors.textPrimary,
    marginLeft: moderateScale(10),
    letterSpacing: -0.2,
  },
  actionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: moderateScale(4),
    zIndex: 1000,
  },
  editButton: {
    padding: getResponsivePadding(8),
    zIndex: 1001,
  },
  deleteButton: {
    padding: getResponsivePadding(10),
    minWidth: moderateScale(44),
    minHeight: moderateScale(44),
    justifyContent: 'center',
    alignItems: 'center',
    cursor: 'pointer',
    zIndex: 1002,
  },
  receiptDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: getResponsiveMargin(12),
  },
  receiptDate: {
    fontSize: getResponsiveFontSize(13),
    color: colors.textSecondary,
    fontWeight: '400',
  },
  receiptTotal: {
    fontSize: getResponsiveFontSize(17),
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: -0.2,
  },
  itemsPreview: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: getResponsivePadding(12),
  },
  itemPreview: {
    fontSize: getResponsiveFontSize(13),
    color: colors.textSecondary,
    marginBottom: getResponsiveMargin(5),
    fontWeight: '400',
  },
  moreItems: {
    fontSize: getResponsiveFontSize(12),
    color: colors.textTertiary,
    fontStyle: 'italic',
    fontWeight: '400',
  },
  loadingText: {
    marginTop: getResponsiveMargin(12),
    fontSize: getResponsiveFontSize(16),
    color: colors.textSecondary,
    fontWeight: '400',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.backgroundSecondary,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: getResponsivePadding(24),
    maxHeight: '90%',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  modalTitle: {
    fontSize: getResponsiveFontSize(26),
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: getResponsiveMargin(24),
    letterSpacing: -0.3,
  },
  modalScrollView: {
    maxHeight: moderateScale(500),
  },
  modalLabel: {
    fontSize: getResponsiveFontSize(15),
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: getResponsiveMargin(10),
    marginTop: getResponsiveMargin(12),
  },
  modalInput: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    padding: getResponsivePadding(14),
    fontSize: getResponsiveFontSize(16),
    color: colors.textPrimary,
    backgroundColor: colors.background,
    fontWeight: '400',
  },
  editItemCard: {
    backgroundColor: colors.background,
    borderRadius: 12,
    padding: getResponsivePadding(18),
    marginBottom: getResponsiveMargin(16),
    borderWidth: 1,
    borderColor: colors.border,
  },
  editItemLabel: {
    fontSize: getResponsiveFontSize(17),
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: getResponsiveMargin(8),
  },
  editItemRow: {
    flexDirection: 'row',
    gap: moderateScale(12),
    marginTop: getResponsiveMargin(8),
  },
  editItemHalf: {
    flex: 1,
  },
  editItemSubLabel: {
    fontSize: getResponsiveFontSize(13),
    color: colors.textSecondary,
    marginBottom: getResponsiveMargin(4),
  },
  modalButtons: {
    flexDirection: 'row',
    gap: moderateScale(12),
    marginTop: getResponsiveMargin(24),
  },
  modalButton: {
    flex: 1,
    paddingVertical: getResponsivePadding(14),
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelButton: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalSaveButton: {
    backgroundColor: colors.primary,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },
  modalCancelText: {
    fontSize: getResponsiveFontSize(16),
    fontWeight: '600',
    color: colors.textSecondary,
  },
  modalSaveText: {
    fontSize: getResponsiveFontSize(16),
    fontWeight: '600',
    color: colors.backgroundSecondary,
  },
});
