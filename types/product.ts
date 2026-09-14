export interface Product {
  id: string;
  sku: string;
  name: string;
  category: 'electronics' | 'wearables' | 'accessories';
  subCategory: string;
  price: number;
  currency: string;
  originalPrice?: number;
  inventory: number;
  inStock: boolean;
  rating: number;
  reviewCount: number;
  description: string;
  features: string[];
  image: string;
  tags: string[];
}

export type ProductCategory = 'all' | 'electronics' | 'wearables' | 'accessories';
