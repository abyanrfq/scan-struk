// lib/database.ts - Database Service untuk Receipts
import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  orderBy,
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  updateDoc,
  increment,
  runTransaction
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { ReceiptItem } from './ocr';

export interface Receipt {
  id?: string;
  userId: string;
  storeName: string;
  date: string;
  total: number;
  items: ReceiptItem[];
  imageUrl?: string;
  createdAt: any;
  category?: string;
  tax?: number;
  confirmed?: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  balance: number;
  settings: {
    currency: string;
    monthlyBudget: number;
  };
  createdAt: string;
}

export interface PriceRecommendation {
  itemName: string;
  category: string;
  currentPrice: number;
  currentStore: string;
  recommendations: {
    storeName: string;
    price: number;
    savings: number;
  }[];
}

class DatabaseService {
  // Get user balance
  async getUserBalance(): Promise<number> {
    try {
      const user = auth.currentUser;
      if (!user) return 0;

      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const data = userDoc.data();
        return data.balance || 0;
      }
      return 0;
    } catch (error) {
      console.error('❌ Error getting balance:', error);
      return 0;
    }
  }

  // Update user balance (add/subtract)
  async updateBalance(amount: number): Promise<boolean> {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated');

      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        balance: increment(amount)
      });

      console.log('✅ Balance updated:', amount);
      return true;
    } catch (error) {
      console.error('❌ Error updating balance:', error);
      throw error;
    }
  }

  // Add balance (top-up)
  async addBalance(amount: number): Promise<boolean> {
    try {
      if (amount <= 0) {
        throw new Error('Amount must be greater than 0');
      }
      return await this.updateBalance(amount);
    } catch (error) {
      console.error('❌ Error adding balance:', error);
      throw error;
    }
  }

  // Set balance directly (edit balance)
  async setBalance(newBalance: number): Promise<boolean> {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated');

      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        balance: newBalance
      });

      console.log('✅ Balance set to:', newBalance);
      return true;
    } catch (error) {
      console.error('❌ Error setting balance:', error);
      throw error;
    }
  }

  // Save receipt and deduct balance
  async saveReceipt(receiptData: Omit<Receipt, 'id' | 'userId' | 'createdAt' | 'confirmed'>): Promise<string> {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated');

      return await runTransaction(db, async (transaction) => {
        // Get user document
        const userRef = doc(db, 'users', user.uid);
        const userDoc = await transaction.get(userRef);

        if (!userDoc.exists()) {
          throw new Error('User profile not found');
        }

        // Create receipt (balance can go negative for money management)
        const receipt: Receipt = {
          ...receiptData,
          userId: user.uid,
          createdAt: Timestamp.now(),
          confirmed: true
        };

        const receiptRef = doc(collection(db, 'receipts'));
        transaction.set(receiptRef, receipt);

        // Deduct balance
        transaction.update(userRef, {
          balance: increment(-receiptData.total)
        });

        console.log('✅ Receipt saved and balance deducted');
        return receiptRef.id;
      });
    } catch (error: any) {
      console.error('❌ Error saving receipt:', error);
      throw error;
    }
  }

  // Save receipt without deducting balance (for confirmation step)
  async saveReceiptDraft(receiptData: Omit<Receipt, 'id' | 'userId' | 'createdAt' | 'confirmed'>): Promise<string> {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated');

      const receipt: Receipt = {
        ...receiptData,
        userId: user.uid,
        createdAt: Timestamp.now(),
        confirmed: false
      };

      const docRef = await addDoc(collection(db, 'receipts'), receipt);
      console.log('✅ Receipt draft saved with ID:', docRef.id);
      return docRef.id;
    } catch (error) {
      console.error('❌ Error saving receipt draft:', error);
      throw error;
    }
  }

  // Get all receipts for current user
  async getUserReceipts(): Promise<Receipt[]> {
    try {
      const user = auth.currentUser;
      if (!user) {
        console.log('❌ No user authenticated');
        return [];
      }

      console.log('🔍 Fetching receipts for user:', user.uid);

      // Try with orderBy first, if fails, try without orderBy
      let querySnapshot;
      try {
        const q = query(
          collection(db, 'receipts'),
          where('userId', '==', user.uid),
          orderBy('createdAt', 'desc')
        );
        querySnapshot = await getDocs(q);
      } catch (orderByError: any) {
        console.warn('⚠️ OrderBy failed, trying without orderBy:', orderByError.message);
        // If orderBy fails (missing index), try without it
        const q = query(
          collection(db, 'receipts'),
          where('userId', '==', user.uid)
        );
        querySnapshot = await getDocs(q);
      }

      const receipts: Receipt[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        receipts.push({
          id: doc.id,
          userId: data.userId,
          storeName: data.storeName || 'Unknown Store',
          date: data.date || new Date().toLocaleDateString('id-ID'),
          total: data.total || 0,
          items: data.items || [],
          imageUrl: data.imageUrl,
          createdAt: data.createdAt,
          category: data.category || 'Other',
          tax: data.tax,
          confirmed: data.confirmed !== undefined ? data.confirmed : true
        });
      });

      // Sort by createdAt if orderBy failed (sort in memory)
      receipts.sort((a, b) => {
        if (!a.createdAt || !b.createdAt) return 0;
        const aTime = a.createdAt.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt).getTime();
        const bTime = b.createdAt.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt).getTime();
        return bTime - aTime; // Descending order
      });

      console.log(`📄 Found ${receipts.length} receipts`);
      return receipts;
    } catch (error: any) {
      console.error('❌ Error fetching receipts:', error);
      console.error('Error details:', error.message, error.code);
      return [];
    }
  }

  // Update receipt
  async updateReceipt(receiptId: string, receiptData: Partial<Receipt>): Promise<boolean> {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated');

      const receiptRef = doc(db, 'receipts', receiptId);
      const receiptDoc = await getDoc(receiptRef);

      if (!receiptDoc.exists()) {
        throw new Error('Receipt not found');
      }

      const oldReceipt = receiptDoc.data() as Receipt;

      // If total changed, update balance
      if (receiptData.total !== undefined && receiptData.total !== oldReceipt.total) {
        const difference = receiptData.total - oldReceipt.total;

        await runTransaction(db, async (transaction) => {
          const userRef = doc(db, 'users', user.uid);

          // Update receipt
          transaction.update(receiptRef, {
            ...receiptData,
            userId: user.uid, // Ensure userId is set
          });

          // Update balance (negative difference = subtract, positive = add)
          transaction.update(userRef, {
            balance: increment(-difference)
          });
        });
      } else {
        // Just update receipt data
        await updateDoc(receiptRef, {
          ...receiptData,
          userId: user.uid,
        });
      }

      console.log('✅ Receipt updated:', receiptId);
      return true;
    } catch (error: any) {
      console.error('❌ Error updating receipt:', error);
      throw error;
    }
  }

  // Delete receipt
  async deleteReceipt(receiptId: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'receipts', receiptId));
      console.log('🗑️ Receipt deleted:', receiptId);
      return true;
    } catch (error) {
      console.error('❌ Error deleting receipt:', error);
      return false;
    }
  }

  // Get all-time statistics
  async getAllTimeStats() {
    try {
      const receipts = await this.getUserReceipts();

      const total = receipts.reduce((sum, receipt) => sum + receipt.total, 0);
      const count = receipts.length;

      // Category breakdown
      const categories: Record<string, number> = {};
      receipts.forEach(receipt => {
        receipt.items.forEach(item => {
          categories[item.category] = (categories[item.category] || 0) + (item.price * item.quantity);
        });
      });

      return {
        total,
        count,
        categories,
        receipts
      };
    } catch (error) {
      console.error('❌ Error calculating all-time stats:', error);
      return {
        total: 0,
        count: 0,
        categories: {},
        receipts: []
      };
    }
  }

  // Get monthly statistics
  async getMonthlyStats(month?: number, year?: number) {
    try {
      const receipts = await this.getUserReceipts();
      const now = new Date();
      const targetMonth = month ?? now.getMonth();
      const targetYear = year ?? now.getFullYear();

      const monthlyReceipts = receipts.filter(receipt => {
        const receiptDate = new Date(receipt.date);
        return receiptDate.getMonth() === targetMonth &&
          receiptDate.getFullYear() === targetYear;
      });

      const total = monthlyReceipts.reduce((sum, receipt) => sum + receipt.total, 0);
      const count = monthlyReceipts.length;

      // Category breakdown
      const categories: Record<string, number> = {};
      monthlyReceipts.forEach(receipt => {
        receipt.items.forEach(item => {
          categories[item.category] = (categories[item.category] || 0) + (item.price * item.quantity);
        });
      });

      return {
        total,
        count,
        categories,
        receipts: monthlyReceipts
      };
    } catch (error) {
      console.error('❌ Error calculating stats:', error);
      return {
        total: 0,
        count: 0,
        categories: {},
        receipts: []
      };
    }
  }

  // Get price recommendations by comparing with other receipts
  async getPriceRecommendations(itemName: string, category: string, currentPrice: number, currentStore: string): Promise<PriceRecommendation> {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error('User not authenticated');

      // Get receipts for comparison
      // NOTE: Firestore rules prevent reading other users' receipts. 
      // For true global comparison, you need a separate public collection (e.g., 'public_prices').
      // For now, we compare against the user's own history + create some mock suggestions if empty.
      const q = query(collection(db, 'receipts'), where('userId', '==', user.uid));
      const receiptsSnapshot = await getDocs(q);

      const recommendations: { storeName: string; price: number; savings: number }[] = [];
      const stores: Record<string, number[]> = {};

      // If user has no history, add some mock data for demonstration
      if (receiptsSnapshot.empty) {
        stores['Superindo'] = [Math.floor(currentPrice * 0.9)];
        stores['Alfamart'] = [Math.floor(currentPrice * 0.95)];
        stores['Indomaret'] = [Math.floor(currentPrice * 1.05)];
      }

      receiptsSnapshot.forEach((doc) => {
        const receipt = doc.data();
        receipt.items?.forEach((item: ReceiptItem) => {
          // Simple matching: check if item name or category matches
          const itemNameLower = item.name.toLowerCase();
          const searchNameLower = itemName.toLowerCase();

          if (itemNameLower.includes(searchNameLower) ||
            searchNameLower.includes(itemNameLower) ||
            (item.category === category && Math.abs(item.price - currentPrice) / currentPrice < 0.5)) {

            if (!stores[receipt.storeName]) {
              stores[receipt.storeName] = [];
            }
            stores[receipt.storeName].push(item.price);
          }
        });
      });

      // Calculate average price per store
      Object.keys(stores).forEach(storeName => {
        if (storeName !== currentStore) {
          const prices = stores[storeName];
          const avgPrice = prices.reduce((sum, p) => sum + p, 0) / prices.length;
          const savings = currentPrice - avgPrice;

          if (savings > 0) {
            recommendations.push({
              storeName,
              price: Math.round(avgPrice),
              savings: Math.round(savings)
            });
          }
        }
      });

      // Sort by savings (highest first)
      recommendations.sort((a, b) => b.savings - a.savings);

      return {
        itemName,
        category,
        currentPrice,
        currentStore,
        recommendations: recommendations.slice(0, 5) // Top 5 recommendations
      };
    } catch (error) {
      console.error('❌ Error getting price recommendations:', error);
      return {
        itemName,
        category,
        currentPrice,
        currentStore,
        recommendations: []
      };
    }
  }

  // Get all receipts for price comparison (for recommendations feature)
  async getAllReceiptsForComparison(): Promise<Receipt[]> {
    try {
      // In production, you might want to limit this query
      const user = auth.currentUser;
      if (!user) return [];

      const q = query(collection(db, 'receipts'), where('userId', '==', user.uid));
      const receiptsSnapshot = await getDocs(q);
      const receipts: Receipt[] = [];

      receiptsSnapshot.forEach((doc) => {
        const data = doc.data();
        receipts.push({
          id: doc.id,
          userId: data.userId,
          storeName: data.storeName || 'Unknown Store',
          date: data.date || new Date().toLocaleDateString('id-ID'),
          total: data.total || 0,
          items: data.items || [],
          imageUrl: data.imageUrl,
          createdAt: data.createdAt,
          category: data.category || 'Other'
        });
      });

      return receipts;
    } catch (error) {
      console.error('❌ Error fetching all receipts:', error);
      return [];
    }
  }
}

export default new DatabaseService();