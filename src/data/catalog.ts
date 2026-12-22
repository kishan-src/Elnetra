// Exact sprite sheet URLs and coordinates from the Maison Vell specification.
export const MODELS_SHEET =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261102_042056_1a704ff7-b0e5-4a9f-bbda-62392b819fb6.png&w=3840&q=85';

export const PIECES_SHEET =
  'https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20261102_042057_080e85b0-b4aa-4072-8eb9-2304c7baf42b.png&w=2400&q=85';

export const MODEL_SHEET_W = 960;
export const MODEL_SHEET_H = 540;
export const MODEL_Y0 = 48;
export const MODEL_Y1 = 496;
export const FIRST_LOOK = 15;

export const PIECE_SHEET_W = 960;
export const PIECE_SHEET_H = 720;

export interface RunwayLook {
  index: number;
  number: number;
  x0: number;
  x1: number;
  label: string;
  palette: [string, string];
  note: string;
}

export const RUNWAY_LOOKS: RunwayLook[] = [
  {
    index: 0,
    number: 15,
    x0: 12,
    x1: 176,
    label: 'Blush feather jacket and satin trousers',
    palette: ['#ebd5d2', '#d7c3be'],
    note: 'Soft blush ostrich-effect tailoring balanced with fluid wide-leg satin.',
  },
  {
    index: 1,
    number: 16,
    x0: 178,
    x1: 330,
    label: 'Sage pleated gown',
    palette: ['#c8d3c9', '#b89a67'],
    note: 'Fine sunray pleating cinched with brushed gold hardware.',
  },
  {
    index: 2,
    number: 17,
    x0: 331,
    x1: 470,
    label: 'Champagne satin trench',
    palette: ['#dfd3c3', '#c8b8a3'],
    note: 'Architectural wrap trench cut in liquid silk satin.',
  },
  {
    index: 3,
    number: 18,
    x0: 476,
    x1: 633,
    label: 'Blush billow blouse and trousers',
    palette: ['#eedfd9', '#d2cac4'],
    note: 'Voluminous sleeve geometry grounded by relaxed tie-waist suiting.',
  },
  {
    index: 4,
    number: 19,
    x0: 634,
    x1: 767,
    label: 'Powder-blue coat',
    palette: ['#cad8e4', '#ecebe6'],
    note: 'Elongated powder-blue wool overcoat layered over crisp ivory.',
  },
  {
    index: 5,
    number: 20,
    x0: 767,
    x1: 956,
    label: 'Ivory ruffle gown',
    palette: ['#f2efe9', '#ded8ce'],
    note: 'Sculptural folded bodice meeting a weightless pleated maxi skirt.',
  },
];

export type CatalogCategory = 'Clothing' | 'Accessories';

export interface CatalogItem {
  index: number;
  lookNumber: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  name: string;
  price: string;
  priceValue: number;
  category: CatalogCategory;
}

export const CATALOG_ITEMS: CatalogItem[] = [
  { index: 0, lookNumber: 15, x0: 26, x1: 224, y0: 28, y1: 214, name: 'Feather Jacket', price: '$2,900', priceValue: 2900, category: 'Clothing' },
  { index: 1, lookNumber: 15, x0: 304, x1: 412, y0: 22, y1: 236, name: 'Satin Wide Leg Trousers', price: '$1,450', priceValue: 1450, category: 'Clothing' },
  { index: 2, lookNumber: 16, x0: 530, x1: 666, y0: 12, y1: 242, name: 'Pleated Dress', price: '$2,200', priceValue: 2200, category: 'Clothing' },
  { index: 3, lookNumber: 16, x0: 752, x1: 922, y0: 100, y1: 146, name: 'Gold Waist Belt', price: '$420', priceValue: 420, category: 'Accessories' },
  { index: 4, lookNumber: 17, x0: 70, x1: 176, y0: 246, y1: 466, name: 'Satin Trench Dress', price: '$2,350', priceValue: 2350, category: 'Clothing' },
  { index: 5, lookNumber: 17, x0: 294, x1: 422, y0: 294, y1: 432, name: 'Top Handle Bag', price: '$980', priceValue: 980, category: 'Accessories' },
  { index: 6, lookNumber: 18, x0: 508, x1: 688, y0: 240, y1: 452, name: 'Billow Sleeve Blouse', price: '$860', priceValue: 860, category: 'Clothing' },
  { index: 7, lookNumber: 18, x0: 780, x1: 890, y0: 252, y1: 466, name: 'Tie Waist Trousers', price: '$740', priceValue: 740, category: 'Clothing' },
  { index: 8, lookNumber: 19, x0: 64, x1: 178, y0: 484, y1: 698, name: 'Powder Long Coat', price: '$1,980', priceValue: 1980, category: 'Clothing' },
  { index: 9, lookNumber: 19, x0: 316, x1: 396, y0: 482, y1: 698, name: 'Ivory Straight Trousers', price: '$690', priceValue: 690, category: 'Clothing' },
  { index: 10, lookNumber: 20, x0: 530, x1: 672, y0: 508, y1: 682, name: 'Sculpted Ruffle Top', price: '$1,120', priceValue: 1120, category: 'Clothing' },
  { index: 11, lookNumber: 20, x0: 754, x1: 916, y0: 484, y1: 700, name: 'Pleated Maxi Skirt', price: '$1,340', priceValue: 1340, category: 'Clothing' },
];

export const DEPTH_STOPS = {
  KX: [1.2, 0.744, 0.496, 0.346, 0.235, 0.15, 0.085],
  KF: [1.14, 0.89, 0.777, 0.704, 0.651, 0.616, 0.59],
  KH: [1.18, 0.832, 0.574, 0.436, 0.334, 0.258, 0.19],
  KB: [0, 0, 1.5, 4, 8, 12, 17],
  KO: [1, 1, 1, 1, 0.86, 0.5, 0],
} as const;
