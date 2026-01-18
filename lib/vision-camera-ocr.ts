// lib/vision-camera-ocr.ts - OCR Service with modern file system API
import * as FileSystem from 'expo-file-system/legacy';

export interface ReceiptItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  category: string;
}

export interface ReceiptData {
  storeName: string;
  date: string;
  total: number;
  items: ReceiptItem[];
}

class VisionCameraOCRService {
  // Using OCR.space free tier
  private readonly OCR_SPACE_API_KEY = 'K87899142388957';

  async processReceiptFromImage(imageUri: string): Promise<string> {
    try {
      console.log('🔍 Starting OCR processing...');
      console.log('📷 Image URI:', imageUri);

      // Use OCR.space API directly (most reliable for Expo)
      return await this.processWithOCRSpace(imageUri);
    } catch (error: any) {
      console.error('❌ OCR failed:', error);
      throw new Error(`OCR extraction failed: ${error.message}`);
    }
  }

  // OCR.space API
  private async processWithOCRSpace(imageUri: string): Promise<string> {
    try {
      console.log('🔍 Starting OCR.space OCR...');

      // Read image file with legacy API
      const base64 = await FileSystem.readAsStringAsync(imageUri, {
        encoding: 'base64',
      });

      // Limit base64 size to ~2MB
      if (base64.length > 2097152) {
        console.log('📦 Image too large for OCR.space');
        throw new Error('Image too large');
      }

      const formData = new FormData();
      formData.append('base64Image', `data:image/jpeg;base64,${base64}`);
      formData.append('apikey', this.OCR_SPACE_API_KEY);
      formData.append('language', 'eng');
      formData.append('isOverlayRequired', 'false');
      formData.append('detectOrientation', 'true');
      formData.append('scale', 'true');
      formData.append('OCREngine', '2');

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);

      const response = await fetch('https://api.ocr.space/parse/image', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const result = await response.json();

      if (!result.IsErroredOnProcessing && result.ParsedResults?.[0]?.ParsedText) {
        const text = result.ParsedResults[0].ParsedText;
        console.log('✅ OCR.space extracted:', text.substring(0, 100));
        return text;
      }

      throw new Error(result.ErrorMessage || 'No text detected');
    } catch (error: any) {
      console.warn('⚠️ OCR.space failed:', error.message);
      throw error;
    }
  }

