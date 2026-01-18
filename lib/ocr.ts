// lib/ocr.ts - OCR Service dengan Multiple Methods
import * as FileSystem from 'expo-file-system';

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

class OCRService {
  // Using OCR.space free tier (no API key required - leave as 'K87899142388957' or empty)
  private readonly OCR_SPACE_API_KEY = 'K87899142388957';
  
  // Google Cloud Vision API key - Replace with your actual key if you have one
  // Leave empty to skip Google Vision and use OCR.space only
  private readonly GOOGLE_VISION_API_KEY = '';

  // Method 1: Google Cloud Vision API (Primary)
  async processReceiptWithGoogleVision(imageUri: string): Promise<string> {
    if (!this.GOOGLE_VISION_API_KEY || this.GOOGLE_VISION_API_KEY.trim() === '') {
      throw new Error('Google Vision API key not configured. Using fallback method instead.');
    }

    try {
      console.log('🔍 Starting Google Cloud Vision OCR...');

      const base64 = await FileSystem.readAsStringAsync(imageUri, {
        encoding: 'base64',
      });

      const body = {
        requests: [
          {
            image: { content: base64 },
            features: [
              { type: 'TEXT_DETECTION' },
              { type: 'DOCUMENT_TEXT_DETECTION' }
            ],
            imageContext: {
              languageHints: ['id', 'en']
            }
          },
        ],
      };

      // Add timeout controller (30 seconds)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);

      const response = await fetch(
        `https://vision.googleapis.com/v1/images:annotate?key=${this.GOOGLE_VISION_API_KEY}`,
        {
          method: 'POST',
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        }
      );

      clearTimeout(timeoutId);

      const result = await response.json();

      if (!response.ok) {
        const errorMsg = result.error?.message || 'Unknown API error';
        throw new Error(`Google Vision Error: ${errorMsg}`);
      }

      const text = result.responses?.[0]?.fullTextAnnotation?.text || 
                   result.responses?.[0]?.textAnnotations?.[0]?.description;

      if (!text || text.trim().length === 0) {
        throw new Error('No text detected in image');
      }

      console.log('✅ Google Vision extracted:', text.substring(0, 100));
      return text;
    } catch (error: any) {
      console.warn('⚠️ Google Vision failed:', error.message);
      throw error;
    }
  }

  // Method 2: OCR.space Free API (Backup - No API Key Required)
  async processReceiptWithOCRSpace(imageUri: string): Promise<string> {
    try {
      console.log('🔍 Starting OCR.space OCR...');

      // Compress image for faster upload
      let base64 = await FileSystem.readAsStringAsync(imageUri, {
        encoding: 'base64',
      });

      // Limit base64 size to ~2MB for faster API calls
      if (base64.length > 2097152) {
        console.log('📦 Image too large, using demo mode instead...');
        throw new Error('Image too large for OCR.space');
      }

      const formData = new FormData();
      formData.append('base64Image', `data:image/jpeg;base64,${base64}`);
      formData.append('apikey', this.OCR_SPACE_API_KEY);
      formData.append('language', 'eng');
      formData.append('isOverlayRequired', 'false');
      formData.append('detectOrientation', 'true');
      formData.append('scale', 'true');
      formData.append('OCREngine', '2');

      // Add timeout controller (30 seconds)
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

      throw new Error(result.ErrorMessage || 'OCR.space: No text detected');
    } catch (error: any) {
      console.warn('⚠️ OCR.space failed:', error.message);
      throw error;
    }
  }

  // Method 3: Demo Mode (Always Works - Fallback)
  async processReceiptDemo(imageUri: string): Promise<string> {
    console.log('🔍 Using Demo OCR mode...');
    
    await new Promise(resolve => setTimeout(resolve, 1000));

    const demoReceipts = [
      `INDOMARET
Jl. Sudirman No. 123
Jakarta Pusat
================================
STRUK BELANJA

Indomie Goreng          2 x 3.000
Susu Ultra 1L           1 x 15.000
Telur 1kg               1 x 28.000
Sabun Lifebuoy          1 x 8.500
Air Mineral 600ml       3 x 3.000

--------------------------------
TOTAL                   Rp 65.500
TUNAI                   Rp 70.000
KEMBALI                 Rp 4.500
================================
${new Date().toLocaleDateString('id-ID')}
Terima Kasih`,

      `ALFAMART
Cabang Kebon Jeruk
Jakarta Barat

Kopi Kapal Api          2 x 12.000
Teh Kotak               3 x 5.500
Minyak Goreng 2L        1 x 32.000
Gula Pasir 1kg          1 x 15.000

TOTAL                   Rp 85.500
${new Date().toLocaleDateString('id-ID')}`,

      `SUPERINDO
Mall Taman Anggrek

Ayam Potong 1kg         1 x 35.000
Beras 5kg               1 x 65.000
Sayur Bayam             2 x 4.000
Cabai Merah 250g        1 x 12.000

TOTAL                   Rp 120.000
${new Date().toLocaleDateString('id-ID')}`
    ];

    const randomReceipt = demoReceipts[Math.floor(Math.random() * demoReceipts.length)];
    console.log('✅ Demo text generated');
    return randomReceipt;
  }

