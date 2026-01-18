// app/(auth)/scan/index.tsx
import { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, ActivityIndicator, TextInput, Modal, Platform, Animated, PanResponder } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import VisionCameraOCRService, { ReceiptItem } from '../../../lib/vision-camera-ocr';
import DatabaseService, { PriceRecommendation } from '../../../lib/database';
import { router } from 'expo-router';
import { useTheme } from '../../../context/ThemeContext';

const CATEGORIES = [
  'Makanan & Minuman',
  'Transportasi',
  'Belanja Bulanan',
  'Hiburan',
  'Kesehatan',
  'Tagihan',
  'Elektronik',
  'Pakaian',
  'Pendidikan',
  'Lainnya'
];

export default function ScanScreen() {
  const { isDarkMode, setTheme, colors } = useTheme();
  const [image, setImage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [tax, setTax] = useState<number>(0);
  const [storeName, setStoreName] = useState<string>('');
  const [date, setDate] = useState<string>('');
  const [extractedText, setExtractedText] = useState<string>('');
  const [showConfirm, setShowConfirm] = useState(false);
  const [balance, setBalance] = useState<number>(0);
  const [editingItem, setEditingItem] = useState<ReceiptItem | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [recommendations, setRecommendations] = useState<Record<string, PriceRecommendation>>({});
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  const isDarkModeRef = useRef(isDarkMode);
  useEffect(() => {
    isDarkModeRef.current = isDarkMode;
  }, [isDarkMode]);

  const touchStartX = useRef<number>(0);
  const touchStartY = useRef<number>(0);
  const headerTranslateX = useRef(new Animated.Value(0)).current;
  const headerTranslateXClamped = useRef(Animated.diffClamp(headerTranslateX, -120, 120)).current;
  const isSwiping = useRef(false);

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

  useEffect(() => {
    loadBalance();
  }, []);

  // Auto-process receipt when image is set
  useEffect(() => {
    if (image && !processing) {
      console.log('🔄 Image detected, auto-processing receipt...');
      // Small delay to ensure image is fully loaded
      const timer = setTimeout(() => {
        processReceipt();
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [image]);


  const loadBalance = async () => {
    const bal = await DatabaseService.getUserBalance();
    setBalance(bal);
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'We need access to your photos to scan receipts');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setImage(result.assets[0].uri);
      resetForm();
    }
  };

  const takePhoto = async () => {
    console.log('📸 ========== takePhoto START ==========');
    console.log('📸 Platform:', Platform.OS);
    console.log('📸 ImagePicker available:', !!ImagePicker);

    // Show tips before taking photo
    Alert.alert(
      ' Pastikan lighting cukup terang\n',
      ' Foto harus fokus dan jelas\n' +
      ' Hasil OCR akan lebih akurat!',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'OK, Take Photo', onPress: () => takePhotoNow() }
      ]
    );
  };

  const takePhotoNow = async () => {
    console.log('📸 Starting camera...');

    // Check if running on web
    if (Platform.OS === 'web') {
      console.log('❌ Running on web - camera not available');
      Alert.alert(
        'Camera Not Available',
        'Kamera tidak tersedia di browser web.\n\nSilakan gunakan "Choose from Gallery" untuk memilih gambar dari perangkat Anda.\n\nUntuk menggunakan kamera, jalankan aplikasi di perangkat Android atau iOS (bukan di browser).'
      );
      return;
    }

    try {
      console.log('📸 Step 1: Requesting camera permission...');

      // Check if ImagePicker has requestCameraPermissionsAsync
      if (!ImagePicker.requestCameraPermissionsAsync) {
        console.error('❌ ImagePicker.requestCameraPermissionsAsync not available');
        Alert.alert('Error', 'Fitur kamera tidak tersedia. Pastikan expo-image-picker sudah terinstall dengan benar.');
        return;
      }

      // Request camera permissions
      const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
      console.log('📸 Permission result:', JSON.stringify(permissionResult, null, 2));
      console.log('📸 Permission status:', permissionResult.status);

      if (permissionResult.status !== 'granted') {
        console.log('❌ Permission denied:', permissionResult.status);
        Alert.alert(
          'Permission Required',
          'Akses kamera diperlukan untuk mengambil foto struk.\n\nSilakan aktifkan izin kamera di:\n• Pengaturan > Aplikasi > SmartMoney > Izin > Kamera\n\nAtau:\n• Settings > SmartMoney > Camera',
          [
            { text: 'Batal', style: 'cancel' },
            { text: 'OK', style: 'default' }
          ]
        );
        return;
      }

      console.log('✅ Step 2: Permission granted, launching camera...');

      // Check if launchCameraAsync is available
      if (!ImagePicker.launchCameraAsync) {
        console.error('❌ ImagePicker.launchCameraAsync not available');
        Alert.alert('Error', 'Fitur kamera tidak tersedia. Pastikan expo-image-picker sudah terinstall dengan benar.');
        return;
      }

      console.log('📸 Calling launchCameraAsync...');

      // Launch camera - this will open the native camera app
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: 'Images',
        allowsEditing: true,
        quality: 0.8,
        aspect: [4, 3],
      });

      console.log('📸 Step 3: Camera result received:', JSON.stringify(result, null, 2));
      console.log('📸 Result canceled:', result.canceled);
      console.log('📸 Result assets:', result.assets);

      if (!result.canceled && result.assets && result.assets.length > 0 && result.assets[0]) {
        console.log('✅ Photo taken successfully:', result.assets[0].uri);
        setImage(result.assets[0].uri);
        resetForm();
      } else {
        console.log('❌ User canceled camera or no photo taken');
      }

      console.log('📸 ========== takePhoto END ==========');
    } catch (error: any) {
      console.error('❌ ========== ERROR in takePhoto ==========');
      console.error('❌ Error type:', typeof error);
      console.error('❌ Error:', error);
      console.error('❌ Error message:', error?.message);
      console.error('❌ Error stack:', error?.stack);
      console.error('❌ ==========================================');

      Alert.alert(
        'Error',
        `Gagal membuka kamera:\n${error?.message || error?.toString() || 'Unknown error'}\n\nPastikan:\n1. Aplikasi berjalan di perangkat mobile (bukan web)\n2. Izin kamera sudah diberikan\n3. Perangkat memiliki kamera yang berfungsi\n4. expo-image-picker sudah terinstall dengan benar`
      );
    }
  };

  const resetForm = () => {
    setItems([]);
    setTotal(0);
    setTax(0);
    setStoreName('');
    setDate('');
    setExtractedText('');
    setShowConfirm(false);
    setRecommendations({});
  };

  const processReceipt = async (showAlert = true) => {
    if (!image) {
      if (showAlert) {
        Alert.alert('No Image', 'Please select an image first');
      }
      return;
    }

    if (processing) {
      console.log('⚠️ Already processing, skipping...');
      return;
    }

    console.log('🔄 Starting receipt processing...');
    setProcessing(true);

    try {
      console.log('🔍 Starting OCR processing...');

      let ocrText: string = '';
      let receiptData;

      try {
        // Use OCR.space API (Reliable, works with Expo)
        console.log('🔍 Using OCR.space API for text recognition...');
        ocrText = await VisionCameraOCRService.processReceiptFromImage(image);
        console.log('✅ OCR text extracted:', ocrText.substring(0, 100));

        // Parse OCR text to structured data
        receiptData = VisionCameraOCRService.parseReceiptText(ocrText);
        console.log('✅ Parsed receipt data:', receiptData);

        if (receiptData.items.length === 0) {
          console.warn('⚠️ No items found, but proceeding with extracted text');
        }
      } catch (ocrError: any) {
        console.warn('⚠️ OCR failed:', ocrError);
        throw new Error(ocrError.message || 'OCR extraction failed');
      }

      setItems(receiptData.items);
      setTotal(receiptData.total);
      setStoreName(receiptData.storeName);
      setDate(receiptData.date);
      setTax(0);
      setExtractedText(ocrText);
      setShowConfirm(true);

      loadRecommendations(receiptData.items, receiptData.storeName);

      Alert.alert('Success!', `Found ${receiptData.items.length} items\nTotal: Rp ${receiptData.total.toLocaleString()}\n\nPlease review and confirm.`);
    } catch (error: any) {
      console.error('❌ OCR Error:', error);

      let errorMessage = error.message || 'Unknown error';
      if (errorMessage.includes('API Key')) {
        errorMessage = 'API Key missing. Please configure in lib/ocr.ts';
      } else if (errorMessage.includes('Network')) {
        errorMessage = 'Network error. Check your internet.';
      }

      Alert.alert(
        'OCR Failed',
        `Could not extract text.\n\nReason: ${errorMessage}\n\nPlease try again or manually enter items.`
      );

      setProcessing(false);
    } finally {
      setProcessing(false);
    }
  };

  const loadRecommendations = async (itemsList: ReceiptItem[], currentStore: string) => {
    setLoadingRecommendations(true);
    const recs: Record<string, PriceRecommendation> = {};

    try {
      for (const item of itemsList) {
        try {
          const rec = await DatabaseService.getPriceRecommendations(
            item.name,
            item.category,
            item.price,
            currentStore
          );
          recs[item.id] = rec;
        } catch (error) {
          console.error(`Error loading recommendation for ${item.name}:`, error);
        }
      }
      setRecommendations(recs);
    } catch (error) {
      console.error('Error loading recommendations:', error);
    } finally {
      setLoadingRecommendations(false);
    }
  };

  const updateItem = (itemId: string, field: keyof ReceiptItem, value: any) => {
    setItems(items.map(item => {
      if (item.id === itemId) {
        const updated = { ...item, [field]: value };
        if (field === 'price' || field === 'quantity') {
          // Recalculate total when price/quantity changes
          const newTotal = items.reduce((sum, it) => {
            if (it.id === itemId) {
              return sum + (updated.price * updated.quantity);
            }
            return sum + (it.price * it.quantity);
          }, 0);
          setTotal(newTotal + tax);
        }
        return updated;
      }
      return item;
    }));
  };

  const removeItem = (itemId: string) => {
    const newItems = items.filter(item => item.id !== itemId);
    setItems(newItems);
    const newTotal = newItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    setTotal(newTotal + tax);
  };

  const confirmAndSave = async () => {
    if (items.length === 0 || !storeName) {
      Alert.alert('Error', 'Please process receipt first');
      return;
    }

    setSaving(true);
    try {
      await DatabaseService.saveReceipt({
        storeName,
        date,
        total,
        items,
        tax,
        imageUrl: image || undefined,
      });

      await loadBalance();
      setShowConfirm(false);
      setImage(null); // Reset image state
      Alert.alert('Success!', 'Receipt saved successfully and balance deducted.', [
        { text: 'OK', onPress: () => router.push('/(auth)/history') }
      ]);
      resetForm();
    } catch (error: any) {
      console.error('Save error:', error);
      Alert.alert('Error', error.message || 'Failed to save receipt');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (item: ReceiptItem) => {
    setEditingItem(item);
    setShowEditModal(true);
  };

  const saveEditedItem = () => {
    if (editingItem) {
      const updatedItems = items.map(item => 
        item.id === editingItem.id ? { ...editingItem } : item
      );
      setItems(updatedItems);
      
      const newTotal = updatedItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
      setTotal(newTotal + tax);
      
      setShowEditModal(false);
      setEditingItem(null);
    }
  };

  if (showConfirm && items.length > 0) {
    return (
      <ScrollView style={[styles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <Animated.View
          style={[
            styles.header,
            {
              backgroundColor: colors.backgroundSecondary,
              borderBottomColor: colors.borderLight,
              justifyContent: 'center',
              transform: [{ translateX: headerTranslateXClamped }],
            },
          ]}
          {...panResponder.panHandlers}
        >
          <TouchableOpacity onPress={() => setShowConfirm(false)} style={[styles.backButton, { position: 'absolute', left: 20, zIndex: 1 }]}>
            <MaterialIcons name="arrow-back" size={24} color={colors.textSecondary} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: colors.textPrimary, textAlign: 'center' }]}>Confirm Receipt</Text>
        </Animated.View>

        <View style={styles.content}>
          <View style={[styles.confirmCard, { backgroundColor: colors.background, borderRadius: 12, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 }]}>
            {/* Store Info */}
            <View style={styles.storeInfo}>
              <MaterialIcons name="store" size={24} color={colors.primary} />
              <View style={styles.storeInfoText}>
                <Text style={styles.storeLabel}>Store Name</Text>
                <TextInput
                  style={[styles.storeInput, { color: colors.textPrimary, borderColor: colors.border }]}
                  value={storeName}
                  onChangeText={setStoreName}
                  placeholder="Store name"
                  placeholderTextColor={colors.textTertiary}
                />
              </View>
            </View>

            <View style={styles.dateInfo}>
              <MaterialIcons name="calendar-today" size={20} color={colors.textSecondary} />
              <TextInput
                style={[styles.dateInput, { color: colors.textSecondary, borderColor: colors.border }]}
                value={date}
                onChangeText={setDate}
                placeholder="Date"
                placeholderTextColor={colors.textTertiary}
              />
            </View>

            {/* Items List */}
            <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginTop: 20 }]}>Items</Text>
            {items.map((item, index) => (
              <View key={item.id} style={[styles.itemCard, { borderBottomColor: colors.borderLight }]}>
                <View style={styles.itemInfo}>
                  <Text style={[styles.itemNumber, { color: colors.textSecondary }]}>{index + 1}.</Text>
                  <View style={styles.itemDetails}>
                    <Text style={[styles.itemName, { color: colors.textPrimary }]}>{item.name}</Text>
                    <Text style={[styles.itemMeta, { color: colors.textSecondary }]}>
                      {item.quantity}x @ Rp {item.price.toLocaleString()} • {item.category}
                    </Text>
                    <Text style={[styles.itemSubtotal, { color: colors.primary }]}>
                      Subtotal: Rp {(item.price * item.quantity).toLocaleString()}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => openEditModal(item)}
                >
                  <MaterialIcons name="edit" size={20} color={colors.info} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => removeItem(item.id)}
                >
                  <MaterialIcons name="delete" size={20} color={colors.error} />
                </TouchableOpacity>
              </View>
            ))}

            {/* Summary */}
            <View style={[styles.summarySection, { borderTopColor: colors.border, borderTopWidth: 1, marginTop: 20, paddingTop: 15 }]}>
                <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Subtotal:</Text>
                <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
                    Rp {(total - tax).toLocaleString()}
                </Text>
                </View>
                <View style={styles.summaryRow}>
                <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Tax:</Text>
                <TextInput
                    style={[styles.taxInput, { color: colors.textPrimary, borderColor: colors.border }]}
                    value={tax.toString()}
                    onChangeText={(text) => {
                    const taxValue = parseInt(text) || 0;
                    setTax(taxValue);
                    const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
                    setTotal(subtotal + taxValue);
                    }}
                    placeholder="0"
                    keyboardType="numeric"
                />
                </View>
                <View style={[styles.summaryRow, styles.totalRow, { borderTopColor: colors.border }]}>
                <Text style={[styles.totalLabel, { color: colors.textPrimary }]}>Total:</Text>
                <Text style={[styles.totalAmount, { color: colors.primary }]}>Rp {total.toLocaleString()}</Text>
                </View>
            </View>
          </View>

          {/* Buttons */}
          <TouchableOpacity
            style={[styles.confirmButton, { backgroundColor: colors.primary, marginTop: 20 }]}
            onPress={confirmAndSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <MaterialIcons name="check-circle" size={24} color="#fff" />
                <Text style={styles.confirmButtonText}>Confirm & Save</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => setShowConfirm(false)}
          >
            <Text style={[styles.cancelButtonText, { color: colors.textSecondary }]}>Cancel</Text>
          </TouchableOpacity>
        </View>

        {/* Edit Item Modal */}
        <Modal
          visible={showEditModal}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setShowEditModal(false)}
        >
          <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
            <View style={[styles.modalContent, { backgroundColor: colors.backgroundSecondary }]}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Edit Item</Text>
              {editingItem && (
                <>
                  <Text style={[styles.modalLabel, { color: colors.textSecondary }]}>Item Name</Text>
                  <TextInput
                    style={[styles.modalInput, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background }]}
                    value={editingItem.name}
                    onChangeText={(text) => setEditingItem({ ...editingItem, name: text })}
                  />
                  <Text style={[styles.modalLabel, { color: colors.textSecondary }]}>Price</Text>
                  <TextInput
                    style={[styles.modalInput, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background }]}
                    value={editingItem.price.toString()}
                    onChangeText={(text) => setEditingItem({ ...editingItem, price: parseInt(text) || 0 })}
                    keyboardType="numeric"
                  />
                  <Text style={[styles.modalLabel, { color: colors.textSecondary }]}>Quantity</Text>
                  <TextInput
                    style={[styles.modalInput, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background }]}
                    value={editingItem.quantity.toString()}
                    onChangeText={(text) => setEditingItem({ ...editingItem, quantity: parseInt(text) || 1 })}
                    keyboardType="numeric"
                  />
                  
                  <Text style={[styles.modalLabel, { color: colors.textSecondary }]}>Category</Text>
                  <TouchableOpacity 
                    style={[styles.modalInput, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background, justifyContent: 'center' }]}
                    onPress={() => setShowCategoryModal(true)}
                  >
                    <Text style={{ color: colors.textPrimary }}>{editingItem.category || 'Select Category'}</Text>
                  </TouchableOpacity>
                </>
              )}
              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.modalCancelButton}
                  onPress={() => setShowEditModal(false)}
                >
                  <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalSaveButton, { backgroundColor: colors.primary }]}
                  onPress={saveEditedItem}
                >
                  <Text style={styles.modalSaveText}>Save</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Category Selection Modal */}
        <Modal
            visible={showCategoryModal}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setShowCategoryModal(false)}
        >
            <View style={[styles.modalOverlay, { backgroundColor: 'rgba(0,0,0,0.5)' }]}>
                <View style={[styles.modalContent, { backgroundColor: colors.backgroundSecondary, maxHeight: '60%' }]}>
                    <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Select Category</Text>
                    <ScrollView>
                        {CATEGORIES.map((cat) => (
                            <TouchableOpacity
                                key={cat}
                                style={{ padding: 15, borderBottomWidth: 1, borderBottomColor: colors.borderLight }}
                                onPress={() => {
                                    if (editingItem) {
                                        setEditingItem({ ...editingItem, category: cat });
                                    }
                                    setShowCategoryModal(false);
                                }}
                            >
                                <Text style={{ fontSize: 16, color: colors.textPrimary }}>{cat}</Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                    <TouchableOpacity
                        style={[styles.modalCancelButton, { alignSelf: 'center', marginTop: 10 }]}
                        onPress={() => setShowCategoryModal(false)}
                    >
                        <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>Close</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </Modal>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <Animated.View
        style={[
          styles.header,
          {
            backgroundColor: colors.backgroundSecondary,
            borderBottomColor: colors.borderLight,
            transform: [{ translateX: headerTranslateXClamped }],
          },
        ]}
        {...panResponder.panHandlers}
      >
        <Text style={[styles.title, { color: colors.textPrimary }]}>Scan Receipt</Text>
        <TouchableOpacity
          style={styles.helpButton}
          onPress={() => setShowHelpModal(true)}
        >
          <MaterialIcons name="help-outline" size={28} color={colors.primary} />
        </TouchableOpacity>
      </Animated.View>

      {/* Help Modal */}
      <Modal
        visible={showHelpModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowHelpModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.helpModalContent}>
            <View style={styles.helpHeader}>
              <Text style={styles.helpTitle}>📸 Cara Kerja OCR</Text>
              <TouchableOpacity onPress={() => setShowHelpModal(false)}>
                <MaterialIcons name="close" size={28} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.helpBody}>
              <Text style={styles.helpSectionTitle}>🔍 Proses OCR:</Text>
              <Text style={styles.helpText}>
                1. Foto struk diambil dengan kamera{'\n'}
                2. Gambar di-convert ke format base64{'\n'}
                3. Dikirim ke server OCR.space via internet{'\n'}
                4. AI/ML model detect & extract text{'\n'}
                5. Text di-parse menjadi items & harga{'\n'}
              </Text>

              <Text style={styles.helpSectionTitle}>✅ Tips Foto Struk Bagus:</Text>
              <Text style={styles.helpText}>
                ✓ Lighting cukup terang (tidak gelap){'\n'}
                ✓ Foto harus fokus dan jelas{'\n'}
                ✓ Posisi kamera lurus (tidak miring){'\n'}
                ✓ Struk rata, tidak kusut/robek{'\n'}
                ✓ Jarak tidak terlalu jauh/dekat{'\n'}
                ✓ Background polos untuk kontras{'\n'}
                ✓ Text di struk cukup besar{'\n'}
              </Text>

              <Text style={styles.helpSectionTitle}>❌ Kenapa Hasil Berantakan?</Text>
              <Text style={styles.helpText}>
                • Foto blur atau tidak fokus{'\n'}
                • Lighting kurang (terlalu gelap/terang){'\n'}
                • Foto miring atau angle tidak pas{'\n'}
                • Font struk terlalu kecil/tipis{'\n'}
                • Kertas struk kusut/kotor{'\n'}
                • Background ramai (tidak kontras){'\n'}
              </Text>

              <Text style={styles.helpSectionTitle}>💡 Solusi:</Text>
              <Text style={styles.helpText}>
                • Foto ulang dengan kondisi lebih baik{'\n'}
                • Edit manual hasil OCR jika perlu{'\n'}
                • Pastikan semua tips di atas diikuti{'\n'}
              </Text>
            </ScrollView>

            <TouchableOpacity 
              style={styles.helpCloseButton}
              onPress={() => setShowHelpModal(false)}
            >
              <Text style={styles.helpCloseText}>Mengerti</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <View style={styles.content}>
        {!image ? (
          <View style={styles.uploadSection}>
            <MaterialIcons name="receipt" size={80} color="#ccc" />
            <Text style={styles.uploadText}>No image selected</Text>

            <TouchableOpacity style={styles.button} onPress={pickImage}>
              <MaterialIcons name="photo-library" size={24} color="#fff" />
              <Text style={styles.buttonText}>Choose from Gallery</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.button, styles.buttonSecondary]}
              onPress={async () => {
                console.log('📸 ========== BUTTON CLICKED ==========');
                console.log('📸 Button pressed - calling takePhoto...');
                try {
                  await takePhoto();
                } catch (error) {
                  console.error('❌ Error in button handler:', error);
                  Alert.alert('Error', 'Terjadi kesalahan saat membuka kamera');
                }
              }}
              activeOpacity={0.7}
            >
              <MaterialIcons name="camera-alt" size={24} color="#4CAF50" />
              <Text style={[styles.buttonText, styles.buttonTextSecondary]}>Take Photo</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.previewSection}>
            <View style={styles.imagePreview}>
              <MaterialIcons name="image" size={60} color="#4CAF50" />
              <Text style={styles.previewText}>Image selected</Text>
            </View>

            <TouchableOpacity
              style={styles.processButton}
              onPress={processReceipt}
              disabled={processing}
            >
              {processing ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <MaterialIcons name="receipt-long" size={24} color="#fff" />
                  <Text style={styles.processButtonText}>Process Receipt</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.changeButton}
              onPress={() => {
                setImage(null);
                resetForm();
              }}
            >
              <Text style={styles.changeButtonText}>Change Image</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#fff',
    padding: 20,
    paddingTop: 60,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  helpButton: {
    padding: 5,
  },
  backButton: {
    marginRight: 15,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#333',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  uploadSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  uploadText: {
    fontSize: 16,
    color: '#999',
    marginTop: 20,
    marginBottom: 30,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4CAF50',
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
    width: '100%',
    gap: 10,
  },
  buttonSecondary: {
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#4CAF50',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonTextSecondary: {
    color: '#4CAF50',
  },
  previewSection: {
    width: '100%',
  },
  imagePreview: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    borderWidth: 2,
    borderColor: '#e0e0e0',
    borderStyle: 'dashed',
  },
  previewText: {
    color: '#999',
    fontSize: 14,
    marginTop: 10,
  },
  processButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4CAF50',
    padding: 15,
    borderRadius: 8,
    marginBottom: 20,
    gap: 10,
  },
  processButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  changeButton: {
    padding: 15,
    alignItems: 'center',
  },
  changeButtonText: {
    color: '#4CAF50',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  storeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
  },
  storeInfoText: {
    flex: 1,
    marginLeft: 15,
  },
  storeLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 5,
  },
  storeInput: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingVertical: 5,
  },
  dateInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  dateInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 14,
    color: '#666',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingVertical: 5,
  },
  itemsCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  itemInfo: {
    flex: 1,
    flexDirection: 'row',
  },
  itemNumber: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
    marginRight: 10,
    width: 25,
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  itemMeta: {
    fontSize: 12,
    color: '#666',
    marginBottom: 5,
  },
  itemSubtotal: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4CAF50',
  },
  editButton: {
    padding: 8,
    marginLeft: 10,
  },
  deleteButton: {
    padding: 8,
    marginLeft: 5,
  },
  summaryCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#666',
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  taxInput: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    textAlign: 'right',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    width: 100,
    paddingVertical: 5,
  },
  totalRow: {
    borderTopWidth: 2,
    borderTopColor: '#e0e0e0',
    marginTop: 10,
    paddingTop: 15,
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  totalAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  balanceCard: {
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
    alignItems: 'center',
  },
  balanceLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  balanceAmount: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginBottom: 5,
  },
  balanceAmountNegative: {
    color: '#f44336',
  },
  balanceAfter: {
    fontSize: 12,
    color: '#666',
  },
  balanceAfterNegative: {
    color: '#f44336',
    fontWeight: 'bold',
  },
  balanceWarning: {
    fontSize: 12,
    color: '#FF9800',
    marginTop: 8,
    textAlign: 'center',
  },
  confirmButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4CAF50',
    padding: 18,
    borderRadius: 12,
    marginBottom: 15,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  confirmButtonDisabled: {
    backgroundColor: '#ccc',
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  cancelButton: {
    padding: 15,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    width: '90%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 20,
  },
  modalLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
    marginTop: 10,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: '#333',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 20,
    gap: 10,
  },
  modalCancelButton: {
    padding: 12,
    paddingHorizontal: 20,
  },
  modalCancelText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  modalSaveButton: {
    backgroundColor: '#4CAF50',
    padding: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
  },
  modalSaveText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  recommendationsCard: {
    backgroundColor: '#FFF3E0',
    borderRadius: 12,
    padding: 20,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#FFE0B2',
  },
  recommendationItem: {
    marginBottom: 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#FFE0B2',
  },
  recommendationItemName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  recommendationCurrentPrice: {
    fontSize: 14,
    color: '#666',
    marginBottom: 12,
  },
  recommendationTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 10,
  },
  recommendationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
    borderRadius: 8,
    marginBottom: 8,
  },
  recommendationStoreInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  recommendationStoreName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginLeft: 8,
  },
  recommendationPriceInfo: {
    alignItems: 'flex-end',
  },
  recommendationPrice: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  recommendationSavings: {
    fontSize: 12,
    color: '#FF9800',
    fontWeight: '600',
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
    justifyContent: 'space-between',
    padding: 20,
  },
  cameraCloseButton: {
    alignSelf: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 20,
    padding: 10,
    marginTop: 40,
  },
  cameraControls: {
    alignItems: 'center',
    paddingBottom: 40,
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fff',
    borderWidth: 4,
    borderColor: '#4CAF50',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#4CAF50',
  },
  cameraPermissionView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#000',
    padding: 20,
  },
  cameraPermissionText: {
    color: '#fff',
    fontSize: 18,
    marginTop: 20,
    marginBottom: 30,
    textAlign: 'center',
  },
  cameraPermissionButton: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 8,
  },
  cameraPermissionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  helpModalContent: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 0,
    width: '90%',
    maxHeight: '80%',
  },
  helpHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  helpTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#333',
  },
  helpBody: {
    padding: 20,
    maxHeight: 400,
  },
  helpSectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 15,
    marginBottom: 10,
  },
  helpText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 22,
    marginBottom: 10,
  },
  helpCloseButton: {
    backgroundColor: '#4CAF50',
    padding: 15,
    margin: 20,
    borderRadius: 8,
    alignItems: 'center',
  },
  helpCloseText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