  parseReceiptText(text: string): ReceiptData {
    console.log('📝 Parsing receipt text...');
    console.log('📄 Full OCR text:', text);
    
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    const items: ReceiptItem[] = [];
    let total = 0;
    let storeName = 'Unknown Store';
    let date = new Date().toLocaleDateString('id-ID');

    console.log(`📋 Total lines: ${lines.length}`);

    // Improved patterns untuk parse berbagai format struk
    const itemPatterns = [
      // Pattern 1: "Nama Barang    2 x 3.000" atau "Nama    2x3000"
      /^(.+?)\s+(\d{1,3})\s*[xX×]\s*(?:Rp\.?|Rp\s)?[\s]*(\d{1,3}(?:[.,]\d{3})*(?:\.\d{2})?)/i,
      
      // Pattern 2: "Nama Barang    Rp 3.000" atau "Nama    3000" (quantity = 1)
      /^(.+?)\s+(?:Rp\.?|Rp\s)?[\s]*(\d{1,3}(?:[.,]\d{3})*(?:\.\d{2})?)\s*$/i,
      
      // Pattern 3: "Nama @ 3000" (format dengan @ untuk harga satuan)
      /^(.+?)\s*[@]\s*(?:Rp\.?|Rp\s)?[\s]*(\d{1,3}(?:[.,]\d{3})*(?:\.\d{2})?)/i,
    ];
    
    const totalRegex = /(?:total|jumlah|bayar|grand\s*total|sub\s*total)[:\s]*(?:Rp\.?|Rp\s)?[\s]*(\d{1,3}(?:[.,]\d{3})*(?:\.\d{2})?)/i;
    const dateRegex = /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/;

    // Skip keywords (baris yang bukan item)
    const skipKeywords = [
      'kasir', 'terima kasih', 'thank you', 'struk', 'receipt', 
      'total', 'bayar', 'cash', 'tunai', 'kembali', 'change',
      'subtotal', 'pajak', 'tax', 'discount', 'promo',
      '===', '---', '***', 'www.', 'http', 'telp', 'phone'
    ];

    // Cari store name dari 2-3 baris pertama
    for (let i = 0; i < Math.min(3, lines.length); i++) {
      const line = lines[i];
      // Store name biasanya baris pertama, huruf besar, tidak ada angka banyak
      if (line.length >= 3 && line.length <= 50) {
        const digitCount = (line.match(/\d/g) || []).length;
        if (digitCount < 3) {
          storeName = line;
          console.log(`🏪 Store found: ${storeName}`);
          break;
        }
      }
    }

    // Cari tanggal
    for (const line of lines) {
      const dateMatch = line.match(dateRegex);
      if (dateMatch) {
        date = `${dateMatch[1]}/${dateMatch[2]}/${dateMatch[3]}`;
        console.log(`📅 Date found: ${date}`);
        break;
      }
    }

    // Parse items dengan filtering yang lebih ketat
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Skip jika baris mengandung skip keywords
      const shouldSkip = skipKeywords.some(keyword => 
        line.toLowerCase().includes(keyword.toLowerCase())
      );
      if (shouldSkip) {
        console.log(`⏭️ Skipping line: ${line}`);
        continue;
      }

      let matched = false;

      for (const pattern of itemPatterns) {
        const match = line.match(pattern);
        
        if (match) {
          try {
            let name: string;
            let quantity: number;
            let price: number;

            if (match.length === 4) {
              // Pattern dengan quantity (2 x 3000)
              name = match[1].replace(/^\d+[\.\)\s]+/, '').trim();
              quantity = parseInt(match[2], 10);
              price = parseInt(match[3].replace(/[.,]/g, ''), 10);
            } else if (match.length === 3) {
              // Pattern tanpa quantity atau dengan @
              name = match[1].replace(/^\d+[\.\)\s]+/, '').trim();
              quantity = 1;
              price = parseInt(match[2].replace(/[.,]/g, ''), 10);
            } else {
              continue;
            }

            // Validasi item
            if (isNaN(price) || isNaN(quantity) || !name || price <= 0 || quantity <= 0) {
              continue;
            }

            // Filter nama item yang tidak masuk akal
            if (name.length < 2 || name.length > 100) {
              console.log(`❌ Invalid name length: ${name}`);
              continue;
            }

            // Filter harga yang terlalu ekstrem
            if (price < 100 || price > 10000000) {
              console.log(`❌ Invalid price: ${price}`);
              continue;
            }

            // Skip jika nama hanya angka
            if (/^\d+$/.test(name)) {
              console.log(`❌ Name is only numbers: ${name}`);
              continue;
            }

            const itemTotal = price * quantity;
            total += itemTotal;

            items.push({
              id: `item_${items.length}`,
              name: name,
              price: price,
              quantity: quantity,
              category: this.categorizeItem(name)
            });

            console.log(`✅ Item parsed: ${name} | ${quantity}x | Rp ${price}`);
            matched = true;
            break;
          } catch (e) {
            console.warn('❌ Failed to parse line:', line, e);
          }
        }
      }
    }

    // Cari total dari baris
    for (const line of lines) {
      const totalMatch = line.match(totalRegex);
      if (totalMatch) {
        const totalStr = totalMatch[1].replace(/[.,]/g, '');
        const parsedTotal = parseInt(totalStr, 10);
        if (!isNaN(parsedTotal) && parsedTotal > 0) {
          total = parsedTotal;
          console.log(`💰 Total found: Rp ${total}`);
          break;
        }
      }
    }

    // Recalculate total dari items jika belum ada
    if (total === 0 && items.length > 0) {
      total = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
      console.log(`💰 Total calculated: Rp ${total}`);
    }

    console.log(`📊 Final result: ${items.length} items, Total: Rp ${total.toLocaleString()}`);

    return {
      storeName,
      date,
      total,
      items
    };
  }

  private categorizeItem(itemName: string): string {
    const name = itemName.toLowerCase();

    const categories: Record<string, string[]> = {
      'Food': ['mie', 'nasi', 'roti', 'telur', 'ayam', 'daging', 'ikan', 'sayur', 'buah', 'kue', 'snack', 'beras', 'gula', 'tepung'],
      'Drink': ['susu', 'air', 'minuman', 'teh', 'kopi', 'jus', 'soft', 'soda', 'aqua'],
      'Personal Care': ['sabun', 'shampoo', 'pasta', 'odol', 'handuk', 'tissu', 'tissue', 'detergen', 'pembalut'],
      'Household': ['minyak', 'goreng', 'bumbu', 'kecap', 'saos', 'garam', 'merica'],
      'Other': []
    };

    for (const [category, keywords] of Object.entries(categories)) {
      if (keywords.some(keyword => name.includes(keyword))) {
        return category;
      }
    }

    return 'Other';
  }
}

export default new VisionCameraOCRService();