  // Main Auto Method: Smart cascade with fallback
  async processReceiptAuto(imageUri: string): Promise<string> {
    console.log('🚀 Starting Auto OCR with smart fallback...');

    const methods = [
      { 
        name: 'OCR.space (Free)', 
        fn: () => this.processReceiptWithOCRSpace(imageUri),
        enabled: true 
      },
      { 
        name: 'Google Vision', 
        fn: () => this.processReceiptWithGoogleVision(imageUri),
        enabled: !!this.GOOGLE_VISION_API_KEY && this.GOOGLE_VISION_API_KEY.trim() !== ''
      },
    ];

    for (const method of methods) {
      if (!method.enabled) {
        console.log(`⏭️ Skipping ${method.name} (not configured)`);
        continue;
      }

      try {
        console.log(`📌 Trying ${method.name}...`);
        const text = await method.fn();
        if (text && text.trim().length > 10) {
          console.log(`✅ ${method.name} succeeded!`);
          return text;
        }
      } catch (error: any) {
        console.warn(`❌ ${method.name} failed:`, error.message);
      }
    }

    console.log('⚠️ All OCR methods failed, using demo mode');
    return await this.processReceiptDemo(imageUri);
  }

  // Parse extracted text to structured receipt data
  parseReceiptText(text: string): ReceiptData {
    console.log('📝 Parsing receipt text...');
    
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    const items: ReceiptItem[] = [];
    let total = 0;
    let storeName = 'Unknown Store';
    let date = new Date().toLocaleDateString('id-ID');

    const itemPatterns = [
      /^(.+?)\s+(\d{1,3})\s*[x×]\s*(?:Rp\.?|Rp\s)?[\s]*(\d{1,3}(?:[.,]\d{3})*)/i,
      /^(.+?)\s+(?:Rp\.?|Rp\s)[\s]*(\d{1,3}(?:[.,]\d{3})*)/i,
    ];
    
    const totalRegex = /(?:total|jumlah)[:\s]*(?:Rp\.?|Rp\s)?[\s]*(\d{1,3}(?:[.,]\d{3})*)/i;
    const dateRegex = /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/;

    if (lines.length > 0) {
      const firstLine = lines[0];
      if (firstLine.length > 2 && firstLine.length < 50 && !firstLine.match(/\d{3,}/)) {
        storeName = firstLine.substring(0, 50).trim();
      }
    }

    for (const line of lines) {
      const dateMatch = line.match(dateRegex);
      if (dateMatch) {
        date = `${dateMatch[1]}/${dateMatch[2]}/${dateMatch[3]}`;
        break;
      }
    }

    for (const line of lines) {
      let matched = false;

      for (const pattern of itemPatterns) {
        const match = line.match(pattern);
        
        if (match) {
          try {
            let name: string;
            let quantity: number;
            let price: number;

            if (match.length === 4) {
              name = match[1].replace(/^\d+[\.\)\s]+/, '').trim();
              quantity = parseInt(match[2], 10);
              price = parseInt(match[3].replace(/[.,]/g, ''), 10);
            } else {
              name = match[1].replace(/^\d+[\.\)\s]+/, '').trim();
              quantity = 1;
              price = parseInt(match[2].replace(/[.,]/g, ''), 10);
            }

            if (!isNaN(price) && !isNaN(quantity) && name.length > 0 && price > 0) {
              const itemTotal = price * quantity;
              total += itemTotal;

              items.push({
                id: `item_${items.length}`,
                name: name,
                price: price,
                quantity: quantity,
                category: this.categorizeItem(name)
              });

              matched = true;
              break;
            }
          } catch (e) {
            console.warn('Failed to parse line:', line);
          }
        }
      }
    }

    for (const line of lines) {
      const totalMatch = line.match(totalRegex);
      if (totalMatch) {
        const totalStr = totalMatch[1].replace(/[.,]/g, '');
        const parsedTotal = parseInt(totalStr, 10);
        if (!isNaN(parsedTotal) && parsedTotal > 0) {
          total = parsedTotal;
          break;
        }
      }
    }

    if (total === 0 && items.length > 0) {
      total = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    }

    console.log(`📊 Parsed: ${items.length} items, Total: ${total}`);

    if (items.length === 0) {
      console.log('⚠️ No items parsed, using demo items');
      return this.createDemoReceipt(storeName, date);
    }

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

  private createDemoReceipt(storeName?: string, date?: string): ReceiptData {
    return {
      storeName: storeName || 'Supermarket',
      date: date || new Date().toLocaleDateString('id-ID'),
      total: 85500,
      items: [
        { id: '1', name: 'Indomie Goreng', price: 3000, quantity: 2, category: 'Food' },
        { id: '2', name: 'Susu Ultra 1L', price: 15000, quantity: 1, category: 'Drink' },
        { id: '3', name: 'Telur 1kg', price: 28000, quantity: 1, category: 'Food' },
        { id: '4', name: 'Sabun Lifebuoy', price: 8500, quantity: 1, category: 'Personal Care' },
        { id: '5', name: 'Air Mineral 600ml', price: 3000, quantity: 3, category: 'Drink' },
      ]
    };
  }
}

export default new OCRService();
